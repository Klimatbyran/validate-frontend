import { createContext, useContext } from "react";
import type { SupportedLanguage } from "@/site-mirror/vendor/lib/languageDetection";

/** What the mirror wrapper feeds the site's page in place of the URL. */
export interface SiteMirrorContextValue {
  /** Route params the site would read from its URL (e.g. `{ id: "Umeå" }`). */
  params: Record<string, string>;
  language: SupportedLanguage;
  setLanguage: (language: SupportedLanguage) => void;
}

export const SiteMirrorContext = createContext<SiteMirrorContextValue | null>(
  null,
);

export function useSiteMirror() {
  return useContext(SiteMirrorContext);
}
