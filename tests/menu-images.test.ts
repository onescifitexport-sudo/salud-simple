import { describe, expect, it } from "vitest";

import {
  BUNDLED_MEAL_IDS,
  MEAL_CATALOG,
  hasBundledMealImage,
  type MealCatalogEntry,
} from "../shared/menu-catalog";
import {
  MENU_IMAGE_PROMPT_VERSION,
  MENU_IMAGE_PUBLIC_PREFIX,
  createMenuImageService,
  menuImageCacheKey,
  menuImagePrompt,
  menuImagePublicPath,
  parseMenuImageDailyLimit,
  type MenuImageServiceDeps,
} from "../server/_core/menuImages";

const NON_BUNDLED = MEAL_CATALOG.filter((meal) => !hasBundledMealImage(meal.id));
const SAMPLE = NON_BUNDLED.slice(0, 3);

function harness(overrides: Partial<MenuImageServiceDeps> = {}) {
  const stored = new Map<string, Buffer>();
  const calls = { generate: 0, putExact: 0, listModels: 0 };
  let failNext = false;
  let now = Date.UTC(2026, 11, 11, 10, 0, 0);
  const deps: MenuImageServiceDeps = {
    catalog: MEAL_CATALOG,
    isEnabled: () => true,
    isConfigured: () => true,
    dailyLimit: () => "24",
    model: () => "MODEL_GPT_IMAGE_2",
    quality: () => "medium",
    listModels: async () => {
      calls.listModels += 1;
      return { models: [{ model: "MODEL_GPT_IMAGE_2" }] } as never;
    },
    generate: async () => {
      calls.generate += 1;
      if (failNext) {
        failNext = false;
        throw new Error("provider down");
      }
      return { buffer: Buffer.from(`img-${calls.generate}`), mimeType: "image/png" };
    },
    putExact: async (key, data) => {
      calls.putExact += 1;
      stored.set(key, Buffer.from(data));
      return { key, url: `/manus-storage/${key}` };
    },
    signedUrl: async (key) => `https://storage.test/${key}`,
    fetchImpl: (async (input: RequestInfo | URL) => {
      const url = String(input);
      const key = Object.keys(Object.fromEntries(stored)).find((k) => url.endsWith(k));
      return new Response(null, { status: key ? 200 : 404 });
    }) as typeof fetch,
    now: () => now,
    ...overrides,
  };
  return {
    service: createMenuImageService(deps),
    deps,
    stored,
    calls,
    failNext: () => {
      failNext = true;
    },
    advanceDay: () => {
      now += 24 * 60 * 60 * 1000;
    },
  };
}

describe("FASE 22.4 — catálogo y prompts de fotografía propia", () => {
  it("cada plato del catálogo tiene id, nombre, descripción e ingredientes propios", () => {
    expect(MEAL_CATALOG.length).toBeGreaterThan(2);
    expect(new Set(MEAL_CATALOG.map((meal) => meal.id)).size).toBe(MEAL_CATALOG.length);
    for (const id of BUNDLED_MEAL_IDS) {
      expect(MEAL_CATALOG.some((meal) => meal.id === id)).toBe(true);
      expect(hasBundledMealImage(id)).toBe(true);
    }
    for (const meal of MEAL_CATALOG) {
      expect(meal.titleEn.length, meal.id).toBeGreaterThan(0);
      expect(meal.descriptionEn.length, meal.id).toBeGreaterThan(0);
      expect(meal.ingredients.length, meal.id).toBeGreaterThan(0);
    }
  });

  it("no hay dos platos que compartan clave de caché ni prompt", () => {
    const keys = MEAL_CATALOG.map((meal) => menuImageCacheKey(meal));
    const prompts = MEAL_CATALOG.map((meal) => menuImagePrompt(meal));
    expect(new Set(keys).size).toBe(MEAL_CATALOG.length);
    expect(new Set(prompts).size).toBe(MEAL_CATALOG.length);
    for (const meal of MEAL_CATALOG) {
      const key = menuImageCacheKey(meal);
      expect(key.startsWith(`${MENU_IMAGE_PUBLIC_PREFIX}/`)).toBe(true);
      expect(key).not.toContain("..");
      expect(key.endsWith(".png")).toBe(true);
      expect(menuImagePublicPath(meal)).toBe(`/public-storage/${key}`);
      const prompt = menuImagePrompt(meal);
      expect(prompt).toContain(meal.titleEn);
      expect(prompt).toContain(meal.descriptionEn);
      expect(prompt).toContain(MENU_IMAGE_PROMPT_VERSION === "menu-photo-v1" ? "photorealistic" : "__unreachable__");
      expect(prompt).not.toMatch(/api[_-]?key|bearer|token/i);
      for (const ingredient of meal.ingredients) expect(prompt).toContain(ingredient.name);
    }
  });

  it("los ids enviados por el cliente sólo aceptan platos del catálogo", async () => {
    const h = harness();
    const result = await h.service.request(["no-existe", "otro-inventado"]);
    expect(result.accepted).toEqual([]);
    await h.service.waitForIdle();
    expect(h.calls.generate).toBe(0);
  });

  it("el límite diario se sanea entre 1 y 100 con 24 por defecto", () => {
    expect(parseMenuImageDailyLimit(undefined)).toBe(24);
    expect(parseMenuImageDailyLimit("no-numero")).toBe(24);
    expect(parseMenuImageDailyLimit("0")).toBe(1);
    expect(parseMenuImageDailyLimit("12")).toBe(12);
    expect(parseMenuImageDailyLimit("999")).toBe(100);
  });
});

