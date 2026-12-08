import { Avatar, AvatarFallback } from "@genealogy/ui/components/avatar";
import { Badge } from "@genealogy/ui/components/badge";
import { Button } from "@genealogy/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@genealogy/ui/components/dropdown-menu";
import { Sheet } from "@genealogy/ui/components/sheet";
import { ThemeToggle } from "@genealogy/ui/components/theme-toggle";
import { useCommandShortcut } from "@genealogy/ui/hooks/use-command-shortcut";
import { cn } from "@genealogy/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  BellIcon,
  CheckIcon,
  ChevronDownIcon,
  LanguagesIcon,
  LogOutIcon,
  MenuIcon,
  SearchIcon,
  ShieldIcon,
  XIcon,
} from "lucide-react";
import { useState, useSyncExternalStore, type Ref } from "react";
import { useTranslation } from "react-i18next";

import type { SupportedLanguage } from "../i18n/create-i18n-instance";
import { LANGUAGE_NAMES, useLanguageSwitch, useSignOut } from "../lib/account-actions";
import { useSession } from "../lib/auth-client";
import { useOptimisticMutation } from "../lib/optimistic";
import {
  deleteAllNotifications,
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../server/functions/notification.functions";
import { AppCommandPalette } from "./-command-palette";
import { useNavSections, type NavItem } from "./-nav-items";

/**
 * The app's header: a floating glass bar — brand, the tree's sections, then
 * search, notifications, the Admin menu, light/dark, language and the user
 * menu. Below `lg` the sections and the admin pages move into a slide-in
 * menu (`MobileNav`), and the search field shrinks to an icon.
 *
 * The <header> itself is a transparent, click-through strip so the bar can
 * float with a gap around it; it's still what `--app-header-height` is
 * measured from (padding included), so scrolling into view clears the gap.
 */
export function AppHeader({ ref }: { ref: Ref<HTMLElement> }) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { main } = useNavSections();
  const scrolled = useScrolled();
  const [paletteOpen, setPaletteOpen] = useState(false);
  useCommandShortcut(() => {
    if (session) setPaletteOpen((open) => !open);
  });

  return (
    <header
      ref={ref}
      className="pointer-events-none sticky top-0 z-40 px-3 pt-3 md:px-6 print:hidden"
    >
      <nav
        aria-label={t("nav.main")}
        // Tightens once the page scrolls: the bar stays in reach but takes
        // less of the screen.
        className={cn(
          "pointer-events-auto flex items-center gap-2 rounded-2xl border glass-edge glass-surface px-2 transition-[padding] duration-200 ease-out motion-reduce:transition-none sm:px-3",
          scrolled ? "py-1" : "py-2",
        )}
      >
        <MobileNav />
        <Link
          to="/"
          className="mr-2 rounded-md px-1 font-heading text-base font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("nav.brand")}
        </Link>
        <span className="hidden items-center gap-0.5 lg:flex">
          {main.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={NAV_LINK_CLASS}
              activeProps={NAV_LINK_ACTIVE_PROPS}
              activeOptions={{ exact: item.exact ?? false }}
            >
              {item.label}
            </Link>
          ))}
        </span>
        <span className="ml-auto flex items-center gap-1">
          {session && <SearchButton onOpen={() => setPaletteOpen(true)} />}
          <NotificationsBell />
          <AdminMenu />
          <span className="hidden sm:contents">
            <ThemeToggle />
            <LanguageMenu />
          </span>
          <UserMenu />
          <SignInLink />
        </span>
      </nav>
      {session && <AppCommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />}
    </header>
  );
}

// A pill highlight rather than just a color/weight change, so the current
// section is easy to spot at a glance rather than needing a second look.
const NAV_LINK_CLASS =
  "rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const NAV_LINK_ACTIVE_PROPS = {
  className: "bg-accent font-medium text-accent-foreground hover:bg-accent",
};

const SCROLLED_THRESHOLD_PX = 8;

function subscribeToScroll(onChange: () => void): () => void {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

/** Whether the page has scrolled past the top — `false` on the server, so SSR renders the unscrolled bar. */
function useScrolled(): boolean {
  return useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > SCROLLED_THRESHOLD_PX,
    () => false,
  );
}

function subscribeToNothing(): () => void {
  return () => {};
}

/**
 * Opens the ⌘K palette. Looks like a search field on wide screens (with
 * its shortcut shown — ⌘ on a Mac, Ctrl elsewhere, known only after
 * mount), a plain icon on narrow ones.
 */
