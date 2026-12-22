import { describe, expect, it } from "vitest";
import {
  currentPlanRows,
  earlierPlanIds,
  groupRegistryRows,
  pickWebsitePlan,
} from "./registry-groups";

type R = Parameters<typeof pickWebsitePlan>[0][number];

let n = 0;
const row = (over: Partial<R>): R => ({
  id: `r${++n}`,
  municipality: "Kumla",
  url: "https://example.se/plan.pdf",
  adoptedYear: null,
  source: "seed",
  websitePrimary: false,
  documentTitle: null,
  createdAt: `2026-10-0${n % 9}T00:00:00Z`,
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

describe("pickWebsitePlan", () => {
  it("prefers the override, then the newest year with a url, then seed", () => {
    const seed = row({ adoptedYear: 2023 });
    const newer = row({
      source: "manual",
      documentTitle: "Strategi 2025",
      adoptedYear: 2025,
    });
    const noUrl = row({
      source: "manual",
      documentTitle: "Utkast",
      adoptedYear: 2026,
      url: null,
    });
    expect(pickWebsitePlan([seed, newer, noUrl])?.id).toBe(newer.id);
    const override = { ...seed, websitePrimary: true };
    expect(pickWebsitePlan([override, newer])?.id).toBe(seed.id);
    const tie = row({
      source: "companion",
      documentTitle: "Handlingsplan",
      adoptedYear: 2023,
    });
    expect(pickWebsitePlan([tie, seed])?.id).toBe(seed.id);
  });

  it("is null when no row has a url", () => {
    expect(pickWebsitePlan([row({ url: null })])).toBeNull();
  });
});

describe("groupRegistryRows", () => {
  it("keeps the seed as head even when the API lists a companion first", () => {
    const companion = row({
      source: "companion",
      documentTitle: "Handlingsplan",
      url: null,
    });
    const seed = row({ adoptedYear: 2023 });
    const [g] = groupRegistryRows([companion, seed]);
    expect(g.head.id).toBe(seed.id);
    expect(g.headIsWebsitePlan).toBe(true);
    expect(g.current.map((r) => r.id)).toEqual([companion.id]);
    expect(g.earlier).toEqual([]);
  });

  it("puts a newer version on top and the replaced seed under earlier plans", () => {
    const seed = row({ adoptedYear: 2023 });
    const companion = row({
      source: "companion",
      documentTitle: "Handlingsplan",
      adoptedYear: 2023,
    });
    const newer = row({
      source: "manual",
      documentTitle: "Strategi 2025",
      adoptedYear: 2025,
    });
    const [g] = groupRegistryRows([seed, companion, newer]);
    expect(g.head.id).toBe(newer.id);
    expect(g.current.map((r) => r.id)).toEqual([companion.id]);
    expect(g.earlier.map((r) => r.id)).toEqual([seed.id]);
  });

  it("falls back to the seed as head when no row has a url", () => {
    const companion = row({
      source: "companion",
      documentTitle: "Bilaga",
      url: null,
    });
    const seed = row({ url: null });
    const [g] = groupRegistryRows([companion, seed]);
    expect(g.head.id).toBe(seed.id);
    expect(g.headIsWebsitePlan).toBe(false);
  });

  it("decides the website plan from all rows even when a filter hides it", () => {
    const seed = row({ adoptedYear: 2023 });
    const newer = row({
      source: "manual",
      documentTitle: "Strategi 2025",
      adoptedYear: 2025,
    });
    const [g] = groupRegistryRows([seed], [seed, newer]);
    expect(g.head.id).toBe(seed.id);
    expect(g.headIsWebsitePlan).toBe(false);
  });

  it("groups rows of one municipality even when they aren't adjacent", () => {
    const a = row({ municipality: "Arboga" });
    const k1 = row({ municipality: "Kumla" });
    const k2 = row({
      municipality: "Kumla",
      source: "manual",
      documentTitle: "Ny",
      url: null,
    });
    const groups = groupRegistryRows([k1, a, k2]);
    expect(groups.map((g) => g.municipality)).toEqual(["Kumla", "Arboga"]);
    expect(groups[0].current.map((r) => r.id)).toEqual([k2.id]);
  });
});

describe("currentPlanRows", () => {
  it("runs the newer version instead of the seed it replaced", () => {
    const seed = row({ adoptedYear: 2023 });
    const newer = row({
      source: "manual",
      documentTitle: "Strategi 2025",
      adoptedYear: 2025,
    });
    const other = row({ municipality: "Arboga", url: null });
    expect(currentPlanRows([seed, newer, other]).map((r) => r.id)).toEqual([
      newer.id,
    ]);
  });
});

describe("earlierPlanIds", () => {
  it("lists the older plan a newer one replaced, not the current ones", () => {
    const oldSeed = row({
      adoptedYear: 2019,
      url: "https://example.se/404.pdf",
    });
    const newer = row({
      source: "manual",
      documentTitle: "Klimatplan 2025",
      adoptedYear: 2025,
    });
    const companion = row({
      source: "companion",
      documentTitle: "Handlingsplan",
      adoptedYear: 2019,
    });
    const other = row({ municipality: "Sala", adoptedYear: 2018 });
    expect([...earlierPlanIds([oldSeed, newer, companion, other])]).toEqual([
      oldSeed.id,
    ]);
  });

  it("is empty when a municipality has only one plan", () => {
    expect(earlierPlanIds([row({ adoptedYear: 2020 })]).size).toBe(0);
  });
});
