import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "src/site-mirror/vendor"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      // eslint-plugin-react-hooks v7 folded the React Compiler rules
      // (set-state-in-effect, refs, immutability, preserve-manual-memoization…)
      // into its "recommended" preset. Keep the two classic hook rules we had
      // under v5; adopting the compiler rules is a separate code clean-up.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // typescript-eslint's "recommended" preset enables this rule without
      // providing options, which crashes the rule in our ESLint runtime.
      // Override with explicit defaults so lint can run.
      "@typescript-eslint/no-unused-expressions": [
        "error",
        {
          allowShortCircuit: false,
          allowTernary: false,
          allowTaggedTemplates: false,
        },
      ],
      // This codebase uses `any` in a few integration layers; treat it as
      // acceptable to avoid blocking on typing refactors.
      "@typescript-eslint/no-explicit-any": "off",
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
    },
  },
  // Contexts and shared UI modules intentionally co-export hooks/helpers with
  // components (standard React pattern). Splitting them just to silence this
  // rule is not worth the churn.
  {
    files: [
      "**/contexts/**/*.{ts,tsx}",
      "**/ui/**/*.{ts,tsx}",
      "src/lib/status-config.tsx",
      "**/structuredSuggestEditors.tsx",
    ],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
);
