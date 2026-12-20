import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { minimizeAiMembers } from "../lib/salud/ai-utils";
import { SESSION_MS } from "../shared/const";

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("Fase 22.3–22.7: privacidad, sesión y claves", () => {
  it("P3: sustituye nombres por alias y recorta listas antes de enviar a Gemini", () => {
    const out = minimizeAiMembers([
      { name: "María Gómez", allergies: ["maní", "maní", "  ", "a".repeat(200)], isVegetarian: true, restrictions: ["sin cerdo"] },
    ]);
    expect(out[0].name).toBe("Persona 1");
    expect(JSON.stringify(out)).not.toContain("María");
    expect(out[0].allergies.length).toBeLessThanOrEqual(2);
    expect(out[0].allergies.every((a) => a.length <= 60)).toBe(true);
    expect(out[0].isVegetarian).toBe(true);
  });

  it("S8: la sesión nunca supera SESSION_MS y lleva iat", async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-only-for-unit-tests-0123456789";
    const { sdk } = await import("../server/_core/sdk");
    const token = await sdk.signSession({ openId: "u1", appId: "app", name: "" }, { expiresInMs: 365 * 24 * 3600 * 1000 });
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(SESSION_MS / 1000);
    expect(payload.exp - payload.iat).toBeGreaterThan(SESSION_MS / 1000 - 2);
  });

  it("S6: urlencoded queda acotado muy por debajo de 50 MB", () => {
    const src = read("server/_core/index.ts");
    expect(src).not.toContain('"50mb"');
    expect(src).toMatch(/express\.urlencoded\(\{ limit: "200kb", extended: false \}\)/);
  });

  it("S10: la clave USDA no viaja en la URL", () => {
    expect(read("server/_core/usda.ts")).not.toMatch(/searchParams\.set\("api_key"/);
    expect(read("server/_core/diagnostics.ts")).not.toMatch(/searchParams\.set\("api_key"/);
  });

  it("P5: el borrado de cuenta exige confirmación y llama al borrado integral", () => {
    const src = read("server/routers.ts");
    expect(src).toMatch(/confirmation: z\.literal\("ELIMINAR"\)/);
    expect(src).toMatch(/deleteUserAccount\(userId\)/);
    expect(src).toMatch(/deleteOrphanedRecords\(\)/);
  });

  it("P8: existen política de privacidad y términos", () => {
    expect(read("docs/PRIVACIDAD.md")).toContain("versión 1");
    expect(read("docs/TERMINOS.md")).toContain("No es un dispositivo médico");
  });
});
