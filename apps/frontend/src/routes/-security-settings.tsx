import { Button } from "@genealogy/ui/components/button";
import { Input } from "@genealogy/ui/components/input";
import { LoadingPlaceholder } from "@genealogy/ui/components/skeleton";
import { useCopyToClipboard } from "@genealogy/ui/hooks/use-copy-to-clipboard";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { QRCode } from "react-qr-code";

import { authClient } from "../lib/auth-client";
import { authErrorMessage } from "../lib/auth-errors";
import { getTwoFactorStatus } from "../server/functions/profile.functions";

const TWO_FACTOR_STATUS_KEY = ["profile", "twoFactorStatus"];

/**
 * What the section is in the middle of. Each flow is a short, one-way
 * sequence of steps, so it's plain state rather than a form: nothing here
 * has a saved value to be dirty against (same reasoning as ChangePassword).
 */
type Flow =
  | { kind: "idle" }
  | { kind: "email"; codeSent: boolean }
  | { kind: "app-password" }
  | { kind: "app-scan"; totpURI: string; backupCodes: string[] }
  | { kind: "backup-password" }
  | { kind: "backup-codes"; backupCodes: string[] }
  | { kind: "disable-password" };

/** A better-auth client call's outcome, reduced to what this section needs. */
type AuthResult<T> = {
  data: T | null;
  error: { code?: string | undefined; message?: string | undefined } | null;
};

/**
 * Profile → Security: turning two-factor sign-in on and off. Everything
 * here calls better-auth's /two-factor/* endpoints directly through
 * `authClient` (proxied by routes/api/auth/$.ts), like ChangePassword does;
 * only the status read goes through tRPC, because better-auth has no
 * endpoint that says whether an app is set up.
 *
 * Email codes are turned on by proving one arrives (send, then type it
 * back), so a typo'd or dead mailbox can't lock the member out. That step
 * needs no password: it only adds a factor delivered to the account's own
 * address. Adding an app, new backup codes and turning 2FA off all ask for
 * the password.
 *
 * An admin's emailed codes are required: the backend switches them on at
 * sign-in, so they're shown as on even before that first sign-in, and there's
 * no way to turn them off here.
 */
