/**
 * Postgres SQLSTATE 23505 — a `UNIQUE`/primary-key constraint was violated.
 * Drizzle wraps the raw `pg` error in a `DrizzleQueryError`, which carries the
 * original (the one with `.code`) on `.cause`; a raw `pg` query throws it
 * unwrapped. Hence both.
 */
export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, cause } = error as { code?: unknown; cause?: { code?: unknown } };
  return code === "23505" || cause?.code === "23505";
}
