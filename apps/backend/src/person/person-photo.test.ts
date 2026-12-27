import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { persons } from "@genealogy/db";
import { createTestDatabase, type TestDatabase } from "@genealogy/db/test-database";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { PersonService } from "./person.service.js";
import { generatePublicId } from "./public-id.js";

let test: TestDatabase;
let uploads: string;
let people: PersonService;

beforeAll(async () => {
  test = await createTestDatabase();
  uploads = await mkdtemp(join(tmpdir(), "genealogy-photo-"));
  // Only what the photo methods use.
  people = Object.assign(Object.create(PersonService.prototype) as PersonService, {
    db: test.db,
    pool: test.pool,
    config: { getOrThrow: () => uploads },
  });
}, 60_000);

afterAll(async () => {
  await test?.drop();
  if (uploads) await rm(uploads, { recursive: true, force: true });
});

it("deletes the old photo only once the database has let go of it", async () => {
  const photo = { mimetype: "image/png", buffer: Buffer.from("new") } as never;
  await writeFile(join(uploads, "old.png"), "old");
  const [person] = await test.db
    .insert(persons)
    .values({ publicId: generatePublicId(), given: "A", surname: "Holm", photoPath: "old.png" })
    .returning();
  const id = person!.id;

  await test.db.execute(
    sql`ALTER TABLE persons ADD CONSTRAINT fail_update CHECK (photo_path = 'old.png')`,
  );
  await expect(people.setPhoto(id, photo)).rejects.toThrow(/Failed query: update "persons"/);
  expect(await readdir(uploads)).toContain("old.png");

  // A CHECK lets NULL through, so `removePhoto` needs a stricter one.
  await test.db.execute(sql`ALTER TABLE persons DROP CONSTRAINT fail_update`);
  await test.db.execute(sql`ALTER TABLE persons ALTER COLUMN photo_path SET NOT NULL`);
  await expect(people.removePhoto(id)).rejects.toThrow(/Failed query: update "persons"/);
  expect(await readdir(uploads)).toContain("old.png");

  await test.db.execute(sql`ALTER TABLE persons ALTER COLUMN photo_path DROP NOT NULL`);
  const { photoPath } = await people.setPhoto(id, photo);
  expect(await readdir(uploads)).toContain(photoPath);
  expect(await readdir(uploads)).not.toContain("old.png");
  await people.removePhoto(id);
  expect(await readdir(uploads)).not.toContain(photoPath);
});
