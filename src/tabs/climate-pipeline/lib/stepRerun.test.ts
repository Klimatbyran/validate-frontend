import { describe, expect, it } from "vitest";
import {
  MARKER_ONLY_STEP,
  stepRerunUrl,
  supportsMarkerOnlyRerun,
} from "./stepRerun";

const API = "https://api.example";

describe("stepRerunUrl", () => {
  it("cascades by default", () => {
    expect(stepRerunUrl(API, "plan1", "extractCommitments", "cascade")).toBe(
      "https://api.example/plans/plan1/rerun/extractCommitments",
    );
  });

  it("reruns a single step without cascading", () => {
    expect(stepRerunUrl(API, "plan1", "extractCommitments", "single")).toBe(
      "https://api.example/plans/plan1/rerun/extractCommitments?noCascade=true",
    );
  });

  it("asks for a marker-only run, always without cascading", () => {
    expect(stepRerunUrl(API, "plan1", MARKER_ONLY_STEP, "markerOnly")).toBe(
      "https://api.example/plans/plan1/rerun/classifyCommitmentHistoric?noCascade=true&markerOnly=true",
    );
  });

  it("refuses a marker-only run on any other step", () => {
    expect(() =>
      stepRerunUrl(API, "plan1", "groupCommitmentsSimilar", "markerOnly"),
    ).toThrow();
  });
});

describe("supportsMarkerOnlyRerun", () => {
  it("is only offered on the historic / climate-target step", () => {
    expect(supportsMarkerOnlyRerun("classifyCommitmentHistoric")).toBe(true);
    expect(supportsMarkerOnlyRerun("extractCommitments")).toBe(false);
  });
});
