// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { PageExploreCompany } from "@/site-mirror/vendor/types/pages";
import { useLanguage } from "@/site-mirror/shims/language-provider";
import { useIndustryGroupNames, useSectorNames } from "./useCompanySectors";
import type { ListCardProps } from "@/site-mirror/vendor/components/explore/ListCard";
import { transformCompanyToListCard } from "./transformCompanyListCard";

interface IUseTransformCompanyListCard {
  filteredCompanies: PageExploreCompany[];
}

const useTransformCompanyListCard = ({
  filteredCompanies,
}: IUseTransformCompanyListCard): ListCardProps[] => {
  const sectorNames = useSectorNames();
  const industryGroupNames = useIndustryGroupNames();
  const { currentLanguage } = useLanguage();
  const { t } = useTranslation();

  const transformedCards = useMemo(() => {
    if (!filteredCompanies) {
      return [];
    }
    return filteredCompanies.map((company) =>
      transformCompanyToListCard(company, {
        sectorNames,
        industryGroupNames,
        currentLanguage,
        t,
      }),
    );
  }, [filteredCompanies, sectorNames, industryGroupNames, currentLanguage, t]);

  return transformedCards;
};

export default useTransformCompanyListCard;
