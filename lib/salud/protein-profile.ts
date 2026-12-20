/**
 * Fase 21.3.1 — Perfil de aminoácidos y metabolismo del nitrógeno.
 *
 * Pure calculation module. No value is ever invented: a missing measurement is
 * `null`, shown as "N/D". Amino acid composition is never estimated from total
 * protein times generic percentages, and no clinical nitrogen balance or
 * DIAAS score is produced without the required measured inputs.
 */

import { VERIFIED_AMINO_ACID_PROFILES } from "./amino-acid-data";

export type AminoAcidId =
  | "histidine" | "isoleucine" | "leucine" | "lysine" | "methionine"
  | "phenylalanine" | "threonine" | "tryptophan" | "valine"
  | "alanine" | "arginine" | "asparagine" | "asparticAcid" | "cysteine"
  | "glutamine" | "glutamicAcid" | "glycine" | "proline" | "serine" | "tyrosine";

export interface AminoAcidMeta {
  id: AminoAcidId;
  es: string;
  en: string;
  essential: boolean;
}

export const AMINO_ACIDS: readonly AminoAcidMeta[] = [
  { id: "histidine", es: "Histidina", en: "Histidine", essential: true },
  { id: "isoleucine", es: "Isoleucina", en: "Isoleucine", essential: true },
  { id: "leucine", es: "Leucina", en: "Leucine", essential: true },
  { id: "lysine", es: "Lisina", en: "Lysine", essential: true },
  { id: "methionine", es: "Metionina", en: "Methionine", essential: true },
  { id: "phenylalanine", es: "Fenilalanina", en: "Phenylalanine", essential: true },
  { id: "threonine", es: "Treonina", en: "Threonine", essential: true },
  { id: "tryptophan", es: "Triptófano", en: "Tryptophan", essential: true },
  { id: "valine", es: "Valina", en: "Valine", essential: true },
  { id: "alanine", es: "Alanina", en: "Alanine", essential: false },
  { id: "arginine", es: "Arginina", en: "Arginine", essential: false },
  { id: "asparagine", es: "Asparagina", en: "Asparagine", essential: false },
  { id: "asparticAcid", es: "Ácido aspártico", en: "Aspartic acid", essential: false },
  { id: "cysteine", es: "Cisteína", en: "Cysteine", essential: false },
  { id: "glutamine", es: "Glutamina", en: "Glutamine", essential: false },
  { id: "glutamicAcid", es: "Ácido glutámico", en: "Glutamic acid", essential: false },
  { id: "glycine", es: "Glicina", en: "Glycine", essential: false },
  { id: "proline", es: "Prolina", en: "Proline", essential: false },
  { id: "serine", es: "Serina", en: "Serine", essential: false },
  { id: "tyrosine", es: "Tirosina", en: "Tyrosine", essential: false },
];

export const ESSENTIAL_AMINO_ACIDS: readonly AminoAcidId[] = AMINO_ACIDS.filter((a) => a.essential).map((a) => a.id);

export type AminoAcidBasis = "100g" | "100ml" | "serving";
export type AminoAcidMethod = "analytical" | "calculated" | "bibliographic" | "label" | "unknown";
export type VerificationStatus = "verified" | "estimated" | "unavailable";

/** One amino acid value with its own traceability. `amountMg: null` means unknown. */
export interface AminoAcidAmount {
  amountMg: number | null;
  basis: AminoAcidBasis;
  /** Required when basis is "serving" to convert to grams or scale by portion. */
  servingSizeGrams?: number | null;
  sourceId: string | null;
  sourceName: string | null;
  recordId?: string | null;
  sourceUrl?: string | null;
  accessedAt: string | null;
  method: AminoAcidMethod;
  verification: VerificationStatus;
  /** Preparation state of the sourced record (raw, cooked, canned…); never mixed across states. */
  preparation?: string | null;
  /** Individual evidence note (analytical method, record code…). */
  evidence?: string | null;
}

