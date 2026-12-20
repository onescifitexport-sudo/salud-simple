import type { AminoAcidAmount, AminoAcidId, AminoAcidMethod, AminoAcidProfile, VerificationStatus } from "./protein-profile";

/**
 * Fase 21.3.2 — Perfiles de aminoácidos verificables (USDA FoodData Central, SR Legacy 2018-04).
 *
 * Datos transcritos sin retoques de `food.csv` / `food_nutrient.csv` (nutrientes 1210-1227, gramos por
 * 100 g de alimento → mg por 100 g). Cada valor conserva su `fdc_id`, su código de derivación
 * (`derivation_id`) y el estado de preparación del registro; no se mezclan alimentos crudos y cocidos.
 *
 * Cobertura: 17 de los 20 aminoácidos. SR Legacy NO informa asparagina (1231), glutamina (1233) ni cisteína
 * (1232); su nutriente 1216 es cistina (forma oxidada), que no se reasigna aquí a cisteína. Esos tres quedan en `null`.
 * SR Legacy tampoco contiene nitrógeno total medido (nutriente 1002): el perfil guarda solo el factor de
 * conversión de proteína documentado por USDA para ese alimento.
 */

const SOURCE_ID = "usda-fdc-sr-legacy-2018-04";
const SOURCE_NAME = "USDA FoodData Central · SR Legacy (2018-04)";
const SOURCE_URL = "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip";
const ACCESSED_AT = "2026-12-11";
const VERIFICATION: VerificationStatus = "verified";

/** Orden de los valores en `amountsMg`: los 17 aminoácidos informados por SR Legacy. */
const REPORTED_IDS = [
  "tryptophan", "threonine", "isoleucine", "leucine", "lysine", "methionine", "phenylalanine", "valine", "histidine", "arginine", "alanine", "asparticAcid", "glutamicAcid", "glycine", "proline", "serine", "tyrosine"
] as const satisfies readonly AminoAcidId[];

/** Los 20 aminoácidos del contrato; los no informados por la fuente quedan en `null`. */
const ALL_IDS: readonly AminoAcidId[] = [
  "histidine", "isoleucine", "leucine", "lysine", "methionine", "phenylalanine", "threonine", "tryptophan", "valine",
  "alanine", "arginine", "asparagine", "asparticAcid", "cysteine", "glutamine", "glutamicAcid", "glycine", "proline", "serine", "tyrosine",
];

interface SourceFood {
  foodId: string;
  /** USDA fdc_id. */
  recordId: string;
  /** USDA `description`, literal: fija especie, variedad y preparación. */
  description: string;
  preparation: string;
  proteinG: number;
  /** Factor de conversión de proteína documentado por USDA; null si USDA no lo da o da 0. */
  proteinConversionFactor: number | null;
  method: AminoAcidMethod;
  derivation: string;
  /** mg por 100 g, en el orden de REPORTED_IDS. */
  amountsMg: number[];
}

