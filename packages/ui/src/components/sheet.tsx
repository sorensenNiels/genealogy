import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { cn } from "../lib/utils";

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that opens it; rendered in place. */
  trigger: ReactElement;
  /** The panel's heading, also its accessible name. */
  title: ReactNode;
  /** Accessible name of the × button, e.g. the translated "Close". */
  closeLabel: string;
  className?: string;
  children: ReactNode;
}

/**
 * A panel that slides in from the left edge over the page — the mobile
 * navigation menu. A Base UI `Dialog` (focus trap, Escape, outside click,
 * scroll lock), styled as a full-height side panel; the slide is skipped
 * under reduced motion. Its popup carries `data-slot="sheet-content"`, drawn
 * as glass by styles.css.
 */
export function Sheet({
  open,
  onOpenChange,
  trigger,
  title,
  closeLabel,
  className,
  children,
}: SheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/20 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-[2px]" />
        <Dialog.Popup
          data-slot="sheet-content"
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col gap-4 border-r glass-edge bg-popover p-4 text-popover-foreground transition-transform duration-250 ease-out outline-none data-ending-style:-translate-x-full data-starting-style:-translate-x-full motion-reduce:transition-none",
            className,
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
            <Dialog.Close
              aria-label={closeLabel}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <XIcon className="size-4" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
