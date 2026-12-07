import { describe, expect, it } from "vitest";

import { consistencyIssues, wholeYears, type ConsistencyPerson } from "./consistency.js";

const RULES = {
  minParentAge: 12,
  maxMotherAge: 55,
  minMarriageAge: 14,
  minBirthSpacingMonths: 8,
  checkPatronymics: true,
};

/** "1850-03-01" as an exact date; "1850" as the whole year; "abt 1850" with no bounds. */
function day(text: string | null) {
  if (text === null) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return { original: text, earliest: text, latest: text };
  if (/^\d{4}$/.test(text)) {
    return { original: text, earliest: `${text}-01-01`, latest: `${text}-12-31` };
  }
  return { original: text, earliest: null, latest: null };
}

function person(
  id: string,
  gender: string,
  dates: { birth?: string; death?: string; burial?: string } = {},
): ConsistencyPerson {
  return {
    id,
    given: id,
    surname: "",
    gender,
    birth: day(dates.birth ?? null),
    death: day(dates.death ?? null),
    burial: day(dates.burial ?? null),
  };
}

const none = { events: [], unions: [], parents: [], children: [], siblings: [] };

/** A sibling, `sameMother` or not. */
const sibling = (
  id: string,
  sameMother: boolean,
  dates: { birth?: string; death?: string } = {},
) => ({ ...person(id, "M", dates), sameMother });

/** The input for one person with just a gender, a surname and a birth. */
const named = (gender: string, surname: string, birth: string) => ({
  ...none,
  person: { ...person("p", gender, { birth }), surname },
});

describe("wholeYears", () => {
  it("counts a year only once the day has come round", () => {
    expect(wholeYears("1850-06-15", "1862-06-14")).toBe(11);
    expect(wholeYears("1850-06-15", "1862-06-15")).toBe(12);
  });
});