const SOURCE_FOODS: SourceFood[] = [
  {
    foodId: "lentils",
    recordId: "172421",
    description: "Lentils, mature seeds, cooked, boiled, without salt",
    preparation: "cooked",
    proteinG: 9.02,
    proteinConversionFactor: 6.25,
    method: "unknown",
    derivation: "derivation_id vacío en el CSV de SR Legacy; data_points 0",
    amountsMg: [81, 323, 390, 654, 630, 77, 445, 448, 254, 697, 377, 998, 1399, 367, 377, 416, 241],
  },
  {
    foodId: "white-rice",
    recordId: "169757",
    description: "Rice, white, long-grain, regular, unenriched, cooked without salt",
    preparation: "cooked",
    proteinG: 2.69,
    proteinConversionFactor: 5.95,
    method: "unknown",
    derivation: "derivation_id vacío en el CSV de SR Legacy; data_points 0",
    amountsMg: [31, 96, 116, 222, 97, 63, 144, 164, 63, 224, 156, 253, 524, 122, 127, 141, 90],
  },
  {
    foodId: "black-beans",
    recordId: "173735",
    description: "Beans, black, mature seeds, cooked, boiled, without salt",
    preparation: "cooked",
    proteinG: 8.86,
    proteinConversionFactor: 6.25,
    method: "unknown",
    derivation: "derivation_id vacío en el CSV de SR Legacy; data_points 0",
    amountsMg: [105, 373, 391, 708, 608, 133, 479, 464, 247, 549, 372, 1072, 1351, 346, 376, 482, 250],
  },
  {
    foodId: "chickpeas",
    recordId: "173757",
    description: "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt",
    preparation: "cooked",
    proteinG: 8.86,
    proteinConversionFactor: 6.25,
    method: "unknown",
    derivation: "derivation_id vacío en el CSV de SR Legacy; data_points 0",
    amountsMg: [85, 329, 380, 631, 593, 116, 475, 372, 244, 835, 380, 1042, 1550, 369, 366, 447, 220],
  },
  {
    foodId: "corn-tortilla",
    recordId: "173241",
    description: "Tortillas, ready-to-bake or -fry, corn, without added salt",
    preparation: "cooked",
    proteinG: 5.7,
    proteinConversionFactor: 6.2,
    method: "unknown",
    derivation: "derivation_id vacío en el CSV de SR Legacy; data_points 0",
    amountsMg: [42, 218, 208, 711, 163, 121, 285, 294, 177, 289, 434, 403, 1087, 238, 506, 275, 236],
  },
  {
    foodId: "arepa",
    recordId: "168070",
    description: "Restaurant, Latino, arepa (unleavened cornmeal bread)",
    preparation: "cooked",
    proteinG: 5.48,
    proteinConversionFactor: null,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [48, 193, 207, 671, 228, 131, 276, 276, 166, 211, 342, 363, 1098, 168, 508, 288, 154],
  },
  {
    foodId: "ripe-plantain",
    recordId: "169131",
    description: "Plantains, yellow, baked",
    preparation: "cooked",
    proteinG: 1.52,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [21, 53, 42, 84, 74, 10, 53, 42, 126, 84, 63, 115, 105, 63, 74, 63, 31],
  },
  {
    foodId: "tuna-canned",
    recordId: "171986",
    description: "Fish, tuna, light, canned in water, without salt, drained solids",
    preparation: "canned",
    proteinG: 25.51,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [286, 1118, 1175, 2073, 2343, 755, 996, 1314, 751, 1527, 1543, 2612, 3808, 1224, 902, 1041, 861],
  },
  {
    foodId: "avocado",
    recordId: "171705",
    description: "Avocados, raw, all commercial varieties",
    preparation: "raw",
    proteinG: 2,
    proteinConversionFactor: 6.25,
    method: "calculated",
    derivation: "Based on another form of the food or similar food; concentration adjustment (derivation_id 14); data_points 0",
    amountsMg: [25, 73, 84, 143, 132, 38, 97, 107, 49, 88, 109, 236, 287, 104, 98, 114, 49],
  },
  {
    foodId: "banana",
    recordId: "173944",
    description: "Bananas, raw",
    preparation: "raw",
    proteinG: 1.09,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [9, 28, 28, 68, 50, 8, 49, 47, 77, 49, 40, 124, 152, 38, 28, 40, 9],
  },
  {
    foodId: "apple",
    recordId: "171688",
    description: "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)",
    preparation: "raw",
    proteinG: 0.26,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [1, 6, 6, 13, 12, 1, 6, 12, 5, 6, 11, 70, 25, 9, 6, 10, 1],
  },
  {
    foodId: "spinach",
    recordId: "168462",
    description: "Spinach, raw",
    preparation: "raw",
    proteinG: 2.86,
    proteinConversionFactor: 6.25,
    method: "unknown",
    derivation: "derivation_id vacío en el CSV de SR Legacy; data_points 23",
    amountsMg: [39, 122, 147, 223, 174, 53, 129, 161, 64, 162, 142, 240, 343, 134, 112, 104, 108],
  },
  {
    foodId: "broccoli",
    recordId: "170379",
    description: "Broccoli, raw",
    preparation: "raw",
    proteinG: 2.82,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 4",
    amountsMg: [33, 88, 79, 129, 135, 38, 117, 125, 59, 191, 104, 325, 542, 89, 110, 121, 50],
  },
  {
    foodId: "tomato",
    recordId: "170457",
    description: "Tomatoes, red, ripe, raw, year round average",
    preparation: "raw",
    proteinG: 0.88,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Aggregated data from source codes 1, 12 and/or 13 (derivation_id 42); data_points 0",
    amountsMg: [6, 27, 18, 25, 27, 6, 27, 18, 14, 21, 27, 135, 431, 19, 15, 26, 14],
  },
  {
    foodId: "potato",
    recordId: "170026",
    description: "Potatoes, flesh and skin, raw",
    preparation: "raw",
    proteinG: 2.05,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [21, 67, 66, 98, 107, 32, 81, 103, 35, 101, 63, 480, 351, 57, 63, 74, 48],
  },
  {
    foodId: "sweet-potato",
    recordId: "168482",
    description: "Sweet potato, raw, unprepared (Includes foods for USDA's Food Distribution Program)",
    preparation: "raw",
    proteinG: 1.57,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [31, 83, 55, 92, 66, 29, 89, 86, 31, 55, 77, 382, 155, 63, 52, 88, 34],
  },
  {
    foodId: "cranberries",
    recordId: "171722",
    description: "Cranberries, raw",
    preparation: "raw",
    proteinG: 0.46,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [3, 28, 33, 53, 39, 3, 36, 45, 18, 56, 49, 188, 146, 48, 31, 51, 32],
  },
  {
    foodId: "almonds",
    recordId: "170567",
    description: "Nuts, almonds",
    preparation: "raw",
    proteinG: 21.15,
    proteinConversionFactor: 5.18,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [211, 601, 751, 1473, 568, 157, 1132, 855, 539, 2465, 999, 2639, 6206, 1429, 969, 912, 450],
  },
  {
    foodId: "walnuts",
    recordId: "170187",
    description: "Nuts, walnuts, english",
    preparation: "raw",
    proteinG: 15.23,
    proteinConversionFactor: 5.3,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [170, 596, 625, 1170, 424, 236, 711, 753, 391, 2278, 696, 1829, 2816, 816, 706, 934, 406],
  },
  {
    foodId: "pecans",
    recordId: "170182",
    description: "Nuts, pecans",
    preparation: "raw",
    proteinG: 9.17,
    proteinConversionFactor: 5.3,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [93, 306, 336, 598, 287, 183, 426, 411, 262, 1177, 397, 929, 1829, 453, 363, 474, 215],
  },
  {
    foodId: "oats",
    recordId: "173904",
    description: "Cereals, oats, regular and quick, not fortified, dry",
    preparation: "dry",
    proteinG: 13.15,
    proteinConversionFactor: 5.83,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [182, 382, 503, 980, 637, 207, 665, 688, 275, 850, 563, 1217, 2830, 642, 451, 705, 395],
  },
  {
    foodId: "peanut-butter",
    recordId: "174294",
    description: "Peanut Butter, smooth (Includes foods for USDA's Food Distribution Program)",
    preparation: "processed",
    proteinG: 21.93,
    proteinConversionFactor: 5.46,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [228, 518, 608, 1527, 672, 262, 1187, 773, 550, 2734, 905, 3016, 5029, 1419, 1391, 1463, 819],
  },
  {
    foodId: "tofu",
    recordId: "172476",
    description: "Tofu, raw, regular, prepared with calcium sulfate",
    preparation: "raw",
    proteinG: 8.08,
    proteinConversionFactor: 6.25,
    method: "calculated",
    derivation: "Nutrient based on other nutrient(s) (derivation_id 51); data_points 0",
    amountsMg: [120, 402, 435, 713, 452, 108, 428, 446, 221, 701, 396, 1043, 1684, 375, 555, 519, 359],
  },
  {
    foodId: "miso",
    recordId: "172442",
    description: "Miso",
    preparation: "fermented",
    proteinG: 12.79,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [155, 479, 508, 820, 478, 129, 486, 547, 243, 784, 500, 1171, 1915, 447, 619, 601, 352],
  },
  {
    foodId: "edamame",
    recordId: "168411",
    description: "Edamame, frozen, prepared",
    preparation: "cooked",
    proteinG: 11.91,
    proteinConversionFactor: 6.25,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [126, 331, 300, 745, 745, 141, 488, 324, 267, 724, 446, 1348, 2020, 434, 686, 665, 336],
  },
  {
    foodId: "whole-milk",
    recordId: "171265",
    description: "Milk, whole, 3.25% milkfat, with added vitamin D",
    preparation: "fluid",
    proteinG: 3.15,
    proteinConversionFactor: 6.38,
    method: "analytical",
    derivation: "Analytical (derivation_id 1); data_points 0",
    amountsMg: [40, 134, 163, 299, 264, 83, 163, 206, 95, 90, 107, 270, 708, 62, 311, 190, 159],
  },
  {
    foodId: "olive-oil",
    recordId: "171413",
    description: "Oil, olive, salad or cooking",
    preparation: "processed",
    proteinG: 0,
    proteinConversionFactor: null,
    method: "unknown",
    derivation: "derivation_id vacío en el CSV de SR Legacy; data_points 0",
    amountsMg: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
];

function buildProfile(food: SourceFood): AminoAcidProfile {
  const aminoAcids: Partial<Record<AminoAcidId, AminoAcidAmount | null>> = {};
  for (const id of ALL_IDS) {
    const index = (REPORTED_IDS as readonly string[]).indexOf(id);
    aminoAcids[id] =
      index < 0
        ? null
        : {
            amountMg: food.amountsMg[index],
            basis: "100g",
            servingSizeGrams: null,
            sourceId: SOURCE_ID,
            recordId: food.recordId,
            sourceName: SOURCE_NAME,
            sourceUrl: SOURCE_URL,
            accessedAt: ACCESSED_AT,
            method: food.method,
            verification: VERIFICATION,
            preparation: food.preparation,
            evidence: `${SOURCE_NAME}; fdc_id ${food.recordId}; ${food.description}; ${food.derivation}`,
          };
  }
  return {
    foodId: food.foodId,
    proteinG: food.proteinG,
    preparation: food.preparation,
    proteinConversionFactor: food.proteinConversionFactor,
    aminoAcids,
  };
}

/** Perfiles verificados por `foodId` del catálogo local. */
export const VERIFIED_AMINO_ACID_PROFILES: Record<string, AminoAcidProfile> = Object.fromEntries(
  SOURCE_FOODS.map((food) => [food.foodId, buildProfile(food)]),
);

/** Registro USDA de cada perfil, para auditoría. */
export const AMINO_ACID_PROFILE_SOURCES: Record<string, { recordId: string; description: string; preparation: string; derivation: string }> =
  Object.fromEntries(SOURCE_FOODS.map((f) => [f.foodId, { recordId: f.recordId, description: f.description, preparation: f.preparation, derivation: f.derivation }]));
