import type { Parentage, PedigreeNode } from "@genealogy/core";
import type { Pool, PoolClient } from "pg";

import { cypher, prepareAgeClient, type AgeVertex, type CypherOptions } from "./age.js";

interface PersonNodeProps {
  id: string;
}

/**
 * Creates the graph node mirroring a `persons` row, or leaves it alone if it is
 * already there. Call this in the same transaction as the relational insert.
 */
export async function upsertPersonNode(
  pool: Pool,
  personId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  await cypher(pool, "MERGE (p:Person {id: $id}) RETURN p", ["p"], {
    ...options,
    params: { id: personId },
  });
}

export async function addParentOf(
  pool: Pool,
  parentId: string,
  childId: string,
  parentage: Parentage = "unknown",
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  await cypher(
    pool,
    `MATCH (parent:Person {id: $parentId}), (child:Person {id: $childId})
     MERGE (parent)-[r:PARENT_OF]->(child)
     SET r.parentage = $parentage
     RETURN r`,
    ["r"],
    { ...options, params: { parentId, childId, parentage } },
  );
}

/**
 * Whether any `PARENT_OF` edge currently uses this parentage key — checked
 * before letting Settings delete the configurable option it belongs to,
 * since a graph edge property isn't a foreign key Postgres can guard for us.
 */
