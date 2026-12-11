import type { ImageSourcePropType } from "react-native";
import Constants from "expo-constants";
import type { GroceryCategory } from "@/lib/salud/model";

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
};

export const FOODS: FoodCard[] = [
  { id: "greek-yogurt", title: "Yogur griego natural", titleEn: "Plain Greek yogurt", category: "Lácteo fermentado", categoryEn: "Fermented dairy", note: "La composición varía según marca y porción.", noteEn: "Nutrition varies by brand and serving size.", status: "reference", emoji: "🥣" },
  { id: "lentils", title: "Lentejas cocidas", titleEn: "Cooked lentils", category: "Legumbre", categoryEn: "Legume", note: "Ficha de ejemplo; verifica método de preparación.", noteEn: "Sample card; check how the product was prepared.", status: "estimated", emoji: "🫘" },
  { id: "oats", title: "Avena", titleEn: "Oats", category: "Cereal", categoryEn: "Grain", note: "La etiqueta del producto es la referencia para tu empaque.", noteEn: "The product label is the reference for your package.", status: "unavailable", emoji: "🌾" },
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
