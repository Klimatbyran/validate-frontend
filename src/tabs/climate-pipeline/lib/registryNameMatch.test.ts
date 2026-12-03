import { describe, expect, it } from "vitest";
import { matchRegistryName } from "./registryNameMatch";

const registry = [
  "Falköping",
  "Borås",
  "Göteborg",
  "Älvdalen",
  "Upplands Väsby",
];

describe("matchRegistryName", () => {
  it("exact registry name", () => {
    expect(matchRegistryName("Älvdalen", registry)).toEqual({
      kind: "exact",
      name: "Älvdalen",
    });
    expect(matchRegistryName("  Borås ", registry)).toEqual({
      kind: "exact",
      name: "Borås",
    });
  });

  it("other spelling of a registry municipality", () => {
    expect(matchRegistryName("Falköpings kommun", registry)).toEqual({
      kind: "spelling",
      name: "Falköping",
    });
    expect(matchRegistryName("Göteborgs Stad", registry)).toEqual({
      kind: "spelling",
      name: "Göteborg",
    });
    expect(matchRegistryName("älvdalen", registry)).toEqual({
      kind: "spelling",
      name: "Älvdalen",
    });
    expect(matchRegistryName("Upplands  Väsby kommun", registry)).toEqual({
      kind: "spelling",
      name: "Upplands Väsby",
    });
    expect(matchRegistryName("Borås kommun", registry)).toEqual({
      kind: "spelling",
      name: "Borås",
    });
  });

  it("not in the registry", () => {
    expect(matchRegistryName("Västra Götalandsregionen", registry)).toEqual({
      kind: "none",
    });
    expect(matchRegistryName("   ", registry)).toEqual({ kind: "empty" });
  });
});
