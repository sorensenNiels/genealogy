import { createContext, useContext, type ReactNode } from "react";
import { I18nProvider } from "react-aria-components";

/**
 * Every bit of text this package's components write themselves — screen-
 * reader labels, default titles and placeholders, the photo book's page
 * counter. This package has no i18n of its own, so the app hands the
 * translations in once through `LocaleProvider` rather than every call site
 * threading a prop through. English is the fallback outside a provider
 * (tests, the component showcase). A prop a component takes for the same
 * text (`label`, `placeholder`, `title`) still wins over these.
 */
export interface UiLabels {
  close: string;
  cancel: string;
  confirm: string;
  back: string;
  saving: string;
  usePhoto: string;
  copy: string;
  copied: string;
  clear: string;
  zoom: string;
  choosePhoto: string;
  previousPhoto: string;
  nextPhoto: string;
  previousPage: string;
  nextPage: string;
  dragToReorder: string;
  selectPhoto: string;
  /** Before the "browse" link in a file drop zone. */
  dropFiles: string;
  browse: string;
  tags: string;
  addTag: string;
  removeTag: (tag: string) => string;
  detectedFace: string;
  unlinkFace: (name: string) => string;
  remove: string;
  removeTitle: (item: string) => string;
  cannotBeUndone: string;
  bookClosed: string;
  bookEnd: string;
  bookTurned: (turned: number, total: number) => string;
}

export const ENGLISH_UI_LABELS: UiLabels = {
  close: "Close",
  cancel: "Cancel",
  confirm: "Confirm",
  back: "Back",
  saving: "Saving…",
  usePhoto: "Use this photo",
  copy: "Copy to clipboard",
  copied: "Copied",
  clear: "Clear",
  zoom: "Zoom",
  choosePhoto: "Choose a photo",
  previousPhoto: "Previous photo",
  nextPhoto: "Next photo",
  previousPage: "Previous page",
  nextPage: "Next page",
  dragToReorder: "Drag to reorder",
  selectPhoto: "Select photo",
  dropFiles: "Drag photos here, or",
  browse: "browse",
  tags: "Tags",
  addTag: "Add a tag",
  removeTag: (tag) => `Remove ${tag}`,
  detectedFace: "Detected face",
  unlinkFace: (name) => `Unlink ${name}`,
  remove: "Remove",
  removeTitle: (item) => `Remove ${item}?`,
  cannotBeUndone: "This cannot be undone.",
  bookClosed: "Closed",
  bookEnd: "End of album",
  bookTurned: (turned, total) => `Turned ${turned} of ${total}`,
};

const UiLabelsContext = createContext<UiLabels>(ENGLISH_UI_LABELS);

/** The text for this package's own labels, in the app's language. */
export function useUiLabels(): UiLabels {
  return useContext(UiLabelsContext);
}

/**
 * The app's language for every component in the subtree: react-aria's
 * locale (the date picker's month and weekday names, its first day of the
 * week, and the screen-reader text react-aria writes itself) and this
 * package's own `labels`. Without it react-aria falls back to the browser's
 * language, so a Danish member with an English browser (or the reverse) got
 * a calendar that ignored their choice in the app.
 *
 * `locale` is a BCP 47 tag, e.g. "da-DK" or "en-GB" — the region matters
 * for the first day of the week, not just the wording.
 */
export function LocaleProvider({
  locale,
  labels = ENGLISH_UI_LABELS,
  children,
}: {
  locale: string;
  labels?: UiLabels | undefined;
  children: ReactNode;
}) {
  return (
    <I18nProvider locale={locale}>
      <UiLabelsContext.Provider value={labels}>{children}</UiLabelsContext.Provider>
    </I18nProvider>
  );
}
