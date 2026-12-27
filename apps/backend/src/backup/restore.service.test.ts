import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { gzipSync } from "node:zlib";

import { persons, upsertPersonNode } from "@genealogy/db";
import { createTestDatabase } from "@genealogy/db/test-database";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generatePublicId } from "../person/public-id.js";
import { BackupService } from "./backup.service.js";
import { RestoreService } from "./restore.service.js";

// Bigger than a pipe buffer, so an early psql exit really does break the pipe.
const DUMP = `--\n-- PostgreSQL database dump\n--\n${"SELECT 1;\n".repeat(100_000)}`;

describe("RestoreService", () => {
  let dir: string;
  let upload: string;
  let received: string;
  const lock = { acquire: vi.fn<() => Promise<void>>(), release: vi.fn<() => Promise<void>>() };
  const notifications = { create: vi.fn<(input: { title: string }) => Promise<void>>() };

  /** Puts a stand-in `psql` first on PATH. */
  const fakePsql = async (script: string): Promise<void> => {
    await writeFile(join(dir, "psql"), `#!/bin/sh\n${script}\n`);
    await chmod(join(dir, "psql"), 0o755);
  };
  const restore = (file: Buffer): Promise<void> =>
    writeFile(upload, file).then(() =>
      new RestoreService(
        {} as never,
        { getOrThrow: () => "postgres://unused" } as never,
        notifications as never,
        lock as never,
      ).restoreFrom(upload, "user"),
    );

  beforeEach(async () => {
    vi.resetAllMocks();
    dir = await mkdtemp(join(tmpdir(), "restore-test-"));
    upload = join(dir, "upload.sql.gz");
    received = join(dir, "received.sql");
    vi.stubEnv("PATH", `${dir}${delimiter}${process.env.PATH}`);
    await fakePsql(`cat > "${received}"`);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });

  it("sends the whole dump inside one transaction", async () => {
    await restore(gzipSync(DUMP));
    const sql = await readFile(received, "utf8");
    expect(sql.startsWith("BEGIN;\n")).toBe(true);
    expect(sql).toContain(DUMP);
    expect(sql.endsWith("\nCOMMIT;\n")).toBe(true);
    expect(lock.release).toHaveBeenCalledOnce();
  });

  it.each([
    ["a file that isn't gzip", Buffer.from("not gzip")],
    ["a cut-off backup", gzipSync(DUMP).subarray(0, -20)],
    ["a gzip that isn't a backup", gzipSync("hello")],
    ["an empty gzip", gzipSync("")],
    ["an empty file", Buffer.alloc(0)],
  ])("never commits %s", async (_name, file) => {
    await expect(restore(file)).rejects.toThrow("Could not read the uploaded file");
    expect(await readFile(received, "utf8")).not.toContain("COMMIT");
  });

  it("reports psql's own error when it stops early", async () => {
    await fakePsql("echo 'relation is missing' >&2; exit 3");
    await expect(restore(gzipSync(DUMP))).rejects.toThrow("relation is missing");
  });

  it("tells the user when another job holds the lock, without releasing it", async () => {
    lock.acquire.mockRejectedValue(new Error("already running"));
    await expect(restore(gzipSync(DUMP))).rejects.toThrow("already running");
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Database restore failed" }),
    );
    expect(lock.release).not.toHaveBeenCalled();
  });
});

describe("backing up and restoring a real database", () => {
  it("brings back what was there, and a failed restore changes nothing", async () => {
    const test = await createTestDatabase();
    const dir = await mkdtemp(join(tmpdir(), "backup-test-"));
    try {
      const config = {
        getOrThrow: (key: string) => (key === "DATABASE_URL" ? test.url : dir),
      } as never;
      const notifications = { create: () => Promise.resolve() } as never;
      const lock = { acquire: () => Promise.resolve(), release: () => Promise.resolve() } as never;
      const restore = async (file: Buffer): Promise<void> => {
        const path = join(dir, "upload");
        await writeFile(path, file);
        await new RestoreService({} as never, config, notifications, lock).restoreFrom(path, "u");
      };
      const graphSize = async (): Promise<number> =>
        (await test.pool.query("SELECT id FROM family_tree._ag_label_vertex")).rows.length;

      await test.db.insert(persons).values({ publicId: generatePublicId(), given: "Anna" });
      await upsertPersonNode(test.pool, "a");
      await new BackupService({} as never, config, notifications, lock).createDump("u");
      const backup = await readFile(join(dir, (await readdir(dir))[0]!));

      await test.db.update(persons).set({ given: "Changed" });
      await expect(restore(backup.subarray(0, -20))).rejects.toThrow(/psql exited|Could not read/);
      expect(await test.db.select().from(persons)).toMatchObject([{ given: "Changed" }]);
      expect(await graphSize()).toBe(1);

      await restore(backup);
      expect(await test.db.select().from(persons)).toMatchObject([{ given: "Anna" }]);
      expect(await graphSize()).toBe(1);
    } finally {
      await test.drop();
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
