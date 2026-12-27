import { Button } from "@genealogy/ui/components/button";
import { Checkbox } from "@genealogy/ui/components/checkbox";
import { Input } from "@genealogy/ui/components/input";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { authClient } from "../lib/auth-client";
import { authErrorMessage } from "../lib/auth-errors";

type ChallengeMethod = "totp" | "otp" | "backup";

/**
 * The second step of an email/password sign-in for a member with two-factor
 * on: better-auth has answered the password with `twoFactorRedirect` and a
 * short-lived challenge cookie instead of a session, and this collects the
 * code that turns the challenge into one. `methods` is what the server
 * offered — "otp" (emailed code) always, "totp" only once an authenticator
 * app is confirmed, which also brings backup codes.
 *
 * `emailSent`: login.tsx sends the first emailed code itself when the app
 * isn't an option, so the member isn't asked to click "send" for the only
 * method there is. If that send failed, `sendError` says why, and the
 * "Send code" link is there to try again.
 */
export function TwoFactorChallenge({
  methods,
  emailSent,
  sendError,
  onVerified,
  onCancel,
}: {
  methods: string[];
  emailSent: boolean;
  sendError: string | null;
  onVerified: () => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const hasApp = methods.includes("totp");
  const [method, setMethod] = useState<ChallengeMethod>(hasApp ? "totp" : "otp");
  const [codeSent, setCodeSent] = useState(emailSent);
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const [error, setError] = useState<string | null>(sendError);
  const [pending, setPending] = useState(false);

  const run = async (action: () => Promise<{ error: unknown } | undefined>) => {
    setError(null);
    setPending(true);
    try {
      const result = await action();
      if (result?.error) {
        setError(
          authErrorMessage(t, result.error as { code?: string; message?: string; status?: number }),
        );
        return false;
      }
      return true;
    } catch (caughtError) {
      console.error("Two-factor request failed", caughtError);
      setError(t("login.requestFailed"));
      return false;
    } finally {
      setPending(false);
    }
  };

  const sendEmailCode = async () => {
    if (await run(() => authClient.twoFactor.sendOtp())) setCodeSent(true);
  };

  const switchTo = (next: ChallengeMethod) => {
    setMethod(next);
    setCode("");
    setError(null);
    if (next === "otp" && !codeSent) void sendEmailCode();
  };

  const verify = async () => {
    const body = { code: code.trim(), trustDevice };
    const ok = await run(() =>
      method === "totp"
        ? authClient.twoFactor.verifyTotp(body)
        : method === "otp"
          ? authClient.twoFactor.verifyOtp(body)
          : authClient.twoFactor.verifyBackupCode(body),
    );
    if (ok) await onVerified();
  };

  const prompt =
    method === "totp"
      ? t("twoFactor.enterAppCode")
      : method === "otp"
        ? codeSent
          ? t("twoFactor.enterEmailCode")
          : t("twoFactor.emailCodeNotSent")
        : t("twoFactor.enterBackupCode");

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void verify();
      }}
    >
      <p className="text-sm text-muted-foreground">{prompt}</p>
      <Input
        // Backup codes are letters and digits; the other two are digits only.
        inputMode={method === "backup" ? "text" : "numeric"}
        autoComplete="one-time-code"
        placeholder={method === "backup" ? t("twoFactor.backupCode") : t("twoFactor.code")}
        aria-label={method === "backup" ? t("twoFactor.backupCode") : t("twoFactor.code")}
        value={code}
        onChange={(event) => setCode(event.target.value)}
      />
      <Checkbox checked={trustDevice} onCheckedChange={setTrustDevice}>
        {t("twoFactor.trustDevice")}
      </Checkbox>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button type="submit" className="w-full" disabled={pending || code.trim() === ""}>
        {t("twoFactor.verify")}
      </Button>

      <div className="flex flex-col items-start gap-1 text-sm">
        {method === "otp" && (
          <LinkButton disabled={pending} onClick={() => void sendEmailCode()}>
            {codeSent ? t("twoFactor.resendEmailCode") : t("twoFactor.sendEmailCode")}
          </LinkButton>
        )}
        {method !== "otp" && (
          <LinkButton disabled={pending} onClick={() => switchTo("otp")}>
            {t("twoFactor.useEmailInstead")}
          </LinkButton>
        )}
        {hasApp && method !== "totp" && (
          <LinkButton disabled={pending} onClick={() => switchTo("totp")}>
            {t("twoFactor.useAppInstead")}
          </LinkButton>
        )}
        {hasApp && method !== "backup" && (
          <LinkButton disabled={pending} onClick={() => switchTo("backup")}>
            {t("twoFactor.useBackupCode")}
          </LinkButton>
        )}
        <LinkButton onClick={onCancel}>{t("twoFactor.backToSignIn")}</LinkButton>
      </div>
    </form>
  );
}

/** The same quiet text button as login.tsx's sign-in/sign-up toggle. */
function LinkButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="text-muted-foreground hover:text-foreground disabled:opacity-50"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
