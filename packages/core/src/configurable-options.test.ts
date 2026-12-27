import { describe, expect, it } from "vitest";

import { addConfigurableOptionSchema, optionLabel } from "./configurable-options.js";

describe("optionLabel", () => {
  it("uses the Danish label in Danish", () => {
    expect(optionLabel({ label: "Godparent", labelDa: "Fadder" }, "da")).toBe("Fadder");
  });

  it("uses the English label in English", () => {
    expect(optionLabel({ label: "Godparent", labelDa: "Fadder" }, "en")).toBe("Godparent");
  });

  it("falls back to the English label when there's no Danish one", () => {
    expect(optionLabel({ label: "Graduation", labelDa: null }, "da")).toBe("Graduation");
  });
});

describe("addConfigurableOptionSchema", () => {
  it("stores a blank Danish label as null, so it falls back", () => {
    const parsed = addConfigurableOptionSchema.parse({
      topic: "event_type",
      key: "graduation",
      label: "Graduation",
      labelDa: "  ",
    });
    expect(parsed.labelDa).toBeNull();
  });
});
