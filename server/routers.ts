import {
  getSessionCookieName,
  getSessionCookieOptions,
} from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { searchUsdaProfiles } from "./_core/usda";
import { searchPlaces } from "./_core/places";
import { z } from "zod";

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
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
      .query(({ input }) => searchUsdaProfiles(input.query)),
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
      .query(({ input }) =>
        searchPlaces({ query: input.query, languageCode: input.languageCode, bias: input.bias ?? null }),
      ),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;
