import type { ImageSourcePropType } from "react-native";
import Constants from "expo-constants";
import type { GroceryCategory } from "@/lib/salud/model";
import type { NutrientOrigin } from "./sources";

const mealPhotoPath = "/manus-storage/public/async-images/NBv5AA7oPURi7idTG9FCKd/image-1.webp";
const apiBaseUrl = String(Constants.expoConfig?.extra?.apiBaseUrl ?? "").replace(/\/api\/?$/, "").replace(/\/+$/, "");
const generatedMealPhoto: ImageSourcePropType = { uri: `${apiBaseUrl}${mealPhotoPath}` };

export interface Ingredient {
  name: string;
  category: GroceryCategory;
  quantity: number;
}

export interface Meal {
  id: string;
  title: string;
  titleEn: string;
  mealType: string;
  minutes: number;
  description: string;
  descriptionEn: string;
  image?: ImageSourcePropType;
  imageEmoji: string;
  ingredients: Ingredient[];
}

export const MEALS: Meal[] = [
  {
    id: "berry-bowl",
    title: "Tazón de yogur, frutos rojos y nueces",
    titleEn: "Berry & walnut yogurt bowl",
    mealType: "breakfast",
    minutes: 5,
    description: "Yogur, arándanos y nueces para empezar sin complicaciones.",
    descriptionEn: "Yogurt, blueberries, and walnuts for an easy start.",
    image: require("@/assets/images/berries_bowl.png"),
    imageEmoji: "🫐",
    ingredients: [
      { name: "Yogur natural", category: "dairy", quantity: 1 },
      { name: "Arándanos", category: "produce", quantity: 1 },
      { name: "Nueces", category: "staples", quantity: 1 },
    ],
  },
  {
    id: "salmon-plate",
    title: "Plato de salmón y aguacate",
    titleEn: "Salmon & avocado plate",
    mealType: "lunch",
    minutes: 15,
    description: "Salmón, quinoa y aguacate con hojas verdes.",
    descriptionEn: "Salmon, quinoa, and avocado with leafy greens.",
    image: require("@/assets/images/salmon_quinoa.png"),
    imageEmoji: "🥑",
    ingredients: [
      { name: "Salmón", category: "proteins", quantity: 1 },
      { name: "Quinoa", category: "staples", quantity: 1 },
      { name: "Aguacate", category: "produce", quantity: 1 },
      { name: "Hojas verdes", category: "produce", quantity: 1 },
    ],
  },
  {
    id: "chicken-sweet-potato",
    title: "Pollo con hierbas y camote",
    titleEn: "Herb chicken & sweet potato",
    mealType: "dinner",
    minutes: 20,
    description: "Pollo con camote asado y hojas verdes.",
    descriptionEn: "Chicken with roasted sweet potato and leafy greens.",
    image: generatedMealPhoto,
    imageEmoji: "🍠",
    ingredients: [
      { name: "Pechuga de pollo", category: "proteins", quantity: 1 },
      { name: "Camote", category: "produce", quantity: 1 },
      { name: "Hojas verdes", category: "produce", quantity: 1 },
    ],
  },
  {
    id: "arepa-breakfast",
    title: "Arepa de maíz con queso y huevos",
    titleEn: "Corn arepa with cheese and eggs",
    mealType: "breakfast",
    minutes: 15,
    description: "Arepa colombiana/venezolana con queso fresco y huevos.",
    descriptionEn: "Colombian/Venezuelan arepa with fresh cheese and eggs.",
    imageEmoji: "🫓",
    ingredients: [
      { name: "Arepa de maíz", category: "staples", quantity: 1 },
      { name: "Queso fresco", category: "dairy", quantity: 1 },
      { name: "Huevos", category: "proteins", quantity: 1 },
    ],
  },
  {
    id: "beans-rice-plantain",
    title: "Arroz con frijoles negros y plátano maduro",
    titleEn: "Rice with black beans and ripe plantain",
    mealType: "lunch",
    minutes: 25,
    description: "Clásico latino de arroz, frijoles negros, plátano maduro y aguacate.",
    descriptionEn: "Latin classic of rice, black beans, ripe plantain and avocado.",
    imageEmoji: "🍚",
    ingredients: [
      { name: "Arroz blanco cocido", category: "staples", quantity: 1 },
      { name: "Frijoles negros cocidos", category: "proteins", quantity: 1 },
      { name: "Plátano maduro", category: "produce", quantity: 1 },
      { name: "Aguacate", category: "produce", quantity: 1 },
    ],
  },
  {
    id: "carioca-plate",
    title: "Frijoles carioca con arroz y verduras",
    titleEn: "Carioca beans with rice and greens",
    mealType: "lunch",
    minutes: 20,
    description: "Plato brasileño de frijoles carioca, arroz blanco y espinaca.",
    descriptionEn: "Brazilian plate of carioca beans, white rice and spinach.",
    imageEmoji: "🫘",
    ingredients: [
      { name: "Frijoles carioca cocidos", category: "proteins", quantity: 1 },
      { name: "Arroz blanco cocido", category: "staples", quantity: 1 },
      { name: "Espinaca", category: "produce", quantity: 1 },
    ],
  },
  {
    id: "acai-bowl",
    title: "Tazón de açaí con plátano y avena",
    titleEn: "Açaí bowl with banana and oats",
    mealType: "breakfast",
    minutes: 10,
    description: "Açaí brasileño con plátano y avena.",
    descriptionEn: "Brazilian açaí with banana and oats.",
    imageEmoji: "🫐",
    ingredients: [
      { name: "Açaí", category: "produce", quantity: 1 },
      { name: "Plátano", category: "produce", quantity: 1 },
      { name: "Avena", category: "staples", quantity: 1 },
    ],
  },
  {
    id: "hake-plate",
    title: "Merluza con papas y espinaca",
    titleEn: "Hake with potatoes and spinach",
    mealType: "dinner",
    minutes: 25,
    description: "Merluza con papas y espinaca salteada en aceite de oliva.",
    descriptionEn: "Hake with potatoes and spinach sautéed in olive oil.",
    imageEmoji: "🐟",
    ingredients: [
      { name: "Merluza", category: "proteins", quantity: 1 },
      { name: "Papa", category: "produce", quantity: 1 },
      { name: "Espinaca", category: "produce", quantity: 1 },
      { name: "Aceite de oliva", category: "staples", quantity: 1 },
    ],
  },
  {
    id: "tofu-rice-plate",
    title: "Tofu con arroz jazmín y brócoli",
    titleEn: "Tofu with jasmine rice and broccoli",
    mealType: "dinner",
    minutes: 20,
    description: "Tofu con arroz jazmín y brócoli al vapor.",
    descriptionEn: "Tofu with jasmine rice and steamed broccoli.",
    imageEmoji: "🍱",
    ingredients: [
      { name: "Tofu", category: "proteins", quantity: 1 },
      { name: "Arroz jazmín cocido", category: "staples", quantity: 1 },
      { name: "Brócoli", category: "produce", quantity: 1 },
    ],
  },

];

