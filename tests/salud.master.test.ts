import { describe, expect, it, vi } from "vitest";

// data.ts reads expo-constants at module load; stub it so vitest can parse the catalog.
vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: {} } } }));

import { FOOD_NUTRITION, FOODS, type NutrientProfile } from "../lib/salud/data";
import { STORAGE_KEY } from "../lib/salud/model";
import { NUTRIENT_FIELD_NAMES, NUTRIENT_FIELDS, evidenceForField } from "../lib/salud/nutrition";
import {
  AMINO_ACIDS,
  ESSENTIAL_AMINO_ACIDS,
  FOOD_AMINO_ACID_PROFILES,
  REFERENCE_PATTERNS,
  aminoAcidForGrams,
  aminoAcidsForGrams,
  evaluateProteinQuality,
  limitingAminoAcid,
  nitrogenRowsForProfile,
  profilePerGramProtein,
  referencePatternById,
  type AminoAcidAmount,
  type AminoAcidId,
  type AminoAcidProfile,
  type ReferencePattern,
} from "../lib/salud/protein-profile";

const entry = (amountMg: number | null, over: Partial<AminoAcidAmount> = {}): AminoAcidAmount => ({
  amountMg,
  basis: "100g",
  sourceId: "s",
  sourceName: "Fuente de prueba",
  recordId: "r",
  accessedAt: "2026-12-11",
  method: "analytical",
  verification: "verified",
  ...over,
});

const fullProfile = (perGram: Partial<Record<AminoAcidId, number>>, proteinG = 100): AminoAcidProfile => ({
  foodId: "synthetic",
  proteinG,
  aminoAcids: Object.fromEntries(
    Object.entries(perGram).map(([id, v]) => [id, entry(v === undefined ? 0 : (v as number) * proteinG)]),
  ),
});

const perGramAll = (value: (id: AminoAcidId) => number): Partial<Record<AminoAcidId, number>> =>
  Object.fromEntries(AMINO_ACIDS.map((a) => [a.id, value(a.id)])) as Partial<Record<AminoAcidId, number>>;

describe("Fase 21.3 maestra — contrato y compatibilidad histórica", () => {
  it("conserva STORAGE_KEY, los 11 nutrientes y los 42 alimentos", () => {
    expect(STORAGE_KEY).toBe("salud-simple-local-v1");
    expect(NUTRIENT_FIELD_NAMES).toHaveLength(11);
    expect(NUTRIENT_FIELDS).toHaveLength(11);
    expect(FOODS).toHaveLength(42);
    expect(Object.keys(FOOD_NUTRITION)).toHaveLength(42);
    for (const id of Object.keys(FOOD_NUTRITION)) {
      expect(FOODS.some((f) => f.id === id)).toBe(true);
    }
  });

  it("un perfil histórico mínimo (sin campos 21.3) sigue siendo válido y trazable", () => {
    const historical = {
      basis: "100g", servingSizeGrams: null, energyKcal: 100, proteinG: 9, carbohydratesG: 20,
      sugarsG: null, fatG: 1, saturatedFatG: null, fiberG: 8, sodiumMg: 6,
      potassiumMg: 310, magnesiumMg: 36, calciumMg: 19,
      status: "verified", sourceName: "USDA FoodData Central", sourceId: "1", sourceUrl: null,
      accessedAt: "2026-12-11", preparation: null, notes: "",
    } satisfies NutrientProfile;
    const ev = evidenceForField(historical, "proteinG");
    expect(ev?.sourceId).toBe("1");
    expect(ev?.recordId).toBe("1");
    expect(ev?.sourceName).toBe("USDA FoodData Central");
    expect(evidenceForField(historical, "sugarsG")).toBeNull();
  });

  it("cada valor no nulo de FOOD_NUTRITION tiene evidencia individual con fuente e id", () => {
    for (const [foodId, record] of Object.entries(FOOD_NUTRITION)) {
      for (const profile of record.profiles) {
        for (const field of NUTRIENT_FIELD_NAMES) {
          const value = (profile as unknown as Record<string, number | null>)[field];
          if (value === null) continue;
          const ev = evidenceForField(profile, field);
          expect(ev, `${foodId}.${field}`).not.toBeNull();
          expect(ev?.sourceId, `${foodId}.${field}`).toBeTruthy();
          expect(ev?.sourceName, `${foodId}.${field}`).toBeTruthy();
          expect(ev?.accessedAt, `${foodId}.${field}`).toBeTruthy();
        }
      }
    }
  });

  it("los perfiles de aminoácidos solo existen para alimentos del catálogo y son trazables", () => {
    const ids = Object.keys(FOOD_AMINO_ACID_PROFILES);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(FOOD_NUTRITION[id], id).toBeDefined();
      const p = FOOD_AMINO_ACID_PROFILES[id];
      expect(p.proteinConversionFactor === null || p.proteinConversionFactor === undefined || p.proteinConversionFactor > 0).toBe(true);
      for (const [aaId, value] of Object.entries(p.aminoAcids)) {
        if (!value) continue;
        expect(value.sourceId, `${id}.${aaId}`).toBeTruthy();
        expect(value.sourceName, `${id}.${aaId}`).toBeTruthy();
        expect(value.recordId, `${id}.${aaId}`).toBeTruthy();
        expect(value.accessedAt, `${id}.${aaId}`).toBeTruthy();
        expect(["analytical", "calculated", "bibliographic", "label", "unknown"]).toContain(value.method);
        expect(value.basis, `${id}.${aaId}`).toBe("100g");
        expect(AMINO_ACIDS.some((m) => m.id === aaId)).toBe(true);
      }
    }
  });

  it("expone los 20 aminoácidos y los 9 esenciales", () => {
    expect(AMINO_ACIDS).toHaveLength(20);
    expect(new Set(AMINO_ACIDS.map((a) => a.id)).size).toBe(20);
    expect(ESSENTIAL_AMINO_ACIDS).toHaveLength(9);
  });
});

