/**
 * Tailwind config for the site mirror only (used via @config in site-mirror.css).
 * Theme and plugins come from the site's own config (vendor/tailwind.config.js,
 * copied by scripts/sync-site-mirror.mjs). Every utility is scoped under
 * `.site-mirror` (or a Radix popover/tooltip portal, which renders at <body>),
 * so the site's colour names never leak into Validate's own UI.
 */
import siteConfig from "./vendor/tailwind.config.js";

export const SITE_MIRROR_SCOPE =
  ":is(.site-mirror, body > [data-radix-popper-content-wrapper])";

export default {
  ...siteConfig,
  content: ["./src/site-mirror/**/*.{ts,tsx}"],
  important: SITE_MIRROR_SCOPE,
  corePlugins: { ...(siteConfig.corePlugins ?? {}), preflight: false },
};