function SearchButton({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const isMac = useSyncExternalStore(
    subscribeToNothing,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => false,
  );
  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
        className="hidden h-8 w-56 items-center gap-2 rounded-full border border-input bg-background/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:flex"
      >
        <SearchIcon className="size-4" aria-hidden="true" />
        <span className="flex-1 truncate text-left">{t("nav.search")}</span>
        <kbd className="rounded border bg-muted px-1.5 font-sans text-[0.625rem]">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label={t("nav.search")}
        onClick={onOpen}
      >
        <SearchIcon className="size-5" aria-hidden="true" />
      </Button>
    </>
  );
}

/** Members, Tools and Settings, for an admin — one menu instead of three icons. */
function AdminMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { admin } = useNavSections();
  if (admin.length === 0) return null;
  return (
    <span className="hidden lg:contents">
      <DropdownMenu
        trigger={
          <Button variant="ghost" size="icon" aria-label={t("nav.admin")}>
            <ShieldIcon className="size-5" aria-hidden="true" />
          </Button>
        }
        header={
          <DropdownMenuLabel className="mb-1 border-b font-normal text-muted-foreground">
            {t("nav.admin")}
          </DropdownMenuLabel>
        }
      >
        {admin.map((item) => (
          <DropdownMenuItem key={item.to} onClick={() => navigate({ to: item.to })}>
            {item.icon}
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenu>
    </span>
  );
}

/**
 * The navigation below `lg`: a menu button that slides in every section,
 * the member's own pages, the admin pages and the light/dark and language
 * switches (which the bar hides on a phone).
 */
function MobileNav() {
  const { t } = useTranslation();
  const { main, account, admin } = useNavSections();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <span className="lg:hidden">
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("nav.brand")}
        closeLabel={t("common.close")}
        trigger={
          <Button variant="ghost" size="icon" aria-label={t("nav.openMenu")}>
            <MenuIcon className="size-5" aria-hidden="true" />
          </Button>
        }
      >
        <nav aria-label={t("nav.main")} className="flex flex-col gap-4">
          <MobileNavList items={main} onNavigate={close} />
          {account.length > 0 && <MobileNavList items={account} onNavigate={close} />}
          {admin.length > 0 && (
            <MobileNavList items={admin} heading={t("nav.admin")} onNavigate={close} />
          )}
          <div className="flex items-center gap-1 border-t pt-3 sm:hidden">
            <ThemeToggle />
            <LanguageMenu />
          </div>
        </nav>
      </Sheet>
    </span>
  );
}

function MobileNavList({
  items,
  heading,
  onNavigate,
}: {
  items: readonly NavItem[];
  heading?: string;
  onNavigate: () => void;
}) {
  return (
    <div className="space-y-1">
      {heading && (
        <p className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {heading}
        </p>
      )}
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              onClick={onNavigate}
              activeOptions={{ exact: item.exact ?? false }}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground [&_svg]:size-4"
              activeProps={{ className: "bg-accent font-medium text-accent-foreground" }}
            >
              {item.icon}
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const NOTIFICATIONS_KEY = ["notifications"];
type NotificationRow = Awaited<ReturnType<typeof listNotifications>>[number];

/**
 * Polled, not pushed — this app has no real-time channel (no WebSocket/SSE;
 * see "Long-running work: BullMQ + a shared Redis" in TECH_STACK.md). A
 * backup takes anywhere from seconds to minutes, so a short poll interval
 * is responsive enough without adding a new transport for one feature.
 */
const NOTIFICATIONS_POLL_INTERVAL_MS = 15_000;

function NotificationsBell() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = useSession();
  const queryClient = useQueryClient();
  const notifications = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => listNotifications(),
    refetchInterval: NOTIFICATIONS_POLL_INTERVAL_MS,
    enabled: !!session,
  });
  // Read state (and the badge count) changes on click, not after the round
  // trip — see `useOptimisticMutation`.
  const markReadMutation = useOptimisticMutation({
    mutationFn: markNotificationRead,
    queryKey: NOTIFICATIONS_KEY,
    update: (items: NotificationRow[], { data }) =>
      items.map((item) => (item.id === data.id ? { ...item, isRead: true } : item)),
  });
  const markAllReadMutation = useOptimisticMutation({
    mutationFn: () => markAllNotificationsRead(),
    queryKey: NOTIFICATIONS_KEY,
    update: (items: NotificationRow[]) => items.map((item) => ({ ...item, isRead: true })),
  });
  const deleteMutation = useMutation({
    mutationFn: deleteNotification,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
  const deleteAllMutation = useMutation({
    mutationFn: deleteAllNotifications,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });

  if (sessionPending || !session) {
    return null;
  }

  const items = notifications.data ?? [];
  const unreadCount = items.filter((item) => !item.isRead).length;

  return (
    <DropdownMenu
      trigger={
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={t("nav.notifications")}
        >
          <BellIcon className="size-5" aria-hidden="true" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px]"
            >
              {unreadCount}
            </Badge>
          )}
        </Button>
      }
      className="w-80"
      header={
        <DropdownMenuLabel className="mb-1 flex items-center justify-between border-b font-normal text-muted-foreground">
          {t("nav.notifications")}
          <span className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                className="text-xs text-primary hover:underline"
                onClick={() => markAllReadMutation.mutate()}
              >
                {t("notifications.markAllRead")}
              </button>
            )}
            {items.length > 0 && (
              <button
                type="button"
                className="text-xs text-primary hover:underline"
                onClick={() => deleteAllMutation.mutate()}
              >
                {t("notifications.deleteAll")}
              </button>
            )}
          </span>
        </DropdownMenuLabel>
      }
    >
      {items.length === 0 ? (
        <DropdownMenuItem disabled>{t("notifications.nothingYet")}</DropdownMenuItem>
      ) : (
        items.map((item) => (
          <DropdownMenuItem
            key={item.id}
            className="items-start gap-0.5"
            onClick={() => {
              if (!item.isRead) {
                markReadMutation.mutate({ data: { id: item.id } });
              }
              // A file download (Content-Disposition: attachment), not a
              // page — a plain navigation is enough to trigger the
              // browser's save dialog, same as tools.tsx's download link.
              if (item.actionUrl) {
                window.location.href = item.actionUrl;
              }
            }}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn("text-sm", !item.isRead && "font-medium")}>{item.title}</span>
              {item.body && <span className="text-xs text-muted-foreground">{item.body}</span>}
            </span>
            <button
              type="button"
              aria-label={t("notifications.delete")}
              className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
              // Stops the click from reaching the menu item underneath, so a
              // delete doesn't also run the item's own onClick
              // (mark-as-read/navigate) first.
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                deleteMutation.mutate({ data: { id: item.id } });
              }}
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </button>
          </DropdownMenuItem>
        ))
      )}
    </DropdownMenu>
  );
}