describe("consistencyIssues", () => {
  it("finds nothing in a consistent life", () => {
    expect(
      consistencyIssues(
        {
          ...none,
          person: person("p", "F", { birth: "1850-03-01", death: "1920", burial: "1920" }),
          events: [{ eventType: "christening", date: day("1850-03-10") }],
          unions: [{ startDate: day("1872-05-01"), partner: null }],
          parents: [person("mother", "F", { birth: "1825" })],
          children: [person("child", "M", { birth: "1875" })],
        },
        RULES,
      ),
    ).toEqual([]);
  });

  it("flags death before birth and burial before death", () => {
    const kinds = consistencyIssues(
      {
        ...none,
        person: person("p", "M", { birth: "1850", death: "1849-05-01", burial: "1849-04-01" }),
      },
      RULES,
    ).map((issue) => issue.kind);
    expect(kinds).toEqual(["deathBeforeBirth", "burialBeforeDeath"]);
  });

  it("gives a vague or unparsed date the benefit of the doubt", () => {
    // Born some time in 1850, died 1 Jan 1850: could be the same day.
    expect(
      consistencyIssues(
        { ...none, person: person("p", "M", { birth: "1850", death: "1850-01-01" }) },
        RULES,
      ),
    ).toEqual([]);
    expect(
      consistencyIssues(
        { ...none, person: person("p", "M", { birth: "abt 1850", death: "1700" }) },
        RULES,
      ),
    ).toEqual([]);
  });

  it("flags events before birth and after burial, but not a burial itself", () => {
    const issues = consistencyIssues(
      {
        ...none,
        person: person("p", "M", { birth: "1850", burial: "1900-06-01" }),
        events: [
          { eventType: "residence", date: day("1845") },
          { eventType: "occupation", date: day("1905") },
          { eventType: "cremation", date: day("1900-06-02") },
        ],
      },
      RULES,
    );
    expect(issues).toEqual([
      { kind: "eventBeforeBirth", eventType: "residence" },
      { kind: "eventAfterBurial", eventType: "occupation" },
    ]);
  });

  it("flags a marriage too young, before birth, or after burial", () => {
    const partner = { id: "q", given: "Q", surname: "" };
    expect(
      consistencyIssues(
        {
          ...none,
          person: person("p", "F", { birth: "1850-06-01", burial: "1900" }),
          unions: [
            { startDate: day("1860-01-01"), partner },
            { startDate: day("1849"), partner: null },
            { startDate: day("1905"), partner: null },
          ],
        },
        RULES,
      ),
    ).toEqual([
      { kind: "marriedTooYoung", age: 9, relative: partner },
      { kind: "eventBeforeBirth", eventType: "marriage" },
      { kind: "eventAfterBurial", eventType: "marriage" },
    ]);
  });

  it("checks the person against their parents", () => {
    const issues = consistencyIssues(
      {
        ...none,
        person: person("child", "M", { birth: "1880-06-01" }),
        parents: [
          person("young father", "M", { birth: "1872-01-01", death: "1878" }),
          person("old mother", "F", { birth: "1820", burial: "1879" }),
        ],
      },
      RULES,
    );
    expect(issues.map((issue) => issue.kind)).toEqual([
      "parentTooYoung",
      "bornLongAfterFatherDied",
      "motherTooOld",
      "bornAfterMotherDied",
    ]);
    expect(issues[0]).toMatchObject({ age: 8, relative: { id: "young father" } });
  });

  it("allows a child born within a year of the father's death", () => {
    expect(
      consistencyIssues(
        {
          ...none,
          person: person("child", "F", { birth: "1880-08-01" }),
          parents: [person("father", "M", { birth: "1850", death: "1879-12-01" })],
        },
        RULES,
      ),
    ).toEqual([]);
  });

  it("reads the same facts from the parent's side", () => {
    const issues = consistencyIssues(
      {
        ...none,
        person: person("mother", "F", { birth: "1870-01-01", death: "1890-01-01" }),
        children: [
          person("early", "M", { birth: "1880-06-01" }),
          person("late", "F", { birth: "1891" }),
        ],
      },
      RULES,
    );
    expect(issues).toEqual([
      {
        kind: "childWhileTooYoung",
        age: 10,
        relative: { id: "early", given: "early", surname: "" },
      },
      { kind: "childAfterDeath", relative: { id: "late", given: "late", surname: "" } },
    ]);
  });

  it("turns a check off at 0", () => {
    expect(
      consistencyIssues(
        {
          ...none,
          person: person("child", "M", { birth: "1880" }),
          parents: [person("mother", "F", { birth: "1872" })],
        },
        { ...RULES, minParentAge: 0 },
      ),
    ).toEqual([]);
  });

  it("flags a marriage after the partner died", () => {
    const partner = { id: "q", given: "Q", surname: "", death: day("1870-03-01"), burial: null };
    expect(
      consistencyIssues(
        {
          ...none,
          person: person("p", "M", { birth: "1840" }),
          unions: [{ startDate: day("1871"), partner }],
        },
        RULES,
      ),
    ).toEqual([
      { kind: "marriedAfterPartnerDied", relative: { id: "q", given: "Q", surname: "" } },
    ]);
  });

  describe("siblings", () => {
    it("flags two births to one mother too close together", () => {
      expect(
        consistencyIssues(
          {
            ...none,
            person: person("p", "F", { birth: "1850-03-01", death: "1900" }),
            siblings: [sibling("s", true, { birth: "1850-09-01", death: "1900" })],
          },
          RULES,
        ),
      ).toEqual([
        { kind: "birthsTooClose", months: 6, relative: { id: "s", given: "s", surname: "" } },
      ]);
    });

    it("leaves twins, other mothers and vague dates alone", () => {
      for (const [birth, sameMother] of [
        ["1850-03-02", true], // twins, a day apart
        ["1850-09-01", false], // only the father in common
        ["1850", true], // could be any day of 1850
      ] as const) {
        expect(
          consistencyIssues(
            {
              ...none,
              person: person("p", "F", { birth: "1850-03-01", death: "1900" }),
              siblings: [sibling("s", sameMother, { birth, death: "1900" })],
            },
            RULES,
          ),
        ).toEqual([]);
      }
    });

    it("flags a sibling of the same name while both lived, from either side", () => {
      const older = { ...person("older", "M", { birth: "1850-01-01" }), given: "Jens Peter" };
      const younger = {
        ...person("younger", "M", { birth: "1853-01-01" }),
        given: "jens  peter",
      };
      expect(
        consistencyIssues(
          { ...none, person: older, siblings: [{ ...younger, sameMother: false }] },
          RULES,
        ),
      ).toMatchObject([{ kind: "sameNameAsSibling", relative: { id: "younger" } }]);
      expect(
        consistencyIssues(
          { ...none, person: younger, siblings: [{ ...older, sameMother: false }] },
          RULES,
        ),
      ).toMatchObject([{ kind: "sameNameAsSibling", relative: { id: "older" } }]);
    });

    it("lets a child be named after a sibling who had died", () => {
      const older = { ...person("older", "M", { birth: "1850", death: "1851" }), given: "Jens" };
      const younger = { ...person("younger", "M", { birth: "1852" }), given: "Jens" };
      expect(
        consistencyIssues(
          { ...none, person: younger, siblings: [{ ...older, sameMother: true }] },
          RULES,
        ),
      ).toEqual([]);
    });
  });

  describe("patronymics", () => {
    it("flags a daughter's name on a man at any date", () => {
      expect(consistencyIssues(named("M", "Sørensdatter", "1900"), RULES)).toEqual([
        { kind: "femalePatronymic", word: "Sørensdatter" },
      ]);
    });

    it("flags a son's name on a woman only before 1800", () => {
      expect(consistencyIssues(named("F", "Ane Pedersen", "1780"), RULES)).toEqual([
        { kind: "malePatronymic", word: "Pedersen" },
      ]);
      expect(consistencyIssues(named("F", "Pedersen", "1850"), RULES)).toEqual([]);
      expect(consistencyIssues(named("F", "Pedersen", "abt 1780"), RULES)).toEqual([]);
    });

    it("ignores names that only look like an ending, and can be turned off", () => {
      expect(consistencyIssues(named("M", "Sen", "1900"), RULES)).toEqual([]);
      expect(consistencyIssues(named("M", "Datter", "1900"), RULES)).toEqual([]);
      expect(
        consistencyIssues(named("M", "Hansdatter", "1900"), { ...RULES, checkPatronymics: false }),
      ).toEqual([]);
    });
  });
});