describe("Fase 21.3 maestra — conversión de unidades, porciones y desconocidos", () => {
  it("escala por gramos consumidos en base 100 g, 100 ml y porción", () => {
    expect(aminoAcidForGrams(entry(630), 50)).toBe(315);
    expect(aminoAcidForGrams(entry(630), 0)).toBe(0);
    expect(aminoAcidForGrams(entry(630, { basis: "100ml" }), 50)).toBeNull();
    expect(aminoAcidForGrams(entry(1000, { basis: "serving", servingSizeGrams: 200 }), 50)).toBe(250);
    expect(aminoAcidForGrams(entry(1000, { basis: "serving", servingSizeGrams: null }), 50)).toBeNull();
  });

  it("valores desconocidos, negativos o no finitos son null, nunca cero", () => {
    expect(aminoAcidForGrams(entry(null), 50)).toBeNull();
    expect(aminoAcidForGrams(null, 50)).toBeNull();
    expect(aminoAcidForGrams(entry(630), -1)).toBeNull();
    expect(aminoAcidForGrams(entry(630), Number.NaN)).toBeNull();
    expect(aminoAcidForGrams(entry(Number.POSITIVE_INFINITY), 50)).toBeNull();
  });

  it("aminoácidos por porción consumida y mg/g de proteína solo con proteína válida", () => {
    const profile: AminoAcidProfile = {
      foodId: "x", proteinG: 9,
      aminoAcids: { lysine: entry(630), cysteine: entry(null) },
    };
    const scaled = aminoAcidsForGrams(profile, 150);
    expect(scaled.lysine).toBe(945);
    expect(scaled.cysteine).toBeNull();
    const perGram = profilePerGramProtein(profile);
    expect(perGram.lysine).toBe(70);
    expect(perGram.cysteine).toBeNull();
    expect(profilePerGramProtein({ ...profile, proteinG: 0 }).lysine).toBeNull();
    expect(profilePerGramProtein({ ...profile, proteinG: null }).lysine).toBeNull();
  });

  it("conserva 3 aminoácidos en N/D por alimento cuando la fuente SR Legacy no los informa", () => {
    const profile = FOOD_AMINO_ACID_PROFILES.lentils;
    expect(profile).toBeDefined();
    const missing = AMINO_ACIDS.filter((a) => (profile.aminoAcids[a.id]?.amountMg ?? null) === null).map((a) => a.id);
    expect(missing.sort()).toEqual(["asparagine", "cysteine", "glutamine"]);
  });
});

