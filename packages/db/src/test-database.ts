import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, type Pool } from "pg";

import { createDatabase, createPool, type Database } from "./client.js";

const PACKAGE_DIR = join(import.meta.dirname, "..");

export interface TestDatabase {
  url: string;
  pool: Pool;
  db: Database;
  drop: () => Promise<void>;
}

/**
 * A new, empty database with the graph and every migration, for tests that
 * need real Postgres. Always its own database on the server `DATABASE_URL`
 * points at, never the one it names, which is somebody's working copy.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("These tests need Postgres: set DATABASE_URL");
  const name = `genealogy_test_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;

  await run(adminUrl, `CREATE DATABASE ${name}`);
  const pool = createPool(url.href);
  const drop = async (): Promise<void> => {
    await pool.end();
    await run(adminUrl, `DROP DATABASE ${name} WITH (FORCE)`);
  };
  try {
    const init = await readFile(join(PACKAGE_DIR, "../../postgres/01-init-age.sql"), "utf8");
    await run(url.href, init.replace("ALTER DATABASE genealogy ", `ALTER DATABASE ${name} `));
    const db = createDatabase(pool);
    await migrate(db, { migrationsFolder: join(PACKAGE_DIR, "drizzle") });
    return { url: url.href, pool, db, drop };
  } catch (error) {
    await drop();
    throw error;
  }
}

async function run(connectionString: string, sql: string): Promise<void> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}