export function SecuritySettings({ email }: { email: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: TWO_FACTOR_STATUS_KEY, queryFn: () => getTwoFactorStatus() });
  const [flow, setFlow] = useState<Flow>({ kind: "idle" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (status.isError) {
    return <p className="text-sm text-destructive">{t("profile.requestFailed")}</p>;
  }
  if (!status.data) return <LoadingPlaceholder label={t("common.loading")} />;
  const { required, authenticatorApp, hasPassword } = status.data;
  const enabled = status.data.enabled || required;

  const start = (next: Flow) => {
    setFlow(next);
    setPassword("");
    setCode("");
    setError(null);
    setNotice(null);
  };

  const finish = async (message: string) => {
    start({ kind: "idle" });
    setNotice(message);
    await queryClient.invalidateQueries({ queryKey: TWO_FACTOR_STATUS_KEY });
  };

  /** Runs one better-auth call; resolves to its data, or null after showing the error. */
  const call = async <T,>(action: () => Promise<AuthResult<T>>): Promise<T | null> => {
    setError(null);
    setPending(true);
    try {
      const result = await action();
      if (result.error) {
        setError(authErrorMessage(t, result.error));
        return null;
      }
      return result.data;
    } catch (caughtError) {
      console.error("Two-factor settings request failed", caughtError);
      setError(t("profile.requestFailed"));
      return null;
    } finally {
      setPending(false);
    }
  };

  const sendEmailCode = async () => {
    if (await call(() => authClient.twoFactor.sendOtp()))
      setFlow({ kind: "email", codeSent: true });
  };

  const confirmEmailCode = async () => {
    if (await call(() => authClient.twoFactor.verifyOtp({ code: code.trim() }))) {
      await finish(t("security.emailEnabled"));
    }
  };

  const startApp = async () => {
    const data = await call(() => authClient.twoFactor.enable({ password, method: "totp" }));
    if (data && "totpURI" in data && data.totpURI) {
      start({ kind: "app-scan", totpURI: data.totpURI, backupCodes: data.backupCodes ?? [] });
    }
  };

  const confirmApp = async () => {
    if (await call(() => authClient.twoFactor.verifyTotp({ code: code.trim() }))) {
      await finish(t("security.appEnabled"));
    }
  };

  const newBackupCodes = async () => {
    const data = await call(() => authClient.twoFactor.generateBackupCodes({ password }));
    if (data) start({ kind: "backup-codes", backupCodes: data.backupCodes });
  };

  const disable = async () => {
    if (await call(() => authClient.twoFactor.disable({ password }))) {
      await finish(t("security.disabled"));
    }
  };

  const withPassword = (kind: "app-password" | "backup-password" | "disable-password") =>
    kind === "app-password"
      ? startApp()
      : kind === "backup-password"
        ? newBackupCodes()
        : disable();

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("security.intro")}</p>
      <StatusLine enabled={enabled} authenticatorApp={authenticatorApp} email={email} />
      {required && hasPassword && (
        <p className="text-sm text-muted-foreground">{t("security.requiredForAdmins")}</p>
      )}

      {!hasPassword ? (
        <p className="text-sm text-muted-foreground">{t("security.googleOnly")}</p>
      ) : (
        <>
          {flow.kind === "idle" && (
            <div className="flex flex-wrap gap-2">
              {!enabled && (
                <Button type="button" onClick={() => start({ kind: "email", codeSent: false })}>
                  {t("security.setUpEmail")}
                </Button>
              )}
              {!authenticatorApp && (
                <Button
                  type="button"
                  variant={enabled ? "default" : "outline"}
                  onClick={() => start({ kind: "app-password" })}
                >
                  {t("security.setUpApp")}
                </Button>
              )}
              {authenticatorApp && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => start({ kind: "backup-password" })}
                >
                  {t("security.newBackupCodes")}
                </Button>
              )}
              {enabled && !required && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => start({ kind: "disable-password" })}
                >
                  {t("security.turnOff")}
                </Button>
              )}
            </div>
          )}

          {flow.kind === "email" &&
            (flow.codeSent ? (
              <Step
                text={t("security.emailCodeSent", { email })}
                onCancel={() => start({ kind: "idle" })}
              >
                <CodeInput
                  value={code}
                  onChange={setCode}
                  onEnter={() => {
                    if (!pending && code.trim() !== "") void confirmEmailCode();
                  }}
                />
                <Button
                  type="button"
                  disabled={pending || code.trim() === ""}
                  onClick={() => void confirmEmailCode()}
                >
                  {t("security.confirm")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => void sendEmailCode()}
                >
                  {t("twoFactor.resendEmailCode")}
                </Button>
              </Step>
            ) : (
              <Step
                text={t("security.emailExplain", { email })}
                onCancel={() => start({ kind: "idle" })}
              >
                <Button type="button" disabled={pending} onClick={() => void sendEmailCode()}>
                  {t("security.sendCode")}
                </Button>
              </Step>
            ))}

          {(flow.kind === "app-password" ||
            flow.kind === "backup-password" ||
            flow.kind === "disable-password") && (
            <Step
              text={
                flow.kind === "app-password"
                  ? t("security.passwordForApp")
                  : flow.kind === "backup-password"
                    ? t("security.passwordForBackupCodes")
                    : t("security.passwordForTurnOff")
              }
              onCancel={() => start({ kind: "idle" })}
            >
              <Input
                type="password"
                autoComplete="current-password"
                placeholder={t("profile.currentPassword")}
                aria-label={t("profile.currentPassword")}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={enterRuns(() => {
                  if (!pending && password !== "") void withPassword(flow.kind);
                })}
              />
              <Button
                type="button"
                variant={flow.kind === "disable-password" ? "destructive" : "default"}
                disabled={pending || password === ""}
                onClick={() => void withPassword(flow.kind)}
              >
                {flow.kind === "disable-password" ? t("security.turnOff") : t("security.continue")}
              </Button>
            </Step>
          )}

          {flow.kind === "app-scan" && (
            <Step text={t("security.scanQr")} onCancel={() => start({ kind: "idle" })}>
              {/* White behind the code whatever the theme: scanners need the contrast. */}
              <div className="w-fit rounded-md bg-white p-3">
                <QRCode value={flow.totpURI} size={160} />
              </div>
              <p className="text-sm text-muted-foreground">
                {t("security.manualKey")}{" "}
                <span className="font-mono break-all text-foreground">
                  {new URL(flow.totpURI).searchParams.get("secret")}
                </span>
              </p>
              <BackupCodes codes={flow.backupCodes} />
              <p className="text-sm text-muted-foreground">{t("security.enterAppCodeToFinish")}</p>
              <CodeInput
                value={code}
                onChange={setCode}
                onEnter={() => {
                  if (!pending && code.trim() !== "") void confirmApp();
                }}
              />
              <Button
                type="button"
                disabled={pending || code.trim() === ""}
                onClick={() => void confirmApp()}
              >
                {t("security.confirm")}
              </Button>
            </Step>
          )}

          {flow.kind === "backup-codes" && (
            <div className="space-y-3">
              <BackupCodes codes={flow.backupCodes} />
              <Button type="button" onClick={() => start({ kind: "idle" })}>
                {t("security.done")}
              </Button>
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
          {notice && <p className="text-sm text-muted-foreground">{notice}</p>}
        </>
      )}
    </div>
  );
}

