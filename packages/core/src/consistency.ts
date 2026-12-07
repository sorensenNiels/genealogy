import type { HistoricalDate } from "./person.js";

/**
 * Consistency warnings: facts about a person and their family that can't
 * all be true — death before birth, a mother aged 9, a child born a year
 * after their mother's burial. Each check only fires when *no* reading of
 * the dates works: dates are compared on their bounds (`earliest`/`latest`),
 * so "abt 1850" or "1850–1855" gives every benefit of the doubt, and a date
 * that didn't parse (no bounds) is never flagged. Mistyped imports are what
 * this is for, not vague records.
 *
 * Pure, so the person page computes its own warnings from what it already
 * loaded and the Tools report runs the same rules over the whole tree.
 */

/** The limits, from Settings → Person page. 0 turns a check off. */
export interface ConsistencyRules {
  /** Youngest a parent can plausibly be at a child's birth. */
  minParentAge: number;
  /** Oldest a mother can plausibly be at a child's birth. */
  maxMotherAge: number;
  /** Youngest a person can plausibly marry. */
  minMarriageAge: number;
  /** Fewest months between two births to one mother (twins aside). */
  minBirthSpacingMonths: number;
  /** Whether a patronymic that names the other sex ("-datter" on a man) is flagged. */
  checkPatronymics: boolean;
}

export interface ConsistencyPerson {
  id: string;
  given: string;
  surname: string;
  gender: string;
  birth: HistoricalDate | null;
  death: HistoricalDate | null;
  burial: HistoricalDate | null;
}

export interface ConsistencyInput {
  person: ConsistencyPerson;
  /** The person's own life events, birth/death/burial included or not — those types are skipped here. */
  events: ReadonlyArray<{ eventType: string; date: HistoricalDate | null }>;
  unions: ReadonlyArray<{
    startDate: HistoricalDate | null;
    /** With their death and burial when known, for "married after the partner died". */
    partner:
      | (ConsistencyRelative & { death?: HistoricalDate | null; burial?: HistoricalDate | null })
      | null;
  }>;
  /** Birth parents only (`isBirthParentage`) — an adoptive or step-parent's age says nothing about a birth. */
  parents: readonly ConsistencyPerson[];
  /** The person's birth children; leave empty to check only the person as a child (the tree-wide report does, so a pair isn't reported twice). */
  children: readonly ConsistencyPerson[];
  /**
   * Anyone sharing a birth parent with the person, `sameMother` when that
   * includes a birth mother — the birth-spacing check needs one mother,
   * the same-name check any shared parent. The sibling checks read the same
   * from either side, so the tree-wide report passes each pair once.
   */
  siblings: ReadonlyArray<ConsistencyPerson & { sameMother: boolean }>;
}

export interface ConsistencyRelative {
  id: string;
  given: string;
  surname: string;
}

export type ConsistencyIssue =
  | { kind: "deathBeforeBirth" }
  | { kind: "burialBeforeDeath" }
  | { kind: "eventBeforeBirth"; eventType: string }
  | { kind: "eventAfterBurial"; eventType: string }
  | { kind: "marriedTooYoung"; age: number; relative: ConsistencyRelative | null }
  /** As the child: a parent was at most `age` at this person's birth. */
  | { kind: "parentTooYoung"; age: number; relative: ConsistencyRelative }
  | { kind: "motherTooOld"; age: number; relative: ConsistencyRelative }
  | { kind: "bornAfterMotherDied"; relative: ConsistencyRelative }
  | { kind: "bornLongAfterFatherDied"; relative: ConsistencyRelative }
  /** As the parent: this person was at most `age` when `relative` was born. */
  | { kind: "childWhileTooYoung"; age: number; relative: ConsistencyRelative }
  | { kind: "childWhileTooOld"; age: number; relative: ConsistencyRelative }
  | { kind: "childAfterDeath"; relative: ConsistencyRelative }
  | { kind: "marriedAfterPartnerDied"; relative: ConsistencyRelative }
  /** Born at most `months` apart from a child of the same mother, and not as twins. */
  | { kind: "birthsTooClose"; months: number; relative: ConsistencyRelative }
  /** The same given name as a sibling, with both alive at once by what's recorded. */
  | { kind: "sameNameAsSibling"; relative: ConsistencyRelative }
  /** Recorded as male, but `word` is a daughter's patronymic ("Sørensdatter"). */
  | { kind: "femalePatronymic"; word: string }
  /** Recorded as female and born before 1800, but `word` is a son's patronymic ("Sørensen"). */
  | { kind: "malePatronymic"; word: string };

export type ConsistencyIssueKind = ConsistencyIssue["kind"];

/**
 * Whether a parent link's parentage counts for the birth checks: "birth",
 * and "unknown" — what a link made without saying is, and in practice
 * nearly always a birth parent. Adopted, step and foster parents don't.
 */
export function isBirthParentage(parentage: string): boolean {
  return parentage === "birth" || parentage === "unknown";
}

/** Events that belong after death and before birth by nature, so never flagged against them. */
const AFTER_BURIAL_OK = new Set(["burial", "cremation", "death"]);
const VITAL_TYPES = new Set(["birth", "death", "burial"]);

