import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import type { SupportedLanguage } from "../i18n/create-i18n-instance";
import { updateProfile } from "../server/functions/profile.functions";
import { authClient } from "./auth-client";

/**
 * Each language is named in itself ("Dansk", not "Danish"), so someone who
 * can't read the current UI language can still find their own — which is
 * why these aren't translation keys.
 */
export const LANGUAGE_NAMES: Record<SupportedLanguage, string> = { en: "English", da: "Dansk" };

/**
 * The UI language and a way to change it — shared by the header's language
 * menu and the command palette. Instant-apply, like `ThemeToggle`:
 * `changeLanguage` re-renders every `useTranslation()` consumer at once, and
 * `updateProfile` persists the choice to the account (and refreshes the
 * `lang` cookie the backend-error-translation link reads) in the background.
 * `i18n.language` is the single source of truth — the root `beforeLoad`
 * already seeded it from the account.
 */
export function useLanguageSwitch(): {
  current: SupportedLanguage;
  switchTo: (language: SupportedLanguage) => void;
} {
  const { i18n } = useTranslation();
  const updateProfileMutation = useMutation({ mutationFn: updateProfile });
  const current: SupportedLanguage = i18n.language === "da" ? "da" : "en";
  return {
    current,
    switchTo: (language) => {
      if (language === current) return;
      void i18n.changeLanguage(language);
      updateProfileMutation.mutate({ data: { language } });
    },
  };
}

/** Signs out and goes to the sign-in page. */
export function useSignOut(): () => Promise<void> {
  const navigate = useNavigate();
  return async () => {
    await authClient.signOut();
    // beforeLoad only re-checks the session on navigation, so without this
    // the page would just sit there failing every query with 401.
    await navigate({ to: "/login" });
  };
}