export interface FoodCard {
  id: string;
  title: string;
  titleEn: string;
  category: string;
  categoryEn: string;
  note: string;
  noteEn: string;
  status: "reference" | "estimated" | "unavailable";
  emoji: string;
  /** ISO country codes this entry was sourced for. Absent = generic food, applies everywhere. */
  countries?: string[];
  /** Fase 20 canonical identity: alternate/regional names for search. They
   *  never merge foods by name similarity — equivalence still requires
   *  species, variety, preparation, processing and regional context. */
  aliases?: string[];
  /** Fase 20: regional display names keyed by ISO country code. */
  regionalNames?: Record<string, string>;
  /** Fase 20: presentation state of the food. */
  state?: "raw" | "cooked" | "processed" | "other";
  /** Fase 20: external identifiers (e.g. USDA FDC id). Commercial products
   *  (brand, manufacturer, barcode, market) remain a separate entity. */
  externalIds?: { source: string; id: string }[];
}

export type NutritionValueStatus = "verified" | "estimated" | "unavailable";

export interface NutrientProfile {
  basis: "100g" | "100ml" | "serving";
  servingSizeGrams: number | null;
  energyKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  sugarsG: number | null;
  fatG: number | null;
  saturatedFatG: number | null;
  fiberG: number | null;
  sodiumMg: number | null;
  status: NutritionValueStatus;
  sourceName: string | null;
  sourceId: string | null;
  sourceUrl: string | null;
  accessedAt: string | null;
  preparation: string | null;
  notes: string;
  /** Fase 20 traceability origin. Optional: when absent it is derived from
   *  status + sourceName by classifyNutrientOrigin() (lib/salud/sources). */
  /** Fase 20: documented provenance of the values, when known. */
  origin?: NutrientOrigin;
}

