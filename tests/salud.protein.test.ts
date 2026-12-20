import { describe, expect, it } from "vitest";

import {
  AMINO_ACIDS,
  ESSENTIAL_AMINO_ACIDS,
  FOOD_AMINO_ACID_PROFILES,
  GENERAL_NITROGEN_FACTOR,
  aminoAcidForGrams,
  aminoAcidPerGramProtein,
  compareProteinProfiles,
  estimateNitrogenFromProtein,
  biologicalValue,
  evaluateProteinQuality,
  ingestedNitrogenForPortion,
  knownAminoAcids,
  limitingAminoAcid,
  nitrogenBalance,
  profilePerGramProtein,
  totalEssentialAminoAcids,
  type AminoAcidAmount,
  type AminoAcidId,
  type AminoAcidProfile,
  type ReferencePattern,
} from "../lib/salud/protein-profile";

// Synthetic fixtures for calculation tests only, not nutrition claims.
const entry = (amountMg: number | null, overrides: Partial<AminoAcidAmount> = {}): AminoAcidAmount => ({
  amountMg,
  basis: "100g",
  sourceId: "fixture",
  sourceName: "Fixture source",
  accessedAt: "2026-12-11",
  method: "analytical",
  verification: "verified",
  ...overrides,
});

const fullProfile: AminoAcidProfile = {
  foodId: "f1",
  proteinG: 10,
  aminoAcids: Object.fromEntries(AMINO_ACIDS.map((a) => [a.id, entry(a.essential ? 500 : 300)])) as AminoAcidProfile["aminoAcids"],
};

const pattern: ReferencePattern = {
  sourceName: "Fixture pattern (mg/g protein)",
  mgPerGramProtein: Object.fromEntries(ESSENTIAL_AMINO_ACIDS.map((id) => [id, 25])) as ReferencePattern["mgPerGramProtein"],
};

describe("Fase 21.3.1 — perfil de aminoácidos", () => {
  it("declara exactamente los 20 aminoácidos, con 9 esenciales", () => {
    expect(AMINO_ACIDS).toHaveLength(20);
    expect(ESSENTIAL_AMINO_ACIDS).toEqual([
      "histidine", "isoleucine", "leucine", "lysine", "methionine",
      "phenylalanine", "threonine", "tryptophan", "valine",
    ]);
    expect(AMINO_ACIDS.filter((a) => !a.essential)).toHaveLength(11);
  });

  it("un aminoácido ausente es null (N/D), nunca cero, y no se inventa composición", () => {
    expect(FOOD_AMINO_ACID_PROFILES["sin-perfil-verificado"]).toBeUndefined();
    const partial: AminoAcidProfile = { foodId: "f1", aminoAcids: { lysine: entry(200), tryptophan: null } };
    expect(knownAminoAcids(partial)).toEqual(["lysine"]);
    const perGram = profilePerGramProtein(partial);
    expect(perGram.lysine).toBeNull(); // no protein -> cannot compute
    expect(perGram.leucine).toBeNull();
  });

  it("escala aminoácidos a los gramos consumidos según la base (100 g o porción)", () => {
    expect(aminoAcidForGrams(entry(200), 150)).toBe(300);
    expect(aminoAcidForGrams(entry(200, { basis: "serving", servingSizeGrams: 100 }), 50)).toBe(100);
    expect(aminoAcidForGrams(entry(200), 0)).toBe(0);
    expect(aminoAcidForGrams(entry(null), 100)).toBeNull();
    // 100 ml needs density we do not have, and a serving without grams cannot scale.
    expect(aminoAcidForGrams(entry(200, { basis: "100ml" }), 100)).toBeNull();
    expect(aminoAcidForGrams(entry(200, { basis: "serving", servingSizeGrams: null }), 100)).toBeNull();
    expect(aminoAcidForGrams(entry(200), -5)).toBeNull();
    expect(aminoAcidForGrams(undefined, 100)).toBeNull();
  });

  it("calcula mg por gramo de proteína solo con ambos valores válidos", () => {
    expect(aminoAcidPerGramProtein(500, 10)).toBe(50);
    expect(aminoAcidPerGramProtein(500, 0)).toBeNull();
    expect(aminoAcidPerGramProtein(null, 10)).toBeNull();
    expect(aminoAcidPerGramProtein(500, null)).toBeNull();
    expect(aminoAcidPerGramProtein(500, -1)).toBeNull();
  });

  it("suma los aminoácidos esenciales solo cuando los 9 están disponibles en la misma base", () => {
    expect(totalEssentialAminoAcids(fullProfile)).toBe(4500);
    const missingOne = {
      ...fullProfile,
      aminoAcids: { ...fullProfile.aminoAcids, lysine: null },
    };
    expect(totalEssentialAminoAcids(missingOne)).toBeNull();
    // Mixed bases cannot be summed.
    const mixed = {
      ...fullProfile,
      aminoAcids: { ...fullProfile.aminoAcids, lysine: entry(50, { basis: "serving", servingSizeGrams: 100 }) },
    };
    expect(totalEssentialAminoAcids(mixed)).toBeNull();
    expect(totalEssentialAminoAcids(null)).toBeNull();
  });

  it("identifica el aminoácido limitante solo con patrón de referencia y datos completos", () => {
    const profile: AminoAcidProfile = {
      ...fullProfile,
      aminoAcids: { ...fullProfile.aminoAcids, tryptophan: entry(50) }, // 5 mg/g protein vs 25 reference
      proteinG: 10,
      // Make tryptophan the only deficient amino acid: 5 mg/g vs 25 reference.
      
    };
    const limiting = limitingAminoAcid(profile, pattern);
    expect(limiting?.aminoAcid).toBe("tryptophan");
    expect(limiting?.ratio).toBe(0.2);
    expect(limiting?.patternSource).toBe("Fixture pattern (mg/g protein)");

    // No pattern -> no limiting amino acid.
    expect(limitingAminoAcid(profile, null)).toBeNull();
    // Incomplete data -> N/D.
    expect(limitingAminoAcid({ ...profile, aminoAcids: { ...profile.aminoAcids, valine: null } }, pattern)).toBeNull();
    // Pattern without a reference value -> N/D.
    expect(limitingAminoAcid(profile, { sourceName: "x", mgPerGramProtein: { lysine: 25 } })).toBeNull();
    expect(limitingAminoAcid(null, pattern)).toBeNull();
  });

  it("compara perfiles proteicos entre alimentos y deja null lo desconocido", () => {
    const other: AminoAcidProfile = {
      foodId: "f2",
      proteinG: 20,
      aminoAcids: { ...fullProfile.aminoAcids, lysine: entry(200), tryptophan: null },
    };
    const rows = compareProteinProfiles(fullProfile, other);
    expect(rows).toHaveLength(20);
    const lysine = rows.find((r) => r.aminoAcid === "lysine");
    expect(lysine).toEqual({ aminoAcid: "lysine", aMgPerGram: 50, bMgPerGram: 10, differenceMgPerGram: 40 });
    const tryptophan = rows.find((r) => r.aminoAcid === "tryptophan");
    expect(tryptophan?.bMgPerGram).toBeNull();
    expect(tryptophan?.differenceMgPerGram).toBeNull();
  });
});

