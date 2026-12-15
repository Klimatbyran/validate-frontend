/** The site's i18next setup is plain JS; this gives the mirror its type. */
declare module "@/site-mirror/vendor/i18n" {
  const i18n: import("i18next").i18n;
  export default i18n;
}
