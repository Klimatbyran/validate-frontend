#!/usr/bin/env node
/**
 * Copies the Klimatkollen municipality detail page (Klimatbyran/frontend) into
 * src/site-mirror/vendor so the "Website visuals v2" tab renders the site's own
 * components. Re-run after a frontend change lands to pull it in:
 *
 *   node scripts/sync-site-mirror.mjs [path/to/frontend]   (default: ../frontend)
 *
 * The script follows every import from the entry files below, copies each file
 * verbatim and only rewrites import specifiers:
 *   - "@/x"  -> "@/site-mirror/vendor/x"
 *   - modules listed in SHIMS -> "@/site-mirror/shims/<file>" (hand-written
 *     stand-ins for site-only concerns: SEO, routing params, language)
 *   - "/api..." string literals -> siteApiBase() from shims/site-api.ts
 *   - fetch(...) calls in files that call the API -> siteFetch() from the same
 *     shim, which adds the staff JWT Validate's nginx requires
 * Copied .ts/.tsx files get a "// @ts-nocheck" header (the site type-checks them).
 * Never edit files under vendor/ by hand; change the site, or a shim, instead.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const frontendRoot = path.resolve(
  process.argv[2] ?? path.join(repoRoot, "..", "frontend"),
);
const srcRoot = path.join(frontendRoot, "src");
const outRoot = path.join(repoRoot, "src", "site-mirror", "vendor");

/** Site files the mirror renders; everything they import comes along. */
const ENTRIES = [
  "pages/MunicipalityDetailPage.tsx",
  "contexts/ComparisonContext.tsx",
  "contexts/ToastContext.tsx",
  "i18n.js",
];

/** Site module -> shim file in src/site-mirror/shims (alias "@/..." or a package name). */
const SHIMS = {
  "@/components/SEO/Seo": "seo",
  "@/seo/routes": "seo-routes",
  "@/utils/seo/entitySeo": "entity-seo",
  "@/utils/ui/featureFlags": "feature-flags",
  "@/components/LanguageProvider": "language-provider",
  "react-router-dom": "react-router-dom",
};

/**
 * The site calls its API at "/api/..." (same-origin proxy). In Validate "/api"
 * is the pipeline backend, so those string literals are pointed at
 * shims/site-api.ts instead.
 */
function rewriteApiPaths(text) {
  let changed = false;
  const out = text
    .replace(/`\/api(?=[/`$])/g, () => {
      changed = true;
      return "`${siteApiBase()}";
    })
    .replace(/(["'])\/api\1/g, () => {
      changed = true;
      return "siteApiBase()";
    })
    .replace(/(["'])\/api\/([^"'`]*)\1/g, (_m, q, rest) => {
      changed = true;
      return `siteApiBase() + ${q}/${rest}${q}`;
    });
  if (!changed) return text;
  return `import { siteApiBase } from "@/site-mirror/shims/site-api";\n${out}`;
}

/** Files that call the site API: they build URLs from siteApiBase() or apiUrl(). */
const CALLS_API_RE = /\b(?:siteApiBase|apiUrl)\(/;

/**
 * Validate's nginx only proxies /unearth-api for signed-in staff, and the site's
 * own fetch() calls send no token, so point them at siteFetch() instead.
 */
function rewriteApiFetches(text) {
  if (!CALLS_API_RE.test(text)) return text;
  const out = text.replace(/(?<![\w$.])fetch\(/g, "siteFetch(");
  if (out === text) return text;
  return `import { siteFetch } from "@/site-mirror/shims/site-api";\n${out}`;
}

const EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".json",
  "/index.ts",
  "/index.tsx",
  "/index.js",
];
const IMPORT_RE =
  /((?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?|import\(\s*|vi\.mock\(\s*)(['"])([^'"]+)\2/g;

function resolveFile(fromFile, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.join(srcRoot, spec.slice(2));
  else if (spec.startsWith("."))
    base = path.resolve(path.dirname(fromFile), spec);
  else return null;
  for (const ext of EXTENSIONS) {
    const candidate = base + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile())
      return candidate;
  }
  throw new Error(
    `Cannot resolve "${spec}" from ${path.relative(srcRoot, fromFile)}`,
  );
}

function shimFor(fromFile, spec) {
  if (SHIMS[spec]) return SHIMS[spec];
  if (spec.startsWith(".")) {
    const asAlias =
      "@/" +
      path
        .relative(srcRoot, path.resolve(path.dirname(fromFile), spec))
        .split(path.sep)
        .join("/");
    if (SHIMS[asAlias]) return SHIMS[asAlias];
  }
  return null;
}

if (!fs.existsSync(path.join(srcRoot, ENTRIES[0]))) {
  console.error(`Frontend checkout not found at ${frontendRoot}`);
  process.exit(1);
}

const seen = new Set();
const packages = new Set();
const stack = ENTRIES.map((e) => path.join(srcRoot, e));
const outputs = new Map();

while (stack.length) {
  const file = stack.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  let text = fs.readFileSync(file, "utf8");
  if (/\.(tsx?|jsx?)$/.test(file)) {
    text = text.replace(IMPORT_RE, (match, prefix, quote, spec) => {
      const shim = shimFor(file, spec);
      if (shim) return `${prefix}${quote}@/site-mirror/shims/${shim}${quote}`;
      const resolved = resolveFile(file, spec);
      if (!resolved) {
        packages.add(
          spec.startsWith("@")
            ? spec.split("/").slice(0, 2).join("/")
            : spec.split("/")[0],
        );
        return match;
      }
      stack.push(resolved);
      if (spec.startsWith("@/")) {
        return `${prefix}${quote}@/site-mirror/vendor/${spec.slice(2)}${quote}`;
      }
      return match;
    });
  }
  if (/\.(tsx?|jsx?)$/.test(file) && !file.endsWith("api-types.ts")) {
    text = rewriteApiFetches(rewriteApiPaths(text));
  }
  if (/\.tsx?$/.test(file)) {
    // Type-checked by the frontend's own CI against its tsconfig and package
    // versions; Validate's stricter settings would flag site code we never edit.
    text = `// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs\n${text}`;
  }
  outputs.set(path.relative(srcRoot, file), text);
}

fs.rmSync(outRoot, { recursive: true, force: true });
for (const [rel, text] of outputs) {
  const dest = path.join(outRoot, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
}

// The site's Tailwind theme, so colours/radii/fonts match (wrapped by
// src/site-mirror/tailwind.config.js, which scopes it to the mirror).
fs.copyFileSync(
  path.join(frontendRoot, "tailwind.config.js"),
  path.join(outRoot, "tailwind.config.js"),
);

let commit = "unknown";
try {
  commit = execSync("git rev-parse HEAD", { cwd: frontendRoot })
    .toString()
    .trim();
} catch {
  /* not a git checkout */
}
const manifest = {
  source: "https://github.com/Klimatbyran/frontend",
  commit,
  syncedAt: new Date().toISOString(),
  entries: ENTRIES,
  shims: SHIMS,
  packages: [...packages].sort(),
  files: [...outputs.keys()].sort(),
};
fs.writeFileSync(
  path.join(outRoot, "..", "SYNCED_FROM.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);

const pkg = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"),
);
const installed = { ...pkg.dependencies, ...pkg.devDependencies };
const missing = [...packages].filter(
  (p) => !installed[p] && !p.startsWith("node:"),
);
console.log(
  `Copied ${outputs.size} files from frontend@${commit.slice(0, 8)} into src/site-mirror/vendor`,
);
if (missing.length) {
  console.log(
    `Packages the mirror needs that validate does not have yet:\n  npm install ${missing.join(" ")}`,
  );
}
