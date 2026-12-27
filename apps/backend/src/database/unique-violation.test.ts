import { describe, expect, it } from "vitest";

import { isUniqueViolation } from "./unique-violation.js";

describe("isUniqueViolation", () => {
  it("finds the code on the error itself or on Drizzle's cause", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation(new Error("query failed", { cause: { code: "23505" } }))).toBe(true);
    expect(isUniqueViolation(new Error("query failed", { cause: { code: "23503" } }))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});
