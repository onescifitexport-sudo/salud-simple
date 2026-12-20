import { describe, expect, it, vi } from "vitest";

// data.ts reads expo-constants at module load; stub it so vitest can parse the catalog.
vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: {} } } }));

import { FOODS } from "../lib/salud/data";
import {
  AMINO_ACIDS,
  ESSENTIAL_AMINO_ACIDS,
  FOOD_AMINO_ACID_PROFILES,
  aminoAcidPerGramProtein,
  estimateNitrogenFromProtein,
  knownAminoAcids,
  totalEssentialAminoAcids,
} from "../lib/salud/protein-profile";
import { AMINO_ACID_PROFILE_SOURCES } from "../lib/salud/amino-acid-data";

// Fase 21.3.2 — integridad de los perfiles verificados (USDA SR Legacy 2018-04).
const UNREPORTED = ["asparagine", "cysteine", "glutamine"] as const;
const profiles = Object.entries(FOOD_AMINO_ACID_PROFILES);

describe("Fase 21.3.2 — catálogo de aminoácidos verificados", () => {
  it("solo contiene alimentos del catálogo local y conserva los tres ausentes en null", () => {
    const catalogIds = new Set(FOODS.map((f) => f.id));
    expect(profiles.length).toBe(27);
    for (const [foodId, profile] of profiles) {
      expect(catalogIds.has(foodId)).toBe(true);
      expect(profile.foodId).toBe(foodId);
      expect(Object.keys(profile.aminoAcids).sort()).toEqual(AMINO_ACIDS.map((a) => a.id).sort());
      for (const id of UNREPORTED) expect(profile.aminoAcids[id]).toBeNull();
      expect(knownAminoAcids(profile)).toHaveLength(17);
    }
  });

  it("cada valor conserva fuente, registro, URL, fecha, método, verificación y preparación", () => {
    for (const [, profile] of profiles) {
      expect(profile.preparation).toBeTruthy();
      for (const meta of AMINO_ACIDS) {
        const entry = profile.aminoAcids[meta.id];
        if (!entry) continue;
        expect(Number.isFinite(entry.amountMg)).toBe(true);
        expect(entry.amountMg!).toBeGreaterThanOrEqual(0);
        expect(entry.basis).toBe("100g");
        expect(entry.sourceId).toBe("usda-fdc-sr-legacy-2018-04");
        expect(entry.recordId).toMatch(/^\d+$/);
        expect(entry.sourceName).toContain("USDA FoodData Central");
        expect(entry.sourceUrl).toContain("fdc.nal.usda.gov");
        expect(entry.accessedAt).toBe("2026-12-11");
        expect(["analytical", "calculated", "unknown"]).toContain(entry.method);
        expect(entry.verification).toBe("verified");
        expect(entry.preparation).toBe(profile.preparation);
        expect(entry.evidence).toContain(`fdc_id ${entry.recordId}`);
      }
    }
  });

  it("no mezcla crudos y cocidos: la preparación del perfil coincide con la descripción USDA", () => {
    const COOKED_DESCRIPTION: Record<string, RegExp> = {
      lentils: /cooked/i,
      "white-rice": /cooked/i,
      "black-beans": /cooked/i,
      chickpeas: /cooked/i,
      "corn-tortilla": /tortillas/i,
      arepa: /arepa/i,
      "ripe-plantain": /baked/i,
      edamame: /prepared/i,
      "tuna-canned": /canned/i,
    };
    for (const [, profile] of profiles) {
      const source = AMINO_ACID_PROFILE_SOURCES[profile.foodId];
      expect(source).toBeTruthy();
      if (profile.preparation === "cooked" || profile.preparation === "canned") {
        expect(source.description).toMatch(COOKED_DESCRIPTION[profile.foodId]);
      } else {
        expect(source.description).not.toMatch(/cooked|baked|canned|arepa|tortillas/i);
      }
    }
  });

  it("mg/g de proteína y total de esenciales salen de los valores reales del registro", () => {
    const lentils = FOOD_AMINO_ACID_PROFILES.lentils;
    expect(lentils.proteinG).toBe(9.02);
    expect(lentils.aminoAcids.lysine?.amountMg).toBe(630);
    const perGram = aminoAcidPerGramProtein(630, 9.02);
    expect(perGram).toBe(69.8);
    const essentials = ESSENTIAL_AMINO_ACIDS.reduce((sum, id) => sum + (lentils.aminoAcids[id]?.amountMg ?? 0), 0);
    expect(totalEssentialAminoAcids(lentils)).toBe(essentials);
    expect(essentials).toBe(3302);
  });

  it("el factor de conversión de nitrógeno es el documentado por USDA para cada alimento", () => {
    expect(FOOD_AMINO_ACID_PROFILES["white-rice"].proteinConversionFactor).toBe(5.95);
    expect(FOOD_AMINO_ACID_PROFILES["whole-milk"].proteinConversionFactor).toBe(6.38);
    expect(FOOD_AMINO_ACID_PROFILES.almonds.proteinConversionFactor).toBe(5.18);
    expect(FOOD_AMINO_ACID_PROFILES.lentils.proteinConversionFactor).toBe(6.25);
    expect(estimateNitrogenFromProtein(2.69, { conversionFactor: 5.95 }).nitrogenMg).toBe(452.1);
  });

  it("un alimento sin proteína o sin perfil no produce cocientes inventados (N/D)", () => {
    const oil = FOOD_AMINO_ACID_PROFILES["olive-oil"];
    expect(oil.proteinG).toBe(0);
    expect(oil.proteinConversionFactor).toBeNull();
    expect(aminoAcidPerGramProtein(oil.aminoAcids.lysine?.amountMg, oil.proteinG)).toBeNull();
    expect(FOOD_AMINO_ACID_PROFILES["chicken-breast"]).toBeUndefined();
    expect(FOOD_AMINO_ACID_PROFILES["greek-yogurt"]).toBeUndefined();
  });
});