describe("Fase 21.3 maestra — aminoácido limitante y patrones", () => {
  const individualPattern: ReferencePattern = {
    sourceName: "Patrón sintético de prueba (no es un valor FAO)",
    mgPerGramProtein: perGramAll(() => 20),
  };

  it("no hay patrones inventados cargados y el catálogo no contiene el perfil", () => {
    expect(REFERENCE_PATTERNS).toHaveLength(0);
    expect(referencePatternById("fao-2013")).toBeNull();
    expect(limitingAminoAcid(FOOD_AMINO_ACID_PROFILES.lentils, individualPattern)).toBeNull();
  });

  it("sin patrón o sin perfil no calcula limitante; con datos incompletos devuelve null", () => {
    const complete = fullProfile(perGramAll(() => 50));
    expect(limitingAminoAcid(complete, null)).toBeNull();
    expect(limitingAminoAcid(null, individualPattern)).toBeNull();
    const incomplete = fullProfile(perGramAll(() => 50));
    incomplete.aminoAcids.lysine = entry(null);
    expect(limitingAminoAcid(incomplete, individualPattern)).toBeNull();
  });

  it("elige el menor cociente entre los 9 esenciales con patrón individual", () => {
    const profile = fullProfile(perGramAll((id) => (id === "lysine" ? 22 : 40)));
    const result = limitingAminoAcid(profile, individualPattern);
    expect(result?.aminoAcid).toBe("lysine");
    expect(result?.ratio).toBe(1.1);
    expect(result?.mgPerGramProtein).toBe(22);
    expect(result?.referenceMgPerGramProtein).toBe(20);
  });

  it("combina Met+Cys y Phe+Tyr cuando el patrón trae el par", () => {
    const pattern: ReferencePattern = {
      sourceName: "Patrón sintético de prueba (no es un valor FAO)",
      mgPerGramProtein: perGramAll((id) => (id === "methionine" || id === "cysteine" || id === "phenylalanine" || id === "tyrosine" ? 100 : 20)),
      methionineCysteineMgPerGramProtein: 50,
      phenylalanineTyrosineMgPerGramProtein: 50,
    };
    const profile = fullProfile(perGramAll((id) => (id === "methionine" || id === "cysteine" ? 15 : id === "phenylalanine" || id === "tyrosine" ? 50 : 40)));
    const result = limitingAminoAcid(profile, pattern);
    expect(result?.aminoAcid).toBe("methionine");
    expect(result?.mgPerGramProtein).toBe(30);
    expect(result?.ratio).toBe(0.6);

    const noCysteine = fullProfile(perGramAll((id) => (id === "methionine" || id === "phenylalanine" || id === "tyrosine" ? 15 : 40)));
    noCysteine.aminoAcids.cysteine = entry(null);
    expect(limitingAminoAcid(noCysteine, pattern)).toBeNull();
  });
});

