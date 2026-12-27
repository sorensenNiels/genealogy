import { describe, expect, it } from "vitest";

import { localeTag, toLanguage } from "./profile.js";

describe("toLanguage", () => {
  it("keeps a supported language and falls back to English for anything else", () => {
    expect(toLanguage("da")).toBe("da");
    expect(toLanguage("en")).toBe("en");
    expect(toLanguage("de")).toBe("en");
    expect(toLanguage(null)).toBe("en");
    expect(toLanguage(undefined)).toBe("en");
  });
});

describe("localeTag", () => {
  it("formats English as British, never the US default bare 'en' gives", () => {
    expect(localeTag("en")).toBe("en-GB");
    expect(localeTag("da")).toBe("da-DK");
    const date = new Date(Date.UTC(2026, 11, 27, 15, 4));
    const format = (language: string) =>
      new Intl.DateTimeFormat(localeTag(language), {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(date);
    expect(format("en")).toBe("27 Dec 2026, 15:04");
  });
});
