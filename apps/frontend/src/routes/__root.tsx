/// <reference types="vite/client" />
import { localeTag, themeToCss, type MemberRole } from "@genealogy/core";
import {
  HistoricalDateInputLabelsProvider,
  type HistoricalDateInputLabels,
} from "@genealogy/ui/components/historical-date-input";
import { ThemeToggle } from "@genealogy/ui/components/theme-toggle";
import { LocaleProvider, type UiLabels } from "@genealogy/ui/lib/locale";
import { cn } from "@genealogy/ui/lib/utils";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import {
  HeadContent,
  Outlet,
  Scripts,
  ClientOnly,
  createRootRouteWithContext,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { I18nextProvider, useTranslation } from "react-i18next";

import { createI18nInstance, type SupportedLanguage } from "../i18n/create-i18n-instance";
import { roleOf } from "../lib/permissions";
import { activeThemeQuery, personSettingsQuery } from "../lib/queries";
import { getMyLanguage, getSignedOutLanguage } from "../server/functions/profile.functions";
import { getSession } from "../server/functions/session.functions";
import { AppHeader, LanguageMenu } from "./-app-header";

import appCss from "../styles.css?url";

export interface RouterContext {
  queryClient: QueryClient;
  language: SupportedLanguage;
  /** The signed-in member's role — see `usePermissions`. "viewer" (least access) when signed out. */
  role: MemberRole;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  // The API gates all person data behind a session too (protectedProcedure,
  // proxied unchanged) — this redirect is just so an unauthenticated visitor
  // lands on /login instead of a page full of failed queries. Runs via a
  // server function (not the browser authClient) so it also works during SSR.
  //
  // Also resolves the language SSR renders in — see "Internationalization"
  // in docs/FEATURES.md for why this can't wait for a client-side correction
  // pass the way dark mode's `use-theme.ts` placeholder-then-fix hook does:
  // translated text flashing from English to Danish after hydration would
  // be far more jarring than a one-frame icon flip.
  //
  // And the member's name, for the Overview's greeting — from the session
  // already read here, so it's in the server-rendered page rather than
  // appearing once the browser's own session check answers.
  beforeLoad: async ({
    location,
  }): Promise<{ language: SupportedLanguage; role: MemberRole; userName: string | null }> => {
    // The login page and an invitation link are the only pages a visitor
    // without an account can reach.
    if (location.pathname === "/login" || location.pathname.startsWith("/invite/")) {
      return { language: await getSignedOutLanguage(), role: "viewer", userName: null };
    }
    const session = await getSession();
    if (!session) {
      throw redirect({ to: "/login" });
    }
    const language = await getMyLanguage();
    return { language, role: roleOf(session), userName: session.user.name };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { title: "Genealogy" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  // The active theme is in the server-rendered <head> (see ThemeStyle), so
  // the page never paints in Nova first and then switches. The person
  // settings hold the name format every page shows names in — prefetched
  // so names don't render one way and then switch either.
  loader: ({ context: { queryClient }, location }) =>
    Promise.all([
      queryClient.prefetchQuery(activeThemeQuery()),
      // Members only — the login and invitation pages show no names.
      location.pathname === "/login" || location.pathname.startsWith("/invite/")
        ? null
        : queryClient.prefetchQuery(personSettingsQuery()),
    ]),
  component: RootComponent,
  notFoundComponent: () => (
    <div className="p-8 text-muted-foreground">That page does not exist.</div>
  ),
});

function RootComponent() {
  const { language } = Route.useRouteContext();
  // A lazy `useState` initializer, not a plain `createI18nInstance(language)`
  // call — this must run exactly once (server: once per request; client:
  // once at mount) and then persist across re-renders, so the language
  // switcher's `i18n.changeLanguage()` mutates this same instance in place
  // instead of every render silently recreating it back to `language`. See
  // `create-i18n-instance.ts` for why it's one instance per page load
  // rather than one shared module-level singleton.
  const [i18nInstance] = useState(() => createI18nInstance(language));
  // Signing in can bring another language than the login page was in: the
  // account's own choice wins, without waiting for a reload.
  useEffect(() => {
    void i18nInstance.changeLanguage(language);
  }, [i18nInstance, language]);

  return (
    <I18nextProvider i18n={i18nInstance}>
      <RootDocument language={language}>
        <AppLocale>
          <RootLayout />
        </AppLocale>
      </RootDocument>
    </I18nextProvider>
  );
}

/**
 * Makes the shared `@genealogy/ui` components follow the language chosen in
 * the app, never the browser's: react-aria's locale (the date picker's month
 * and weekday names), `HistoricalDateInput`'s own text (the Exact/About/
 * Before/After/Between dropdown and friends) and every other label the
 * package writes itself (`UiLabels`) — that package has no i18n, so it's
 * handed in here once. Reads `i18n.language`
 * rather than the route context's initial language so a switch in the
 * language menu applies at once.
 */
function AppLocale({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const labels = useMemo<HistoricalDateInputLabels>(
    () => ({
      qualities: {
        exact: t("common.dateInput.exact"),
        about: t("common.dateInput.about"),
        before: t("common.dateInput.before"),
        after: t("common.dateInput.after"),
        between: t("common.dateInput.between"),
      },
      qualityAriaLabel: t("common.dateInput.quality"),
      and: t("common.dateInput.and"),
      startPlaceholder: t("common.dateInput.start"),
      endPlaceholder: t("common.dateInput.end"),
      endAriaLabel: t("common.dateInput.endAriaLabel"),
      pickDate: t("common.dateInput.pickDate"),
      pickEndDate: t("common.dateInput.pickEndDate"),
    }),
    [t],
  );
  const uiLabels = useMemo<UiLabels>(
    () => ({
      close: t("common.close"),
      cancel: t("common.cancel"),
      confirm: t("common.ui.confirm"),
      back: t("common.ui.back"),
      saving: t("common.ui.saving"),
      usePhoto: t("common.ui.usePhoto"),
      copy: t("common.ui.copy"),
      copied: t("common.ui.copied"),
      clear: t("common.clear"),
      zoom: t("common.ui.zoom"),
      choosePhoto: t("common.ui.choosePhoto"),
      previousPhoto: t("common.ui.previousPhoto"),
      nextPhoto: t("common.ui.nextPhoto"),
      previousPage: t("common.ui.previousPage"),
      nextPage: t("common.ui.nextPage"),
      dragToReorder: t("common.ui.dragToReorder"),
      selectPhoto: t("common.ui.selectPhoto"),
      dropFiles: t("common.ui.dropFiles"),
      browse: t("common.ui.browse"),
      tags: t("common.ui.tags"),
      addTag: t("common.ui.addTag"),
      removeTag: (tag) => t("common.ui.removeTag", { tag }),
      detectedFace: t("common.ui.detectedFace"),
      unlinkFace: (name) => t("common.ui.unlinkFace", { name }),
      remove: t("common.remove"),
      removeTitle: (item) => t("common.ui.removeTitle", { item }),
      cannotBeUndone: t("common.ui.cannotBeUndone"),
      bookClosed: t("common.ui.bookClosed"),
      bookEnd: t("common.ui.bookEnd"),
      bookTurned: (turned, total) => t("common.ui.bookTurned", { turned, total }),
    }),
    [t],
  );
  return (
    <LocaleProvider locale={localeTag(i18n.language)} labels={uiLabels}>
      <HistoricalDateInputLabelsProvider labels={labels}>
        {children}
      </HistoricalDateInputLabelsProvider>
    </LocaleProvider>
  );
}

// TanStack Devtools in development only: the import sits behind
// `import.meta.env.DEV`, which Vite replaces with `false` in a production
// build, so the devtools never reach the production bundle.
const Devtools = import.meta.env.DEV ? lazy(() => import("./-devtools")) : null;

/**
 * The active theme as a stylesheet, after the app's own CSS so it overrides
 * Nova's defaults there. Rendered by React (not a static file), so choosing
 * another theme restyles the page at once — the query is invalidated, this
 * re-renders. `themeToCss` validates the theme again before writing a byte
 * of it; a theme that somehow fails is skipped, leaving Nova.
 */
function ThemeStyle() {
  const { data: theme } = useQuery(activeThemeQuery());
  if (!theme) return null;
  let css: string;
  try {
    css = themeToCss(theme.definition);
  } catch {
    return null;
  }
  return <style id="app-theme" dangerouslySetInnerHTML={{ __html: css }} />;
}

function RootDocument({
  children,
  language,
}: {
  children: ReactNode;
  language: SupportedLanguage;
}) {
  return (
    <html
      // en-GB, not bare "en", so spellcheck and screen-reader voices use British English.
      lang={localeTag(language)}
      // The anti-flash script below mutates this element's class before
      // hydration runs, so its class will legitimately differ from what was
      // server-rendered — that's the point, not a bug, so don't let React
      // warn about it.
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
        <ThemeStyle />
        <script
          // Mirrors packages/ui/src/hooks/use-theme.ts's resolution, applied
          // synchronously before any stylesheet paints so there's no flash of
          // the wrong theme. Keep the storage key in sync with that file by hand.
          dangerouslySetInnerHTML={{
            __html: `(function () {
              var stored = localStorage.getItem("genealogy-theme");
              var dark =
                stored === "dark" ||
                (stored !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
              document.documentElement.classList.toggle("dark", dark);
            })();`,
          }}
        />
      </head>
      <body>
        {children}
        {Devtools && (
          <ClientOnly>
            <Suspense>
              <Devtools />
            </Suspense>
          </ClientOnly>
        )}
        <Scripts />
      </body>
    </html>
  );
}

/**
 * Most pages are forms/cards that read better at a fixed, centered width —
 * `max-w-5xl` is the default. The People list (a data table with six columns
 * plus a filters sidebar), a person's own detail page (a header card plus a
 * Parents/Spouses/Children grid), Settings/Profile (a category sidebar plus
 * a single section's card), the Tree view (a React Flow canvas that wants
 * every pixel it can get), and Photos (an album grid plus a filters sidebar,
 * the same "sidebar + wide content" shape as the People list) all have real
 * content that benefits from the browser's actual width on a
 * normal-or-wider monitor, so these opt out and stretch edge to edge — as
 * does the Overview, a grid of cards that takes more columns as there's
 * room. The
 * print route under `/people/$personId/print` is deliberately excluded —
 * it's laid out for paper, not a wide monitor.
 */
function isFullWidthPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/people" ||
    pathname === "/settings" ||
    pathname === "/profile" ||
    pathname === "/tools" ||
    pathname === "/tree" ||
    pathname === "/photos" ||
    /^\/people\/[^/]+$/.test(pathname) ||
    // An album's own page (toolbar + photo grid/book) is the same "wide
    // content" shape as /photos itself — missing this meant `<main>` flipped
    // from full-width to the narrow centered `max-w-5xl` column for one
    // frame while navigating from the album list into an album, visible as
    // a layout-shift flicker mid-navigation.
    /^\/photos\/[^/]+$/.test(pathname) ||
    // A record's transcription table has up to nine columns.
    /^\/records\/[^/]+$/.test(pathname)
  );
}

/**
 * The Tree view lays out its own internal scroll regions (the detail panel,
 * the React Flow canvas) and never wants the outer page to scroll — a page
 * scrollbar on top of that would mean two independent scroll surfaces
 * fighting for the same content. So only this route pins the whole layout to
 * exactly the viewport height (`h-screen` + `overflow-hidden` below) instead
 * of the default `min-h-screen`, which lets ordinary pages grow past one
 * screen and scroll normally.
 */
function isNoScrollPath(pathname: string): boolean {
  return pathname === "/tree";
}

function RootLayout() {
  // The page that's actually on screen, not the one being navigated to:
  // `useLocation()` switches the moment a navigation starts, while `<Outlet />`
  // keeps showing the old page until the new route has loaded — so a width
  // taken from it re-laid the *old* page at the *new* page's width for a few
  // frames (Overview's cards stretched full-width, People's table squeezed
  // into max-w-5xl), which read as a flicker on every switch between them.
  // `resolvedLocation` changes in the same render as the content.
  const pathname = useRouterState({
    select: (state) => (state.resolvedLocation ?? state.location).pathname,
  });
  const isFullWidth = isFullWidthPath(pathname);
  const isNoScroll = isNoScrollPath(pathname);
  const isLogin = pathname === "/login";
  const headerRef = useRef<HTMLElement>(null);
  useHeaderHeightVariable(headerRef, !isLogin);
  const mainRef = useRef<HTMLElement>(null);
  usePageEnterAnimation(mainRef, pathname);

  return (
    // No background of its own: <body> paints the page color and, for a
    // glass theme, the gradient backdrop — a fill here would hide it.
    <div
      className={cn(
        "text-foreground",
        isNoScroll ? "flex h-screen flex-col overflow-hidden" : "min-h-screen",
        isLogin && "flex flex-col",
      )}
    >
      {/* The login page has nothing to navigate to: just the two switches. */}
      {isLogin ? (
        <div className="flex justify-end gap-1 px-3 pt-3 md:px-6">
          <ThemeToggle />
          <LanguageMenu />
        </div>
      ) : (
        // Sticky, so the navigation stays in reach on a long page; z-40 keeps
        // it over page content but under dialogs and popovers (z-50).
        <AppHeader ref={headerRef} />
      )}
      <main
        ref={mainRef}
        className={cn(
          "mx-auto px-6 py-8",
          isFullWidth || isLogin ? "w-full" : "max-w-5xl",
          isLogin && "flex flex-1 flex-col justify-center",
          isNoScroll && "flex-1 overflow-hidden",
        )}
      >
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Fades the page in, rising slightly, whenever the path changes — the new
 * page's content, once it has rendered (`pathname` is the resolved one, see
 * RootLayout). Web Animations rather than a `key` on <main>, which would
 * remount the page, or the router's View Transitions, which would also run
 * on every search-param change (each keystroke in the People filter) in
 * browsers that can't tell the two apart. Not on the first render — the
 * server-rendered page is already there — nor under reduced motion.
 */
function usePageEnterAnimation(ref: RefObject<HTMLElement | null>, pathname: string) {
  // Starts as the current path, so the first render doesn't animate.
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const element = ref.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // No cleanup cancelling it: a navigation mid-fade starts a new
    // animation that replaces this one, and a StrictMode effect re-run would
    // otherwise cancel the fade and then skip it as "same path".
    element.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }, [ref, pathname]);
}

/**
 * Publishes the sticky header's height as `--app-header-height` on <html>,
 * kept current as it changes (a narrow window, a longer language), for
 * `scroll-padding-top` in styles.css: without it an anchor jump or a
 * focused field scrolled into view lands behind the header. Measured in
 * an effect — client-only, so SSR just has no padding until it runs.
 * `shown` re-runs it when signing in brings the header onto the page.
 */
function useHeaderHeightVariable(ref: RefObject<HTMLElement | null>, shown: boolean) {
  useEffect(() => {
    const header = ref.current;
    if (!shown || !header) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--app-header-height", `${header.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--app-header-height");
    };
  }, [ref, shown]);
}
