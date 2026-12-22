import { describe, expect, it } from "vitest";
import type { ShadowElement } from "../hooks/useShadowElements";
import { shadowTaxonomyMarkdown } from "./shadowTaxonomyMarkdown";

const element: ShadowElement = {
  id: "cm4x9k2abc",
  shortLabel: "Transport trip avoidance",
  description: "Fewer transport trips.",
  activityShiftCategory: "Utilisation Shift",
  sectorPath: null,
  status: "preliminary",
  qualityGrade: "narrowable",
  comment: null,
  createdAt: "2026-12-01T16:43:00Z",
  origin: null,
  attachments: [],
  mergedElements: [
    {
      id: "cm4merged1",
      shortLabel: "Trip reduction",
      description: "",
      attachmentCount: 3,
    },
  ],
};

describe("shadowTaxonomyMarkdown", () => {
  it("puts each element's id right under its title, and merged elements' ids", () => {
    const md = shadowTaxonomyMarkdown({
      elements: [element],
      filters: [],
      groupByDay: false,
      dayKey: () => "",
      formatDay: (d) => d,
      formatDate: () => "2026-12-01 17:43",
    });
    const lines = md.split("\n");
    const title = lines.indexOf(
      "### Transport trip avoidance (preliminary, narrowable, 0 commitments)",
    );
    expect(lines[title + 1]).toBe("ID: `cm4x9k2abc`");
    expect(lines[title + 2]).toBe(
      "Created 2026-12-01 17:43 · Utilisation Shift",
    );
    expect(md).toContain("Merged into this: Trip reduction (`cm4merged1`, 3)");
  });
});
