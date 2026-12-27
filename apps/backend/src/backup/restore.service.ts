import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Queue } from "bullmq";

import { NotificationService } from "../notification/notification.service.js";
import { DbOperationLockService } from "./db-operation-lock.service.js";

export const RESTORE_QUEUE = "restore";
export const RESTORE_JOB = "restore";

export interface RestoreJob {
  filePath: string;
  userId: string;
}

/**
 * The inverse of `BackupService.dumpTo`, in the same two parts: the
 * relational half restores cleanly because `dumpTo` dumped it with `--clean
 * --if-exists`; the Apache AGE graph half is data-only (Apache AGE blocks
 * plain DDL against its own label tables — see `dumpTo`'s comment), so it's
 * cleared with a `TRUNCATE` here first, then repopulated from the dump. Both
 * run in one transaction against the same live `DATABASE_URL` the whole app
 * already runs against, via plain `psql`.
 *
 * Deliberately does not attempt to pause or drain the app's own request
 * traffic during a restore — there's no maintenance-mode mechanism in this
 * app, and building one was judged more machinery than a self-hosted,
 * single-family tool needs. `DbOperationLockService` only prevents two
 * backup/restore jobs from overlapping *each other*; ordinary concurrent
 * app usage during a restore is a known, accepted risk, called out
 * explicitly in the Tools page's own warning copy.
 */
@Injectable()
export class RestoreService {
  private readonly logger = new Logger(RestoreService.name);

  constructor(
    @InjectQueue(RESTORE_QUEUE) private readonly queue: Queue<RestoreJob>,
    private readonly config: ConfigService,
    private readonly notifications: NotificationService,
    private readonly lock: DbOperationLockService,
  ) {}

  async enqueueRestore(filePath: string, userId: string): Promise<void> {
    await this.queue.add(RESTORE_JOB, { filePath, userId });
  }

  /** Called only by `RestoreProcessor`. Throws on failure, which fails the job; it isn't retried. */
  async restoreFrom(filePath: string, userId: string): Promise<void> {
    try {
      // Inside the try: a backup may hold the lock, and the admin should be
      // told that the restore never ran.
      await this.lock.acquire();
      try {
        this.logger.log(`Restoring database from ${filePath} for user ${userId}`);
        await this.restore(filePath);
      } finally {
        await this.lock.release();
      }
      await this.notifications.create({
        userId,
        type: "restore_complete",
        title: "Database restore finished",
        body: "The database has been restored from the file you uploaded.",
      });
    } catch (error) {
      // Unlike `BackupProcessor` (which only logs a failure), a failed
      // restore is important enough that the admin shouldn't have to check
      // server logs to learn that their data was not restored.
      await this.notifications.create({
        userId,
        type: "restore_complete",
        title: "Database restore failed",
        body: error instanceof Error ? error.message : "Restore failed for an unknown reason.",
      });
      throw error;
    } finally {
      await rm(filePath, { force: true });
    }
  }

  private async restore(filePath: string): Promise<void> {
    const databaseUrl = this.config.getOrThrow<string>("DATABASE_URL");
    // stdout is ignored: psql prints a line per statement, and an unread pipe
    // would eventually fill up and stall it.
    const psql = spawn("psql", ["--set=ON_ERROR_STOP=on", databaseUrl], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    let stderr = "";
    psql.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    const exited = new Promise<number | null>((resolve, reject) => {
      psql.on("error", (error) => reject(new Error(`psql failed to start: ${error.message}`)));
      psql.on("close", resolve);
    });
    // Resolves to the error instead of rejecting: when psql stops early, this
    // only sees a broken pipe, and the real reason is in psql's stderr.
    const fed = pipeline(
      createReadStream(filePath),
      createGunzip(),
      inOneTransaction,
      psql.stdin,
    ).then(
      () => null,
      (error: Error) => error,
    );

    const [code, feedError] = await Promise.all([exited, fed]);
    if (code !== 0) throw new Error(`psql exited with code ${code}: ${stderr}`);
    if (feedError) throw new Error(`Could not read the uploaded file: ${feedError.message}`);
  }
}

/**
 * Wraps the dump in one transaction, so a restore either fully applies or
 * changes nothing. The `COMMIT` is only sent once the whole file has been
 * read: if it turns out to be damaged, or this process dies halfway, psql
 * sees its input end inside an open transaction and Postgres rolls back.
 *
 * The dump's `family_tree` half is data-only (see `BackupService.dumpTo`'s
 * comment for why it can't be `--clean`), so it only ever adds rows and the
 * graph tables need clearing first — `TRUNCATE`, unlike `DROP`/`CREATE`, is
 * one of the few things AGE permits directly against them.
 */
async function* inOneTransaction(chunks: AsyncIterable<Buffer>): AsyncGenerator<string | Buffer> {
  let started = false;
  for await (const chunk of chunks) {
    if (!started) {
      // pg_dump's own first comment. Without this check, any other gzip file
      // would commit the TRUNCATE and leave the tree without relationships.
      if (!chunk.includes("PostgreSQL database dump")) break;
      started = true;
      yield "BEGIN;\nLOAD 'age';\nTRUNCATE family_tree._ag_label_vertex, family_tree._ag_label_edge;\n";
    }
    yield chunk;
  }
  if (!started) throw new Error("it is not a database backup");
  yield "\nCOMMIT;\n";
}
