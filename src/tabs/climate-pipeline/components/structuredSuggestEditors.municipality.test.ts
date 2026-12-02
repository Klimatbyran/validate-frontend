import { describe, expect, it } from "vitest";
import {
  isMunicipalitySuggestion,
  municipalityNameFromSuggestion,
  municipalitySuggestEditor,
} from "./structuredSuggestEditors";

describe("municipality suggestion helpers", () => {
  it("recognizes structured municipality suggestions", () => {
    expect(isMunicipalitySuggestion({ municipalityName: "Umeå" })).toBe(true);
    expect(isMunicipalitySuggestion({ municipalityName: 12 })).toBe(false);
    expect(isMunicipalitySuggestion(null)).toBe(false);
  });

  it("reads municipality names from structured and string values", () => {
    expect(
      municipalityNameFromSuggestion({ municipalityName: "  Kiruna  " }),
    ).toBe("Kiruna");
    expect(municipalityNameFromSuggestion("Luleå")).toBe("Luleå");
    expect(municipalityNameFromSuggestion({ municipalityName: "   " })).toBe(
      null,
    );
    expect(municipalityNameFromSuggestion({})).toBe(null);
  });

  it("seeds the suggest editor from the current name", () => {
    const editor = municipalitySuggestEditor("Gävle");
    const draft = editor.getInitialDraft(undefined, undefined);
    expect(draft).toEqual({ municipalityName: "Gävle" });
  });
});
