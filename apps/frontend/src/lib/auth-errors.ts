import type { TFunction } from "i18next";

/**
 * A better-auth error as the client returns it, mapped to our own text.
 * better-auth's messages are English-only, and its responses don't pass
 * through the tRPC error-translation link (`/api/auth/*` is a raw proxy), so
 * every sign-in, sign-up, password and two-factor error shown on a page goes
 * through here instead of printing `error.message`. Codes are better-auth's
 * own, plus the ones apps/backend's auth hooks throw (`auth.module.ts`).
 * Anything unrecognised falls back to better-auth's message.
 */
export function authErrorMessage(
  t: TFunction,
  error: { code?: string | undefined; message?: string | undefined; status?: number | undefined },
): string {
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return t("authError.invalidCredentials");
    case "INVALID_EMAIL":
      return t("authError.invalidEmail");
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return t("authError.accountExists");
    case "PASSWORD_TOO_SHORT":
      return t("authError.passwordTooShort");
    case "PASSWORD_TOO_LONG":
      return t("authError.passwordTooLong");
    case "CREDENTIAL_ACCOUNT_NOT_FOUND":
      return t("authError.noPassword");
    case "NOT_INVITED":
      return t("login.notInvited");
    case "INVITATION_EMAIL_MISMATCH":
      return t("authError.invitationMismatch");
    case "INVALID_CODE":
    case "INVALID_BACKUP_CODE":
      return t("twoFactor.invalidCode");
    case "OTP_HAS_EXPIRED":
      return t("twoFactor.codeExpired");
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
      return t("twoFactor.tooManyAttempts");
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return t("twoFactor.locked");
    case "INVALID_TWO_FACTOR_COOKIE":
      return t("twoFactor.challengeExpired");
    case "INVALID_PASSWORD":
      return t("twoFactor.wrongPassword");
    case "ADMIN_TWO_FACTOR_REQUIRED":
      return t("security.requiredForAdmins");
  }
  // better-auth's rate limiter answers with a bare message and no code.
  if (error.status === 429) return t("authError.tooManyRequests");
  return error.message ?? t("login.somethingWentWrong");
}
