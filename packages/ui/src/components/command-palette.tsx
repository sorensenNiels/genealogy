import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog } from "@base-ui/react/dialog";
import { SearchIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

export interface CommandPaletteItem {
  /** Unique across the whole palette, not just its group. */
  id: string;
  label: string;
  /** A second, quieter line or trailing note — a lifespan, a page's purpose. */
  description?: string | undefined;
  icon?: ReactNode;
  /** Extra words that should match the query, beyond the label ("dark", "theme"). */
  keywords?: string | undefined;
  /** Runs when the item is chosen (click or Enter); the palette closes first. */
  onSelect: () => void;
}

export interface CommandPaletteGroup {
  id: string;
  label: string;
  items: readonly CommandPaletteItem[];
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The typed text — owned by the caller, which may search a server with it. */
  query: string;
  onQueryChange: (query: string) => void;
  /**
   * What to list, already narrowed to `query` (see `filterCommandItems` for
   * local items). Empty groups are left out.
   */
  groups: readonly CommandPaletteGroup[];
  /** The dialog's accessible name. */
  label: string;
  placeholder: string;
  /** Shown when no group has an item. */
  emptyText: string;
  /** Shown under the list while a search is in flight, e.g. "Searching…". */
  pendingText?: string | undefined;
  /** Key hints for the footer, already translated: Enter, the arrows, Esc. */
  hints: { select: string; move: string; close: string };
}

/**
 * Case- and accent-insensitive "contains" on label and keywords, for the
 * palette's local items (pages, actions): "soren" finds "Sören". Danish
 * æ/ø/å are letters of their own, not accented ones, so "o" doesn't find "ø".
 */
export function filterCommandItems(
  items: readonly CommandPaletteItem[],
  query: string,
): CommandPaletteItem[] {
  const needle = fold(query.trim());
  if (needle === "") return [...items];
  return items.filter((item) => fold(`${item.label} ${item.keywords ?? ""}`).includes(needle));
}

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase();
}

/**
 * A ⌘K-style palette: a search field over grouped results — people, pages,
 * actions — in a dialog. Base UI's `Autocomplete`, rendered `inline` and
 * always open inside a `Dialog` (the pattern from Base UI's own docs), so
 * arrow keys, Enter, highlight and the combobox/listbox ARIA wiring are the
 * library's. `mode="none"`: the caller filters, since some groups come from
 * a server search.
 *
 * The popup carries `data-slot="command-palette"`, which styles.css draws as
 * a glass overlay like the other dialogs.
 */
export function CommandPalette({
  open,
  onOpenChange,
  query,
  onQueryChange,
  groups,
  label,
  placeholder,
  emptyText,
  pendingText,
  hints,
}: CommandPaletteProps) {
  const hintsId = useId();
  const visible = groups.filter((group) => group.items.length > 0);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/15 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-[2px]" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[12vh]">
          <Dialog.Popup
            data-slot="command-palette"
            aria-label={label}
            className="flex max-h-[min(34rem,calc(100dvh-6rem))] w-full max-w-xl flex-col overflow-hidden rounded-2xl border glass-edge bg-popover text-popover-foreground ring-1 ring-foreground/5 transition-[translate,scale,opacity] duration-150 ease-out outline-none data-ending-style:-translate-y-2 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:-translate-y-2 data-starting-style:scale-[0.98] data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            <Autocomplete.Root
              open
              inline
              mode="none"
              items={visible}
              value={query}
              onValueChange={(value, details) => {
                // Choosing an item reports its text as the new value; the
                // field keeps what was typed instead.
                if (details.reason !== "item-press") onQueryChange(value);
              }}
              autoHighlight="always"
              keepHighlight
            >
              <div className="flex items-center gap-2.5 border-b px-4">
                <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <Autocomplete.Input
                  placeholder={placeholder}
                  aria-label={placeholder}
                  aria-describedby={hintsId}
                  className="h-13 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
                />
              </div>

              <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                <Autocomplete.Empty>
                  <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                    {pendingText ?? emptyText}
                  </p>
                </Autocomplete.Empty>
                <Autocomplete.List>
                  {(group: CommandPaletteGroup) => (
                    <Autocomplete.Group
                      key={group.id}
                      items={group.items}
                      className="not-last:mb-2"
                    >
                      <Autocomplete.GroupLabel className="px-3 pt-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {group.label}
                      </Autocomplete.GroupLabel>
                      <Autocomplete.Collection>
                        {(item: CommandPaletteItem) => (
                          <Autocomplete.Item
                            key={item.id}
                            value={item}
                            onClick={() => {
                              onOpenChange(false);
                              item.onSelect();
                            }}
                            className="flex min-h-10 cursor-default items-center gap-3 rounded-lg px-3 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
                          >
                            {item.icon}
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {item.description && (
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {item.description}
                              </span>
                            )}
                          </Autocomplete.Item>
                        )}
                      </Autocomplete.Collection>
                    </Autocomplete.Group>
                  )}
                </Autocomplete.List>
                {pendingText && visible.length > 0 && (
                  <p className="px-3 py-2 text-xs text-muted-foreground">{pendingText}</p>
                )}
              </div>

              <div
                id={hintsId}
                className="flex items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground"
              >
                <Hint keys={["↵"]} label={hints.select} />
                <Hint keys={["↑", "↓"]} label={hints.move} />
                <Hint keys={["Esc"]} label={hints.close} />
              </div>
            </Autocomplete.Root>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Hint({ keys, label }: { keys: readonly string[]; label: string }) {
  return (
    <span className="flex items-center gap-1">
      {keys.map((key) => (
        <kbd
          key={key}
          className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1 font-sans text-[0.625rem]"
        >
          {key}
        </kbd>
      ))}
      <span className="ml-0.5">{label}</span>
    </span>
  );
}
