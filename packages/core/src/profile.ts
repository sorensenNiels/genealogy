import { z } from "zod";

import { personIdSchema } from "./person.js";

/** The app's supported UI languages — see "Internationalization" in docs/FEATURES.md. */
export const languageSchema = z.enum(["en", "da"]);
export type Language = z.infer<typeof languageSchema>;

/** Narrows any stored or requested language (a cookie, a nullable column, `i18n.language`) to a supported one, falling back to English. */
export function toLanguage(language: string | null | undefined): Language {
  return language === "da" ? "da" : "en";
}

/**
 * The BCP 47 locale to format in for each app language. Always pass this to
 * `Intl`/`toLocale*String`, never the bare language: plain "en" means US
 * English there ("Dec 27, 2026", "3:04 PM"), and the app's English is
 * British — day-before-month, 24-hour clock, Monday-first weeks.
 */
const LOCALE_TAGS: Record<Language, string> = { en: "en-GB", da: "da-DK" };

export function localeTag(language: string | null | undefined): string {
  return LOCALE_TAGS[toLanguage(language)];
}

/**
 * What a logged-in account can edit about itself beyond its better-auth
 * identity (name/email/password — all handled by better-auth's own client,
 * see `authClient.updateUser`/`authClient.changePassword`, not this schema).
 * All fields optional so a caller can patch just one, same convention as
 * `updatePersonSchema` — `personId: null` clears the "this is you" link
 * without touching the other fields, and so on.
 */
export const updateProfileSchema = z.object({
  phoneNumber: z.string().trim().nullable().optional(),
  personId: personIdSchema.nullable().optional(),
  language: languageSchema.nullable().optional(),
});
export type UpdateProfile = z.infer<typeof updateProfileSchema>;

/**
 * What the Profile page's Security section needs about a member's two-factor
 * sign-in. `authenticatorApp` is false while an app setup is still
 * unconfirmed. `hasPassword` is false for a member who only ever signed in
 * with Google: 2FA guards the password sign-in, so there's nothing to set up.
 * `required`: the member is an admin, so emailed codes are switched on at
 * their next password sign-in if they aren't already, and can't be turned
 * off (see the `hooks` in apps/backend/src/auth/auth.module.ts).
 */
export interface TwoFactorStatus {
  enabled: boolean;
  required: boolean;
  authenticatorApp: boolean;
  hasPassword: boolean;
}
