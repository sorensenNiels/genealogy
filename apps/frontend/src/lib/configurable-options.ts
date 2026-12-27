import { optionLabel, type Language } from "@genealogy/core";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { toSupportedLanguage } from "../i18n/create-i18n-instance";
import { listOptionsQuery } from "./queries";

/**
 * Each option with `label` swapped for the one in `language` (see
 * `optionLabel`), so `labelFor`/`optionsFor`/`selectOptionsFor` and any
 * `option.label` downstream show the UI's language without each knowing it.
 */
export function localizeOptions<T extends { label: string; labelDa: string | null }>(
  options: T[],
  language: Language,
): T[] {
  return options.map((option) => ({ ...option, label: optionLabel(option, language) }));
}

/**
 * The configurable options, labelled in the current UI language — what every
 * page that shows or picks an option uses. Shares `listOptionsQuery`'s cache
 * entry (`select` only reshapes it), so a route loader's prefetch still
 * counts. Settings edits the raw rows, both labels, and doesn't use this.
 */
export function useConfigurableOptions() {
  const { i18n } = useTranslation();
  const language = toSupportedLanguage(i18n.language);
  // Stable per language, so React Query only re-runs it when that changes.
  const select = useCallback(
    <T extends { label: string; labelDa: string | null }>(options: T[]) =>
      localizeOptions(options, language),
    [language],
  );
  return useQuery({ ...listOptionsQuery(), select });
}
