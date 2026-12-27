import type { TreeSettings } from "@genealogy/core";
import { select, type Selection } from "d3-selection";
import {
  createCoupleAssembler,
  isHorizontalDirection,
  type CoreTheme,
  type LayoutResult,
  type MeasuredNode,
  type NodePlugin,
} from "topola";

import type { TreeCard } from "./topola-data";

/** What a card shows for one person — built by the host page from our own rows (`treeCard`), not from topola's GEDCOM fields. */
export type CardInfo = TreeCard;

/** The card itself. Fixed, so topola never has to measure text (see `createTreeChart`). */
export const CARD_WIDTH = 248;
export const CARD_HEIGHT = 72;
/**
 * Each card reports a box this much bigger on every side than it draws.
 * With only topola's own gaps between boxes (15px across, 34px between
 * generations) cards sat almost on top of each other, and partners have no
 * gap at all; the padding is how we get room to breathe. Lines still
 * meet the cards: they run to the box centres, under the opaque cards.
 */
const PAD_X = 14;
const PAD_Y = 10;
const BOX_WIDTH = CARD_WIDTH + PAD_X * 2;
const BOX_HEIGHT = CARD_HEIGHT + PAD_Y * 2;
const PHOTO_SIZE = 52;
const INSET = 10;
/** Photo on the left, text after it. */
const TEXT_X = INSET + PHOTO_SIZE + 12;
const TEXT_WIDTH = CARD_WIDTH - TEXT_X - INSET;
/** The gender badge over the photo's bottom-right corner. */
const BADGE_RADIUS = 9;
/** The "+" (add a relative) at the bottom of a card. */
const ADD_RADIUS = 11;
/** Shared by every card — clip paths are in each card's own coordinates, so one definition serves all. */
export const TEXT_CLIP_ID = "tree-card-text-clip";
export const PHOTO_CLIP_ID = "tree-card-photo-clip";
export const CARD_RADIUS = 10;
export const PHOTO_X = INSET;
export const PHOTO_Y = (CARD_HEIGHT - PHOTO_SIZE) / 2;
export const TEXT_CLIP = { x: TEXT_X, y: 0, width: TEXT_WIDTH, height: CARD_HEIGHT };
export const PHOTO_CLIP = { x: PHOTO_X, y: PHOTO_Y, width: PHOTO_SIZE, height: PHOTO_SIZE };

/** Rough ellipsis before the clip path takes over, so a long name ends in "…" rather than mid-letter. */
function truncate(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
}

const GENDER_CLASS = { M: "male", F: "female", U: "unknown" } as const;

/** A card's centre, in the coordinates of the svg topola draws into. */
export interface CardPosition {
  x: number;
  y: number;
}

/** What the renderer reads and reports — `createTreeChart` passes closures over its current state, so it's always current. */
export interface CardRendererHooks {
  cardFor: (id: string) => CardInfo | undefined;
  /** The text for the line between two partners ("⚭ 1874"), or null for none. */
  marriageLabel: (aId: string, bId: string) => string | null;
  /** Read at draw time, so a settings change shows on the next render. */
  settings: () => TreeSettings;
  /** A card was clicked. */
  onSelect: (id: string) => void;
  /** A card was right-clicked, at this point on the page (`clientX`/`clientY`). */
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  /** Whether to draw the "+" at all — editors only, since it changes the tree. */
  canAdd: () => boolean;
  /** A card's "+" was pressed; the point is the button's bottom centre on the page, where its menu opens. */
  onAddMenu: (id: string, clientX: number, clientY: number) => void;
  /** The "+" button's accessible name, e.g. "Add a relative of Anders Jensen". */
  addLabel: (id: string) => string;
}

/** What each `g.indi` element carries as its D3 datum. */
export interface CardDatum {
  id: string;
}

/**
 * Topola's node plug-in for our cards. Its couple assembler puts partners
 * side by side; this says how big a card is, how to draw it, and what goes
 * between partners. There's no `resizeNode`, since a card never changes size.
 */
