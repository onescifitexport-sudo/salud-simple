import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { createCorsMiddleware } from "./cors";
import { clearLegacySessionCookie } from "./cookies";
import { configureTrustProxy } from "./trustProxy";

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Explicit integer proxy hop count (TRUST_PROXY_HOPS; default 0 = no proxy).
  // Only with a configured count does Express derive req.ip from the
  // proxy-added rightmost X-Forwarded-For entries; a direct client cannot
  // spoof its address. Never set this to `true` or a wildcard.
  const trustProxyHops = configureTrustProxy(app);

  // Security headers always; HTTPS enforced in production behind a proxy
  // (x-forwarded-proto) and HSTS advertised there. The storage proxy is a
  // GET redirect presigner, so bodies stay small: 1 MB is ample (sync caps
  // payloads at 256 KiB) and blunts memory-abuse before validation.
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  });
  app.use((req, res, next) => {
    if (process.env.NODE_ENV === "production" && trustProxyHops > 0 && req.headers["x-forwarded-proto"] === "http") {
      const host = req.headers.host;
      if (host) { res.redirect(308, `https://${host}${req.originalUrl}`); return; }
    }
    next();
  });
  app.use(createCorsMiddleware());
  app.use(clearLegacySessionCookie());

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ limit: "200kb", extended: false }));

  registerStorageProxy(app);
  registerOAuthRoutes(app);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    }),
  );

  const port = parseInt(process.env.PORT || "3000");
  server.listen(port, () => {
    console.log("[api] server listening");
  });
}

startServer().catch(() => {
  console.error("[api] server failed to start");
});
