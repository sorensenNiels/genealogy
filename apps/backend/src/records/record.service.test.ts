import { recordInputSchema, type RecordInput } from "@genealogy/core";
import {
  addParentOf,
  inGraphTransaction,
  parentsOf,
  personEvents,
  persons,
  recordPeople,
  records,
  spousesOf,
  unions,
  upsertPersonNode,
} from "@genealogy/db";
import { createTestDatabase, type TestDatabase } from "@genealogy/db/test-database";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PersonMergeService } from "../person/person-merge.service.js";
import { PersonService } from "../person/person.service.js";
import { generatePublicId } from "../person/public-id.js";
import { SettingsService } from "../settings/settings.service.js";
import { applyLink, RecordService } from "./record.service.js";

const LOOP = "This would make someone their own ancestor";

const marriage = (groom: string, bride: string, id?: string): RecordInput =>
  recordInputSchema.parse({
    id,
    recordType: "marriage",
    people: [
      { role: "groom", name: "Groom", personId: groom },
      { role: "bride", name: "Bride", personId: bride },
    ],
  });
const census = (personId: string, rowId?: string, id?: string): RecordInput =>
  recordInputSchema.parse({
    id,
    recordType: "census",
    censusKey: "dk-1845",
    place: "Ribe",
    people: [{ id: rowId, role: "head", name: "Head", personId }],
  });

/** Records, and the family links and merges that have to stay in step with them. */
describe("records, links and merging", () => {
  let test: TestDatabase;
  let service: RecordService;
  let merges: PersonMergeService;
  let people: PersonService;

  const addPerson = (given: string): Promise<string> =>
    inGraphTransaction(test.pool, async (client) => {
      const {
        rows: [row],
      } = await client.query<{ id: string }>(
        "INSERT INTO persons (public_id, given, surname) VALUES ($1, $2, 'Holm') RETURNING id",
        [generatePublicId(), given],
      );
      await upsertPersonNode(test.pool, row!.id, { client });
      return row!.id;
    });
  const spouses = async (id: string) =>
    (await spousesOf(test.pool, id)).map((node) => node.personId);

  beforeAll(async () => {
    test = await createTestDatabase();
    const { db, pool } = test;
    const config = { getOrThrow: () => "/nonexistent" } as never;
    service = new RecordService(db, pool, new SettingsService(db, pool));
    merges = new PersonMergeService(db, pool, config, service);
    // Only the database and the pool are used by what's tested here.
    people = Object.assign(Object.create(PersonService.prototype) as PersonService, { db, pool });
  }, 60_000);

  afterAll(() => test?.drop());
  beforeEach(async () => {
    await test.db.delete(records);
    await test.db.delete(persons);
  });

  it("takes the spouse link along when a wrong groom is corrected", async () => {
    const [wrong, right, bride] = [
      await addPerson("A"),
      await addPerson("B"),
      await addPerson("C"),
    ];
    const { id } = await service.save(marriage(wrong, bride));
    expect(await spouses(bride)).toEqual([wrong]);

    await service.save(marriage(right, bride, id));
    expect(await spouses(bride)).toEqual([right]);
    expect(await test.db.select().from(unions)).toMatchObject([
      { personAId: right, personBId: bride },
    ]);

    await service.remove(id);
    expect(await spouses(bride)).toEqual([]);
  });

  it("leaves a marriage alone that was there before the record", async () => {
    const [groom, bride] = [await addPerson("A"), await addPerson("B")];
    await people.linkSpouse(groom, bride);
    await test.db.insert(unions).values({ personAId: bride, personBId: groom });

    const { id } = await service.save(marriage(groom, bride));
    await service.remove(id);
    expect(await spouses(groom)).toEqual([bride]);
    expect(await test.db.select().from(unions)).toHaveLength(1);
  });

  it("refuses to make someone their own ancestor, by hand or from a record", async () => {
    const [a, b, c] = [await addPerson("A"), await addPerson("B"), await addPerson("C")];
    await people.linkParent(a, b, "birth");
    await people.linkParent(b, c, "birth");
    await expect(people.linkParent(c, a, "birth")).rejects.toThrow(LOOP);
    await expect(
      inGraphTransaction(test.pool, (client) =>
        applyLink(test.pool, { kind: "parent", parentId: c, childId: a }, "baptism", client),
      ),
    ).rejects.toThrow(LOOP);
    expect(await parentsOf(test.pool, a)).toEqual([]);

    const { id } = await service.save(
      recordInputSchema.parse({
        recordType: "baptism",
        people: [
          { role: "child", name: "A", personId: a },
          { role: "father", name: "C", personId: c },
        ],
      }),
    );
    expect((await service.get(id)).suggestions).toEqual([]);
  });

  it("moves everything to the kept person and doesn't recreate merged events", async () => {
    const [keep, duplicate, child, wife] = [
      await addPerson("Hans"),
      await addPerson("Hans"),
      await addPerson("Child"),
      await addPerson("Wife"),
    ];
    await inGraphTransaction(test.pool, (client) =>
      addParentOf(test.pool, duplicate, child, "birth", { client }),
    );
    // The same census and the same marriage, once on each of the two.
    await service.save(census(keep));
    const { id: censusId } = await service.save(census(duplicate));
    await test.db.insert(unions).values({ personAId: keep, personBId: wife });
    const { id: marriageId } = await service.save(marriage(duplicate, wife));

    await merges.merge(keep, duplicate);

    expect(await test.db.select().from(persons).where(eq(persons.id, duplicate))).toEqual([]);
    expect((await parentsOf(test.pool, child)).map((node) => node.personId)).toEqual([keep]);
    expect(await spouses(keep)).toEqual([wife]);
    expect(await test.db.select().from(personEvents)).toHaveLength(1);
    expect(await test.db.select().from(unions)).toHaveLength(1);

    const [row] = await test.db
      .select()
      .from(recordPeople)
      .where(eq(recordPeople.recordId, censusId));
    await service.save(census(keep, row!.id, censusId));
    expect(await test.db.select().from(personEvents)).toHaveLength(1);

    // The marriage was there before the record, so it outlives it.
    await service.remove(marriageId);
    expect(await test.db.select().from(unions)).toHaveLength(1);
  });

  it("refuses to merge a couple or two people in one line", async () => {
    const [a, b, c] = [await addPerson("A"), await addPerson("B"), await addPerson("C")];
    await people.linkParent(a, b, "birth");
    await people.linkParent(b, c, "birth");
    await expect(merges.merge(a, c)).rejects.toThrow("sameLineage");
    const spouse = await addPerson("D");
    await test.db.insert(unions).values({ personAId: a, personBId: spouse });
    await expect(merges.merge(spouse, a)).rejects.toThrow("directlyRelated");
  });
});
