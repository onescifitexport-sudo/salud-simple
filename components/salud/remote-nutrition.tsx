import { useMemo } from "react";

import { NutrientProfileView } from "@/components/salud/nutrition-profile";
import { FOOD_NUTRITION, type FoodCard } from "@/lib/salud/data";
import { getFoodNutrition, mergeRemoteProfiles, selectDisplayProfile } from "@/lib/salud/nutrition";
import type { Language } from "@/lib/salud/model";
import { trpc } from "@/lib/trpc";

/**
 * Shows a food's nutrient profiles, enriching the local record with the
 * server-side USDA lookup when configured. Any failure (offline, no key,
 * no hit) silently falls back to the local record — never to invented data.
 */
export function RemoteNutritionProfiles({
  food,
  language,
}: {
  food: FoodCard;
  language: Language;
}) {
  const query = language === "en" ? food.titleEn : food.title;
  const { data } = trpc.nutrition.searchUsda.useQuery(
    { query },
    { retry: false, staleTime: 5 * 60_000 },
  );

  const record = useMemo(() => {
    const local = getFoodNutrition(FOOD_NUTRITION, food.id);
    const remote = data?.available ? data.profiles : [];
    return mergeRemoteProfiles(local, remote, food.id);
  }, [data, food.id]);

  return (
    <NutrientProfileView
      profile={selectDisplayProfile(record)}
      profiles={record?.profiles ?? null}
      language={language}
      foodId={food.id}
    />
  );
}