function SignInLink() {
  const { t } = useTranslation();
  const { data: session, isPending } = useSession();

  if (isPending || session) {
    return null;
  }

  return (
    <Link to="/login" className="px-2 text-sm text-muted-foreground hover:text-foreground">
      {t("nav.signIn")}
    </Link>
  );
}

/** The UI language, saved to the account — hidden when signed out, like `UserMenu`. */
function LanguageMenu() {
  const { t } = useTranslation();
  const { data: session, isPending } = useSession();
  const language = useLanguageSwitch();

  if (isPending || !session) {
    return null;
  }

  return (
    <DropdownMenu
      trigger={
        <Button
          variant="ghost"
          className="gap-1.5 px-2"
          aria-label={t("nav.language", { language: LANGUAGE_NAMES[language.current] })}
        >
          <LanguagesIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="text-sm font-medium uppercase">{language.current}</span>
        </Button>
      }
    >
      {(Object.keys(LANGUAGE_NAMES) as SupportedLanguage[]).map((code) => (
        <DropdownMenuItem key={code} onClick={() => language.switchTo(code)}>
          <CheckIcon
            className={cn("size-4", code !== language.current && "invisible")}
            aria-hidden="true"
          />
          <span lang={code}>{LANGUAGE_NAMES[code]}</span>
        </DropdownMenuItem>
      ))}
    </DropdownMenu>
  );
}

/**
 * The member's name and avatar: their own pages (profile, full-text search)
 * and signing out. Notes and the admin pages have their own places in the
 * bar now. The name hides on a phone, leaving the avatar.
 */
function UserMenu() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const { account } = useNavSections();
  const { t } = useTranslation();

  if (isPending || !session) {
    return null;
  }

  const initial = session.user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <DropdownMenu
      trigger={
        <Button variant="ghost" className="gap-2 px-1.5 sm:px-2" aria-label={session.user.name}>
          <Avatar className="size-6">
            <AvatarFallback className="text-xs">{initial}</AvatarFallback>
          </Avatar>
          <span className="hidden text-sm font-medium sm:inline">{session.user.name}</span>
          <ChevronDownIcon
            className="hidden size-4 text-muted-foreground sm:block"
            aria-hidden="true"
          />
        </Button>
      }
      header={
        <DropdownMenuLabel className="mb-1 border-b font-normal text-muted-foreground">
          {session.user.email}
        </DropdownMenuLabel>
      }
    >
      {account.map((item) => (
        <DropdownMenuItem key={item.to} onClick={() => navigate({ to: item.to })}>
          {item.icon}
          {item.label}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => void signOut()}>
        <LogOutIcon className="size-4" aria-hidden="true" />
        {t("userMenu.signOut")}
      </DropdownMenuItem>
    </DropdownMenu>
  );
}