export interface FoodNutritionRecord {
  foodId: string;
  profiles: NutrientProfile[];
}

/**
 * Nutrient values remain null until a specific food, preparation and source
 * have been verified. This schema intentionally does not infer values from
 * generic food names or sample shopping estimates.
 */
export const FOOD_NUTRITION: Record<string, FoodNutritionRecord> = {
  "greek-yogurt": {
    foodId: "greek-yogurt",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Requires brand and fat-content identification before importing values.",
    }],
  },
  lentils: {
    foodId: "lentils",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: "cooked; cooking method unspecified",
      notes: "Cooking method and drained state must be specified before importing values.",
    }],
  },
  oats: {
    foodId: "oats",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: "dry; product type unspecified",
      notes: "Oat type and processing must be specified before importing values.",
    }],
  },
  "avocado": {
    foodId: "avocado",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "banana": {
    foodId: "banana",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "apple": {
    foodId: "apple",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "spinach": {
    foodId: "spinach",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "broccoli": {
    foodId: "broccoli",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "tomato": {
    foodId: "tomato",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "potato": {
    foodId: "potato",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "sweet-potato": {
    foodId: "sweet-potato",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "white-rice": {
    foodId: "white-rice",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "chicken-breast": {
    foodId: "chicken-breast",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "ground-beef": {
    foodId: "ground-beef",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "tuna-canned": {
    foodId: "tuna-canned",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "salmon": {
    foodId: "salmon",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "eggs": {
    foodId: "eggs",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "whole-milk": {
    foodId: "whole-milk",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "fresh-cheese": {
    foodId: "fresh-cheese",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "almonds": {
    foodId: "almonds",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "walnuts": {
    foodId: "walnuts",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "black-beans": {
    foodId: "black-beans",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "chickpeas": {
    foodId: "chickpeas",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "corn-tortilla": {
    foodId: "corn-tortilla",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "arepa": {
    foodId: "arepa",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "ripe-plantain": {
    foodId: "ripe-plantain",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "campesino-cheese": {
    foodId: "campesino-cheese",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "dulce-de-leche": {
    foodId: "dulce-de-leche",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "feijao-carioca": {
    foodId: "feijao-carioca",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "acai": {
    foodId: "acai",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "cassava-flour": {
    foodId: "cassava-flour",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "olive-oil": {
    foodId: "olive-oil",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "iberico-ham": {
    foodId: "iberico-ham",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "hake": {
    foodId: "hake",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "cranberries": {
    foodId: "cranberries",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "pecans": {
    foodId: "pecans",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "peanut-butter": {
    foodId: "peanut-butter",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "jasmine-rice": {
    foodId: "jasmine-rice",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "tofu": {
    foodId: "tofu",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "nori": {
    foodId: "nori",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "miso": {
    foodId: "miso",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
  "edamame": {
    foodId: "edamame",
    profiles: [{
      basis: "100g", servingSizeGrams: null, energyKcal: null, proteinG: null,
      carbohydratesG: null, sugarsG: null, fatG: null, saturatedFatG: null,
      fiberG: null, sodiumMg: null, status: "unavailable", sourceName: null,
      sourceId: null, sourceUrl: null, accessedAt: null, preparation: null,
      notes: "Catalog entry (fase 19). No nutrient values imported: a verifiable source (USDA FoodData Central by specific food/preparation, product label, or official national table) is required first. Nutrients stay N/D until then.",
    }],
  },
};

export const FOODS: FoodCard[] = [
  { id: "greek-yogurt", title: "Yogur griego natural", titleEn: "Plain Greek yogurt", category: "Lácteo fermentado", categoryEn: "Fermented dairy", note: "La composición varía según marca y porción.", noteEn: "Nutrition varies by brand and serving size.", status: "reference", emoji: "🥣" },
  { id: "lentils", title: "Lentejas cocidas", titleEn: "Cooked lentils", category: "Legumbre", categoryEn: "Legume", note: "Ficha de ejemplo; verifica método de preparación.", noteEn: "Sample card; check how the product was prepared.", status: "estimated", emoji: "🫘" },
  { id: "oats", title: "Avena", titleEn: "Oats", category: "Cereal", categoryEn: "Grain", note: "La etiqueta del producto es la referencia para tu empaque.", noteEn: "The product label is the reference for your package.", status: "unavailable", emoji: "🌾" },
  { id: "avocado", title: "Aguacate", titleEn: "Avocado", category: "Fruta", categoryEn: "Fruit", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥑" },
  { id: "banana", title: "Plátano", titleEn: "Banana", category: "Fruta", categoryEn: "Fruit", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍌" },
  { id: "apple", title: "Manzana", titleEn: "Apple", category: "Fruta", categoryEn: "Fruit", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍎" },
  { id: "spinach", title: "Espinaca", titleEn: "Spinach", category: "Verdura", categoryEn: "Vegetable", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥬" },
  { id: "broccoli", title: "Brócoli", titleEn: "Broccoli", category: "Verdura", categoryEn: "Vegetable", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥦" },
  { id: "tomato", title: "Tomate", titleEn: "Tomato", category: "Verdura", categoryEn: "Vegetable", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍅" },
  { id: "potato", title: "Papa", titleEn: "Potato", category: "Verdura", categoryEn: "Vegetable", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥔" },
  { id: "sweet-potato", title: "Camote", titleEn: "Sweet potato", category: "Verdura", categoryEn: "Vegetable", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍠" },
  { id: "white-rice", title: "Arroz blanco cocido", titleEn: "Cooked white rice", category: "Cereal", categoryEn: "Grain", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍚" },
  { id: "chicken-breast", title: "Pechuga de pollo", titleEn: "Chicken breast", category: "Carne", categoryEn: "Meat", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍗" },
  { id: "ground-beef", title: "Carne molida de res", titleEn: "Ground beef", category: "Carne", categoryEn: "Meat", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥩" },
  { id: "tuna-canned", title: "Atún enlatado en agua", titleEn: "Canned tuna in water", category: "Pescado", categoryEn: "Fish", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🐟" },
  { id: "salmon", title: "Salmón", titleEn: "Salmon", category: "Pescado", categoryEn: "Fish", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍣" },
  { id: "eggs", title: "Huevos", titleEn: "Eggs", category: "Huevo", categoryEn: "Egg", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥚" },
  { id: "whole-milk", title: "Leche entera", titleEn: "Whole milk", category: "Lácteo", categoryEn: "Dairy", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥛" },
  { id: "fresh-cheese", title: "Queso fresco", titleEn: "Fresh cheese", category: "Lácteo", categoryEn: "Dairy", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🧀" },
  { id: "almonds", title: "Almendras", titleEn: "Almonds", category: "Fruto seco", categoryEn: "Nut", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥜" },
  { id: "walnuts", title: "Nueces", titleEn: "Walnuts", category: "Fruto seco", categoryEn: "Nut", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🌰" },
  { id: "black-beans", title: "Frijoles negros cocidos", titleEn: "Cooked black beans", category: "Legumbre", categoryEn: "Legume", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🫘", countries: ["MX", "CO", "VE"], aliases: ["frijoles negros", "porotos negros"], state: "cooked" },
  { id: "chickpeas", title: "Garbanzos cocidos", titleEn: "Cooked chickpeas", category: "Legumbre", categoryEn: "Legume", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🫘" },
  { id: "corn-tortilla", title: "Tortilla de maíz", titleEn: "Corn tortilla", category: "Tradicional regional", categoryEn: "Regional traditional", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🌮", countries: ["MX"], aliases: ["tortilla", "tortilla de maíz mexicana"], state: "cooked" },
  { id: "arepa", title: "Arepa de maíz", titleEn: "Corn arepa", category: "Tradicional regional", categoryEn: "Regional traditional", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🫓", countries: ["CO", "VE"], aliases: ["arepa venezolana", "arepa colombiana"], state: "cooked" },
  { id: "ripe-plantain", title: "Plátano maduro", titleEn: "Ripe plantain", category: "Fruta", categoryEn: "Fruit", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍌", countries: ["CO", "VE", "MX"], aliases: ["plátano macho", "banana macho", "maduro"], state: "cooked" },
  { id: "campesino-cheese", title: "Queso campesino", titleEn: "Campesino cheese", category: "Lácteo", categoryEn: "Dairy", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🧀", countries: ["CO"] },
  { id: "dulce-de-leche", title: "Dulce de leche", titleEn: "Milk caramel", category: "Tradicional regional", categoryEn: "Regional traditional", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍮", countries: ["AR"] },
  { id: "feijao-carioca", title: "Frijoles carioca cocidos", titleEn: "Cooked carioca beans", category: "Legumbre", categoryEn: "Legume", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🫘", countries: ["BR"] },
  { id: "acai", title: "Açaí", titleEn: "Açaí", category: "Fruta", categoryEn: "Fruit", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🫐", countries: ["BR"] },
  { id: "cassava-flour", title: "Harina de mandioca", titleEn: "Cassava flour", category: "Cereal", categoryEn: "Grain", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🌾", countries: ["BR"] },
  { id: "olive-oil", title: "Aceite de oliva", titleEn: "Olive oil", category: "Aceite", categoryEn: "Oil", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🫒", countries: ["ES"] },
  { id: "iberico-ham", title: "Jamón ibérico", titleEn: "Iberian ham", category: "Carne", categoryEn: "Meat", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍖", countries: ["ES"] },
  { id: "hake", title: "Merluza", titleEn: "Hake", category: "Pescado", categoryEn: "Fish", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🐟", countries: ["ES", "AR"] },
  { id: "cranberries", title: "Arándanos rojos", titleEn: "Cranberries", category: "Fruta", categoryEn: "Fruit", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🫐", countries: ["US"] },
  { id: "pecans", title: "Nueces pecanas", titleEn: "Pecans", category: "Fruto seco", categoryEn: "Nut", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🌰", countries: ["US", "MX"] },
  { id: "peanut-butter", title: "Mantequilla de maní", titleEn: "Peanut butter", category: "Fruto seco", categoryEn: "Nut", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🥜", countries: ["US"] },
  { id: "jasmine-rice", title: "Arroz jazmín cocido", titleEn: "Cooked jasmine rice", category: "Cereal", categoryEn: "Grain", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍚", countries: ["TH"] },
  { id: "tofu", title: "Tofu", titleEn: "Tofu", category: "Proteína vegetal", categoryEn: "Plant protein", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍱", countries: ["JP", "CN"] },
  { id: "nori", title: "Algas nori", titleEn: "Nori seaweed", category: "Alga", categoryEn: "Seaweed", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍙", countries: ["JP"] },
  { id: "miso", title: "Miso", titleEn: "Miso", category: "Tradicional regional", categoryEn: "Regional traditional", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🍲", countries: ["JP"] },
  { id: "edamame", title: "Edamame", titleEn: "Edamame", category: "Legumbre", categoryEn: "Legume", note: "Ficha de catalogo; perfil nutricional pendiente de fuente verificable (USDA, etiqueta o tabla oficial). Sin valores hasta verificarlos.", noteEn: "Catalog card; nutrient profile pending a verifiable source (USDA, label or official table). No values until verified.", status: "unavailable", emoji: "🌱", countries: ["JP"] },
];

export const SAMPLE_ESTIMATES: Record<string, number> = {
  "Yogur natural": 48,
  Arándanos: 62,
  Nueces: 86,
  Salmón: 120,
  Quinoa: 74,
  Aguacate: 58,
  "Hojas verdes": 32,
  "Pechuga de pollo": 96,
  Camote: 28,
};