export interface AminoAcidProfile {
  foodId: string;
  /** Missing keys or null amounts are unknown; never treated as zero. */
  aminoAcids: Partial<Record<AminoAcidId, AminoAcidAmount | null>>;
  /** Protein (g) on the same basis, used for mg/g protein ratios. */
  proteinG?: number | null;
  /** Preparation state shared by every value of this profile. */
  preparation?: string | null;
  /** Food-specific protein conversion factor documented by the source; null/absent → general 6.25. */
  proteinConversionFactor?: number | null;
  /** Measured nitrogen fractions, only when a source reports them; never estimated here. */
  nitrogenMeasurements?: NitrogenMeasurements | null;
}

export type AminoAcidPerGram = Partial<Record<AminoAcidId, number | null>>;

function round(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Scale an amino acid amount to a consumed weight in grams. Unknown stays null. */
export function aminoAcidForGrams(entry: AminoAcidAmount | null | undefined, grams: number): number | null {
  if (!entry || entry.amountMg === null || !Number.isFinite(entry.amountMg) || !Number.isFinite(grams) || grams < 0) {
    return null;
  }
  if (entry.basis === "100ml") return null; // needs density; not available here
  if (entry.basis === "serving") {
    const serving = entry.servingSizeGrams;
    if (!serving || serving <= 0) return null;
    return round((entry.amountMg * grams) / serving);
  }
  return round((entry.amountMg * grams) / 100);
}

/** Total essential amino acids (mg) on the profile's reference basis, only if all 9 are known. */
export function totalEssentialAminoAcids(profile: AminoAcidProfile | null | undefined): number | null {
  if (!profile) return null;
  const basis = basisOf(profile);
  if (!basis) return null;
  let total = 0;
  for (const id of ESSENTIAL_AMINO_ACIDS) {
    const entry = profile.aminoAcids[id];
    if (!entry || entry.amountMg === null || entry.basis !== basis) return null;
    total += entry.amountMg;
  }
  return round(total);
}

function basisOf(profile: AminoAcidProfile): AminoAcidBasis | null {
  const bases = new Set<AminoAcidBasis>();
  for (const meta of AMINO_ACIDS) {
    const entry = profile.aminoAcids[meta.id];
    if (entry && entry.amountMg !== null) bases.add(entry.basis);
  }
  return bases.size === 1 ? [...bases][0] : null;
}

/** Essential amino acids (mg) supplied by `grams` of a 100 g-basis profile; null when any is unknown. */
export function essentialAminoAcidsForGrams(profile: AminoAcidProfile | null | undefined, grams: number): number | null {
  if (!Number.isFinite(grams) || grams < 0) return null;
  const per100g = totalEssentialAminoAcids(profile);
  if (per100g === null || basisOf(profile as AminoAcidProfile) !== "100g") return null;
  return round((per100g * grams) / 100);
}

/** mg of amino acid per gram of protein, only when both values are valid. */
export function aminoAcidPerGramProtein(
  amountMg: number | null | undefined,
  proteinG: number | null | undefined,
): number | null {
  if (amountMg === null || amountMg === undefined || proteinG === null || proteinG === undefined) return null;
  if (!Number.isFinite(amountMg) || !Number.isFinite(proteinG) || proteinG <= 0) return null;
  return round(amountMg / proteinG, 1);
}

/** All amino acids expressed as mg/g protein when the profile's protein is valid. */
export function profilePerGramProtein(profile: AminoAcidProfile | null | undefined): AminoAcidPerGram {
  const out: AminoAcidPerGram = {};
  if (!profile) return out;
  for (const meta of AMINO_ACIDS) {
    const entry = profile.aminoAcids[meta.id];
    out[meta.id] = entry && entry.amountMg !== null && entry.basis !== "100ml"
      ? aminoAcidPerGramProtein(entry.amountMg, profile.proteinG)
      : null;
  }
  return out;
}

/**
 * Reference scoring pattern supplied by a technical source, in mg/g protein.
 * Not built in: no pattern is assumed without a cited source. Scoring patterns
 * (FAO/WHO) state sulfur amino acids (Met+Cys) and aromatic amino acids
 * (Phe+Tyr) as pairs, so a pattern may carry those combined values instead of
 * individual references.
 */
export interface ReferencePattern {
  sourceName: string;
  sourceId?: string | null;
  sourceUrl?: string | null;
  /** mg of each indispensable amino acid per g of reference protein. */
  mgPerGramProtein: Partial<Record<AminoAcidId, number | null>>;
  /** Combined sulfur amino acids (methionine + cysteine), mg/g reference protein. */
  methionineCysteineMgPerGramProtein?: number | null;
  /** Combined aromatic amino acids (phenylalanine + tyrosine), mg/g reference protein. */
  phenylalanineTyrosineMgPerGramProtein?: number | null;
}

/**
 * Verified reference patterns. Empty on purpose: the FAO 2013 report could not
 * be downloaded in this environment, and a numeric pattern is never embedded
 * from memory. A pattern is added only together with its cited source.
 */
export const REFERENCE_PATTERNS: readonly ReferencePattern[] = [];

export function referencePatternById(sourceId: string): ReferencePattern | null {
  return REFERENCE_PATTERNS.find((pattern) => pattern.sourceId === sourceId) ?? null;
}

export interface LimitingAminoAcid {
  aminoAcid: AminoAcidId;
  ratio: number;
  mgPerGramProtein: number;
  referenceMgPerGramProtein: number;
  patternSource: string;
}

/**
 * Limiting amino acid: only when every essential amino acid, protein and the
 * reference pattern are available. Returns null otherwise.
 */
/**
 * Scoreable units shared by the limiting amino acid and DIAAS: the 9
 * indispensable amino acids, with Met+Cys and Phe+Tyr combined when the
 * pattern supplies the combined reference. Returns null if the pattern leaves
 * any indispensable amino acid uncovered.
 */
function scoringUnits(
  perGram: AminoAcidPerGram,
  pattern: ReferencePattern,
): Array<{ id: AminoAcidId; members: AminoAcidId[]; reference: number }> | null {
  const pairs: Array<{ ids: [AminoAcidId, AminoAcidId]; reference: number | null | undefined }> = [
    { ids: ["methionine", "cysteine"], reference: pattern.methionineCysteineMgPerGramProtein },
    { ids: ["phenylalanine", "tyrosine"], reference: pattern.phenylalanineTyrosineMgPerGramProtein },
  ];
  const pairIds = new Set<AminoAcidId>(pairs.flatMap((p) => p.ids));
  const units: Array<{ id: AminoAcidId; members: AminoAcidId[]; reference: number }> = [];
  for (const id of ESSENTIAL_AMINO_ACIDS) {
    if (pairIds.has(id)) continue;
    const reference = pattern.mgPerGramProtein[id];
    if (reference === null || reference === undefined || reference <= 0) return null;
    units.push({ id, members: [id], reference });
  }
  for (const pair of pairs) {
    if (pair.reference === null || pair.reference === undefined) {
      // Pair not covered: score only the individual members the pattern lists
      // (older patterns list Met/Phe only, never Cys/Tyr).
      let covered = false;
      for (const id of pair.ids) {
        const reference = pattern.mgPerGramProtein[id];
        if (reference !== null && reference !== undefined) {
          if (reference <= 0) return null;
          units.push({ id, members: [id], reference });
          covered = true;
        }
      }
      if (!covered) return null;
      continue;
    }
    if (pair.reference <= 0) return null;
    units.push({ id: pair.ids[0], members: [...pair.ids], reference: pair.reference });
  }
  return units;
}

export function limitingAminoAcid(
  profile: AminoAcidProfile | null | undefined,
  pattern: ReferencePattern | null | undefined,
): LimitingAminoAcid | null {
  if (!profile || !pattern) return null;
  const perGram = profilePerGramProtein(profile);
  const units = scoringUnits(perGram, pattern);
  if (!units) return null;
  let worst: LimitingAminoAcid | null = null;
  for (const unit of units) {
    const values = unit.members.map((id) => perGram[id]);
    if (values.some((value) => value === null || value === undefined)) return null;
    const actual = round((values as number[]).reduce((sum, value) => sum + value, 0), 1);
    const ratio = actual / unit.reference;
    if (!worst || ratio < worst.ratio) {
      worst = { aminoAcid: unit.id, ratio: round(ratio, 2), mgPerGramProtein: actual, referenceMgPerGramProtein: unit.reference, patternSource: pattern.sourceName };
    }
  }
  return worst;
}

/** Amino acids scaled to a consumed weight (g). Missing data stays null; never zero-filled. */
export function aminoAcidsForGrams(
  profile: AminoAcidProfile | null | undefined,
  grams: number,
): Partial<Record<AminoAcidId, number | null>> {
  const out: Partial<Record<AminoAcidId, number | null>> = {};
  for (const meta of AMINO_ACIDS) {
    out[meta.id] = aminoAcidForGrams(profile?.aminoAcids[meta.id], grams);
  }
  return out;
}

export interface ProteinComparisonRow {
  aminoAcid: AminoAcidId;
  aMgPerGram: number | null;
  bMgPerGram: number | null;
  /** a - b when both are valid. */
  differenceMgPerGram: number | null;
}

/** Side-by-side comparison of two profiles (mg/g protein); unknown stays null. */
export function compareProteinProfiles(
  a: AminoAcidProfile | null | undefined,
  b: AminoAcidProfile | null | undefined,
): ProteinComparisonRow[] {
  const pa = profilePerGramProtein(a);
  const pb = profilePerGramProtein(b);
  return AMINO_ACIDS.map((meta) => {
    const va = pa[meta.id] ?? null;
    const vb = pb[meta.id] ?? null;
    return {
      aminoAcid: meta.id,
      aMgPerGram: va,
      bMgPerGram: vb,
      differenceMgPerGram: va !== null && vb !== null ? round(va - vb, 1) : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Metabolismo del nitrógeno
// ---------------------------------------------------------------------------

export type NitrogenKind = "total-measured" | "estimated-from-protein" | "non-protein" | "ingested-portion";

export interface NitrogenValue {
  nitrogenMg: number | null;
  kind: NitrogenKind;
  /** "measured" only for a laboratory/analytical value. */
  type: "measured" | "estimated";
  sourceId: string | null;
  sourceName: string | null;
  method: string | null;
  /** Applied only when type is "estimated". */
  conversionFactor: number | null;
  accessedAt: string | null;
  verification: VerificationStatus;
  note?: string | null;
}

/** General reference factor (Jones). Food-specific factors only from a cited source. */
export const GENERAL_NITROGEN_FACTOR = 6.25;

/**
 * Estimate nitrogen from protein: nitrogenG = proteinG / conversionFactor.
 * Always marked "estimated"; null when protein is unknown or factor invalid.
 */
export function estimateNitrogenFromProtein(
  proteinG: number | null | undefined,
  options: { conversionFactor?: number | null; sourceName?: string | null; accessedAt?: string | null } = {},
): NitrogenValue {
  const factor = options.conversionFactor ?? GENERAL_NITROGEN_FACTOR;
  const base: NitrogenValue = {
    nitrogenMg: null,
    kind: "estimated-from-protein",
    type: "estimated",
    sourceId: null,
    sourceName: options.sourceName ?? "Conversión con factor de referencia",
    method: `nitrogenG = proteinG / ${factor}`,
    conversionFactor: factor,
    accessedAt: options.accessedAt ?? null,
    verification: "estimated",
  };
  if (proteinG === null || proteinG === undefined || !Number.isFinite(proteinG) || proteinG < 0) return base;
  if (!Number.isFinite(factor) || factor <= 0) return base;
  return { ...base, nitrogenMg: round((proteinG / factor) * 1000) };
}

/** Nitrogen ingested in a portion, from the portion's protein. Never "produced" by the body. */
export function ingestedNitrogenForPortion(
  proteinG: number | null | undefined,
  options: { conversionFactor?: number | null; sourceName?: string | null; accessedAt?: string | null } = {},
): NitrogenValue {
  const estimate = estimateNitrogenFromProtein(proteinG, options);
  return { ...estimate, kind: "ingested-portion" };
}

/**
 * Measured nitrogen fractions (mg of N on the profile's basis). All optional:
 * an absent value is unknown, not zero. A nitrogen type is "measured" only
 * when the source reports the analytical value; protein / 6.25 is an estimate.
 */
export interface MeasuredNitrogen extends NitrogenValue {
  type: "measured";
}

export interface NitrogenMeasurements {
  totalMeasuredMg?: MeasuredNitrogen | null;
  nonProteinMg?: MeasuredNitrogen | null;
  faecalMg?: MeasuredNitrogen | null;
  urinaryMg?: MeasuredNitrogen | null;
  otherLossesMg?: MeasuredNitrogen | null;
}

export type NitrogenRowId =
  | "estimated-from-protein"
  | "ingested-portion"
  | "total-measured"
  | "non-protein"
  | "faecal"
  | "urinary"
  | "other-losses"
  | "balance";

export interface NitrogenRow {
  id: NitrogenRowId;
  nitrogenMg: number | null;
  /** "estimated" only for protein / factor; "measured" only for sourced analytics. */
  type: "measured" | "estimated" | "unavailable";
  sourceName: string | null;
  accessedAt: string | null;
  note: string | null;
}

function measuredRow(id: NitrogenRowId, value: MeasuredNitrogen | null | undefined): NitrogenRow {
  return {
    id,
    nitrogenMg: value?.nitrogenMg ?? null,
    type: value?.nitrogenMg !== null && value?.nitrogenMg !== undefined ? "measured" : "unavailable",
    sourceName: value?.sourceName ?? null,
    accessedAt: value?.accessedAt ?? null,
    note: value?.method ?? null,
  };
}

/**
 * All nitrogen rows for one profile. "estimated-from-protein" is the profile's
 * protein / factor on its reference basis; "ingested-portion" needs a portion
 * weight; every measured row stays N/D unless the profile carries analytics;
 * the balance stays N/D without measured ingested and excreted nitrogen.
 */
export function nitrogenRowsForProfile(
  profile: AminoAcidProfile | null | undefined,
  options: { portionGrams?: number | null } = {},
): NitrogenRow[] {
  const proteinG = profile?.proteinG ?? null;
  const factor = profile?.proteinConversionFactor ?? GENERAL_NITROGEN_FACTOR;
  const estimate = estimateNitrogenFromProtein(proteinG, {
    conversionFactor: factor,
    sourceName: profile && profile.proteinConversionFactor !== null && profile.proteinConversionFactor !== undefined
      ? "Proteína del perfil / factor USDA del alimento"
      : `${profile?.foodId ?? "perfil"} · proteína / ${factor}`,
    accessedAt: null,
  });
  const estimateRow: NitrogenRow = {
    id: "estimated-from-protein",
    nitrogenMg: estimate.nitrogenMg,
    type: estimate.nitrogenMg === null ? "unavailable" : "estimated",
    sourceName: estimate.sourceName,
    accessedAt: estimate.accessedAt,
    note: estimate.method,
  };
  const portion = options.portionGrams;
  let ingestedMg: number | null = null;
  if (portion !== undefined && portion !== null && proteinG !== null && Number.isFinite(portion) && portion >= 0) {
    const portionProtein = round((proteinG * portion) / 100, 2);
    ingestedMg = ingestedNitrogenForPortion(portionProtein, { conversionFactor: factor }).nitrogenMg;
  }
  const measured = profile?.nitrogenMeasurements ?? null;
  const ingestedRow: NitrogenRow = {
    id: "ingested-portion",
    nitrogenMg: ingestedMg,
    type: ingestedMg === null ? "unavailable" : "estimated",
    sourceName: ingestedMg === null ? null : "Estimación desde la proteína de la porción",
    accessedAt: null,
    note: ingestedMg === null ? "Requiere porción definida y proteína del perfil; no es una medición." : `Porción de ${portion} g · proteína / ${factor}`,
  };
  const faecal = measured?.faecalMg ?? null;
  const urinary = measured?.urinaryMg ?? null;
  const other = measured?.otherLossesMg ?? null;
  const ingestedForBalance = ingestedMg ?? measured?.totalMeasuredMg?.nitrogenMg ?? null;
  // Balance only when every excretion fraction is measured: nitrogenBalance adds
  // urinary + other, so other receives faecal + other losses together.
  const faecalMg = faecal?.nitrogenMg ?? null;
  const urinaryMg = urinary?.nitrogenMg ?? null;
  const otherMg = other?.nitrogenMg ?? null;
  const balance = nitrogenBalance({
    ingestedMg: ingestedForBalance,
    excretedMg: null,
    urinaryLossMg: urinaryMg,
    otherLossesMg: faecalMg !== null && otherMg !== null ? round(faecalMg + otherMg) : null,
  });
  return [
    estimateRow,
    ingestedRow,
    measuredRow("total-measured", measured?.totalMeasuredMg),
    measuredRow("non-protein", measured?.nonProteinMg),
    measuredRow("faecal", faecal),
    measuredRow("urinary", urinary),
    measuredRow("other-losses", other),
    {
      id: "balance",
      nitrogenMg: balance.balanceMg,
      type: balance.status === "estimated" ? "estimated" : "unavailable",
      sourceName: null,
      accessedAt: null,
      note: balance.status === "N/D" ? "N/D: faltan pérdidas medidas (urinarias, fecales u otras)." : "Balance conceptual, no clínico · eliminado = urinario + fecal + otras pérdidas.",
    },
  ];
}

/**
 * Conceptual nitrogen balance. Missing excretion data yields "N/D": dietary
 * protein alone can never produce a clinically valid balance.
 */
export interface NitrogenBalanceInput {
  ingestedMg: number | null;
  excretedMg: number | null;
  urinaryLossMg: number | null;
  otherLossesMg: number | null;
}

export interface NitrogenBalanceResult {
  ingestedMg: number | null;
  excretedMg: number | null;
  urinaryLossMg: number | null;
  otherLossesMg: number | null;
  balanceMg: number | null;
  status: "N/D" | "estimated";
  /** Always false: this is a conceptual estimate, not a clinical result. */
  clinicallyValid: false;
  missingFields: Array<keyof NitrogenBalanceInput>;
}

export function nitrogenBalance(input: NitrogenBalanceInput): NitrogenBalanceResult {
  const fields: Array<keyof NitrogenBalanceInput> = ["ingestedMg", "excretedMg", "urinaryLossMg", "otherLossesMg"];
  const missingFields = fields.filter((f) => input[f] === null || input[f] === undefined || !Number.isFinite(input[f] as number));
  const base = {
    ingestedMg: input.ingestedMg,
    excretedMg: input.excretedMg,
    urinaryLossMg: input.urinaryLossMg,
    otherLossesMg: input.otherLossesMg,
    clinicallyValid: false as const,
    missingFields,
  };
  const hasExcretion = input.excretedMg !== null || input.urinaryLossMg !== null || input.otherLossesMg !== null;
  if (input.ingestedMg === null || !hasExcretion || !Number.isFinite(input.ingestedMg)) {
    return { ...base, balanceMg: null, status: "N/D" };
  }
  // Excreted = urinary + other when reported separately; a missing part makes it N/D.
  let excreted = input.excretedMg;
  if (excreted === null) {
    if (input.urinaryLossMg === null || input.otherLossesMg === null) {
      return { ...base, balanceMg: null, status: "N/D" };
    }
    excreted = input.urinaryLossMg + input.otherLossesMg;
  }
  return { ...base, excretedMg: excreted, balanceMg: round(input.ingestedMg - excreted), status: "estimated" };
}

// ---------------------------------------------------------------------------
// Valor biológico (VB) de la proteína
// ---------------------------------------------------------------------------

/**
 * Measured nitrogen inputs for the biological value: VB = (N retenido / N
 * absorbido) × 100, with N retenido = ingerido - fecal - urinario and
 * N absorbido = ingerido - fecal. All values in mg, all from a study or a
 * cited source; a missing value yields N/D, never an estimate.
 */
export interface BiologicalValueInput {
  ingestedNitrogenMg: number | null;
  faecalNitrogenMg: number | null;
  urinaryNitrogenMg: number | null;
  sourceName?: string | null;
  sourceId?: string | null;
}

export interface BiologicalValueResult {
  /** Percentage (0–100) or null when any measured input is missing/invalid. */
  valuePercent: number | null;
  ingestedNitrogenMg: number | null;
  faecalNitrogenMg: number | null;
  urinaryNitrogenMg: number | null;
  absorbedNitrogenMg: number | null;
  retainedNitrogenMg: number | null;
  type: "measured" | "unavailable";
  sourceName: string | null;
  sourceId: string | null;
  missingFields: Array<"ingestedNitrogenMg" | "faecalNitrogenMg" | "urinaryNitrogenMg">;
  note: string;
}

/**
 * Biological value from measured nitrogen balance data. Never derived from
 * protein content, amino acid score or DIAAS; returns N/D without all three
 * measured nitrogen values and a valid absorbed nitrogen (> 0).
 */
export function biologicalValue(input: BiologicalValueInput | null | undefined): BiologicalValueResult {
  const fields = ["ingestedNitrogenMg", "faecalNitrogenMg", "urinaryNitrogenMg"] as const;
  const missingFields = input
    ? fields.filter((f) => input[f] === null || input[f] === undefined || !Number.isFinite(input[f] as number) || (input[f] as number) < 0)
    : [...fields];
  const base = {
    valuePercent: null,
    ingestedNitrogenMg: input?.ingestedNitrogenMg ?? null,
    faecalNitrogenMg: input?.faecalNitrogenMg ?? null,
    urinaryNitrogenMg: input?.urinaryNitrogenMg ?? null,
    absorbedNitrogenMg: null as number | null,
    retainedNitrogenMg: null as number | null,
    type: "unavailable" as const,
    sourceName: input?.sourceName ?? null,
    sourceId: input?.sourceId ?? null,
    missingFields: [...missingFields],
    note: "Valor biológico: requiere nitrógeno ingerido, fecal y urinario medidos. Sin ellos es N/D; no se estima.",
  };
  if (!input || missingFields.length > 0) return base;
  const ingested = input.ingestedNitrogenMg as number;
  const faecal = input.faecalNitrogenMg as number;
  const urinary = input.urinaryNitrogenMg as number;
  const absorbed = ingested - faecal;
  const retained = absorbed - urinary;
  if (absorbed <= 0) return { ...base, absorbedNitrogenMg: round(absorbed), retainedNitrogenMg: round(retained) };
  return {
    ...base,
    absorbedNitrogenMg: round(absorbed),
    retainedNitrogenMg: round(retained),
    valuePercent: round((retained / absorbed) * 100, 1),
    type: "measured",
    missingFields: [],
  };
}

// ---------------------------------------------------------------------------
// Calidad proteica (evaluación de incorporación futura)
// ---------------------------------------------------------------------------

export interface ProteinQualityInput {
  profile: AminoAcidProfile | null | undefined;
  pattern: ReferencePattern | null | undefined;
  /** True ileal digestibility per amino acid (0–1), only if measured. */
  ilealDigestibility?: Partial<Record<AminoAcidId, number | null>> | null;
  /** Measured nitrogen data for the biological value; absent means N/D. */
  biologicalValueInput?: BiologicalValueInput | null;
}

export interface ProteinQualityResult {
  /** mg/g protein of each indispensable amino acid; null when unknown. */
  indispensableProfile: AminoAcidPerGram;
  limiting: LimitingAminoAcid | null;
  /** PDCAAS requires digestibility of the whole protein; null when missing. */
  pdcaas: number | null;
  /** DIAAS requires ileal digestibility per amino acid + reference pattern; null when missing. */
  diaas: number | null;
  missing: string[];
  /** Biological value (%) from measured nitrogen data; null (N/D) otherwise. */
  biologicalValue: BiologicalValueResult;
  /** DIAAS never modifies the declared protein content of the food. */
  declaredProteinG: number | null;
}

export function evaluateProteinQuality(input: ProteinQualityInput): ProteinQualityResult {
  const profile = input.profile ?? null;
  const indispensableProfile = profilePerGramProtein(profile);
  const missing: string[] = [];
  if (!profile) missing.push("aminoAcidProfile");
  if (!input.pattern) missing.push("referencePattern");
  const limiting = limitingAminoAcid(profile, input.pattern);

  // DIAAS: minimum over scoreable indispensable units of (digestible mg/g protein) / reference.
  // A combined pattern (Met+Cys, Phe+Tyr) digests each member separately, then sums.
  let diaas: number | null = null;
  const digest = input.ilealDigestibility;
  if (profile && input.pattern && digest) {
    const units = scoringUnits(indispensableProfile, input.pattern);
    let min: number | null = null;
    let complete = units !== null;
    for (const unit of units ?? []) {
      let digestible = 0;
      for (const member of unit.members) {
        const actual = indispensableProfile[member] ?? null;
        const d = digest[member] ?? null;
        if (actual === null || d === null || !Number.isFinite(d) || d < 0 || d > 1) {
          complete = false;
          break;
        }
        digestible += actual * d;
      }
      if (!complete) break;
      const value = digestible / unit.reference;
      min = min === null ? value : Math.min(min, value);
    }
    if (complete && min !== null) diaas = round(min, 2);
    else missing.push("ilealDigestibility");
  } else {
    missing.push("ilealDigestibility");
  }

  // PDCAAS is intentionally not calculated: no faecal digestibility source exists yet.
  missing.push("faecalDigestibility");
  const biological = biologicalValue(input.biologicalValueInput);
  if (biological.valuePercent === null) missing.push("biologicalValue");
  return {
    indispensableProfile,
    limiting,
    pdcaas: null,
    diaas,
    biologicalValue: biological,
    missing,
    declaredProteinG: profile?.proteinG ?? null,
  };
}

/** Amino acids with a known amount on the profile's basis. */
export function knownAminoAcids(profile: AminoAcidProfile | null | undefined): AminoAcidId[] {
  if (!profile) return [];
  return AMINO_ACIDS.filter((meta) => {
    const entry = profile.aminoAcids[meta.id];
    return !!entry && entry.amountMg !== null;
  }).map((meta) => meta.id);
}

/**
 * Local store of amino acid profiles per food id. Every entry comes from
 * `amino-acid-data.ts` (USDA SR Legacy) with its source record; foods without
 * a verified profile stay absent and show "N/D": no composition is invented.
 */
export const FOOD_AMINO_ACID_PROFILES: Record<string, AminoAcidProfile> = VERIFIED_AMINO_ACID_PROFILES;
