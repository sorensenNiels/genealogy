import { defaultPersonSettings, type ViewerLivingDetail } from "@genealogy/core";
import { persons, personsWithVitals, personEvents, user, userProfiles } from "@genealogy/db";
import { createTestDatabase, type TestDatabase } from "@genealogy/db/test-database";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { generatePublicId } from "../person/public-id.js";
import { SettingsService } from "../settings/settings.service.js";
import { PersonRedactor, type Viewer } from "./person-redactor.js";

const viewer: Viewer = { role: "viewer", userId: "viewer" };

describe("PersonRedactor", () => {
  let test: TestDatabase;
  let settings: SettingsService;
  let redactor: PersonRedactor;
  let living: string;
  let dead: string;
  let self: string;

  const rows = () => personsWithVitals(test.db);
  const seenBy = async (who: Viewer, id: string) =>
    (await redactor.people(who, await rows())).find((row) => row.id === id)!;
  const showLiving = (viewerLivingDetail: ViewerLivingDetail) =>
    settings.updatePersonSettings({ ...defaultPersonSettings, viewerLivingDetail });

  beforeAll(async () => {
    test = await createTestDatabase();
    settings = new SettingsService(test.db, test.pool);
    redactor = new PersonRedactor(test.db, settings);
    const secret = { surname: "Holm", notes: "secret", photoPath: "face.jpg" };
    const added = await test.db
      .insert(persons)
      .values([
        { publicId: generatePublicId(), given: "Living", isLiving: true, ...secret },
        { publicId: generatePublicId(), given: "Dead", isLiving: false, ...secret },
        { publicId: generatePublicId(), given: "Self", isLiving: true, ...secret },
      ])
      .returning({ id: persons.id });
    [living, dead, self] = added.map((row) => row.id) as [string, string, string];
    await test.db.insert(personEvents).values(
      [living, dead, self].map((personId) => ({
        personId,
        eventType: "birth",
        date: { original: "3 May 1954", earliest: "1954-05-03", latest: "1954-05-03" },
        place: "Ribe",
      })),
    );
    await test.db.insert(user).values({ id: "viewer", name: "V", email: "v@example.com" });
    await test.db.insert(userProfiles).values({ userId: "viewer", personId: self });
  }, 60_000);

  afterAll(() => test?.drop());
  beforeEach(() => showLiving("name"));

  it("leaves a viewer only the name of someone living", async () => {
    expect(await seenBy(viewer, living)).toMatchObject({
      given: "Living",
      surname: "Holm",
      birth: null,
      birthPlace: null,
      notes: null,
      photoPath: null,
      redacted: true,
    });
  });

  it("shows a viewer the dead and themselves in full, and an editor everyone", async () => {
    const full = { notes: "secret", birthPlace: "Ribe", redacted: false };
    expect(await seenBy(viewer, dead)).toMatchObject(full);
    expect(await seenBy(viewer, self)).toMatchObject(full);
    expect(await seenBy({ role: "editor", userId: "editor" }, living)).toMatchObject(full);
  });

  it("follows the setting for how much of a living person shows", async () => {
    await showLiving("nameAndBirthYear");
    const withYear = await seenBy(viewer, living);
    expect(withYear.birth).toEqual({
      original: "1954",
      earliest: "1954-01-01",
      latest: "1954-12-31",
    });
    expect(withYear.birthPlace).toBeNull();

    await showLiving("hidden");
    expect(await seenBy(viewer, living)).toMatchObject({ given: "", surname: "", birth: null });
  });

  it("doesn't even load a living person's lists for a viewer", async () => {
    const load = vi.fn<() => Promise<string[]>>().mockResolvedValue(["event"]);
    expect(await redactor.listFor(viewer, living, load)).toEqual([]);
    expect(load).not.toHaveBeenCalled();
    expect(await redactor.listFor(viewer, dead, load)).toEqual(["event"]);
  });
});