export function createCardNodePlugin(hooks: CardRendererHooks): NodePlugin {
  const { cardFor, settings } = hooks;
  const couples = createCoupleAssembler<CoreTheme>({
    personBox: {
      namespace: "cards",
      defaultTheme: {},
      // Styling lives in tree-chart.css under `.topola-chart`, with the theme tokens.
      getCss: () => "",
      measureBox: () => ({ width: BOX_WIDTH, height: BOX_HEIGHT }),
      drawBox(group, { personId: id }) {
        const info = cardFor(id);
        const directLine = settings().highlightDirectLine && info?.isDirectLine;
        const card = select(group)
          .append("g")
          .datum<CardDatum>({ id })
          .attr(
            "class",
            `indi ${GENDER_CLASS[info?.gender ?? "U"]}${directLine ? " direct-line" : ""}`,
          )
          .attr("transform", `translate(${PAD_X}, ${PAD_Y})`)
          .on("click", () => hooks.onSelect(id))
          // Right-click selects the card too, then opens its menu instead of
          // the browser's.
          .on("contextmenu", (event: MouseEvent) => {
            event.preventDefault();
            hooks.onSelect(id);
            hooks.onContextMenu(id, event.clientX, event.clientY);
          });
        drawCard(card, info, settings());
        if (hooks.canAdd()) drawAddButton(card, id, hooks);
      },
    },
  });

  return {
    sizeNodes(nodes, ctx) {
      const measured = new Map<string, MeasuredNode>();
      for (const [id, node] of couples.sizeNodes(nodes, ctx)) {
        // Lines run to the middle of the cards, under them, rather than to
        // the edge of the padded box — which would stop short of the card.
        const along = -node.extents.alongBefore / 2;
        const { indiParents, spouseParents, children } = node.anchors;
        measured.set(id, {
          ...node,
          anchors: {
            indiParents: { ...indiParents, along },
            spouseParents: { ...spouseParents, along },
            children: { ...children, along },
          },
        });
      }
      return measured;
    },
    drawNode(group, node, ctx) {
      const { indiId, spouseId } = node;
      if (indiId === undefined || spouseId === undefined) {
        couples.drawNode(group, node, ctx);
        return;
      }
      // A node's (0, 0) is where the partners' boxes meet, on the side
      // towards their children; the line is halfway up the cards.
      const horizontal = isHorizontalDirection(ctx.direction);
      const cx = horizontal ? -BOX_WIDTH / 2 : 0;
      const cy = horizontal ? 0 : -BOX_HEIGHT / 2;
      // A short marriage line in the gap between partners; the line down to
      // their children starts from its middle.
      select(group)
        .append("line")
        .attr("class", "marriage")
        .attr("x1", horizontal ? cx : -PAD_X)
        .attr("x2", horizontal ? cx : PAD_X)
        .attr("y1", horizontal ? -PAD_Y : cy)
        .attr("y2", horizontal ? PAD_Y : cy);
      couples.drawNode(group, node, ctx);
      // After the cards, so the label sits over their inner edges: it's
      // wider than the 28px gap it's centred in (see `drawMarriageLabel`).
      const label = settings().showMarriageYear ? hooks.marriageLabel(indiId, spouseId) : null;
      if (label) drawMarriageLabel(select(group), label, cx, cy);
    },
  };
}

/**
 * Every drawn person's card centre, by id, in the chart's own coordinates.
 * Computed from the layout, not read off the DOM, so it's the final position
 * even while topola is still animating cards into place — and it leaves out
 * cards topola is fading out. A person drawn twice (pedigree collapse) keeps
 * the first, except that the centre person's own node always wins.
 */
export function cardPositions({
  nodes,
  origin: [originX, originY],
}: Pick<LayoutResult, "nodes" | "origin">): Map<string, CardPosition> {
  const positions = new Map<string, CardPosition>();
  for (const node of [...nodes.filter((n) => n.isRoot), ...nodes.filter((n) => !n.isRoot)]) {
    for (const region of node.regions) {
      if (region.kind !== "person" || positions.has(region.id)) continue;
      positions.set(region.id, {
        x: originX + node.x + region.x + region.width / 2,
        y: originY + node.y + region.y + region.height / 2,
      });
    }
  }
  return positions;
}

