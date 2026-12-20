import {
  MEAL_CATALOG,
  hasBundledMealImage,
  type MealCatalogEntry,
} from "../../shared/menu-catalog";
import { storageGetSignedUrl, storagePutExact } from "../storage";
import { ENV } from "./env";
import {
  generateImageAsset,
  listImageModels,
  type GeneratedImageAsset,
  type GenerateImageOptions,
  type ListImageModelsResponse,
} from "./imageGeneration";

/**
 * Own photographic image per menu dish.
 *
 * Storage key = food id + hash(prompt + prompt version). That makes the cache
 * persistent and content-addressed: a server restart, or a second request,
 * checks storage first and never pays the provider twice for the same dish.
 * Jobs run in the background after the tRPC mutation returns, so menu queries
 * never wait on image generation.
 */

export const MENU_IMAGE_PROMPT_VERSION = "menu-photo-v1";
export const MENU_IMAGE_PUBLIC_PREFIX = "public/menu-images";
const DEFAULT_DAILY_LIMIT = 24;
const MAX_DAILY_LIMIT = 100;
const MAX_CONCURRENCY = 2;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const PROBE_TTL_MS = 60_000;
const PROBE_FAILURE_TTL_MS = 15_000;
const STORAGE_TIMEOUT_MS = 10_000;

export type MenuImageStatus = "pending" | "generating" | "available" | "error";
export type MenuImageProviderReason =
  | "disabled"
  | "not_configured"
  | "provider_unavailable"
  | "model_unavailable"
  | "daily_limit";

export interface MenuImageEntry {
  mealId: string;
  status: MenuImageStatus;
  /** Public storage path for generated images; null for bundled photos. */
  url: string | null;
  bundled: boolean;
  errorCode: string | null;
  updatedAt: string | null;
}

export interface MenuImageProviderInfo {
  configured: boolean;
  enabled: boolean;
  /** True only when generation is enabled, configured and the probe passed (or is still fresh). */
  ready: boolean;
  model: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  checkedAt: string | null;
  reason: MenuImageProviderReason | null;
}

export interface MenuImageSnapshot {
  provider: MenuImageProviderInfo;
  images: Record<string, MenuImageEntry>;
}

export interface MenuImageRequestResult {
  accepted: string[];
  skipped: string[];
  limited: string[];
  provider: MenuImageProviderInfo;
}

export interface MenuImageServiceDeps {
  catalog: readonly MealCatalogEntry[];
  isEnabled: () => boolean;
  isConfigured: () => boolean;
  dailyLimit: () => string | number;
  model: () => string;
  quality: () => string;
  listModels: () => Promise<ListImageModelsResponse>;
  generate: (options: GenerateImageOptions) => Promise<GeneratedImageAsset>;
  putExact: (key: string, data: Buffer, mimeType: string) => Promise<unknown>;
  signedUrl: (key: string) => Promise<string>;
  fetchImpl: typeof fetch;
  now: () => number;
}

export function parseMenuImageDailyLimit(raw: string | number | undefined): number {
  const parsed = typeof raw === "number" ? raw : Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed)) return DEFAULT_DAILY_LIMIT;
  return Math.min(MAX_DAILY_LIMIT, Math.max(1, Math.trunc(parsed)));
}

/** Prompt built only from server-side catalog data, never from client input. */
export function menuImagePrompt(meal: MealCatalogEntry): string {
  const ingredients = meal.ingredients.map((ingredient) => ingredient.name).join(", ");
  return [
    `Editorial food photograph of ${meal.titleEn} (${meal.title}).`,
    `The dish is a single plated serving made with: ${ingredients}.`,
    `${meal.descriptionEn} ${meal.description}`,
    "Show the complete finished dish with its natural colours and textures, cooked and ready to eat.",
    "Appetizing restaurant-quality food photography, soft natural window light from the side, gentle shadows, shallow depth of field, matte dark slate table, subtle lime-green garnish accent in the styling.",
    "Three-quarter overhead view, single plate or bowl centred in frame, photorealistic, high detail.",
    "No people, no hands, no text, no logos, no watermark, no packaging, no collage, no extra unrelated dishes.",
  ].join(" ");
}

/** Stable 32-bit FNV-1a hash rendered as 8 lowercase hex characters. */
function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Deterministic, script-safe storage key for a dish. */
export function menuImageCacheKey(meal: MealCatalogEntry): string {
  const safeId = meal.id.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  const digest = fnv1a(`${menuImagePrompt(meal)}|${MENU_IMAGE_PROMPT_VERSION}`);
  return `${MENU_IMAGE_PUBLIC_PREFIX}/${safeId}-${digest}.png`;
}