function StatusLine({
  enabled,
  authenticatorApp,
  email,
}: {
  enabled: boolean;
  authenticatorApp: boolean;
  email: string;
}) {
  const { t } = useTranslation();
  if (!enabled) {
    return <p className="text-sm font-medium">{t("security.statusOff")}</p>;
  }
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{t("security.statusOn")}</p>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        <li>{t("security.methodEmail", { email })}</li>
        {authenticatorApp && <li>{t("security.methodApp")}</li>}
      </ul>
    </div>
  );
}

/** One step of a flow: what to do, its controls, and a way back out. */
function Step({
  text,
  onCancel,
  children,
}: {
  text: string;
  onCancel: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <p className="text-sm">{text}</p>
      <div className="flex max-w-sm flex-col gap-2">{children}</div>
      <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
        {t("common.cancel")}
      </Button>
    </div>
  );
}

/**
 * Enter runs `onEnter` rather than submitting: profile.tsx renders every
 * section inside its one profile `<form>`, and a lone text field would
 * otherwise submit that (saving the name and phone number) instead.
 */
function enterRuns(onEnter: () => void) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    onEnter();
  };
}

function CodeInput({
  value,
  onChange,
  onEnter,
}: {
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Input
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder={t("twoFactor.code")}
      aria-label={t("twoFactor.code")}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={enterRuns(onEnter)}
    />
  );
}

/**
 * Shown once, right after they're made: only encrypted copies are stored,
 * and there's no way to read them back — just to make new ones.
 */
function BackupCodes({ codes }: { codes: string[] }) {
  const { t } = useTranslation();
  const { copy, copied } = useCopyToClipboard();
  if (codes.length === 0) return null;
  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-sm font-medium">{t("security.backupCodesTitle")}</p>
      <p className="text-sm text-muted-foreground">{t("security.backupCodesExplain")}</p>
      <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
        {codes.map((backupCode) => (
          <li key={backupCode}>{backupCode}</li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" onClick={() => copy(codes.join("\n"))}>
        {copied ? t("security.copied") : t("security.copyCodes")}
      </Button>
    </div>
  );
}
