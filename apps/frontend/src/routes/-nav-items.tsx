import {
  ImagesIcon,
  LayoutDashboardIcon,
  NetworkIcon,
  NotebookTextIcon,
  SearchIcon,
  SettingsIcon,
  UserIcon,
  UsersIcon,
  UsersRoundIcon,
  WrenchIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { useSession } from "../lib/auth-client";
import { useImmichAvailable } from "../lib/immich-status";
import { usePermissions } from "../lib/permissions";

export type NavTarget =
  | "/"
  | "/people"
  | "/tree"
  | "/photos"
  | "/notes"
  | "/search"
  | "/profile"
  | "/members"
  | "/tools"
  | "/settings";

export interface NavItem {
  to: NavTarget;
  label: string;
  icon: ReactNode;
  /** Active only on this exact path (Overview, which every path starts with). */
  exact?: boolean;
}

export interface NavSections {
  /** The header's own links: the sections of the tree. */
  main: NavItem[];
  /** The member's own pages — in the user menu, the palette and the mobile menu. */
  account: NavItem[];
  /** Admin-only pages — the Admin menu. Empty for anyone else. */
  admin: NavItem[];
}

/**
 * Every page the navigation offers, gated the way the pages themselves are:
 * Photos only while Immich is up (every photo feature is off without it —
 * see `useImmichAvailable`), the member's own pages only when signed in,
 * Members/Tools/Settings only for an admin. One list, so the header, the
 * mobile menu and the ⌘K palette can't disagree about what exists.
 */
export function useNavSections(): NavSections {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { isAdmin } = usePermissions();
  const photos = useImmichAvailable({ enabled: !!session });
  const signedIn = !!session;

  const main: NavItem[] = [
    { to: "/", label: t("nav.overview"), icon: <LayoutDashboardIcon />, exact: true },
    { to: "/people", label: t("nav.people"), icon: <UsersRoundIcon /> },
    { to: "/tree", label: t("nav.tree"), icon: <NetworkIcon /> },
  ];
  if (signedIn && photos)
    main.push({ to: "/photos", label: t("nav.photos"), icon: <ImagesIcon /> });
  if (signedIn) main.push({ to: "/notes", label: t("nav.notes"), icon: <NotebookTextIcon /> });

  const account: NavItem[] = signedIn
    ? [
        { to: "/search", label: t("nav.fullTextSearch"), icon: <SearchIcon /> },
        { to: "/profile", label: t("userMenu.profileSettings"), icon: <UserIcon /> },
      ]
    : [];

  const admin: NavItem[] =
    signedIn && isAdmin
      ? [
          { to: "/members", label: t("userMenu.members"), icon: <UsersIcon /> },
          { to: "/tools", label: t("nav.tools"), icon: <WrenchIcon /> },
          { to: "/settings", label: t("nav.settings"), icon: <SettingsIcon /> },
        ]
      : [];

  return { main, account, admin };
}

/** All of them, for the palette. */
export function useNavItems(): NavItem[] {
  const { main, account, admin } = useNavSections();
  return [...main, ...account, ...admin];
}
