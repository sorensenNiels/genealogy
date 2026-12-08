import { formatLifespan } from "@genealogy/core";
import {
  CommandPalette,
  filterCommandItems,
  type CommandPaletteGroup,
  type CommandPaletteItem,
} from "@genealogy/ui/components/command-palette";
import { useTheme } from "@genealogy/ui/hooks/use-theme";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  FileSearchIcon,
  LanguagesIcon,
  LogOutIcon,
  MoonIcon,
  SunIcon,
  UserRoundIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { LANGUAGE_NAMES, useLanguageSwitch, useSignOut } from "../lib/account-actions";
import { usePersonName } from "../lib/person-name";
import { listPersons } from "../server/functions/person.functions";
import { useNavItems } from "./-nav-items";

/** Fewer letters than this match half the tree, so people aren't searched yet. */
const MIN_PERSON_QUERY = 2;
const PERSON_RESULTS = 6;

/**
 * The ⌘K palette's contents: people (a live name search — the same
 * `person.list` procedure as the person picker, so a Viewer sees exactly
 * what the People page would show them), the pages a member can reach, and
 * a few actions. Mounted only for a signed-in member (see AppHeader).
 */
export function AppCommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatName } = usePersonName();
  const { theme, setPreference } = useTheme();
  const language = useLanguageSwitch();
  const signOut = useSignOut();
  const navItems = useNavItems();
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const searchInput = { limit: PERSON_RESULTS, offset: 0, search: trimmed };
  const people = useQuery({
    queryKey: ["person", "list", searchInput],
    queryFn: () => listPersons({ data: searchInput }),
    enabled: open && trimmed.length >= MIN_PERSON_QUERY,
    placeholderData: keepPreviousData,
  });

  const close = (next: boolean) => {
    onOpenChange(next);
    // Start afresh next time, rather than on yesterday's search.
    if (!next) setQuery("");
  };

  const personItems: CommandPaletteItem[] =
    trimmed.length >= MIN_PERSON_QUERY
      ? (people.data?.items ?? []).map((person) => ({
          id: `person:${person.id}`,
          label: formatName(person),
          description: formatLifespan(person) ?? undefined,
          icon: <UserRoundIcon />,
          onSelect: () =>
            void navigate({ to: "/people/$personId", params: { personId: person.id } }),
        }))
      : [];

  const pageItems: CommandPaletteItem[] = navItems.map((item) => ({
    id: `page:${item.to}`,
    label: item.label,
    icon: item.icon,
    onSelect: () => void navigate({ to: item.to }),
  }));

  const otherLanguage = language.current === "da" ? "en" : "da";
  const actionItems: CommandPaletteItem[] = [
    ...(trimmed === ""
      ? []
      : [
          {
            id: "action:full-text",
            label: t("palette.fullText", { query: trimmed }),
            icon: <FileSearchIcon />,
            // Always offered for a non-empty query, whatever it is.
            keywords: trimmed,
            onSelect: () => void navigate({ to: "/search", search: { q: trimmed } }),
          },
        ]),
    theme === "dark"
      ? {
          id: "action:light",
          label: t("palette.lightMode"),
          keywords: t("palette.themeKeywords"),
          icon: <SunIcon />,
          onSelect: () => setPreference("light"),
        }
      : {
          id: "action:dark",
          label: t("palette.darkMode"),
          keywords: t("palette.themeKeywords"),
          icon: <MoonIcon />,
          onSelect: () => setPreference("dark"),
        },
    {
      id: "action:language",
      label: t("palette.language", { language: LANGUAGE_NAMES[otherLanguage] }),
      keywords: `${LANGUAGE_NAMES.en} ${LANGUAGE_NAMES.da}`,
      icon: <LanguagesIcon />,
      onSelect: () => language.switchTo(otherLanguage),
    },
    {
      id: "action:sign-out",
      label: t("userMenu.signOut"),
      icon: <LogOutIcon />,
      onSelect: () => void signOut(),
    },
  ];

  const groups: CommandPaletteGroup[] = [
    { id: "people", label: t("palette.people"), items: personItems },
    { id: "pages", label: t("palette.pages"), items: filterCommandItems(pageItems, query) },
    { id: "actions", label: t("palette.actions"), items: filterCommandItems(actionItems, query) },
  ];

  return (
    <CommandPalette
      open={open}
      onOpenChange={close}
      query={query}
      onQueryChange={setQuery}
      groups={groups}
      label={t("palette.title")}
      placeholder={t("palette.placeholder")}
      emptyText={t("palette.empty")}
      pendingText={people.isFetching ? t("palette.searching") : undefined}
      hints={{
        select: t("palette.hintSelect"),
        move: t("palette.hintMove"),
        close: t("palette.hintClose"),
      }}
    />
  );
}