describe("Fase 21.3.1 — metabolismo del nitrógeno", () => {
  it("estima nitrógeno desde la proteína con factor general 6.25 y lo marca como estimado", () => {
    expect(GENERAL_NITROGEN_FACTOR).toBe(6.25);
    const n = estimateNitrogenFromProtein(12.5);
    expect(n.nitrogenMg).toBe(2000);
    expect(n.type).toBe("estimated");
    expect(n.kind).toBe("estimated-from-protein");
    expect(n.conversionFactor).toBe(6.25);
    expect(n.verification).toBe("estimated");
  });

  it("usa factores específicos solo cuando se pasan y deja N/D sin proteína válida", () => {
    expect(estimateNitrogenFromProtein(10, { conversionFactor: 5.7 }).nitrogenMg).toBe(1754.4);
    expect(estimateNitrogenFromProtein(null).nitrogenMg).toBeNull();
    expect(estimateNitrogenFromProtein(undefined).nitrogenMg).toBeNull();
    expect(estimateNitrogenFromProtein(10, { conversionFactor: 0 }).nitrogenMg).toBeNull();
    expect(estimateNitrogenFromProtein(10, { conversionFactor: -1 }).nitrogenMg).toBeNull();
    expect(estimateNitrogenFromProtein(-3).nitrogenMg).toBeNull();
  });

  it("calcula el nitrógeno ingerido por porción y lo distingue del producido por el organismo", () => {
    const n = ingestedNitrogenForPortion(25);
    expect(n.nitrogenMg).toBe(4000);
    expect(n.kind).toBe("ingested-portion");
    expect(n.type).toBe("estimated");
    expect(ingestedNitrogenForPortion(null).nitrogenMg).toBeNull();
  });

  it("el balance nitrogenado es N/D sin datos de excreción y nunca clínicamente válido", () => {
    const noExcretion = nitrogenBalance({ ingestedMg: 4000, excretedMg: null, urinaryLossMg: null, otherLossesMg: null });
    expect(noExcretion.balanceMg).toBeNull();
    expect(noExcretion.status).toBe("N/D");
    expect(noExcretion.clinicallyValid).toBe(false);
    expect(noExcretion.missingFields).toEqual(["excretedMg", "urinaryLossMg", "otherLossesMg"]);

    // Excreted without ingested -> N/D.
    expect(nitrogenBalance({ ingestedMg: null, excretedMg: 3000, urinaryLossMg: null, otherLossesMg: null }).balanceMg).toBeNull();

    // Directly reported excreted value.
    const direct = nitrogenBalance({ ingestedMg: 4000, excretedMg: 3500, urinaryLossMg: null, otherLossesMg: null });
    expect(direct.balanceMg).toBe(500);
    expect(direct.status).toBe("estimated");
    expect(direct.clinicallyValid).toBe(false);

    // Urinary + other losses combine; a missing part stays N/D.
    expect(nitrogenBalance({ ingestedMg: 4000, excretedMg: null, urinaryLossMg: 3000, otherLossesMg: 500 }).balanceMg).toBe(500);
    expect(nitrogenBalance({ ingestedMg: 4000, excretedMg: null, urinaryLossMg: 3000, otherLossesMg: null }).balanceMg).toBeNull();
  });
});

