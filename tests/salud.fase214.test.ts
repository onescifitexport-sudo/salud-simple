import { describe, expect, it, vi } from "vitest";

vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: {} } } }));

import { FOODS } from "../lib/salud/data";
import {
  AMINO_ACIDS,
  FOOD_AMINO_ACID_PROFILES,
  REFERENCE_PATTERNS,
  essentialAminoAcidsForGrams,
  evaluateProteinQuality,
  limitingAminoAcid,
  type AminoAcidAmount,
  type AminoAcidId,
  type AminoAcidProfile,
  type ReferencePattern,
} from "../lib/salud/protein-profile";
import { AMINO_ACID_PROFILE_SOURCES } from "../lib/salud/amino-acid-data";

// Fase 21.4 — validación científica e integración nutricional.

function amount(mg: number): AminoAcidAmount {
  return {
    amountMg: mg, basis: "100g", servingSizeGrams: null, sourceId: "test", sourceName: "Prueba",
    recordId: "1", sourceUrl: null, accessedAt: "2026-12-11", method: "analytical", verification: "verified", preparation: "raw",
  };
}

function profile(perGram: Partial<Record<AminoAcidId, number>>, proteinG = 10): AminoAcidProfile {
  const aminoAcids: AminoAcidProfile["aminoAcids"] = {};
  for (const meta of AMINO_ACIDS) {
    const value = perGram[meta.id];
    aminoAcids[meta.id] = value === undefined ? null : amount(value * proteinG);
  }
  return { foodId: "synthetic", proteinG, preparation: "raw", aminoAcids };
}

// FAO/WHO-style pattern expressed with the combined sulfur and aromatic pairs only.
const PAIR_PATTERN: ReferencePattern = {
  sourceName: "Patrón sintético con pares",
  mgPerGramProtein: {
    histidine: 15, isoleucine: 30, leucine: 59, lysine: 45, threonine: 23, tryptophan: 6, valine: 39,
  },
  methionineCysteineMgPerGramProtein: 22,
  phenylalanineTyrosineMgPerGramProtein: 38,
};

describe("Fase 21.4 — patrones de referencia con pares (Met+Cys, Phe+Tyr)", () => {
  it("no incrusta patrones FAO/OMS sin fuente descargada", () => {
    expect(REFERENCE_PATTERNS).toHaveLength(0);
  });

  it("identifica el limitante usando el par combinado", () => {
    const perGram: Partial<Record<AminoAcidId, number>> = Object.fromEntries(AMINO_ACIDS.map((a) => [a.id, 80]));
    perGram.methionine = 10;
    perGram.cysteine = 5; // SAA = 15 / 22 = 0.68 → limitante
    const result = limitingAminoAcid(profile(perGram), PAIR_PATTERN);
    expect(result?.aminoAcid).toBe("methionine");
    expect(result?.mgPerGramProtein).toBe(15);
    expect(result?.ratio).toBe(0.68);
  });

  it("devuelve N/D si falta un miembro del par combinado", () => {
    const perGram: Partial<Record<AminoAcidId, number>> = Object.fromEntries(AMINO_ACIDS.map((a) => [a.id, 80]));
    perGram.cysteine = 0;
    const p = profile(perGram);
    p.aminoAcids.cysteine = null;
    expect(limitingAminoAcid(p, PAIR_PATTERN)).toBeNull();
  });

  it("calcula DIAAS con pares: cada miembro se digiere y luego se suma", () => {
    const perGram: Partial<Record<AminoAcidId, number>> = Object.fromEntries(AMINO_ACIDS.map((a) => [a.id, 80]));
    perGram.methionine = 10;
    perGram.cysteine = 5;
    // Met+Cys and Phe+Tyr need digestibility of BOTH members, including non-essential Cys/Tyr.
    const digest: Partial<Record<AminoAcidId, number>> = Object.fromEntries(AMINO_ACIDS.map((a) => [a.id, 0.9]));
    digest.cysteine = 0.5;
    // SAA digerible = 10×0.9 + 5×0.5 = 11.5; 11.5 / 22 = 0.52
    const q = evaluateProteinQuality({ profile: profile(perGram), pattern: PAIR_PATTERN, ilealDigestibility: digest });
    expect(q.diaas).toBeCloseTo(0.52, 2);
    expect(q.declaredProteinG).toBe(10);

    const withoutDigest = { ...digest };
    delete withoutDigest.cysteine;
    expect(evaluateProteinQuality({ profile: profile(perGram), pattern: PAIR_PATTERN, ilealDigestibility: withoutDigest }).diaas).toBeNull();
  });
});

describe("Fase 21.4 — integración y consistencia de perfiles", () => {
  it("convierte esenciales totales a gramos consumidos solo con base 100 g", () => {
    const lentils = FOOD_AMINO_ACID_PROFILES.lentils;
    expect(essentialAminoAcidsForGrams(lentils, 100)).toBe(3302);
    expect(essentialAminoAcidsForGrams(lentils, 180)).toBe(5943.6);
    expect(essentialAminoAcidsForGrams(null, 100)).toBeNull();
    expect(essentialAminoAcidsForGrams(lentils, -1)).toBeNull();
  });

  it("conserva la fecha real de consulta, la trazabilidad y la diferencia de proteína sin sobrescribir la ficha", () => {
    const lentils = FOOD_AMINO_ACID_PROFILES.lentils;
    expect(lentils.proteinG).toBe(9.02);
    expect(lentils.aminoAcids.lysine?.accessedAt).toBe("2026-12-11");
    expect(AMINO_ACID_PROFILE_SOURCES.lentils.description).toMatch(/cooked/i);
    // Cada perfil pertenece al catálogo y conserva el registro USDA.
    for (const [id, p] of Object.entries(FOOD_AMINO_ACID_PROFILES)) {
      expect(FOODS.some((f) => f.id === id)).toBe(true);
      expect(p.aminoAcids.histidine?.recordId).toMatch(/^\d+$/);
    }
    // El perfil de aceite de oliva no permite cocientes inventados.
    expect(FOOD_AMINO_ACID_PROFILES["olive-oil"].proteinConversionFactor).toBeNull();
  });
});