function drawCard(
  card: Selection<SVGGElement, CardDatum, null, undefined>,
  info: CardInfo | undefined,
  settings: TreeSettings,
) {
  card
    .append("rect")
    .attr("class", "card-bg")
    .attr("width", CARD_WIDTH)
    .attr("height", CARD_HEIGHT)
    .attr("rx", CARD_RADIUS);
  const text = card.append("g").attr("clip-path", `url(#${TEXT_CLIP_ID})`);
  const relation = settings.showRelationshipLabels ? (info?.relation ?? null) : null;
  // The name, then the relationship (smaller, tighter), then up to two
  // detail lines — each row's baseline below the previous, and the whole
  // block centred on the card. With all four rows it still clears the
  // bottom edge (the last baseline lands at ~65 of 72).
  const rows: { className: string; text: string; gap: number }[] = [
    { className: "card-name", text: truncate(info?.name ?? "", 22), gap: 0 },
    ...(relation ? [{ className: "card-relation", text: truncate(relation, 30), gap: 15 }] : []),
    ...(info?.lines ?? []).map((line, index) => ({
      className: "card-meta",
      text: truncate(line, 26),
      gap: index === 0 && !relation ? 18 : 16,
    })),
  ];
  const span = rows.reduce((total, row) => total + row.gap, 0);
  let baseline = (CARD_HEIGHT - span) / 2 + 5;
  for (const row of rows) {
    baseline += row.gap;
    text
      .append("text")
      .attr("class", row.className)
      .attr("x", TEXT_X)
      .attr("y", baseline)
      .text(row.text);
  }

  // With photos turned off in Settings, everyone gets the initials square.
  if (info?.photoUrl && settings.showPhotos) {
    card
      .append("image")
      .attr("x", PHOTO_X)
      .attr("y", PHOTO_Y)
      .attr("width", PHOTO_SIZE)
      .attr("height", PHOTO_SIZE)
      .attr("preserveAspectRatio", "xMidYMid slice")
      .attr("clip-path", `url(#${PHOTO_CLIP_ID})`)
      .attr("href", info.photoUrl);
  } else {
    card
      .append("rect")
      .attr("class", "card-initials-bg")
      .attr("x", PHOTO_X)
      .attr("y", PHOTO_Y)
      .attr("width", PHOTO_SIZE)
      .attr("height", PHOTO_SIZE)
      .attr("rx", CARD_RADIUS);
    card
      .append("text")
      .attr("class", "card-initials")
      .attr("x", PHOTO_X + PHOTO_SIZE / 2)
      .attr("y", PHOTO_Y + PHOTO_SIZE / 2)
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "central")
      .text(info?.initials ?? "");
  }
  if (settings.showMourningBand && info?.isDeceased) drawMourningBand(card);
  if (settings.showGenderBadge && info && info.gender !== "U") {
    drawGenderBadge(card, info.gender);
  }
  if (info?.friendsLabel) drawFriendsBadge(card, info.friendsLabel);
  card
    .append("rect")
    .attr("class", "card-border")
    .attr("width", CARD_WIDTH)
    .attr("height", CARD_HEIGHT)
    .attr("rx", CARD_RADIUS);
}

/**
 * "⚭ 1874" as a small pill centred on the marriage line. The gap between
 * partners is only 28px (`PAD_X` × 2) — too narrow for the text — so the
 * pill overlaps each card's inner edge by up to `INSET`, the margin before
 * the photo on one side and after the text clip on the other; it never
 * covers a photo or a name. Width is estimated from the character count,
 * like `truncate`, so topola never has to measure text.
 */
function drawMarriageLabel(
  node: Selection<SVGGElement, unknown, null, undefined>,
  label: string,
  cx: number,
  cy: number,
) {
  const width = Math.min(PAD_X * 2 + INSET * 2, label.length * 6 + 8);
  const height = 16;
  const group = node
    .append("g")
    .attr("class", "marriage-label")
    .attr("transform", `translate(${cx}, ${cy})`);
  group
    .append("rect")
    .attr("x", -width / 2)
    .attr("y", -height / 2)
    .attr("width", width)
    .attr("height", height)
    .attr("rx", height / 2);
  group
    .append("text")
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "central")
    .text(label);
}

/**
 * A black band across the photo's top-left corner — the mourning ribbon on
 * an old memorial photograph — for someone who has died. Clipped to the
 * photo's rounded square, so it runs edge to edge across the corner.
 */
function drawMourningBand(card: Selection<SVGGElement, CardDatum, null, undefined>) {
  const reach = 22;
  card
    .append("line")
    .attr("class", "card-mourning")
    .attr("x1", PHOTO_X - 4)
    .attr("y1", PHOTO_Y + reach)
    .attr("x2", PHOTO_X + reach)
    .attr("y2", PHOTO_Y - 4)
    .attr("clip-path", `url(#${PHOTO_CLIP_ID})`);
}