const earliestOf = (date: HistoricalDate | null) => date?.earliest ?? date?.latest ?? null;
const latestOf = (date: HistoricalDate | null) => date?.latest ?? date?.earliest ?? null;

/** Whole years from one ISO day to another (negative if `to` is first). */
export function wholeYears(from: string, to: string): number {
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  return to.slice(5) < from.slice(5) ? years - 1 : years;
}

/** Whole months from one ISO day to another. */
function wholeMonths(from: string, to: string): number {
  const months =
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    (Number(to.slice(5, 7)) - Number(from.slice(5, 7)));
  return to.slice(8) < from.slice(8) ? months - 1 : months;
}

/** Days from one ISO day to another. */
function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/** An ISO day `years` later — for a father's death, plus the months a birth can follow it. */
function plusYears(iso: string, years: number): string {
  return `${String(Number(iso.slice(0, 4)) + years).padStart(4, "0")}${iso.slice(4)}`;
}

/**
 * The oldest someone born `birth` can have been on `day` — the widest
 * reading of both dates. Null when either has no bounds.
 */
function maxAgeAt(birth: HistoricalDate | null, day: HistoricalDate | null): number | null {
  const born = earliestOf(birth);
  const at = latestOf(day);
  return born && at ? wholeYears(born, at) : null;
}

/** The youngest someone born `birth` can have been on `day`. */
function minAgeAt(birth: HistoricalDate | null, day: HistoricalDate | null): number | null {
  const born = latestOf(birth);
  const at = earliestOf(day);
  return born && at ? wholeYears(born, at) : null;
}

/** Whether `a` certainly ended before `b` began. */
function certainlyBefore(a: HistoricalDate | null, b: HistoricalDate | null): boolean {
  const end = latestOf(a);
  const start = earliestOf(b);
  return end !== null && start !== null && end < start;
}

/**
 * Twins can be born a day or two apart, rarely more; two births at least
 * this many days apart are certainly two pregnancies.
 */
const TWIN_DAYS = 14;

/**
 * The most months two births can be apart, when they are certainly two
 * pregnancies — else null. Tried both ways round, since vague dates don't
 * always say which child came first.
 */
function separateBirthsWithin(a: HistoricalDate | null, b: HistoricalDate | null): number | null {
  for (const [first, second] of [
    [a, b],
    [b, a],
  ] as const) {
    const firstEarliest = earliestOf(first);
    const firstLatest = latestOf(first);
    const secondEarliest = earliestOf(second);
    const secondLatest = latestOf(second);
    if (!firstEarliest || !firstLatest || !secondEarliest || !secondLatest) return null;
    if (daysBetween(firstLatest, secondEarliest) >= TWIN_DAYS) {
      return wholeMonths(firstEarliest, secondLatest);
    }
  }
  return null;
}

/** The given name as compared for siblings: case and spacing aside. */
function givenKey(given: string): string {
  return given.trim().toLocaleLowerCase("da").replace(/\s+/g, " ");
}

/**
 * Whether `older` was certainly born first and, by what's recorded, was
 * still alive when `younger` was born: no death or burial at all, or one
 * certainly after the birth. Families reused a dead child's name (a
 * necronym), so this usually means the death is missing — or one person
 * was entered twice.
 */
function bothAlive(older: ConsistencyPerson, younger: ConsistencyPerson): boolean {
  if (!certainlyBefore(older.birth, younger.birth)) return false;
  const end = older.death ?? older.burial;
  return end === null || certainlyBefore(younger.birth, end);
}

/*
 * Scandinavian patronymics: "Sørensdatter" is "Søren's daughter",
 * "Sørensen" "Søren's son". Only whole words with something before the
 * ending count, so "Datter" or "Sen" alone don't.
 */
const DAUGHTER_ENDING = /^\p{L}{2,}(datter|dotter|dóttir|dottir)$/iu;
const SON_ENDING = /^\p{L}{2,}(sen|søn|sson)$/iu;
/**
 * A daughter's patronymic never became a fixed surname, so it says "female"
 * at any date. A son's did — after the 1828 name law, slowly — and a woman
 * recorded under a married name is a "-sen" too, so a woman is only flagged
 * when born certainly before 1800.
 */
const FIXED_SURNAMES_FROM = "1800-01-01";

function patronymicIssue(person: ConsistencyPerson): ConsistencyIssue | null {
  const words = person.surname.split(/[\s-]+/).filter(Boolean);
  if (person.gender === "M") {
    const word = words.find((candidate) => DAUGHTER_ENDING.test(candidate));
    return word ? { kind: "femalePatronymic", word } : null;
  }
  const born = latestOf(person.birth);
  if (person.gender === "F" && born !== null && born < FIXED_SURNAMES_FROM) {
    const word = words.find((candidate) => SON_ENDING.test(candidate));
    return word ? { kind: "malePatronymic", word } : null;
  }
  return null;
}

const ref = (person: ConsistencyRelative): ConsistencyRelative => ({
  id: person.id,
  given: person.given,
  surname: person.surname,
});

