import { computeLayout } from "topola";
import { describe, expect, it } from "vitest";

import {
  CARD_HEIGHT,
  CARD_WIDTH,
  cardPositions,
  createCardNodePlugin,
  type CardRendererHooks,
} from "./card-renderer";
import { CHART_SHAPE, graphFor } from "./chart";

const data = {
  indis: [
    { id: "father", fams: ["f"] },
    { id: "mother", fams: ["f"] },
    { id: "child", famc: "f", fams: ["g"] },
    { id: "spouse", famc: "h", fams: ["g"] },
    { id: "spouseFather", fams: ["h"] },
  ],
  fams: [
    { id: "f", husb: "father", wife: "mother", children: ["child"] },
    { id: "g", husb: "child", wife: "spouse", children: [] },
    { id: "h", husb: "spouseFather", children: ["spouse"] },
  ],
};
const graph = graphFor("relatives", data);

// Layout only asks for sizes, so none of the drawing hooks are called.
const nodePlugin = createCardNodePlugin({} as CardRendererHooks);

const layoutFor = (direction: "down" | "right") =>
  computeLayout({ startIndi: "child" }, { graph, chart: "relatives", direction, nodePlugin });

describe("card layout", () => {
  it("puts partners side by side with a gap, above their child", () => {
    const positions = cardPositions(layoutFor("down"));
    const [father, mother, child] = ["father", "mother", "child"].map((id) => positions.get(id)!);
    expect(mother!.x - father!.x).toBe(CARD_WIDTH + 28);
    expect(mother!.y).toBe(father!.y);
    expect(child!.y - father!.y).toBeGreaterThan(CARD_HEIGHT);
  });

  it("stacks partners when the chart runs left to right", () => {
    const positions = cardPositions(layoutFor("right"));
    const [father, mother, child] = ["father", "mother", "child"].map((id) => positions.get(id)!);
    expect(mother!.y - father!.y).toBe(CARD_HEIGHT + 20);
    expect(mother!.x).toBe(father!.x);
    expect(child!.x - father!.x).toBeGreaterThan(CARD_WIDTH);
  });

  it("attaches lines to the middle of the cards, not the edge of the padding", () => {
    const layout = layoutFor("down");
    const positions = cardPositions(layout);
    const parents = layout.nodes.find((node) => node.familyId === "f")!;
    expect(layout.origin[1] + parents.y + parents.anchors.children.y).toBe(
      positions.get("father")!.y,
    );
  });

  it("draws only the centre person's own line in the ancestors chart", () => {
    const layout = computeLayout(
      { startIndi: "child" },
      { ...CHART_SHAPE.ancestors, graph: graphFor("ancestors", data), nodePlugin },
    );
    expect([...cardPositions(layout).keys()].toSorted()).toEqual(["child", "father", "mother"]);
  });
});
