import {
  getSessionCookieName,
  getSessionCookieOptions,
} from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { appendAuditLog, bumpUserSessionVersion, deleteUserSyncState, getUserSyncState, listAuditLogs, saveUserSyncState } from "./db";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { searchUsdaProfiles } from "./_core/usda";
import { searchPlaces } from "./_core/places";
import { getServiceStatuses } from "./_core/diagnostics";
import { allowRequest } from "./_core/ratelimit";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

// Per-IP request budget for the paid/quota-limited provider proxies. The
// client already degrades gracefully (local fallback), so a 429 here never
// breaks the app — it just stops repeat billing from one client.
const SEARCH_LIMIT_PER_MINUTE = 30;

function clientId(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return req.ip ?? req.socket?.remoteAddress ?? "unknown";
}

function enforceSearchLimit(req: Parameters<typeof clientId>[0], namespace: string): void {
  if (!allowRequest(namespace, clientId(req), SEARCH_LIMIT_PER_MINUTE)) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many lookups; slow down a moment." });
  }
}

const SYNC_LIMIT_PER_MINUTE = 60;

/** Per-account limit for sync reads/writes: blunts sync loops and DB churn. */
function enforceSyncLimit(userId: number) {
  if (!allowRequest("sync", `user:${userId}`, SYNC_LIMIT_PER_MINUTE)) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many sync operations; slow down a moment." });
  }
}

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(async ({ ctx }) => {
      // Revoke every outstanding token (web cookie and mobile Bearer alike)
      // and record the event. Local device data is untouched by design.
      if (ctx.user && ctx.user.id > 0) {
        await bumpUserSessionVersion(ctx.user.id);
        await appendAuditLog(ctx.user.id, "auth.logout");
      }
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(getSessionCookieName(ctx.req), {
        ...cookieOptions,
        maxAge: -1,
      });
      return {
        success: true,
      } as const;
    }),
  }),

  nutrition: router({
    // Read-only USDA lookup proxied server-side so the API key never reaches
    // the client. Returns no profiles (available:false) when unconfigured.
    searchUsda: publicProcedure
      .input(z.object({ query: z.string().trim().min(1).max(100) }))
      .query(({ input, ctx }) => {
        enforceSearchLimit(ctx.req, "usda");
        return searchUsdaProfiles(input.query);
      }),
  }),

  places: router({
    // Read-only Google Places lookup proxied server-side so the API key never
    // reaches the client and FieldMask keeps billed fields minimal. Coordinates
    // are only a search bias: they are never stored server-side.
    search: publicProcedure
      .input(
        z.object({
          query: z.string().trim().min(1).max(200),
          languageCode: z.enum(["es", "en"]),
          bias: z
            .object({
              latitude: z.number().min(-90).max(90),
              longitude: z.number().min(-180).max(180),
            })
            .nullable()
            .optional(),
        }),
      )
      .query(({ input, ctx }) => {
        enforceSearchLimit(ctx.req, "places");
        return searchPlaces({ query: input.query, languageCode: input.languageCode, bias: input.bias ?? null });
      }),
  }),

  services: router({
    // Independent connectivity state per provider (connected / not_configured
    // / error / offline). Probes are minimal and cached 60 s server-side.
    status: publicProcedure.query(() => getServiceStatuses()),
  }),

  // Opt-in cross-device sync of the user's own Salud Simple state. Only
  // reachable with an authenticated session, and the client only calls it
  // after the user explicitly enables sync — local data is never uploaded
  // silently. Saves are version-checked so a stale device cannot overwrite a
  // newer copy without the user pulling it first.
  sync: router({
    state: protectedProcedure.query(async ({ ctx }) => {
      enforceSyncLimit(ctx.user.id);
      const row = await getUserSyncState(ctx.user.id);
      if (!row) {
        return { available: true, exists: false, version: 0, payload: null as string | null, updatedAt: null as string | null };
      }
      return {
        available: true,
        exists: true,
        version: row.version,
        payload: row.payload,
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
    save: protectedProcedure
      .input(
        z.object({
          payload: z.string().min(2).max(262_144),
          baseVersion: z.number().int().min(0).max(1_000_000_000),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        enforceSyncLimit(ctx.user.id);
        const result = await saveUserSyncState(ctx.user.id, input.payload, input.baseVersion);
        if (result.status === "saved") {
          await appendAuditLog(ctx.user.id, "sync.save", JSON.stringify({ version: result.version }));
          return { saved: true, conflict: false, version: result.version };
        }
        if (result.status === "conflict") {
          return { saved: false, conflict: true, version: result.version };
        }
        return { saved: false, conflict: false, version: input.baseVersion };
      }),
    // Privacy: export the caller's own server copy as portable JSON.
    exportData: protectedProcedure.query(async ({ ctx }) => {
      enforceSyncLimit(ctx.user.id);
      const row = await getUserSyncState(ctx.user.id);
      if (!row) return { available: true, exists: false, version: 0, payload: null as string | null, updatedAt: null as string | null };
      return { available: true, exists: true, version: row.version, payload: row.payload, updatedAt: row.updatedAt.toISOString() };
    }),

    // Privacy: erase the caller's server copy. Local data stays untouched;
    // the audit row is anonymized (no user link) after erasure.
    erase: protectedProcedure.mutation(async ({ ctx }) => {
      enforceSyncLimit(ctx.user.id);
      const erased = await deleteUserSyncState(ctx.user.id);
      await appendAuditLog(null, "sync.erase", JSON.stringify({ erased }));
      return { erased };
    }),
  }),

  // Role-gated administration: currently the security audit trail. The
  // adminProcedure middleware requires role "admin" (owner account).
  admin: router({
    auditLogs: adminProcedure
      .input(z.object({ limit: z.number().int().min(1).max(100).default(50) }))
      .query(async ({ input }) => {
        const rows = await listAuditLogs(input.limit);
        return rows.map((row) => ({
          id: row.id,
          userId: row.userId,
          action: row.action,
          meta: row.meta,
          createdAt: row.createdAt.toISOString(),
        }));
      }),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;
