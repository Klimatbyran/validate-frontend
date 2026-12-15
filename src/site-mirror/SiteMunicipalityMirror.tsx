import { useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MunicipalityDetailPage } from "./vendor/pages/MunicipalityDetailPage";
import { ComparisonProvider } from "./vendor/contexts/ComparisonContext";
import { ToastProvider } from "./vendor/contexts/ToastContext";
import { LanguageProvider } from "./shims/language-provider";
import { SiteMirrorContext } from "./shims/mirror-context";
import type { SupportedLanguage } from "./vendor/lib/languageDetection";
import "./site-mirror.css";

/** Same query defaults as the site's main.tsx. */
function createSiteQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 2,
        gcTime: 1000 * 60 * 5,
        refetchOnWindowFocus: false,
        retry: 2,
      },
    },
  });
}

/**
 * The Klimatkollen municipality detail page, rendered with the site's own
 * components (src/site-mirror/vendor, synced from Klimatbyran/frontend) and
 * the same Unearth API data. `municipality` is the site's URL id, i.e. the
 * municipality name (`/sv/municipalities/:id`).
 */
export function SiteMunicipalityMirror({
  municipality,
  language,
  onLanguageChange,
}: {
  municipality: string;
  language: SupportedLanguage;
  onLanguageChange: (language: SupportedLanguage) => void;
}) {
  const [queryClient] = useState(createSiteQueryClient);
  const mirror = useMemo(
    () => ({
      params: { id: municipality },
      language,
      setLanguage: onLanguageChange,
    }),
    [municipality, language, onLanguageChange],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SiteMirrorContext.Provider value={mirror}>
        <LanguageProvider>
          <ToastProvider>
            <ComparisonProvider>
              {/* Site Layout's <main> for detail pages, minus the fixed-header offset. */}
              <div className="site-mirror w-full overflow-x-hidden bg-black-3">
                <main className="container mx-auto px-4 pt-8 pb-12">
                  <MunicipalityDetailPage key={municipality} />
                </main>
              </div>
            </ComparisonProvider>
          </ToastProvider>
        </LanguageProvider>
      </SiteMirrorContext.Provider>
    </QueryClientProvider>
  );
}
