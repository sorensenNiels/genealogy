import { createHash } from "node:crypto";

import { invitations, schema, userProfiles, user as userTable, type Database } from "@genealogy/db";
import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { twoFactor } from "better-auth/plugins/two-factor";
import { and, count, desc, eq, gt, isNull } from "drizzle-orm";

import { corsOrigins } from "../config/env.js";
import { DRIZZLE } from "../database/database.module.js";
import { MailModule } from "../mail/mail.module.js";
import { MailService } from "../mail/mail.service.js";

export const AUTH = "AUTH";

/** An invitation link's secret, as stored: only the SHA-256 hash ever reaches the database. */
export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The newest invitation for `email` that's still usable — not accepted, revoked or expired. */
async function pendingInvitation(db: Database, email: string) {
  const [row] = await db
    .select()
    .from(invitations)
    .where(
      and(
        eq(invitations.email, email.trim().toLowerCase()),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(invitations.createdAt))
    .limit(1);
  return row;
}

/**
 * How long an emailed sign-in code works, in minutes. Longer than the
 * plugin's 3-minute default because the mail goes through the BullMQ queue
 * and then the member's mail provider, either of which can lag.
 */
const EMAIL_CODE_MINUTES = 10;

/** Queues the emailed sign-in code, in the member's chosen language. */
async function sendTwoFactorCode(
  db: Database,
  mail: MailService,
  recipient: { id: string; email: string },
  code: string,
): Promise<void> {
  const [profile] = await db
    .select({ language: userProfiles.language })
    .from(userProfiles)
    .where(eq(userProfiles.userId, recipient.id))
    .limit(1);
  const danish = profile?.language === "da";
  await mail.enqueueMail(
    {
      to: recipient.email,
      subject: danish ? `Din bekræftelseskode: ${code}` : `Your verification code: ${code}`,
      template: "two-factor-code",
      context: { danish, code, minutes: EMAIL_CODE_MINUTES },
    },
    { secret: true },
  );
}

/**
 * A named function rather than an inline factory: `betterAuth`'s return type
 * is generic over its config, and the bare `Auth` type exported by the
 * package (parameterised over the *default* config) isn't assignable from a
 * concrete config's `Auth<...>` — so every other file that needs the type
 * imports `Auth` from here (via `ReturnType<typeof createAuth>`) instead of
 * from "better-auth" directly.
 */
function createAuth(config: ConfigService, db: Database, mail: MailService) {
  return betterAuth({
    // The issuer authenticator apps list the account under.
    appName: "Genealogy",
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true },
    socialProviders: {
      google: {
        clientId: config.getOrThrow("GOOGLE_CLIENT_ID"),
        clientSecret: config.getOrThrow("GOOGLE_CLIENT_SECRET"),
      },
    },
    secret: config.getOrThrow("BETTER_AUTH_SECRET"),
    baseURL: config.getOrThrow("BETTER_AUTH_URL"),
    trustedOrigins: corsOrigins(config.getOrThrow("CORS_ORIGINS")),
    user: {
      additionalFields: {
        // `input: false`: never settable by the client — the create hook
        // below decides it, and only an admin changes it afterwards.
        role: { type: "string", required: false, defaultValue: "viewer", input: false },
      },
    },
    /**
     * Opt-in two-factor sign-in, set up per member on their Profile page:
     * a code by email, an authenticator app, or both (once 2FA is on, the
     * emailed code is always offered — it doubles as the fallback for a lost
     * phone, alongside the app's backup codes). The plugin only intercepts
     * email/password sign-in; "Continue with Google" is left to Google's own
     * 2-Step Verification.
     *
     * Not `allowPasswordless`: turning 2FA off, or setting up an app, needs
     * the member's password, so a stolen session cookie alone can't remove
     * the second factor.
     */
    plugins: [
      twoFactor({
        otpOptions: {
          period: EMAIL_CODE_MINUTES,
          // Only a hash of the code is kept, like invitation tokens (and
          // the mail job carrying it is deleted once sent).
          storeOTP: "hashed",
          sendOTP: ({ user, otp }) => sendTwoFactorCode(db, mail, user, otp),
        },
      }),
    ],
    /**
     * Sign-up is invite-only, enforced here — the one place every new account
     * passes through, whether by email/password or Google. A new account
     * needs a pending invitation for its email; email/password sign-up must
     * also carry the invitation link's token (`inviteToken`), because unlike
     * Google it proves nothing about owning the address. The very first
     * account on an empty database is let through as admin, so a fresh
     * install can be set up at all.
     */
    /**
     * Admins always have two-step verification by email; they can add an
     * app, but never turn it off. Enforced here, at the moment it matters,
     * rather than by setting the flag once: that also covers an admin
     * created before this rule, a member promoted to admin later, and a
     * flag cleared by hand in the database.
     *
     * - Before an email/password sign-in, an admin's `twoFactorEnabled` is
     *   switched on if it's off, so the credential sign-in that follows
     *   loads it as on and the `twoFactor` plugin asks for a code. The plugin
     *   always offers the emailed code, so no setup step is needed.
     * - Turning 2FA off is refused for an admin. A demoted admin can turn it
     *   off on their next visit to Profile → Security.
     */
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/email") {
          const body = ctx.body as { email?: unknown } | undefined;
          if (typeof body?.email !== "string") return;
          await db
            .update(userTable)
            .set({ twoFactorEnabled: true })
            .where(
              and(
                eq(userTable.email, body.email.trim().toLowerCase()),
                eq(userTable.role, "admin"),
                eq(userTable.twoFactorEnabled, false),
              ),
            );
          return;
        }
        if (ctx.path === "/two-factor/disable") {
          const session = await getSessionFromCtx(ctx);
          if (session?.user.role === "admin") {
            throw new APIError("FORBIDDEN", {
              message: "Admins must keep two-step verification on",
              code: "ADMIN_TWO_FACTOR_REQUIRED",
            });
          }
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (newUser, context) => {
            const [existing] = await db.select({ value: count() }).from(userTable);
            if ((existing?.value ?? 0) === 0) return { data: { ...newUser, role: "admin" } };

            const invitation = await pendingInvitation(db, newUser.email);
            if (!invitation) {
              throw new APIError("FORBIDDEN", {
                message: "This family tree is invite-only — ask an admin for an invitation",
                code: "NOT_INVITED",
              });
            }
            if (context?.path === "/sign-up/email") {
              const body = context.body as { inviteToken?: unknown } | undefined;
              const token = typeof body?.inviteToken === "string" ? body.inviteToken : "";
              if (hashInvitationToken(token) !== invitation.tokenHash) {
                throw new APIError("FORBIDDEN", {
                  message: "That invitation link doesn't match this email address",
                  code: "INVITATION_EMAIL_MISMATCH",
                });
              }
            }
            return { data: { ...newUser, role: invitation.role } };
          },
          after: async (created) => {
            const invitation = await pendingInvitation(db, created.email);
            if (!invitation) return;
            await db
              .update(invitations)
              .set({ acceptedAt: new Date(), acceptedBy: created.id })
              .where(eq(invitations.id, invitation.id));
            // "This is you", if the admin picked their person — skipped
            // silently if someone else has claimed that person meanwhile.
            if (invitation.personId) {
              await db
                .insert(userProfiles)
                .values({ userId: created.id, personId: invitation.personId })
                .onConflictDoNothing();
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * Global for the same reason as DatabaseModule: TrpcRouter (session lookup)
 * and main.ts (mounting the HTTP handler) both need the one instance.
 */
@Global()
@Module({
  imports: [MailModule],
  providers: [
    {
      provide: AUTH,
      inject: [ConfigService, DRIZZLE, MailService],
      useFactory: createAuth,
    },
  ],
  exports: [AUTH],
})
export class AuthModule {}
