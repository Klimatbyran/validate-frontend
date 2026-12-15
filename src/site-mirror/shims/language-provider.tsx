/**
 * Site mirror shim for components/LanguageProvider: same context shape, but
 * the language comes from the mirror wrapper instead of the /sv or /en URL
 * prefix (and switching it never navigates Validate away).
 */
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import {
  getLanguageUrl,
  type SupportedLanguage,
} from "@/site-mirror/vendor/lib/languageDetection";
import siteI18n from "@/site-mirror/vendor/i18n";
import { useSiteMirror } from "./mirror-context";

interface LanguageContextType {
  currentLanguage: SupportedLanguage;
  changeLanguage: (lang: SupportedLanguage) => void;
  getLocalizedPath: (path: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  currentLanguage: "sv",
  changeLanguage: () => {},
  getLocalizedPath: (path) => path,
});

export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const mirror = useSiteMirror();
  const currentLanguage = mirror?.language ?? "sv";

  useEffect(() => {
    if (siteI18n.language !== currentLanguage) {
      void siteI18n.changeLanguage(currentLanguage);
    }
  }, [currentLanguage]);

  return (
    <I18nextProvider i18n={siteI18n}>
      <LanguageContext.Provider
        value={{
          currentLanguage,
          changeLanguage: (lang) => mirror?.setLanguage(lang),
          getLocalizedPath: (path) => getLanguageUrl(path, currentLanguage),
        }}
      >
        {children}
      </LanguageContext.Provider>
    </I18nextProvider>
  );
}
