import {
  lastTreeViewSchema,
  overviewPreferencesSchema,
  peopleListPreferencesChangeSchema,
  personIdSchema,
  toLanguage,
  updateProfileSchema,
} from "@genealogy/core";
import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";

import { trpcProxy } from "../trpc-proxy-client";

/** The cookie name `trpc-error-translation-link.ts` reads per-call — a fast, request-local mirror of the account's own `language` field, and the only record of the choice while signed out. */
export const LANGUAGE_COOKIE = "lang";

export const getMyProfile = createServerFn({ method: "GET" }).handler(() =>
  trpcProxy.profile.myProfile.query(),
);

export const getTwoFactorStatus = createServerFn({ method: "GET" }).handler(() =>
  trpcProxy.profile.twoFactorStatus.query(),
);

/**
 * Used from `__root.tsx`'s `beforeLoad`, once a session is confirmed present,
 * to pick the language SSR renders the very first HTML byte in — see
 * "Internationalization" in docs/FEATURES.md for why this can't wait for a
 * client-side correction pass the way dark mode's placeholder-then-fix
 * `use-theme.ts` hook does. Also refreshes the `lang` cookie so the
 * error-translation link (a separate module, no route context of its own)
 * has a fast, request-local read of the same value without hitting the
 * database on every single error.
 */
export const getMyLanguage = createServerFn({ method: "GET" }).handler(async () => {
  const profile = await trpcProxy.profile.myProfile.query();
  // An account that never chose keeps what was picked on the login page.
  const language = toLanguage(profile.language ?? getCookie(LANGUAGE_COOKIE));
  setCookie(LANGUAGE_COOKIE, language, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return language;
});

/** The language of the login and invitation pages, where there's no account to ask. */
export const getSignedOutLanguage = createServerFn({ method: "GET" }).handler(() =>
  toLanguage(getCookie(LANGUAGE_COOKIE)),
);

export const setSignedOutLanguage = createServerFn({ method: "POST" })
  .validator(updateProfileSchema.pick({ language: true }).required())
  .handler(({ data }) => {
    setCookie(LANGUAGE_COOKIE, toLanguage(data.language), {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  });

export const getLastTreeView = createServerFn({ method: "GET" }).handler(() =>
  trpcProxy.profile.lastTreeView.query(),
);

export const saveLastTreeView = createServerFn({ method: "POST" })
  .validator(lastTreeViewSchema)
  .handler(({ data }) => trpcProxy.profile.saveLastTreeView.mutate(data));

export const getPeopleListPreferences = createServerFn({ method: "GET" }).handler(() =>
  trpcProxy.profile.peopleListPreferences.query(),
);

export const savePeopleListPreferences = createServerFn({ method: "POST" })
  .validator(peopleListPreferencesChangeSchema)
  .handler(({ data }) => trpcProxy.profile.savePeopleListPreferences.mutate(data));

export const recordPersonView = createServerFn({ method: "POST" })
  .validator(z.object({ personId: personIdSchema }))
  .handler(({ data }) => trpcProxy.profile.recordPersonView.mutate(data));

export const updateProfile = createServerFn({ method: "POST" })
  .validator(updateProfileSchema)
  .handler(async ({ data }) => {
    const result = await trpcProxy.profile.updateProfile.mutate(data);
    if (data.language) {
      setCookie(LANGUAGE_COOKIE, data.language, { path: "/", maxAge: 60 * 60 * 24 * 365 });
    }
    return result;
  });

export const getOverviewPreferences = createServerFn({ method: "GET" }).handler(() =>
  trpcProxy.profile.overviewPreferences.query(),
);

export const saveOverviewPreferences = createServerFn({ method: "POST" })
  .validator(overviewPreferencesSchema)
  .handler(({ data }) => trpcProxy.profile.saveOverviewPreferences.mutate(data));
