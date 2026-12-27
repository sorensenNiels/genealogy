import { describe, expect, it } from "vitest";

import { createI18nInstance } from "../i18n/create-i18n-instance";
import { authErrorMessage } from "./auth-errors";

const t = createI18nInstance("da").t;

describe("authErrorMessage", () => {
  it("translates better-auth's codes and our own auth hooks' codes", () => {
    expect(
      authErrorMessage(t, {
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid email or password",
      }),
    ).toBe("E-mailadressen og adgangskoden passer ikke til nogen konto.");
    expect(authErrorMessage(t, { code: "INVITATION_EMAIL_MISMATCH", message: "x" })).toBe(
      "Invitationslinket passer ikke til denne e-mailadresse.",
    );
  });

  it("recognises the rate limiter by status, since it sends no code", () => {
    expect(authErrorMessage(t, { status: 429, message: "Too many requests." })).toBe(
      "For mange forsøg. Vent et øjeblik, og prøv igen.",
    );
  });

  it("falls back to better-auth's own message for anything else", () => {
    expect(authErrorMessage(t, { code: "SOMETHING_NEW", message: "Something new" })).toBe(
      "Something new",
    );
  });
});