export async function parentageInUse(
  pool: Pool,
  key: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<boolean> {
  const rows = await cypher<{ count: number }>(
    pool,
    `MATCH ()-[r:PARENT_OF {parentage: $key}]->()
     RETURN count(r) AS count`,
    ["count"],
    { ...options, params: { key } },
  );
  return (rows[0]?.count ?? 0) > 0;
}

export interface ParentEdge {
  personId: string;
  parentage: Parentage;
}

/**
 * Direct parents only, with the parentage recorded on each edge.
 */
export async function parentsOf(
  pool: Pool,
  personId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<ParentEdge[]> {
  const rows = await cypher<{ parent: AgeVertex<PersonNodeProps>; parentage: Parentage }>(
    pool,
    `MATCH (parent:Person)-[r:PARENT_OF]->(:Person {id: $id})
     RETURN parent, r.parentage AS parentage`,
    ["parent", "parentage"],
    { ...options, params: { id: personId } },
  );
  return rows.map((row) => ({ personId: row.parent.properties.id, parentage: row.parentage }));
}

export interface ChildEdge {
  personId: string;
  parentage: Parentage;
}

/**
 * Direct children only, mirroring `parentsOf` in the other direction.
 */
export async function childrenOf(
  pool: Pool,
  personId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<ChildEdge[]> {
  const rows = await cypher<{ child: AgeVertex<PersonNodeProps>; parentage: Parentage }>(
    pool,
    `MATCH (:Person {id: $id})-[r:PARENT_OF]->(child:Person)
     RETURN child, r.parentage AS parentage`,
    ["child", "parentage"],
    { ...options, params: { id: personId } },
  );
  return rows.map((row) => ({ personId: row.child.properties.id, parentage: row.parentage }));
}

export async function addSpouseOf(
  pool: Pool,
  aId: string,
  bId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  await cypher(
    pool,
    `MATCH (a:Person {id: $aId}), (b:Person {id: $bId})
     MERGE (a)-[r:SPOUSE_OF]->(b)
     RETURN r`,
    ["r"],
    { ...options, params: { aId, bId } },
  );
}

/**
 * Spouses regardless of which side `addSpouseOf` created the edge from — it
 * only ever writes one directed `SPOUSE_OF` edge, so this match is undirected.
 */
export async function spousesOf(
  pool: Pool,
  personId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<PedigreeNode[]> {
  const rows = await cypher<{ spouse: AgeVertex<PersonNodeProps> }>(
    pool,
    `MATCH (:Person {id: $id})-[:SPOUSE_OF]-(spouse:Person)
     RETURN DISTINCT spouse`,
    ["spouse"],
    { ...options, params: { id: personId } },
  );
  return rows.map((row) => ({ personId: row.spouse.properties.id, generation: 1 }));
}

/**
 * Which of these ids currently have any relationship at all — a parent,
 * child, or spouse edge — checked in one round trip rather than one
 * `relatives()` call per row. Used to decide whether each row in a list of
 * people is safe to delete. Doesn't account for a union that outlived its
 * `SPOUSE_OF` edge (see `unlinkSpouse`); callers that care about that check
 * `unions` separately, same as `PersonService.remove` does.
 *
 * AGE's Cypher doesn't accept `[:PARENT_OF|SPOUSE_OF]` (multi-type patterns),
 * hence the two separate `OPTIONAL MATCH`es rather than one.
 */
export async function personsWithRelations(
  pool: Pool,
  personIds: readonly string[],
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<Set<string>> {
  if (personIds.length === 0) return new Set();
  const rows = await cypher<{ id: string }>(
    pool,
    `UNWIND $ids AS pid
     MATCH (p:Person {id: pid})
     OPTIONAL MATCH (p)-[r:PARENT_OF]-()
     OPTIONAL MATCH (p)-[s:SPOUSE_OF]-()
     WITH p, r, s
     WHERE r IS NOT NULL OR s IS NOT NULL
     RETURN DISTINCT p.id AS id`,
    ["id"],
    { ...options, params: { ids: personIds } },
  );
  return new Set(rows.map((row) => row.id));
}

/**
 * The parents and spouses of each of `personIds`, in two round trips — the
 * People list's detailed rows ("Son of … · ⚭ …") for one page of people,
 * rather than `parentsOf`/`spousesOf` per row. `UNWIND` + `MATCH` on the
 * `id` property, like `personsWithRelations`: a page is at most a couple of
 * hundred people, well within what a label scan per id handles.
 */
export async function familyOf(
  pool: Pool,
  personIds: readonly string[],
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<{
  parents: { childId: string; parentId: string; parentage: Parentage }[];
  spouses: { personId: string; spouseId: string }[];
}> {
  if (personIds.length === 0) return { parents: [], spouses: [] };
  const [parents, spouses] = await Promise.all([
    cypher<{ childId: string; parentId: string; parentage: Parentage }>(
      pool,
      `UNWIND $ids AS pid
       MATCH (parent:Person)-[r:PARENT_OF]->(child:Person {id: pid})
       RETURN child.id AS childId, parent.id AS parentId, r.parentage AS parentage`,
      ["childId", "parentId", "parentage"],
      { ...options, params: { ids: personIds } },
    ),
    cypher<{ personId: string; spouseId: string }>(
      pool,
      `UNWIND $ids AS pid
       MATCH (person:Person {id: pid})-[:SPOUSE_OF]-(spouse:Person)
       RETURN DISTINCT person.id AS personId, spouse.id AS spouseId`,
      ["personId", "spouseId"],
      { ...options, params: { ids: personIds } },
    ),
  ]);
  return { parents, spouses };
}

/** Removes a `PARENT_OF` edge. A no-op if the two were never linked. */
export async function removeParentOf(
  pool: Pool,
  parentId: string,
  childId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  await cypher(
    pool,
    `MATCH (:Person {id: $parentId})-[r:PARENT_OF]->(:Person {id: $childId})
     DELETE r
     RETURN true AS deleted`,
    ["deleted"],
    { ...options, params: { parentId, childId } },
  );
}

/** Removes a `SPOUSE_OF` edge, regardless of which side it was created from. */
export async function removeSpouseOf(
  pool: Pool,
  aId: string,
  bId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  await cypher(
    pool,
    `MATCH (:Person {id: $aId})-[r:SPOUSE_OF]-(:Person {id: $bId})
     DELETE r
     RETURN true AS deleted`,
    ["deleted"],
    { ...options, params: { aId, bId } },
  );
}

/**
 * Removes the `Person` node and any edges touching it. Callers are expected to
 * have already confirmed there are none to remove — see `PersonService.remove`
 * — so this never silently drops relationship data; `DETACH DELETE` is just
 * the belt-and-braces way to word the query, not a license to skip that check.
 */
export async function deletePersonNode(
  pool: Pool,
  personId: string,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  await cypher(
    pool,
    `MATCH (p:Person {id: $id})
     DETACH DELETE p
     RETURN true AS deleted`,
    ["deleted"],
    { ...options, params: { id: personId } },
  );
}

/** Every `Person` node's id — the graph half of the two-store consistency check (`IntegrityService.checkGraphConsistency`), diffed in JS against every `persons.id` in Postgres. No existing function lists the whole graph unfiltered; every other one here takes a specific id or bounded id list. */
export async function allPersonNodeIds(
  pool: Pool,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<string[]> {
  const rows = await cypher<{ id: string }>(
    pool,
    `MATCH (p:Person) RETURN p.id AS id`,
    ["id"],
    options,
  );
  return rows.map((row) => row.id);
}

/** Every `PARENT_OF` edge in the graph — the GEDCOM exporter's source of FAM/CHIL groupings, which needs the whole tree's edges at once rather than one person's parents/children at a time. */
export async function allParentOfEdges(
  pool: Pool,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<{ parentId: string; childId: string; parentage: Parentage }[]> {
  const rows = await cypher<{ parentId: string; childId: string; parentage: Parentage }>(
    pool,
    `MATCH (parent:Person)-[r:PARENT_OF]->(child:Person)
     RETURN parent.id AS parentId, child.id AS childId, r.parentage AS parentage`,
    ["parentId", "childId", "parentage"],
    options,
  );
  return rows;
}

/**
 * Every `SPOUSE_OF` edge, once per pair (`addSpouseOf` only ever writes one
 * directed edge) — the GEDCOM exporter needs these on top of `unions` rows,
 * since a couple can be linked as spouses with no union recorded at all.
 */
export async function allSpouseOfEdges(
  pool: Pool,
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<{ aId: string; bId: string }[]> {
  return cypher<{ aId: string; bId: string }>(
    pool,
    `MATCH (a:Person)-[:SPOUSE_OF]->(b:Person)
     RETURN a.id AS aId, b.id AS bId`,
    ["aId", "bId"],
    options,
  );
}

/** How many rows one bulk Cypher call carries — keeps the single JSON params blob to a modest size. */
const BULK_CHUNK_SIZE = 2000;

/**
 * Creates one `Person` node per id — for a bulk import of brand-new people,
 * so `CREATE`, not `upsertPersonNode`'s `MERGE`. Returns each node's AGE
 * vertex id (a graphid, well inside `Number.MAX_SAFE_INTEGER`), which is what
 * `addParentOfMany`/`addSpouseOfMany` need to match on instead of the `id`
 * property: AGE has no index on vertex properties, so matching endpoints by
 * `{id: ...}` is a label scan per edge — measured at ~25 s for 5,000 edges
 * against ~50 ms by vertex id, which hits the label table's primary key.
 */
export async function createPersonNodes(
  pool: Pool,
  personIds: readonly string[],
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<Map<string, number>> {
  const vertexIds = new Map<string, number>();
  for (const ids of chunks(personIds, BULK_CHUNK_SIZE)) {
    // Chunks share one transaction's connection — sequential by necessity.
    // eslint-disable-next-line no-await-in-loop
    const rows = await cypher<{ personId: string; vertexId: number }>(
      pool,
      `UNWIND $ids AS pid
       CREATE (p:Person {id: pid})
       RETURN pid AS personId, id(p) AS vertexId`,
      ["personId", "vertexId"],
      { ...options, params: { ids } },
    );
    for (const row of rows) vertexIds.set(row.personId, row.vertexId);
  }
  return vertexIds;
}

/** Bulk `PARENT_OF` creation by vertex id — see `createPersonNodes` for why not by `id` property. Assumes the edges don't exist yet. */
export async function addParentOfMany(
  pool: Pool,
  edges: readonly { parent: number; child: number; parentage: Parentage }[],
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  for (const chunk of chunks(edges, BULK_CHUNK_SIZE)) {
    // eslint-disable-next-line no-await-in-loop
    await cypher(
      pool,
      `UNWIND $edges AS e
       MATCH (parent:Person), (child:Person)
       WHERE id(parent) = e.parent AND id(child) = e.child
       CREATE (parent)-[r:PARENT_OF {parentage: e.parentage}]->(child)
       RETURN count(r) AS created`,
      ["created"],
      { ...options, params: { edges: chunk } },
    );
  }
}

/** Bulk `SPOUSE_OF` creation by vertex id, one directed edge per pair like `addSpouseOf`. Assumes the edges don't exist yet. */
export async function addSpouseOfMany(
  pool: Pool,
  pairs: readonly { a: number; b: number }[],
  options: Pick<CypherOptions, "client" | "graph"> = {},
): Promise<void> {
  for (const chunk of chunks(pairs, BULK_CHUNK_SIZE)) {
    // eslint-disable-next-line no-await-in-loop
    await cypher(
      pool,
      `UNWIND $pairs AS s
       MATCH (a:Person), (b:Person)
       WHERE id(a) = s.a AND id(b) = s.b
       CREATE (a)-[r:SPOUSE_OF]->(b)
       RETURN count(r) AS created`,
      ["created"],
      { ...options, params: { pairs: chunk } },
    );
  }
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
}

/** Step- and foster-parents are family, but not a line of descent. */
const NOT_DESCENT: ReadonlySet<string> = new Set(["step", "foster"]);

/**
 * Everyone above ("up") or below ("down") a person, each once and at their
 * closest generation (1 = parents or children). The seen-set is what makes
 * this safe: a cycle in bad data just stops, and pedigree collapse (cousins
 * marrying) can't multiply the work the way matching every path would.
 */
export function walkLineage(
  links: readonly TreeEdge[],
  startId: string,
  direction: "up" | "down",
  maxGenerations = Infinity,
): PedigreeNode[] {
  // Links by the end the walk starts from: the child going up, the parent going down.
  const linksFrom = new Map<string, TreeEdge[]>();
  for (const link of links) {
    const from = direction === "up" ? link.childId : link.parentId;
    const group = linksFrom.get(from);
    if (group) group.push(link);
    else linksFrom.set(from, [link]);
  }
  const seen = new Set([startId]);
  const result: PedigreeNode[] = [];
  let frontier = [startId];
  for (let generation = 1; generation <= maxGenerations && frontier.length > 0; generation += 1) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const link of linksFrom.get(id) ?? []) {
        const personId = direction === "up" ? link.parentId : link.childId;
        if (seen.has(personId)) continue;
        seen.add(personId);
        result.push({ personId, generation });
        next.push(personId);
      }
    }
    frontier = next;
  }
  return result;
}

/**
 * Whether adding this parent link would make someone their own ancestor. A
 * step- or foster-parent link never does: a man's stepdaughter really can
 * marry his father.
 */
export function createsParentLoop(links: readonly TreeEdge[], added: TreeEdge): boolean {
  if (added.parentId === added.childId) return true;
  if (NOT_DESCENT.has(added.parentage)) return false;
  const descent = links.filter((link) => !NOT_DESCENT.has(link.parentage));
  return walkLineage(descent, added.parentId, "up").some((node) => node.personId === added.childId);
}

/**
 * A person's ancestors, not counting step- and foster-parents. Reads every
 * parent link and walks them in memory: AGE has no index on a person's id, so
 * one query per generation (let alone per person) scans the graph each time,
 * while all the links of 5,000 people take about 10 ms.
 */
export async function ancestorsByGeneration(pool: Pool, personId: string): Promise<PedigreeNode[]> {
  return descentFrom(pool, personId, "up");
}

/** The mirror of `ancestorsByGeneration`. */
export async function descendantsByGeneration(
  pool: Pool,
  personId: string,
): Promise<PedigreeNode[]> {
  return descentFrom(pool, personId, "down");
}

async function descentFrom(
  pool: Pool,
  personId: string,
  direction: "up" | "down",
): Promise<PedigreeNode[]> {
  const links = await allParentOfEdges(pool);
  return walkLineage(
    links.filter((link) => !NOT_DESCENT.has(link.parentage)),
    personId,
    direction,
    25,
  );
}

export interface TreeEdge {
  parentId: string;
  childId: string;
  parentage: Parentage;
}

export interface TreeGraph {
  personIds: string[];
  parentEdges: TreeEdge[];
  /** Undirected, each pair reported once. */
  spouseEdges: Array<[string, string]>;
  /**
   * Who we actually asked "who are your parents" / "who are your children" —
   * as opposed to merely appearing in `personIds` because someone else's
   * query happened to mention them. The walk is asymmetric: an ancestor's
   * *parents* are verified (the walk keeps going up from them) but their
   * *other* children — the root's aunts and uncles — never are, and the
   * mirror image holds for descendants. A person reached only via
   * `spouseEdges` (an in-law with no `PARENT_OF` edge of their own in this
   * tree) is asked neither. The tree view uses this to decide whether an
   * "Add father" / "Add child" action is safe to offer (we know the slot is
   * really empty) versus whether to offer "load more" instead (we simply
   * never looked).
   */
  parentsKnownIds: string[];
  childrenKnownIds: string[];
}

/**
 * Everyone and every edge needed to render a tree centered on `personId` for
 * the tree view: ancestors up to `ancestorGenerations`, descendants down to
 * `descendantGenerations`, and the spouses of everyone collected (so a couple
 * who are both blood relatives, or where only one side is, still render next
 * to each other) — see docs/FEATURES.md's "Tree & visualization" entry.
 *
 * Reads every link in two queries and walks them in memory — see
 * `ancestorsByGeneration` for why.
 */
export async function treeAround(
  pool: Pool,
  personId: string,
  ancestorGenerations: number,
  descendantGenerations: number,
): Promise<TreeGraph> {
  const [parentLinks, spouseLinks] = await Promise.all([
    allParentOfEdges(pool),
    allSpouseOfEdges(pool),
  ]);
  return treeFrom(parentLinks, spouseLinks, personId, ancestorGenerations, descendantGenerations);
}

/** `treeAround`, given the graph's links. */
export function treeFrom(
  parentLinks: readonly TreeEdge[],
  spouseLinks: ReadonlyArray<{ aId: string; bId: string }>,
  personId: string,
  ancestorGenerations: number,
  descendantGenerations: number,
): TreeGraph {
  const up = walkLineage(parentLinks, personId, "up", ancestorGenerations);
  const down = walkLineage(parentLinks, personId, "down", descendantGenerations);
  // The last generation reached was found, but not asked for its own links.
  const askedIn = (nodes: PedigreeNode[], generations: number): string[] =>
    generations < 1
      ? []
      : [
          personId,
          ...nodes.filter((node) => node.generation < generations).map((node) => node.personId),
        ];

  const collected = new Set([personId, ...[...up, ...down].map((node) => node.personId)]);
  const personIds = new Set(collected);
  const spouseEdges = new Map<string, [string, string]>();
  for (const { aId, bId } of spouseLinks) {
    if (!collected.has(aId) && !collected.has(bId)) continue;
    spouseEdges.set([aId, bId].toSorted().join("|"), [aId, bId]);
    personIds.add(aId).add(bId);
  }

  // Every link between two people collected, not just the ones walked: a
  // spouse picked up beside the root would otherwise look childless.
  const parentEdges = new Map<string, TreeEdge>();
  for (const link of parentLinks) {
    if (personIds.has(link.parentId) && personIds.has(link.childId)) {
      parentEdges.set(`${link.parentId}->${link.childId}`, link);
    }
  }

  return {
    personIds: [...personIds],
    parentEdges: [...parentEdges.values()],
    spouseEdges: [...spouseEdges.values()],
    parentsKnownIds: askedIn(up, ancestorGenerations),
    childrenKnownIds: askedIn(down, descendantGenerations),
  };
}

/** Runs relational and graph writes together so the two halves cannot diverge. */
export async function inGraphTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await prepareAgeClient(client);
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
