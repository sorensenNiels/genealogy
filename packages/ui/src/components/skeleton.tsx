import type { ComponentProps } from "react";

import { cn } from "../lib/utils";

/**
 * A shimmering grey block standing in for content that's still loading.
 * Decorative (`aria-hidden`): pair it with a text label for screen readers,
 * as `LoadingPlaceholder` does.
 */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("skeleton-shimmer rounded-md bg-muted", className)}
      {...props}
    />
  );
}

/** Line widths in turn, so the placeholder reads as a paragraph rather than a bar chart. */
const LINE_WIDTHS = ["w-full", "w-11/12", "w-4/6", "w-5/6", "w-3/5"] as const;

export interface LoadingPlaceholderProps {
  /** What a screen reader announces, e.g. the translated "Loading…". */
  label: string;
  /** How many lines of text to suggest. */
  lines?: number;
  className?: string;
}

/**
 * The app's loading state for a card or a section: a few shimmering lines
 * in place of the text that's coming, announced once as `label`.
 */
export function LoadingPlaceholder({ label, lines = 3, className }: LoadingPlaceholderProps) {
  return (
    // <output> is a live status region by default.
    <output className={cn("block space-y-2.5 py-0.5", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, line) => (
        <Skeleton
          key={`line-${line}`}
          className={cn("h-3.5", LINE_WIDTHS[line % LINE_WIDTHS.length])}
        />
      ))}
    </output>
  );
}
