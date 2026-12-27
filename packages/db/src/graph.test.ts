import { describe, expect, it } from "vitest";

import { createsParentLoop, treeFrom, walkLineage, type TreeEdge } from "./graph.js";

const link = (parentId: string, childId: string, parentage = "birth"): TreeEdge => ({
  parentId,
  childId,
  parentage,
});

describe("walkLineage", () => {
  it("reports each ancestor once, at the closest generation", () => {
    // Pedigree collapse: "old" is both a grandparent and a great-grandparent.
    const links = [link("mum", "me"), link("old", "mum"), link("gran", "mum"), link("old", "gran")];
    expect(walkLineage(links, "me", "up")).toEqual([
      { personId: "mum", generation: 1 },
      { personId: "old", generation: 2 },
      { personId: "gran", generation: 2 },
    ]);
  });

  it("stops at a cycle and at the generation limit", () => {
    const loop = [link("a", "b"), link("b", "c"), link("c", "a")];
    expect(walkLineage(loop, "a", "down").map((node) => node.personId)).toEqual(["b", "c"]);
    expect(walkLineage(loop, "a", "down", 1).map((node) => node.personId)).toEqual(["b"]);
  });
});

describe("createsParentLoop", () => {
  const links = [link("a", "b"), link("b", "c")];

  it("refuses a descendant as parent, however far down", () => {
    expect(createsParentLoop(links, link("b", "a"))).toBe(true);
    expect(createsParentLoop(links, link("c", "a", "unknown"))).toBe(true);
    expect(createsParentLoop(links, link("a", "a"))).toBe(true);
  });

  it("allows a second path to the same ancestor, and step links", () => {
    expect(createsParentLoop(links, link("a", "c"))).toBe(false);
    expect(createsParentLoop(links, link("c", "a", "step"))).toBe(false);
    expect(createsParentLoop([link("a", "b", "step")], link("b", "a"))).toBe(false);
  });
});

describe("treeFrom", () => {
  // gran → mum → me → kid; aunt is gran's other child; dad is mum's husband.
  const parents = [
    link("gran", "mum"),
    link("gran", "aunt"),
    link("mum", "me"),
    link("dad", "me"),
    link("me", "kid"),
    link("wife", "kid"),
  ];
  const spouses = [
    { aId: "mum", bId: "dad" },
    { aId: "wife", bId: "me" },
    { aId: "aunt", bId: "uncle" },
  ];

  it("collects the line, its spouses and every link among them, but no side branches", () => {
    const tree = treeFrom(parents, spouses, "me", 2, 1);
    expect(new Set(tree.personIds)).toEqual(new Set(["me", "mum", "dad", "gran", "kid", "wife"]));
    expect(tree.parentEdges).toHaveLength(5);
    expect(tree.parentEdges).toContainEqual(link("wife", "kid"));
    expect(tree.spouseEdges).toHaveLength(2);
  });

  it("only claims to know the parents and children it looked for", () => {
    const tree = treeFrom(parents, spouses, "me", 2, 1);
    expect(new Set(tree.parentsKnownIds)).toEqual(new Set(["me", "mum", "dad"]));
    expect(tree.childrenKnownIds).toEqual(["me"]);
    expect(treeFrom(parents, spouses, "me", 0, 0)).toMatchObject({
      parentsKnownIds: [],
      childrenKnownIds: [],
      parentEdges: [],
    });
  });
});