describe("FASE 22.4 — estados, caché persistente y reintentos", () => {
  it("sin proveedor habilitado no simula imágenes: todo sigue pendiente", async () => {
    const h = harness({ isEnabled: () => false });
    const snap = h.service.snapshot();
    expect(snap.provider.ready).toBe(false);
    expect(snap.provider.reason).toBe("disabled");
    for (const meal of SAMPLE) expect(snap.images[meal.id].status).toBe("pending");
    const result = await h.service.request(SAMPLE.map((meal) => meal.id));
    expect(result.accepted).toEqual([]);
    await h.service.waitForIdle();
    expect(h.calls.generate).toBe(0);
    expect(h.stored.size).toBe(0);
  });

  it("genera una imagen propia por plato, la guarda bajo su clave y evita repetir coste tras reiniciar", async () => {
    const h = harness();
    const ids = SAMPLE.map((meal) => meal.id);
    const result = await h.service.request([...ids, ...BUNDLED_MEAL_IDS]);
    expect(result.accepted.sort()).toEqual([...ids].sort());
    for (const bundled of BUNDLED_MEAL_IDS) expect(result.skipped).toContain(bundled);
    await h.service.waitForIdle();

    const snap = h.service.snapshot();
    for (const meal of SAMPLE) {
      const entry = snap.images[meal.id];
      expect(entry.status).toBe("available");
      expect(entry.url).toBe(menuImagePublicPath(meal));
      expect(h.stored.has(menuImageCacheKey(meal))).toBe(true);
    }
    expect(new Set(SAMPLE.map((meal) => menuImageCacheKey(meal))).size).toBe(SAMPLE.length);
    expect(h.calls.generate).toBe(SAMPLE.length);

    // Simula reinicio del servidor: mismo almacenamiento persistente, proceso nuevo.
    let restartedGenerates = 0;
    const restarted = createMenuImageService({
      ...h.deps,
      generate: async () => {
        restartedGenerates += 1;
        return { buffer: Buffer.from("unused"), mimeType: "image/png" };
      },
      signedUrl: async (key) => `https://storage.test/${key}`,
      fetchImpl: (async (input: RequestInfo | URL) => {
        const key = [...h.stored.keys()].find((k) => String(input).endsWith(k));
        return new Response(null, { status: key ? 200 : 404 });
      }) as typeof fetch,
    });
    const again = await restarted.request(ids);
    expect(again.accepted.sort()).toEqual([...ids].sort());
    await restarted.waitForIdle();
    expect(restartedGenerates).toBe(0);
    for (const meal of SAMPLE) expect(restarted.snapshot().images[meal.id].status).toBe("available");
  });

  it("un fallo del proveedor queda en error y el reintento lo recupera", async () => {
    const h = harness();
    const id = SAMPLE[0].id;
    h.failNext();
    await h.service.request([id]);
    await h.service.waitForIdle();
    let entry = h.service.snapshot().images[id];
    expect(entry.status).toBe("error");
    expect(entry.errorCode).toBe("provider_error");

    const retry = await h.service.request([id]);
    expect(retry.accepted).toEqual([id]);
    await h.service.waitForIdle();
    entry = h.service.snapshot().images[id];
    expect(entry.status).toBe("available");
    expect(entry.url).toBe(menuImagePublicPath(SAMPLE[0]));
  });

  it("no supera el límite diario y lo refleja como motivo no disponible", async () => {
    const h = harness({ dailyLimit: () => "1" });
    const ids = SAMPLE.slice(0, 2).map((meal) => meal.id);
    const first = await h.service.request(ids);
    expect(first.accepted).toEqual([SAMPLE[0].id]);
    expect(first.limited).toEqual([SAMPLE[1].id]);
    await h.service.waitForIdle();
    const snap = h.service.snapshot();
    expect(snap.provider.usedToday).toBe(1);
    expect(snap.provider.reason).toBe("daily_limit");
    expect(snap.provider.ready).toBe(false);
    expect(snap.images[SAMPLE[1].id].status).toBe("pending");

    h.advanceDay();
    const nextDay = await h.service.request([SAMPLE[1].id]);
    expect(nextDay.accepted).toEqual([SAMPLE[1].id]);
    await h.service.waitForIdle();
    expect(h.service.snapshot().images[SAMPLE[1].id].status).toBe("available");
  });
});
