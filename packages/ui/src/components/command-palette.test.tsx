import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { CommandPalette, filterCommandItems, type CommandPaletteItem } from "./command-palette";

const HINTS = { select: "select", move: "move", close: "close" };

function Palette({ onPeople, onTree }: { onPeople: () => void; onTree: () => void }) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const pages: CommandPaletteItem[] = [
    { id: "people", label: "People", onSelect: onPeople },
    { id: "tree", label: "Tree", keywords: "chart ancestors", onSelect: onTree },
  ];
  return (
    <>
      <p>{open ? "open" : "closed"}</p>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        query={query}
        onQueryChange={setQuery}
        groups={[{ id: "pages", label: "Pages", items: filterCommandItems(pages, query) }]}
        label="Command palette"
        placeholder="Search or jump to…"
        emptyText="Nothing found"
        hints={HINTS}
      />
    </>
  );
}

describe("CommandPalette", () => {
  it("narrows the list as you type and runs the highlighted item on Enter, closing", async () => {
    const user = userEvent.setup();
    const onPeople = vi.fn<() => void>();
    const onTree = vi.fn<() => void>();
    render(<Palette onPeople={onPeople} onTree={onTree} />);

    const input = screen.getByRole("combobox", { name: "Search or jump to…" });
    expect(screen.getAllByRole("option")).toHaveLength(2);

    await user.type(input, "ancestors");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: "Tree" })).toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(onTree).toHaveBeenCalledOnce();
    expect(onPeople).not.toHaveBeenCalled();
    expect(screen.getByText("closed")).toBeInTheDocument();
  });

  it("says so when nothing matches", async () => {
    const user = userEvent.setup();
    render(<Palette onPeople={vi.fn<() => void>()} onTree={vi.fn<() => void>()} />);
    await user.type(screen.getByRole("combobox"), "zzz");
    expect(screen.getByText("Nothing found")).toBeInTheDocument();
  });
});

function item(label: string, keywords?: string): CommandPaletteItem {
  return { id: label, label, keywords, onSelect: () => {} };
}

describe("filterCommandItems", () => {
  it("matches label and keywords, ignoring case and accents", () => {
    const items = [item("Sören"), item("Tree", "chart"), item("Photos")];
    expect(filterCommandItems(items, "soren").map((i) => i.label)).toEqual(["Sören"]);
    expect(filterCommandItems(items, "CHART").map((i) => i.label)).toEqual(["Tree"]);
    expect(filterCommandItems(items, "  ")).toHaveLength(3);
  });
});