describe("Fase 21.3 maestra — nitrógeno y balance", () => {
  it("estima nitrógeno desde proteína con el factor general y el específico, y no marca porción sin gramos", () => {
    const rows = (id: string) => Object.fromEntries(nitrogenRowsForProfile(FOOD_AMINO_ACID_PROFILES[id]).map((r) => [r.id, r]));
    const lentils = rows("lentils");
    expect(lentils["estimated-from-protein"].nitrogenMg).toBe(1443.2);
    expect(lentils["estimated-from-protein"].type).toBe("estimated");
    expect(lentils["ingested-portion"].nitrogenMg).toBeNull();
    expect(lentils["total-measured"].nitrogenMg).toBeNull();
    expect(lentils["total-measured"].type).toBe("unavailable");
    expect(lentils.balance.nitrogenMg).toBeNull();

    const rice = rows("white-rice");
    expect(rice["estimated-from-protein"].nitrogenMg).toBe(452.1);
    expect(rice["ingested-portion"].nitrogenMg).toBeNull();
  });

  it("calcula nitrógeno ingerido por porción cuando la porción se define y lo marca estimado", () => {
    const portion = nitrogenRowsForProfile(FOOD_AMINO_ACID_PROFILES["white-rice"], { portionGrams: 150 });
    const ingested = portion.find((r) => r.id === "ingested-portion");
    expect(ingested?.nitrogenMg).toBe(679);
    expect(ingested?.type).toBe("estimated");
    expect(portion.find((r) => r.id === "balance")?.nitrogenMg).toBeNull();
  });

  it("usa mediciones cuando la fuente las aporta y solo entonces calcula balance", () => {
    const measured = (mg: number) => ({
      nitrogenMg: mg, kind: "total-measured" as const, type: "measured" as const, method: "Kjeldahl",
      sourceId: "lab-test", sourceName: "Laboratorio de prueba", accessedAt: "2026-12-11",
      conversionFactor: null, verification: "verified" as const,
    });
    const base: AminoAcidProfile = { foodId: "synthetic", proteinG: 10, aminoAcids: {} };
    const noLosses = Object.fromEntries(nitrogenRowsForProfile({ ...base, nitrogenMeasurements: { totalMeasuredMg: measured(1500) } }).map((r) => [r.id, r]));
    expect(noLosses["total-measured"].nitrogenMg).toBe(1500);
    expect(noLosses["total-measured"].type).toBe("measured");
    expect(noLosses.balance.nitrogenMg).toBeNull();

    const complete = Object.fromEntries(nitrogenRowsForProfile({
      ...base,
      nitrogenMeasurements: { totalMeasuredMg: measured(1600), faecalMg: measured(200), urinaryMg: measured(900), otherLossesMg: measured(100) },
    }).map((r) => [r.id, r]));
    expect(complete.balance.nitrogenMg).toBe(400);
    expect(complete.balance.type).toBe("estimated");
    expect(complete["non-protein"].nitrogenMg).toBeNull();

    const missingOther = nitrogenRowsForProfile({
      ...base,
      nitrogenMeasurements: { totalMeasuredMg: measured(1600), faecalMg: measured(200), urinaryMg: measured(900) },
    }).find((r) => r.id === "balance");
    expect(missingOther?.nitrogenMg).toBeNull();
  });
});

describe("Fase 21.3 maestra — calidad proteica", () => {
  it("no muestra DIAAS, PDCAAS ni VB como verificados si faltan entradas", () => {
    const profile = fullProfile(perGramAll(() => 40));
    const q = evaluateProteinQuality({ profile, pattern: null, ilealDigestibility: null });
    expect(q.diaas).toBeNull();
    expect(q.pdcaas).toBeNull();
    expect(q.limiting).toBeNull();
    expect(q.biologicalValue.valuePercent).toBeNull();
    expect(q.missing).toEqual(expect.arrayContaining(["referencePattern", "ilealDigestibility", "faecalDigestibility", "biologicalValue"]));
    expect(q.declaredProteinG).toBe(100);
  });

  it("calcula DIAAS solo con patrón y digestibilidad ileal completos, sin alterar la proteína declarada", () => {
    const pattern: ReferencePattern = { sourceName: "Patrón sintético de prueba", mgPerGramProtein: perGramAll(() => 20) };
    const profile = fullProfile(perGramAll((id) => (id === "lysine" ? 22 : 40)));
    const digest = perGramAll(() => 0.9) as Partial<Record<AminoAcidId, number>>;
    const q = evaluateProteinQuality({ profile, pattern, ilealDigestibility: digest });
    expect(q.diaas).toBe(0.99);
    expect(q.declaredProteinG).toBe(100);
    expect(q.pdcaas).toBeNull();

    const missingOne = { ...digest };
    delete missingOne.lysine;
    expect(evaluateProteinQuality({ profile, pattern, ilealDigestibility: missingOne }).diaas).toBeNull();
  });

  it("VB solo con los tres nitrógenos medidos", () => {
    const profile = fullProfile(perGramAll(() => 40));
    const q = evaluateProteinQuality({
      profile, pattern: null,
      biologicalValueInput: { ingestedNitrogenMg: 10000, faecalNitrogenMg: 1500, urinaryNitrogenMg: 5000, sourceName: "Prueba" },
    });
    expect(q.biologicalValue.valuePercent).toBe(41.2);
    expect(q.biologicalValue.absorbedNitrogenMg).toBe(8500);
    expect(q.biologicalValue.retainedNitrogenMg).toBe(3500);
  });
});
