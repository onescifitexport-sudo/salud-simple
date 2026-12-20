import type { GroceryCategory } from "../lib/salud/model";

/** Pure menu catalog shared by the app and the server image pipeline.
 * No React Native or asset imports: safe to import from Node. */
export interface Ingredient {
  name: string;
  category: GroceryCategory;
  quantity: number;
}

export interface MealCatalogEntry {
  id: string;
  title: string;
  titleEn: string;
  mealType: string;
  minutes: number;
  description: string;
  descriptionEn: string;
  imageEmoji: string;
  ingredients: Ingredient[];
}

/** Meals that ship an owned photographic image inside the app bundle. */
export const BUNDLED_MEAL_IDS = ["berry-bowl", "salmon-plate"] as const;

export function hasBundledMealImage(id: string): boolean {
  return (BUNDLED_MEAL_IDS as readonly string[]).includes(id);
}

export const MEAL_CATALOG: MealCatalogEntry[] = [

  {
    id: "berry-bowl",
    title: "Tazón de yogur, frutos rojos y nueces",
    titleEn: "Berry & walnut yogurt bowl",
    mealType: "breakfast",
    minutes: 5,
    description: "Yogur, arándanos y nueces para empezar sin complicaciones.",
    descriptionEn: "Yogurt, blueberries, and walnuts for an easy start.",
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

export const MEAL_IDS = MEAL_CATALOG.map((meal) => meal.id);
