/** Site mirror shim: route-level SEO is not rendered in Validate. */
/** Matches SeoMeta in the site's types/seo.ts (only the field the page needs). */
type SeoMeta = { title: string };

export function getSeoForRoute(
  _pathname: string,
  _params?: Record<string, string>,
): SeoMeta {
  void _pathname;
  void _params;
  return { title: "" };
}