describe("Fase 21.3.1 — calidad proteica", () => {
  it("no calcula DIAAS ni PDCAAS sin digestibilidad, y conserva la proteína declarada", () => {
    const q = evaluateProteinQuality({ profile: fullProfile, pattern: null, ilealDigestibility: null });
    expect(q.diaas).toBeNull();
    expect(q.pdcaas).toBeNull();
    expect(q.limiting).toBeNull();
    expect(q.declaredProteinG).toBe(10);
    expect(q.biologicalValue.valuePercent).toBeNull();
    expect(q.biologicalValue.type).toBe("unavailable");
    expect(q.missing).toEqual(expect.arrayContaining(["referencePattern", "ilealDigestibility", "faecalDigestibility", "biologicalValue"]));
  });

  it("calcula DIAAS solo con digestibilidad ileal por aminoácido y patrón, sin inflar la proteína", () => {
    const digestibility = Object.fromEntries(ESSENTIAL_AMINO_ACIDS.map((id) => [id, 0.8])) as Partial<Record<AminoAcidId, number>>;
    const q = evaluateProteinQuality({ profile: fullProfile, pattern, ilealDigestibility: digestibility });
    // 5 mg/g × 0.8 / 25 = 0.16
    expect(q.diaas).toBe(1.6);
    expect(q.declaredProteinG).toBe(10);

    const incomplete = evaluateProteinQuality({ profile: fullProfile, pattern, ilealDigestibility: { ...digestibility, lysine: null } });
    expect(incomplete.diaas).toBeNull();
  });

  it("valor biológico: N/D sin nitrógeno medido y VB = retenido/absorbido × 100 con datos medidos", () => {
    // Missing one measured input → N/D, never estimated from protein.
    expect(biologicalValue({ ingestedNitrogenMg: 10000, faecalNitrogenMg: 1500, urinaryNitrogenMg: null }).valuePercent).toBeNull();
    expect(biologicalValue(null).valuePercent).toBeNull();
    // Invalid negative input → N/D.
    expect(biologicalValue({ ingestedNitrogenMg: 10000, faecalNitrogenMg: -1, urinaryNitrogenMg: 5000 }).valuePercent).toBeNull();
    // Absorbed ≤ 0 → no division.
    const noAbsorbed = biologicalValue({ ingestedNitrogenMg: 1000, faecalNitrogenMg: 1000, urinaryNitrogenMg: 0 });
    expect(noAbsorbed.valuePercent).toBeNull();
    expect(noAbsorbed.absorbedNitrogenMg).toBe(0);
    // 10000 ingested, 1500 faecal → absorbed 8500; 5000 urinary → retained 3500; VB = 41.2 %.
    const vb = biologicalValue({ ingestedNitrogenMg: 10000, faecalNitrogenMg: 1500, urinaryNitrogenMg: 5000, sourceName: "Estudio citado" });
    expect(vb.absorbedNitrogenMg).toBe(8500);
    expect(vb.retainedNitrogenMg).toBe(3500);
    expect(vb.valuePercent).toBe(41.2);
    expect(vb.type).toBe("measured");
    expect(vb.missingFields).toEqual([]);

    const q = evaluateProteinQuality({
      profile: fullProfile, pattern: null, ilealDigestibility: null,
      biologicalValueInput: { ingestedNitrogenMg: 10000, faecalNitrogenMg: 1500, urinaryNitrogenMg: 5000 },
    });
    expect(q.biologicalValue.valuePercent).toBe(41.2);
    expect(q.missing).not.toContain("biologicalValue");
  });
});
