// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { LinkProps, Link as RouterLink } from "@/site-mirror/shims/react-router-dom";
import { forwardRef } from "react";
import { localizedPath } from "@/site-mirror/vendor/utils/routing";
import { useLanguage } from "@/site-mirror/shims/language-provider";

export const LocalizedLink = forwardRef<
  HTMLAnchorElement,
  { lang?: string } & LinkProps
>(({ lang, to, ...props }, ref) => {
  const { currentLanguage } = useLanguage();

  return (
    <RouterLink
      ref={ref}
      to={localizedPath(lang ?? currentLanguage, to)}
      {...props}
    />
  );
});
