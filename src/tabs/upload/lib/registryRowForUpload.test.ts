import { describe, expect, it } from "vitest";
import { documentBaseName, registryRowForUpload } from "./registryRowForUpload";

const plan = { kind: "plan" as const, year: "", title: "" };
const companion = { kind: "companion" as const, year: "", title: "" };

describe("documentBaseName", () => {
  it("drops the extension of a file name", () => {
    expect(documentBaseName("Handlingsplan för energi och klimat.pdf")).toBe(
      "Handlingsplan för energi och klimat",
    );
  });
  it("uses a url's decoded last path segment", () => {
    expect(
      documentBaseName(
        "https://example.se/docs/Energi-%20och%20klimatplan.pdf?x=1",
      ),
    ).toBe("Energi- och klimatplan");
  });
});

describe("registryRowForUpload", () => {
  it("keeps a plan an untitled row, with the year when one is given", () => {
    expect(
      registryRowForUpload(
        "Karlstad",
        "https://s/a.pdf",
        "a.pdf",
        { ...plan, year: "2026" },
        1,
      ),
    ).toEqual({
      municipality: "Karlstad",
      url: "https://s/a.pdf",
      adoptedYear: 2026,
    });
    expect(
      registryRowForUpload("Karlstad", "https://s/a.pdf", "a.pdf", plan, 1),
    ).toEqual({
      municipality: "Karlstad",
      url: "https://s/a.pdf",
    });
  });

  it("ignores a year that isn't four digits", () => {
    expect(
      registryRowForUpload("Karlstad", "u", "a.pdf", { ...plan, year: "26" }, 1)
        .adoptedYear,
    ).toBeUndefined();
  });

  it("titles a companion with the typed title, else the file name", () => {
    const hp = "Handlingsplan för energi och klimat.pdf";
    expect(
      registryRowForUpload("Karlstad", "u", hp, companion, 1),
    ).toMatchObject({
      source: "companion",
      documentTitle: "Handlingsplan för energi och klimat",
    });
    expect(
      registryRowForUpload(
        "Karlstad",
        "u",
        hp,
        { ...companion, title: " Handlingsplan " },
        1,
      ).documentTitle,
    ).toBe("Handlingsplan");
  });

  it("keeps titles unique when one title covers several files", () => {
    expect(
      registryRowForUpload(
        "Karlstad",
        "u",
        "bilaga1.pdf",
        { ...companion, title: "Bilaga" },
        2,
      ).documentTitle,
    ).toBe("Bilaga – bilaga1");
  });
});
