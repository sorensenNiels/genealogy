import { z } from "zod";

import type { Language } from "./profile.js";

/**
 * Which dropdown a configurable option belongs to. The set of topics itself
 * is fixed code, not user-configurable — each one is wired to a specific
 * column (or, for `parentage`, a graph edge property) and, in a couple of
 * cases, real validation logic. Only the *options within* a topic are
 * editable at runtime; see `packages/db/src/schema.ts`'s `configurableOptions`
 * table.
 */
export const configurableTopicSchema = z.enum([
  "event_type",
  "name_variant_type",
  "confidence",
  "union_status",
  "parentage",
  "research_note_type",
  "association_role",
  "household_position",
]);
export type ConfigurableTopic = z.infer<typeof configurableTopicSchema>;

export const TOPIC_LABELS: Record<ConfigurableTopic, string> = {
  event_type: "Life event types",
  name_variant_type: "Alternate name types",
  confidence: "Citation confidence levels",
  union_status: "Spouse union statuses",
  parentage: "Parent relationship types",
  research_note_type: "Research note types",
  association_role: "Roles and relations to other people",
  household_position: "Census household positions",
};

export const configurableOptionIdSchema = z.uuid();
export type ConfigurableOptionId = z.infer<typeof configurableOptionIdSchema>;

export const configurableOptionSchema = z.object({
  id: configurableOptionIdSchema,
  topic: configurableTopicSchema,
  key: z.string(),
  label: z.string(),
  /** The Danish label; null shows `label` (English) instead. */
  labelDa: z.string().nullable(),
  sortOrder: z.number().int(),
  isProtected: z.boolean(),
});
export type ConfigurableOption = z.infer<typeof configurableOptionSchema>;

/**
 * An option's label in the given UI language — the Danish one when there is
 * one, otherwise `label`, so an option an admin added with only an English
 * label still shows something in Danish.
 */
export function optionLabel(
  option: { label: string; labelDa?: string | null },
  language: Language,
): string {
  return language === "da" && option.labelDa ? option.labelDa : option.label;
}

/** Blank means "no Danish label", stored as null so `optionLabel` falls back. */
const optionalDanishLabelSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable();

/**
 * `key` doubles as the value stored on every row that references it (an
 * event's `eventType`, a citation's `confidence`, ...), so it's restricted to
 * what a plain identifier can hold and — unlike `label` — never changes after
 * creation. Renaming it would silently orphan existing data; add a new option
 * and retire the old one instead.
 */
const configurableOptionKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_]*$/, "lowercase letters, numbers and underscores, starting with a letter");

export const addConfigurableOptionSchema = z.object({
  topic: configurableTopicSchema,
  key: configurableOptionKeySchema,
  label: z.string().trim().min(1),
  labelDa: optionalDanishLabelSchema.optional(),
});
export type AddConfigurableOption = z.infer<typeof addConfigurableOptionSchema>;

export const updateConfigurableOptionSchema = z.object({
  id: configurableOptionIdSchema,
  label: z.string().trim().min(1).optional(),
  labelDa: optionalDanishLabelSchema.optional(),
  sortOrder: z.number().int().optional(),
});
export type UpdateConfigurableOption = z.infer<typeof updateConfigurableOptionSchema>;

export const moveConfigurableOptionSchema = z.object({
  id: configurableOptionIdSchema,
  direction: z.enum(["up", "down"]),
});
export type MoveConfigurableOption = z.infer<typeof moveConfigurableOptionSchema>;
