import { ENV } from "./env";
import { isPlacesConfigured } from "./places";
import { isUsdaConfigured } from "./usda";
import { isGeminiConfigured } from "./gemini";

/**
 * Connectivity diagnostics for the external services Salud Simple depends on.
 *
 * Probes are minimal real requests (one small query each) cached in memory
 * for 60 seconds so opening the status screen does not hammer providers or
 * burn quota. Probe results are never persisted and contain no key material
 * and no user data. States are independent per service:
 * - connected: provider answered with a well-formed response
 * - not_configured: the server has no API key for that service
 * - error: provider answered but rejected the request (bad key, quota, 5xx)
 * - offline: the request never completed (network/DNS/timeout)
 */

export type ServiceId = "usda" | "places" | "openFoodFacts" | "gemini";
export type ServiceState = "connected" | "not_configured" | "error" | "offline";

export interface ServiceStatus {
  state: ServiceState;
  checkedAt: string;
}

const PROBE_TTL_MS = 60_000;
const TIMEOUT_MS = 6_000;
const cache = new Map<ServiceId, { status: ServiceStatus; expiresAt: number }>();

/** Pure classifier so every branch is unit-testable without network access. */
export function classifyProbe(input: {
  configured: boolean;
  httpStatus: number | null;
  networkError: boolean;
  /** HTTP statuses that still prove the service is reachable (e.g. OFF 404). */
  reachableStatuses?: number[];
}): ServiceState {
  if (!input.configured) return "not_configured";
  if (input.networkError || input.httpStatus === null) return "offline";
  if (input.httpStatus >= 200 && input.httpStatus < 300) return "connected";
  if (input.reachableStatuses?.includes(input.httpStatus)) return "connected";
  return "error";
}

async function probeHttp(url: string, init?: RequestInit): Promise<{ httpStatus: number | null; networkError: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return { httpStatus: response.status, networkError: false };
  } catch {
    return { httpStatus: null, networkError: true };
  } finally {
    clearTimeout(timer);
  }
}

async function probeUsda(): Promise<ServiceState> {
  if (!isUsdaConfigured()) return "not_configured";
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("query", "apple");
  url.searchParams.set("pageSize", "1");
  url.searchParams.set("api_key", ENV.usdaApiKey);
  const result = await probeHttp(url.toString());
  return classifyProbe({ configured: true, ...result });
}

async function probePlaces(): Promise<ServiceState> {
  if (!isPlacesConfigured()) return "not_configured";
  const result = await probeHttp("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": ENV.googleMapsApiKey,
      // Cheapest useful probe: existence of a single place id.
      "X-Goog-FieldMask": "places.id",
    },
    body: JSON.stringify({ textQuery: "supermarket", maxResultCount: 1 }),
  });
  return classifyProbe({ configured: true, ...result });
}

async function probeGemini(): Promise<ServiceState> {
  if (!isGeminiConfigured()) return "not_configured";
  // Listing models proves key validity/reachability without generation cost.
  const result = await probeHttp(
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
    { headers: { "x-goog-api-key": ENV.geminiApiKey } },
  );
  return classifyProbe({ configured: true, ...result });
}

async function probeOpenFoodFacts(): Promise<ServiceState> {
  // A well-known product code; 404 would still prove reachability.
  const result = await probeHttp(
    "https://world.openfoodfacts.org/api/v2/product/301762401.json?fields=code",
  );
  return classifyProbe({ configured: true, ...result, reachableStatuses: [404] });
}

const PROBES: Record<ServiceId, () => Promise<ServiceState>> = {
  usda: probeUsda,
  places: probePlaces,
  openFoodFacts: probeOpenFoodFacts,
  gemini: probeGemini,
};

export async function getServiceStatuses(): Promise<Record<ServiceId, ServiceStatus>> {
  const now = Date.now();
  const checkedAt = new Date(now).toISOString().slice(0, 10);
  const entries = await Promise.all(
    (Object.keys(PROBES) as ServiceId[]).map(async (id) => {
      const cached = cache.get(id);
      if (cached && cached.expiresAt > now) return [id, cached.status] as const;
      const status: ServiceStatus = { state: await PROBES[id](), checkedAt };
      cache.set(id, { status, expiresAt: now + PROBE_TTL_MS });
      return [id, status] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<ServiceId, ServiceStatus>;
}
