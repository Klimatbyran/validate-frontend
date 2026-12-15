// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import type { TFunction } from "i18next";
import type { ListCardProps } from "@/site-mirror/vendor/components/explore/ListCard";
import type { PageExploreCompany } from "@/site-mirror/vendor/types/pages";
import type { Municipality } from "@/site-mirror/vendor/types/municipality";
import type { RegionForExplore } from "@/site-mirror/vendor/hooks/regions/useRegionsForExplore";
import type { SupportedLanguage } from "@/site-mirror/vendor/utils/formatting/localization";
import {
  enrichComparisonItem,
  getCompanyLinkTo,
  getMunicipalityLinkTo,
  getRegionLinkTo,
} from "@/site-mirror/vendor/utils/compare/buildComparisonDetails";
import { isSameComparisonLink } from "@/site-mirror/vendor/utils/compare/comparisonUtils";

type ComparisonVariant = "company" | "municipality" | "region";

type EnrichContext = {
  municipalities?: Municipality[];
  companies?: PageExploreCompany[];
  regions?: RegionForExplore[];
  currentLanguage: SupportedLanguage;
  t: TFunction;
};

function enrichMunicipalityCards(
  cards: ListCardProps[],
  context: EnrichContext,
): ListCardProps[] {
  const { municipalities = [], currentLanguage, t } = context;

  return cards.map((card) => {
    const municipality = municipalities.find((m) =>
      isSameComparisonLink(getMunicipalityLinkTo(m.name), card.linkTo),
    );

    return enrichComparisonItem(card, {
      municipality,
      currentLanguage,
      t,
    });
  });
}

function enrichCompanyCards(
  cards: ListCardProps[],
  context: EnrichContext,
): ListCardProps[] {
  const { companies = [], currentLanguage, t } = context;

  return cards.map((card) => {
    const company = companies.find((c) =>
      isSameComparisonLink(getCompanyLinkTo(c), card.linkTo),
    );

    return enrichComparisonItem(card, {
      company,
      currentLanguage,
      t,
    });
  });
}

function enrichRegionCards(
  cards: ListCardProps[],
  context: EnrichContext,
): ListCardProps[] {
  const { regions = [], currentLanguage, t } = context;

  return cards.map((card) => {
    const region = regions.find((r) =>
      isSameComparisonLink(getRegionLinkTo(r.name), card.linkTo),
    );

    return enrichComparisonItem(card, {
      region,
      currentLanguage,
      t,
    });
  });
}

export function enrichComparisonCards(
  cards: ListCardProps[],
  variant: ComparisonVariant,
  context: EnrichContext,
): ListCardProps[] {
  if (variant === "municipality") {
    return enrichMunicipalityCards(cards, context);
  }
  if (variant === "company") {
    return enrichCompanyCards(cards, context);
  }
  return enrichRegionCards(cards, context);
}
