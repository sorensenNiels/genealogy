import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LoadingPlaceholder } from "./skeleton";

describe("LoadingPlaceholder", () => {
  it("announces its label as a status and hides the shimmer lines from screen readers", () => {
    const { container } = render(<LoadingPlaceholder label="Loading…" lines={2} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    const lines = container.querySelectorAll('[data-slot="skeleton"]');
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toHaveAttribute("aria-hidden", "true");
  });
});
