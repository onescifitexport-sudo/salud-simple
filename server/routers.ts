import {
  getSessionCookieName,
  getSessionCookieOptions,
} from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { appendAuditLog, bumpUserSessionVersion, deleteOrphanedRecords, deleteUserAccount, deleteUserSyncState, getUserSyncState, listAuditLogs, saveUserSyncState } from "./db";
import { parseSyncPayload } from "../lib/salud/sync-utils";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { searchUsdaProfiles } from "./_core/usda";
import { searchPlaces } from "./_core/places";
import { getServiceStatuses } from "./_core/diagnostics";
import { menuImageService } from "./_core/menuImages";
import { generateGeminiJson, getAiUsageStats, isGeminiConfigured, reserveGeminiRequest } from "./_core/gemini";
import {
  sanitizeLabelAnalysis,
  validateAssistantReply,
  validateMenuSuggestions,
  validateShoppingSuggestions,
  labelVerdict,
  minimizeAiMembers,
  type AiFamilyMember,
} from "../lib/salud/ai-utils";
import { allowRequest, allowRequests, type RateLimitCheck } from "./_core/ratelimit";
import { recordAiConsent, requireAiConsent } from "./_core/aiConsent";
import { AI_CONSENT_KEYS, AI_CONSENT_VERSION } from "../shared/ai-consents";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

// Per-IP request budget for the paid/quota-limited provider proxies. The
// client already degrades gracefully (local fallback), so a 429 here never
// breaks the app — it just stops repeat billing from one client.
const SEARCH_LIMIT_PER_MINUTE = 30;

function clientId(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return req.ip ?? req.socket?.remoteAddress ?? "unknown";
}

async function enforceSearchLimit(req: Parameters<typeof clientId>[0], namespace: string): Promise<void> {
  if (!(await allowRequest(namespace, clientId(req), SEARCH_LIMIT_PER_MINUTE))) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many lookups; slow down a moment." });
  }
}

const SYNC_LIMIT_PER_MINUTE = 60;

/** Per-account and per-IP limit for sync reads/writes: blunts sync loops and DB churn. */
async function enforceSyncLimit(ctx: { req: Parameters<typeof clientId>[0] }, userId: number): Promise<void> {
  const checks: RateLimitCheck[] = [
    { namespace: "sync:user", identifier: String(userId), limit: SYNC_LIMIT_PER_MINUTE },
    { namespace: "sync:ip", identifier: clientId(ctx.req), limit: SYNC_LIMIT_PER_MINUTE },
  ];
  if (!(await allowRequests(checks))) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many sync operations; slow down a moment." });
  }
}


const AI_SYSTEM = [
  "You are the AI helper inside Salud Simple, a family food planner.",
  "Hard rules: never invent nutrition values, calories, prices, products or medical facts;",
  "never claim any food is safe for a person with allergies; allergies and vegetarian",
  "restrictions given by the user are absolute constraints. USDA data is the only source",
  "for nutrient numbers, and you do not have it here, so do not provide numbers at all.",
  "Reply with ONLY the requested JSON, no markdown.",
].join(" ");

const aiMemberInput = z.object({
  name: z.string().max(40),
  allergies: z.array(z.string().max(40)).max(12),
  isVegetarian: z.boolean(),
  restrictions: z.array(z.string().max(40)).max(12).optional(),
});