/**
 * The parent-and-child checks for one pair, from either side — the same
 * facts read as "parentTooYoung" on the child's page and
 * "childWhileTooYoung" on the parent's.
 */
function pairIssues(
  parent: ConsistencyPerson,
  child: ConsistencyPerson,
  rules: ConsistencyRules,
): { kind: "tooYoung" | "tooOld" | "afterMotherDied" | "longAfterFatherDied"; age?: number }[] {
  const found: {
    kind: "tooYoung" | "tooOld" | "afterMotherDied" | "longAfterFatherDied";
    age?: number;
  }[] = [];
  if (rules.minParentAge > 0) {
    const age = maxAgeAt(parent.birth, child.birth);
    if (age !== null && age < rules.minParentAge) found.push({ kind: "tooYoung", age });
  }
  if (rules.maxMotherAge > 0 && parent.gender === "F") {
    const age = minAgeAt(parent.birth, child.birth);
    if (age !== null && age > rules.maxMotherAge) found.push({ kind: "tooOld", age });
  }
  if (parent.gender === "F" && certainlyBefore(parent.death ?? parent.burial, child.birth)) {
    found.push({ kind: "afterMotherDied" });
  }
  // A father can die before the birth; a year covers any pregnancy.
  const fatherDied = latestOf(parent.death ?? parent.burial);
  const born = earliestOf(child.birth);
  if (parent.gender === "M" && fatherDied && born && plusYears(fatherDied, 1) < born) {
    found.push({ kind: "longAfterFatherDied" });
  }
  return found;
}

/** Everything about `input.person` that can't all be true, under `rules`. */
export function consistencyIssues(
  input: ConsistencyInput,
  rules: ConsistencyRules,
): ConsistencyIssue[] {
  const { person } = input;
  const issues: ConsistencyIssue[] = [];

  if (certainlyBefore(person.death, person.birth)) issues.push({ kind: "deathBeforeBirth" });
  if (certainlyBefore(person.burial, person.death)) issues.push({ kind: "burialBeforeDeath" });

  for (const event of input.events) {
    if (VITAL_TYPES.has(event.eventType)) continue;
    if (certainlyBefore(event.date, person.birth)) {
      issues.push({ kind: "eventBeforeBirth", eventType: event.eventType });
    }
    if (!AFTER_BURIAL_OK.has(event.eventType) && certainlyBefore(person.burial, event.date)) {
      issues.push({ kind: "eventAfterBurial", eventType: event.eventType });
    }
  }

  if (rules.checkPatronymics) {
    const issue = patronymicIssue(person);
    if (issue) issues.push(issue);
  }

  for (const union of input.unions) {
    if (
      union.partner &&
      certainlyBefore(union.partner.death ?? union.partner.burial ?? null, union.startDate)
    ) {
      issues.push({ kind: "marriedAfterPartnerDied", relative: ref(union.partner) });
    }
    if (certainlyBefore(union.startDate, person.birth)) {
      issues.push({ kind: "eventBeforeBirth", eventType: "marriage" });
      continue;
    }
    if (certainlyBefore(person.burial, union.startDate)) {
      issues.push({ kind: "eventAfterBurial", eventType: "marriage" });
    }
    if (rules.minMarriageAge > 0) {
      const age = maxAgeAt(person.birth, union.startDate);
      if (age !== null && age < rules.minMarriageAge) {
        issues.push({
          kind: "marriedTooYoung",
          age,
          relative: union.partner && ref(union.partner),
        });
      }
    }
  }

  for (const parent of input.parents) {
    for (const found of pairIssues(parent, person, rules)) {
      const relative = ref(parent);
      if (found.kind === "tooYoung")
        issues.push({ kind: "parentTooYoung", age: found.age!, relative });
      else if (found.kind === "tooOld")
        issues.push({ kind: "motherTooOld", age: found.age!, relative });
      else if (found.kind === "afterMotherDied")
        issues.push({ kind: "bornAfterMotherDied", relative });
      else issues.push({ kind: "bornLongAfterFatherDied", relative });
    }
  }

  for (const child of input.children) {
    for (const found of pairIssues(person, child, rules)) {
      const relative = ref(child);
      if (found.kind === "tooYoung")
        issues.push({ kind: "childWhileTooYoung", age: found.age!, relative });
      else if (found.kind === "tooOld")
        issues.push({ kind: "childWhileTooOld", age: found.age!, relative });
      else issues.push({ kind: "childAfterDeath", relative });
    }
  }

  for (const sibling of input.siblings) {
    if (sibling.id === person.id) continue;
    const relative = ref(sibling);
    if (sibling.sameMother && rules.minBirthSpacingMonths > 0) {
      const months = separateBirthsWithin(person.birth, sibling.birth);
      if (months !== null && months < rules.minBirthSpacingMonths) {
        issues.push({ kind: "birthsTooClose", months, relative });
      }
    }
    const given = givenKey(person.given);
    if (
      given !== "" &&
      given === givenKey(sibling.given) &&
      (bothAlive(person, sibling) || bothAlive(sibling, person))
    ) {
      issues.push({ kind: "sameNameAsSibling", relative });
    }
  }

  return issues;
}