/** Same-origin path served by the public storage proxy (public/ prefix only). */
export function menuImagePublicPath(meal: MealCatalogEntry): string {
  return `/public-storage/${menuImageCacheKey(meal)}`;
}

class MenuImageJobError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function errorName(error: unknown): string {
  if (error && typeof error === "object" && "name" in error) {
    return String((error as { name?: unknown }).name ?? "");
  }
  return "";
}

function classifyJobError(error: unknown): string {
  if (error instanceof MenuImageJobError) return error.code;
  const name = errorName(error);
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  const message = error instanceof Error ? error.message : "";
  if (message.startsWith("Storage ")) return "storage_unavailable";
  return "provider_error";
}

interface InternalState {
  status: "pending" | "generating" | "available" | "error";
  url: string | null;
  errorCode: string | null;
  updatedAt: number | null;
}

export interface MenuImageService {
  snapshot: () => MenuImageSnapshot;
  request: (mealIds: string[]) => Promise<MenuImageRequestResult>;
  waitForIdle: () => Promise<void>;
}

export function createMenuImageService(deps: MenuImageServiceDeps): MenuImageService {
  const byId = new Map(deps.catalog.map((meal) => [meal.id, meal]));
  const states = new Map<string, InternalState>();
  const inFlight = new Map<string, Promise<void>>();
  const queue: string[] = [];
  let active = 0;
  let dayKey = "";
  let usedToday = 0;
  let probe: { ok: boolean; reason: MenuImageProviderReason | null; at: number } | null = null;

  function rollDay(): number {
    const now = deps.now();
    const key = new Date(now).toISOString().slice(0, 10);
    if (key !== dayKey) {
      dayKey = key;
      usedToday = 0;
    }
    return now;
  }

  function setState(mealId: string, state: InternalState): void {
    states.set(mealId, state);
  }

  function providerInfo(now: number): MenuImageProviderInfo {
    const enabled = deps.isEnabled();
    const configured = deps.isConfigured();
    const limit = parseMenuImageDailyLimit(deps.dailyLimit());
    const probeFresh =
      probe && now - probe.at < (probe.ok ? PROBE_TTL_MS : PROBE_FAILURE_TTL_MS) ? probe : null;
    const reason: MenuImageProviderReason | null = !enabled
      ? "disabled"
      : !configured
        ? "not_configured"
        : probeFresh && !probeFresh.ok
          ? (probeFresh.reason ?? "provider_unavailable")
          : usedToday >= limit
            ? "daily_limit"
            : null;
    return {
      configured,
      enabled,
      ready: enabled && configured && reason === null,
      model: deps.model(),
      dailyLimit: limit,
      usedToday,
      remainingToday: Math.max(0, limit - usedToday),
      checkedAt: probeFresh ? new Date(probeFresh.at).toISOString() : null,
      reason,
    };
  }

  function snapshot(): MenuImageSnapshot {
    const now = rollDay();
    const images: Record<string, MenuImageEntry> = {};
    for (const meal of deps.catalog) {
      if (hasBundledMealImage(meal.id)) {
        images[meal.id] = {
          mealId: meal.id,
          status: "available",
          url: null,
          bundled: true,
          errorCode: null,
          updatedAt: null,
        };
        continue;
      }
      const state = states.get(meal.id);
      images[meal.id] = {
        mealId: meal.id,
        status: state?.status ?? "pending",
        url: state?.url ?? null,
        bundled: false,
        errorCode: state?.errorCode ?? null,
        updatedAt: state?.updatedAt != null ? new Date(state.updatedAt).toISOString() : null,
      };
    }
    return { provider: providerInfo(now), images };
  }

  async function ensureProbe(): Promise<{ ok: boolean; reason: MenuImageProviderReason | null }> {
    const now = rollDay();
    if (probe) {
      const ttl = probe.ok ? PROBE_TTL_MS : PROBE_FAILURE_TTL_MS;
      if (now - probe.at < ttl) return probe;
    }
    if (!deps.isEnabled()) {
      probe = { ok: false, reason: "disabled", at: now };
      return probe;
    }
    if (!deps.isConfigured()) {
      probe = { ok: false, reason: "not_configured", at: now };
      return probe;
    }
    try {
      const { models } = await deps.listModels();
      const configuredModel = deps.model();
      const modelAvailable =
        !models ||
        models.length === 0 ||
        models.some((model) => model.model === configuredModel || model.id === configuredModel);
      probe = modelAvailable
        ? { ok: true, reason: null, at: now }
        : { ok: false, reason: "model_unavailable", at: now };
    } catch {
      // Never forward provider text: it can contain request details.
      probe = { ok: false, reason: "provider_unavailable", at: now };
    }
    return probe;
  }

  async function runJob(meal: MealCatalogEntry): Promise<void> {
    const startedAt = rollDay();
    setState(meal.id, { status: "generating", url: null, errorCode: null, updatedAt: startedAt });
    try {
      const key = menuImageCacheKey(meal);

      // Persistent cache check first: if the exact content-addressed object
      // already exists, reuse it and skip the paid provider call.
      let cached = false;
      try {
        const signedUrl = await deps.signedUrl(key);
        const response = await deps.fetchImpl(signedUrl, {
          method: "GET",
          headers: { Range: "bytes=0-0" },
          signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
        });
        await response.body?.cancel().catch(() => undefined);
        if (response.status === 404) {
          cached = false;
        } else if (response.ok) {
          cached = true;
        } else {
          throw new MenuImageJobError("storage_unavailable");
        }
      } catch (error) {
        if (error instanceof MenuImageJobError) throw error;
        throw new MenuImageJobError(errorName(error) === "TimeoutError" ? "timeout" : "storage_unavailable");
      }

      if (!cached) {
        const asset = await deps.generate({
          prompt: menuImagePrompt(meal),
          model: deps.model(),
          quality: deps.quality(),
        });
        if (
          !asset ||
          !Buffer.isBuffer(asset.buffer) ||
          asset.buffer.length === 0 ||
          asset.buffer.length > MAX_IMAGE_BYTES ||
          !/^image\/(png|jpeg|webp)$/i.test(asset.mimeType)
        ) {
          throw new MenuImageJobError("invalid_image");
        }
        await deps.putExact(key, asset.buffer, asset.mimeType);
      }

      setState(meal.id, {
        status: "available",
        url: menuImagePublicPath(meal),
        errorCode: null,
        updatedAt: rollDay(),
      });
    } catch (error) {
      setState(meal.id, {
        status: "error",
        url: null,
        errorCode: classifyJobError(error),
        updatedAt: rollDay(),
      });
    }
  }

  function pump(): void {
    while (active < MAX_CONCURRENCY && queue.length > 0) {
      const mealId = queue.shift()!;
      const meal = byId.get(mealId);
      if (!meal) continue;
      active += 1;
      const job = runJob(meal).finally(() => {
        active -= 1;
        inFlight.delete(mealId);
        pump();
      });
      inFlight.set(mealId, job);
    }
  }

  async function request(mealIds: string[]): Promise<MenuImageRequestResult> {
    const accepted: string[] = [];
    const skipped: string[] = [];
    const limited: string[] = [];

    if (!deps.isEnabled() || !deps.isConfigured()) {
      return { accepted, skipped, limited, provider: snapshot().provider };
    }

    const checked = await ensureProbe();
    if (!checked.ok) {
      return { accepted, skipped, limited, provider: snapshot().provider };
    }

    const uniqueIds = [...new Set(mealIds)].filter((id) => byId.has(id));
    for (const mealId of uniqueIds) {
      if (hasBundledMealImage(mealId)) {
        skipped.push(mealId);
        continue;
      }
      const state = states.get(mealId);
      if (state?.status === "available" || inFlight.has(mealId) || queue.includes(mealId)) {
        skipped.push(mealId);
        continue;
      }
      const info = providerInfo(rollDay());
      if (usedToday >= info.dailyLimit) {
        limited.push(mealId);
        continue;
      }
      // Reserve the budget up front so parallel requests cannot overshoot it.
      usedToday += 1;
      accepted.push(mealId);
      if (state?.status !== "error") {
        setState(mealId, { status: "pending", url: null, errorCode: null, updatedAt: null });
      }
      queue.push(mealId);
    }

    if (accepted.length > 0) pump();

    const provider = snapshot().provider;
    if (limited.length > 0 && provider.reason === null) provider.reason = "daily_limit";
    return { accepted, skipped, limited, provider };
  }

  async function waitForIdle(): Promise<void> {
    while (queue.length > 0 || inFlight.size > 0) {
      if (inFlight.size === 0) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      } else {
        await Promise.allSettled([...inFlight.values()]);
      }
    }
  }

  return { snapshot, request, waitForIdle };
}

export const menuImageService = createMenuImageService({
  catalog: MEAL_CATALOG,
  isEnabled: () => ENV.menuImageGenerationEnabled,
  isConfigured: () => Boolean(ENV.forgeApiUrl && ENV.forgeApiKey),
  dailyLimit: () => ENV.menuImageDailyLimit,
  model: () => ENV.menuImageModel,
  quality: () => ENV.menuImageQuality,
  listModels: () => listImageModels(),
  generate: (options) => generateImageAsset(options),
  putExact: (key, data, mimeType) => storagePutExact(key, data, mimeType),
  signedUrl: (key) => storageGetSignedUrl(key),
  fetchImpl: fetch,
  now: () => Date.now(),
});