/**
 * Lucide's `mars`/`venus` icons (24×24, stroked), so the badge matches the
 * icons used everywhere else in the app. D3 draws the cards, so the icon
 * paths are copied here rather than rendered by lucide-react.
 */
const GENDER_ICON_PATHS = {
  M: ["M16 3h5v5", "m21 3-6.75 6.75", "M4 14a6 6 0 1 0 12 0a6 6 0 1 0-12 0"],
  F: ["M12 15v7", "M9 19h6", "M6 9a6 6 0 1 0 12 0a6 6 0 1 0-12 0"],
} as const;

/** A small gender-coloured disc over the photo's bottom-right corner, ringed in the card colour so it reads as cut out of the photo. */
function drawGenderBadge(
  card: Selection<SVGGElement, CardDatum, null, undefined>,
  gender: "M" | "F",
) {
  const cx = PHOTO_X + PHOTO_SIZE - 3;
  const cy = PHOTO_Y + PHOTO_SIZE - 3;
  const badge = card.append("g").attr("class", "card-gender");
  badge.append("circle").attr("cx", cx).attr("cy", cy).attr("r", BADGE_RADIUS);
  // 24-unit icon scaled to 11px, centred on the disc.
  const scale = 11 / 24;
  const icon = badge
    .append("g")
    .attr("class", "card-gender-icon")
    .attr("transform", `translate(${cx - 5.5}, ${cy - 5.5}) scale(${scale})`);
  for (const d of GENDER_ICON_PATHS[gender]) icon.append("path").attr("d", d);
}

/** Lucide's `users` icon (24×24, stroked) — same reason as `GENDER_ICON_PATHS`. */
const FRIENDS_ICON_PATHS = [
  "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
  "M13 7a4 4 0 1 0-8 0a4 4 0 1 0 8 0",
  "M22 21v-2a4 4 0 0 0-3-3.87",
  "M16 3.13a4 4 0 0 1 0 7.75",
];

/**
 * A small disc over the photo's top-right corner for someone with friends
 * recorded — the gender badge's counterpart at the top, clear of the
 * mourning band on the top-left. Its tooltip says what it means; selecting
 * the card lists the friends in the side panel.
 */
function drawFriendsBadge(card: Selection<SVGGElement, CardDatum, null, undefined>, label: string) {
  const cx = PHOTO_X + PHOTO_SIZE - 3;
  const cy = PHOTO_Y + 3;
  const badge = card.append("g").attr("class", "card-friends");
  badge.append("title").text(label);
  badge.append("circle").attr("cx", cx).attr("cy", cy).attr("r", BADGE_RADIUS);
  const icon = badge
    .append("g")
    .attr("class", "card-friends-icon")
    .attr("transform", `translate(${cx - 5.5}, ${cy - 5.5}) scale(${11 / 24})`);
  for (const d of FRIENDS_ICON_PATHS) icon.append("path").attr("d", d);
}

/**
 * The "+" at the bottom centre of a card: opens a menu to add a parent,
 * sibling or child (see `AddRelativeMenu` on the app's tree page). Shown only
 * on the selected card and the one under the pointer (tree-chart.css), so a chart
 * full of cards isn't a chart full of buttons; on a touch screen, tapping a
 * card selects it, which shows its "+".
 */
function drawAddButton(
  card: Selection<SVGGElement, CardDatum, null, undefined>,
  id: string,
  hooks: CardRendererHooks,
) {
  const label = hooks.addLabel(id);
  const button = card
    .append("g")
    .attr("class", "card-add")
    .attr("transform", `translate(${CARD_WIDTH / 2}, ${CARD_HEIGHT})`)
    .attr("role", "button")
    .attr("aria-label", label)
    .on("click", (event: MouseEvent) => {
      // The card's own click selects it; this opens the add menu instead.
      event.stopPropagation();
      const box = (event.currentTarget as SVGGElement).getBoundingClientRect();
      hooks.onAddMenu(id, box.left + box.width / 2, box.bottom);
    })
    // A double-click on the card re-centres the tree; not from here.
    .on("dblclick", (event: MouseEvent) => event.stopPropagation());
  button.append("title").text(label);
  button.append("circle").attr("r", ADD_RADIUS);
  button.append("path").attr("d", "M-4.5 0 H4.5 M0 -4.5 V4.5");
}
