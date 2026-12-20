import { describe, expect, it } from "vitest";

import themeConfig from "../theme.config";
import { C, CrystalShadow, ToneTokens } from "../lib/salud/theme";
import { classifyNutrientOrigin } from "../lib/salud/sources";

/** Convierte #RRGGBB o rgba() sobre un fondo dado en luminancia relativa WCAG 2.1. */
function parse(color: string): [number, number, number, number] {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = color.match(/^rgba?\(([^)]+)\)$/i);
  if (!rgba) throw new Error(`Color no soportado en el test: ${color}`);
  const parts = rgba[1].split(",").map((p) => parseFloat(p.trim()));
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

/** Compone un color (posiblemente translúcido) sobre un fondo opaco. */
function over(color: string, background: [number, number, number]): [number, number, number] {
  const [r, g, b, a] = parse(color);
  return [r * a + background[0] * (1 - a), g * a + background[1] * (1 - a), b * a + background[2] * (1 - a)];
}

function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg: string, bg: [number, number, number]): number {
  const l1 = luminance(over(fg, bg));
  const l2 = luminance(bg);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

const OBSIDIAN = parse(C.black).slice(0, 3) as [number, number, number];
const SURFACE = parse(C.surface).slice(0, 3) as [number, number, number];
// Peor caso de cristal: el tinte más claro sobre obsidian.
const GLASS_OVER_OBSIDIAN = over(C.glassStrong, OBSIDIAN);
const GLASS_OVER_SURFACE = over(C.glassStrong, SURFACE);

const textTokens = ["text", "textSecondary", "muted", "green", "greenSoft", "blue", "yellow", "red"] as const;

describe("Fase 21.1 — tokens visuales Obsidian Glass + Lime Neon", () => {
  it("theme.config.js es la única fuente de verdad y usa los colores obligatorios", () => {
    expect(themeConfig.themeColors.primary.dark).toBe("#CCFF00");
    expect(themeConfig.themeColors.primary.light).toBe("#CCFF00");
    expect(themeConfig.themeColors.background.dark).toBe("#050608");
    expect(themeConfig.themeColors.surface.dark).toBe("#11141B");
    expect(themeConfig.themeColors.greenSoft.dark).toBe("#B6FF00");
    expect(C.green).toBe("#CCFF00");
    expect(C.black).toBe("#050608");
    for (const [name, swatch] of Object.entries(themeConfig.themeColors)) {
      expect(swatch.light, `${name} debe coincidir en light/dark (obsidian)`).toBe(swatch.dark);
      expect((C as Record<string, string>)[name], `${name} debe estar en C`).toBe(swatch.dark);
    }
  });

  it("ya no queda el verde antiguo #30D158 como protagonista", () => {
    const values = JSON.stringify(themeConfig.themeColors) + JSON.stringify(C);
    expect(values).not.toContain("#30D158");
    expect(values).not.toContain("#64D2FF");
    expect(values).not.toContain("#FF453A");
  });

  it("todo texto/acento cumple WCAG AA sobre obsidian, superficie y cristal", () => {
    for (const token of textTokens) {
      const value = C[token];
      expect(contrast(value, OBSIDIAN), `${token} sobre obsidian`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(value, SURFACE), `${token} sobre superficie`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(value, GLASS_OVER_OBSIDIAN), `${token} sobre cristal/obsidian`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(value, GLASS_OVER_SURFACE), `${token} sobre cristal/superficie`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("los botones primarios usan texto oscuro sobre Lime Neon (contraste alto)", () => {
    expect(contrast(C.greenText, parse(C.green).slice(0, 3) as [number, number, number])).toBeGreaterThanOrEqual(7);
    expect(contrast(C.text, parse(C.green).slice(0, 3) as [number, number, number])).toBeLessThan(4.5);
  });

  it("cada tono semántico tiene texto legible sobre su tinte", () => {
    for (const [name, tone] of Object.entries(ToneTokens)) {
      const tinted = over(tone.tint, OBSIDIAN);
      expect(contrast(tone.color, tinted), `${name} sobre su tinte`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("sombras Apple Crystal son cadenas válidas de box-shadow con reflejo superior", () => {
    for (const key of ["card", "raised"] as const) {
      expect(CrystalShadow[key]).toContain("inset 0 1px 0");
      expect(CrystalShadow[key]).toContain("rgba(0, 0, 0");
    }
    expect(CrystalShadow.limeGlow).toContain("rgba(204, 255, 0");
  });
});

describe("Fase 21.1 — trazabilidad del origen por nutriente", () => {
  const base = {
    foodId: "f1", basis: "100g" as const, servingSizeGrams: null, energyKcal: 120, proteinG: null, carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null, fiberG: null, sodiumMg: null, potassiumMg: null, magnesiumMg: null, calciumMg: null,
    sourceName: null, sourceId: null, sourceUrl: null, accessedAt: null, preparation: "", notes: "",
  };
  it("distingue oficial, etiqueta comercial, usuario, conversión estimada y no disponible", () => {
    expect(classifyNutrientOrigin({ ...base, status: "unavailable" })).toBe("unavailable");
    expect(classifyNutrientOrigin({ ...base, status: "estimated" })).toBe("estimated-conversion");
    expect(classifyNutrientOrigin({ ...base, status: "verified", origin: "official-source" })).toBe("official-source");
    expect(classifyNutrientOrigin({ ...base, status: "verified", origin: "commercial-label" })).toBe("commercial-label");
    expect(classifyNutrientOrigin({ ...base, status: "verified", origin: "user-entered" })).toBe("user-entered");
    expect(classifyNutrientOrigin({ ...base, status: "verified", origin: "estimated-conversion" })).toBe("estimated-conversion");
  });
});