/** Per-user and per-IP limit for AI generation endpoints (cost control). */
async function enforceAiLimit(
  ctx: { req: { ip?: string; socket?: { remoteAddress?: string } } },
  userId: number,
  namespace: string,
  limit: number,
): Promise<void> {
  const checks: RateLimitCheck[] = [
    { namespace: `${namespace}:user`, identifier: String(userId), limit },
    { namespace: `${namespace}:ip`, identifier: clientId(ctx.req), limit },
  ];
  if (!(await allowRequests(checks))) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many AI requests; slow down a moment." });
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
      .query(async ({ input, ctx }) => {
        await enforceSearchLimit(ctx.req, "usda");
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
      .query(async ({ input, ctx }) => {
        await enforceSearchLimit(ctx.req, "places");
        return searchPlaces({ query: input.query, languageCode: input.languageCode, bias: input.bias ?? null });
      }),
  }),


  // AI features (Gemini, server-only). Every generation procedure requires an
  // authenticated account AND a matching consent recorded on the server
  // (latest decision for this user and purpose, current version, < 1 year).
  // The client's `consentGranted: true` flag is kept for wire compatibility
  // but never trusted on its own. No family data is forwarded without it,
  // model output is re-validated server-side (catalog + allergy/vegetarian
  // guards), and the model is never asked for numeric nutrition values.
  ai: router({
    status: publicProcedure.query(() => ({
      available: isGeminiConfigured(),
      // Aggregate counters only (no prompts, no family data): lets the
      // diagnostics screen show real model usage and the daily cap state.
      usage: getAiUsageStats(),
    })),

    // Records this account's consent decision in the existing audit trail.
    // Called only by the signed-in client when the user changes a toggle.
    setConsents: protectedProcedure
      .input(
        z.object({
          version: z.literal(AI_CONSENT_VERSION),
          consents: z.object({
            assistant: z.boolean().optional(),
            labelReading: z.boolean().optional(),
            menuSuggestions: z.boolean().optional(),
            shoppingOptimization: z.boolean().optional(),
            wellbeingAnalysis: z.boolean().optional(),
          }).strict(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        let recorded = 0;
        for (const key of AI_CONSENT_KEYS) {
          const granted = input.consents[key];
          if (granted === undefined) continue;
          await recordAiConsent(ctx.user.id, key, granted);
          recorded += 1;
        }
        return { recorded };
      }),

    assistantChat: protectedProcedure
      .input(
        z.object({
          message: z.string().min(1).max(1_000),
          language: z.enum(["es", "en"]),
          consentGranted: z.literal(true),
          familySummary: z.string().max(500).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await requireAiConsent(ctx.user.id, "assistant");
        await enforceAiLimit(ctx, ctx.user.id, "ai-assistant", 10);
        const safeSummary = input.familySummary
          ?.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[correo omitido]")
          .replace(/\+?\d[\d\s-]{7,}\d/g, "[teléfono omitido]")
          .slice(0, 300);
        const quota = reserveGeminiRequest();
        if (quota !== "ok") return { available: false as const, reply: null as string | null };
        try {
          const raw = await generateGeminiJson({
            system: AI_SYSTEM,
            prompt: [
              `The user speaks ${input.language === "es" ? "Spanish" : "English"}.`,
              safeSummary ? `Household constraints the user chose to share: ${safeSummary}` : "No household context was shared.",
              "Never state nutrition numbers, calories, prices or medical advice. Never declare a food safe regarding allergies. Keep the reply under 120 words.",
              `User message: ${input.message}`,
              'Reply with JSON: {"reply": string}',
            ].join("\n"),
            schema: { type: "object", properties: { reply: { type: "string" } }, required: ["reply"] },
            maxOutputTokens: 512,
          });
          await appendAuditLog(ctx.user?.id ?? null, "ai.assistant");
          return { available: true as const, reply: validateAssistantReply((raw as { reply?: unknown })?.reply) };
        } catch {
          return { available: false as const, reply: null as string | null };
        }
      }),

    suggestMenus: protectedProcedure
      .input(
        z.object({
          language: z.enum(["es", "en"]),
          consentGranted: z.literal(true),
          members: z.array(aiMemberInput).max(12),
          catalog: z.array(z.object({
            id: z.string().max(60),
            title: z.string().max(120),
            titleEn: z.string().max(120),
            ingredients: z.array(z.object({ name: z.string().max(80) })).max(20),
          })).min(1).max(60),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await requireAiConsent(ctx.user.id, "menuSuggestions");
        await enforceAiLimit(ctx, ctx.user.id, "ai-menus", 6);
        const safeMembers = minimizeAiMembers(input.members);
        const quota = reserveGeminiRequest();
        if (quota !== "ok") return { available: false as const, suggestions: [], excludedNames: [] as string[] };
        try {
          const raw = await generateGeminiJson({
            system: AI_SYSTEM,
            prompt: [
              `Language: ${input.language}. Household constraints: ${JSON.stringify(safeMembers)}.`,
              "Allergies and vegetarian restrictions are hard constraints: never suggest a meal containing them.",
              "USDA-verified figures have priority over anything you generate: never state nutrient numbers, never substitute a verified value with an estimate.",
              "For substitutions, propose only foods that exist in this catalog and pass the same allergy/vegetarian/restriction constraints; if none qualifies, say so instead of inventing one.",
              "Choose only meal ids from this catalog:",
              JSON.stringify(input.catalog),
              'Reply with JSON: {"suggestions": [{"mealId": string, "reason": string}]}',
            ].join("\n"),
            schema: {
              type: "object",
              properties: { suggestions: { type: "array", items: { type: "object", properties: { mealId: { type: "string" }, reason: { type: "string" } }, required: ["mealId", "reason"] } } },
              required: ["suggestions"],
            },
            maxOutputTokens: 768,
          });
          await appendAuditLog(ctx.user?.id ?? null, "ai.menus");
          const members: AiFamilyMember[] = safeMembers;
          const validated = validateMenuSuggestions((raw as { suggestions?: unknown })?.suggestions, input.catalog, members);
          return { available: true as const, ...validated };
        } catch {
          return { available: false as const, suggestions: [], excludedNames: [] as string[] };
        }
      }),

    shoppingSuggestions: protectedProcedure
      .input(
        z.object({
          language: z.enum(["es", "en"]),
          consentGranted: z.literal(true),
          members: z.array(aiMemberInput).max(12),
          catalog: z.array(z.object({
            id: z.string().max(60),
            nameEs: z.string().max(120),
            nameEn: z.string().max(120),
          })).min(1).max(80),
          currentListNames: z.array(z.string().max(120)).max(60),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await requireAiConsent(ctx.user.id, "shoppingOptimization");
        await enforceAiLimit(ctx, ctx.user.id, "ai-shopping", 6);
        const safeMembers = minimizeAiMembers(input.members);
        const quota = reserveGeminiRequest();
        if (quota !== "ok") return { available: false as const, suggestions: [], excludedNames: [] as string[] };
        try {
          const raw = await generateGeminiJson({
            system: AI_SYSTEM,
            prompt: [
              `Language: ${input.language}. Household constraints: ${JSON.stringify(safeMembers)}.`,
              "Allergies are hard constraints. Never invent products, prices or nutrition values.",
              "Recommend up to 5 foods from this catalog that are NOT already on the shopping list:",
              JSON.stringify(input.catalog),
              `Current list: ${JSON.stringify(input.currentListNames)}`,
              'Reply with JSON: {"suggestions": [{"foodName": string, "reason": string}]}',
            ].join("\n"),
            schema: {
              type: "object",
              properties: { suggestions: { type: "array", items: { type: "object", properties: { foodName: { type: "string" }, reason: { type: "string" } }, required: ["foodName", "reason"] } } },
              required: ["suggestions"],
            },
            maxOutputTokens: 768,
          });
          await appendAuditLog(ctx.user?.id ?? null, "ai.shopping");
          const validated = validateShoppingSuggestions((raw as { suggestions?: unknown })?.suggestions, input.catalog, safeMembers);
          return { available: true as const, ...validated };
        } catch {
          return { available: false as const, suggestions: [], excludedNames: [] as string[] };
        }
      }),

    analyzeLabel: protectedProcedure
      .input(
        z.object({
          language: z.enum(["es", "en"]),
          consentGranted: z.literal(true),
          members: z.array(aiMemberInput).max(12),
          text: z.string().min(1).max(4_000).optional(),
          imageBase64: z.string().min(100).max(900_000).optional(),
          imageMimeType: z.enum(["image/jpeg", "image/png"]).optional(),
        })
        .refine((value) => Boolean(value.text || value.imageBase64), { message: "text or image required" }),
      )
      .mutation(async ({ ctx, input }) => {
        await requireAiConsent(ctx.user.id, "labelReading");
        await enforceAiLimit(ctx, ctx.user.id, "ai-label", 6);
        const safeMembers = minimizeAiMembers(input.members);
        const quota = reserveGeminiRequest();
        if (quota !== "ok") return { available: false as const, analysis: null, verdict: "unknown" as const, conflicts: [] };
        try {
          const raw = await generateGeminiJson({
            system: AI_SYSTEM,
            prompt: [
              `Language: ${input.language}.`,
              "Extract ONLY what the label/text declares: ingredient list and allergen declarations ('contains/may contain').",
              "Never infer hidden ingredients and never claim the product is safe for anyone.",
              input.text ? `Label text:\n${input.text}` : "Read the attached label photo.",
              'Reply with JSON: {"declaredAllergens": string[], "ingredientsText": string, "summary": string}',
            ].join("\n"),
            schema: {
              type: "object",
              properties: {
                declaredAllergens: { type: "array", items: { type: "string" } },
                ingredientsText: { type: "string" },
                summary: { type: "string" },
              },
              required: ["declaredAllergens", "ingredientsText", "summary"],
            },
            maxOutputTokens: 768,
            imageBase64: input.imageBase64,
            imageMimeType: input.imageMimeType,
          });
          await appendAuditLog(ctx.user?.id ?? null, "ai.label");
          const analysis = sanitizeLabelAnalysis(raw);
          const { verdict, conflicts } = labelVerdict(
            analysis.declaredAllergens,
            analysis.ingredientsText.length > 0,
            safeMembers,
          );
          return { available: true as const, analysis, verdict, conflicts };
        } catch {
          return { available: false as const, analysis: null, verdict: "unknown" as const, conflicts: [] };
        }
      }),
  }),

  services: router({
    // Independent connectivity state per provider (connected / not_configured
    // / error / offline). Probes are minimal and cached 60 s server-side.
    status: publicProcedure.query(() => getServiceStatuses()),
  }),

  // One owned food photo per dish. The query only reads in-memory/storage
  // state; the mutation queues background jobs and returns immediately, so a
  // menu query never waits for image generation. Provider credentials and
  // prompts stay server-side.
  menuImages: router({
    status: protectedProcedure.query(() => menuImageService.snapshot()),
    generate: protectedProcedure
      .input(z.object({ mealIds: z.array(z.string().min(1).max(60)).min(1).max(14) }))
      .mutation(async ({ ctx, input }) => {
        const allowed = await allowRequest("menu-images", clientId(ctx.req), 20);
        if (!allowed) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many image requests; slow down a moment." });
        }
        const result = await menuImageService.request(input.mealIds);
        if (result.accepted.length > 0) {
          await appendAuditLog(ctx.user.id, "menu.image.request", JSON.stringify({ accepted: result.accepted.length }));
        }
        return result;
      }),
  }),

  // Opt-in cross-device sync of the user's own Salud Simple state. Only
  // reachable with an authenticated session, and the client only calls it
  // after the user explicitly enables sync — local data is never uploaded
  // silently. Saves are version-checked so a stale device cannot overwrite a
  // newer copy without the user pulling it first.
  sync: router({
    state: protectedProcedure.query(async ({ ctx }) => {
      await enforceSyncLimit(ctx, ctx.user.id);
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
        await enforceSyncLimit(ctx, ctx.user.id);
        if (parseSyncPayload(input.payload) === null) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid sync payload" });
        }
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
      await enforceSyncLimit(ctx, ctx.user.id);
      const row = await getUserSyncState(ctx.user.id);
      if (!row) return { available: true, exists: false, version: 0, payload: null as string | null, updatedAt: null as string | null };
      return { available: true, exists: true, version: row.version, payload: row.payload, updatedAt: row.updatedAt.toISOString() };
    }),

    // Privacy: erase the caller's server copy. Local data stays untouched;
    // the audit row is anonymized (no user link) after erasure.
    erase: protectedProcedure.mutation(async ({ ctx }) => {
      await enforceSyncLimit(ctx, ctx.user.id);
      const erased = await deleteUserSyncState(ctx.user.id);
      await appendAuditLog(null, "sync.erase", JSON.stringify({ erased }));
      return { erased };
    }),
  }),


  // P2/P5: purpose-specific consents (OFF lookup transparency, privacy policy
  // version) and full server-side account erasure requested by the user.
  privacy: router({
    recordConsent: protectedProcedure
      .input(z.object({
        purpose: z.enum(["offLookup", "privacyPolicy"]),
        version: z.number().int().min(1).max(1000),
        granted: z.boolean(),
      }))
      .mutation(async ({ ctx, input }) => {
        await appendAuditLog(ctx.user.id, `privacy.consent.${input.purpose}`, JSON.stringify({ granted: input.granted, version: input.version }));
        return { recorded: true, purpose: input.purpose, version: input.version };
      }),
  }),

  account: router({
    delete: protectedProcedure
      .input(z.object({ confirmation: z.literal("ELIMINAR") }))
      .mutation(async ({ ctx }) => {
        const userId = ctx.user.id;
        const [erasedSync, erasedAccount] = [await deleteUserSyncState(userId), await deleteUserAccount(userId)];
        await deleteOrphanedRecords();
        await appendAuditLog(null, "account.erase", JSON.stringify({ erasedSync, erasedAccount }));
        return { erased: erasedAccount };
      }),
  }),

  // Role-gated administration: currently the security audit trail. The
  // adminProcedure middleware requires role "admin" (owner account).
  admin: router({
    auditLogs: adminProcedure
      .input(z.object({ limit: z.number().int().min(1).max(100).default(50) }))
      .query(async ({ input }) => {
        await deleteOrphanedRecords();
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
