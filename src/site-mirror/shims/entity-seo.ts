/** Site mirror shim: entity SEO is not rendered in Validate. */
/** Matches SeoMeta in the site's types/seo.ts (only the field the page needs). */
type SeoMeta = { title: string };

export function generateMunicipalitySeoMeta(..._args: unknown[]): SeoMeta {
  void _args;
  return { title: "" };
}

export function generateCompanySeoMeta(..._args: unknown[]): SeoMeta {
  void _args;
  return { title: "" };
}
