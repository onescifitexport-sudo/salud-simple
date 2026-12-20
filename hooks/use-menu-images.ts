import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Constants from "expo-constants";

import { hasBundledMealImage } from "../shared/menu-catalog";
import { trpc } from "@/lib/trpc";

/**
 * Client side of the per-dish photo pipeline. The server owns the provider
 * credentials, prompts, limits and storage; this hook only reads status,
 * queues background jobs, and maps public storage paths to image URIs.
 */

export type MenuImageClientStatus = "pending" | "generating" | "available" | "error";
export type MenuImageProviderReason =
  | "disabled"
  | "not_configured"
  | "provider_unavailable"
  | "model_unavailable"
  | "daily_limit"
  | null;

export interface MenuImageClientEntry {
  mealId: string;
  status: MenuImageClientStatus;
  url: string | null;
  bundled: boolean;
  errorCode: string | null;
  updatedAt: string | null;
}

export interface MenuImageProviderSnapshot {
  configured: boolean;
  enabled: boolean;
  ready: boolean;
  model: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  checkedAt: string | null;
  reason: MenuImageProviderReason;
}

interface MenuImagesStatusResponse {
  provider: MenuImageProviderSnapshot;
  images: Record<string, MenuImageClientEntry>;
}

const API_BASE = String(
  Constants.expoConfig?.extra?.apiBaseUrl ?? process.env.EXPO_PUBLIC_API_BASE_URL ?? "",
)
  .replace(/\/api\/?$/, "")
  .replace(/\/+$/, "");

/** Public storage path -> absolute URI (or same-origin path when API base is empty). */
export function resolveMenuImageUri(path: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

const DEFAULT_PROVIDER: MenuImageProviderSnapshot = {
  configured: false,
  enabled: false,
  ready: false,
  model: "",
  dailyLimit: 0,
  usedToday: 0,
  remainingToday: 0,
  checkedAt: null,
  reason: null,
};

export function useMenuImages(allMealIds: readonly string[]) {
  const me = trpc.auth.me.useQuery(undefined, { retry: false, staleTime: 30_000 });
  const signedIn = Boolean(me.data && typeof (me.data as { id?: unknown }).id === "number");
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const autoRequested = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);

  const status = trpc.menuImages.status.useQuery(undefined, {
    enabled: signedIn,
    retry: false,
    staleTime: 4_000,
    refetchInterval: (query) => {
      const data = query.state.data as MenuImagesStatusResponse | undefined;
      if (!data) return false;
      const entries = allMealIds.map((id) => data.images[id]);
      const generating = entries.some((entry) => entry?.status === "generating");
      const waitingForProvider = data.provider.ready && entries.some((entry) => entry?.status === "pending");
      return generating || waitingForProvider ? 2_500 : false;
    },
  });

  const generate = trpc.menuImages.generate.useMutation();

  const request = useCallback(
    async (mealIds: string[]) => {
      if (mealIds.length === 0 || busyRef.current) return;
      busyRef.current = true;
      setRequesting(true);
      setRequestError(null);
      try {
        // The server accepts at most 14 ids per request; send the catalog in batches.
        for (let index = 0; index < mealIds.length; index += 14) {
          await generate.mutateAsync({ mealIds: mealIds.slice(index, index + 14) });
        }
        await status.refetch();
      } catch {
        for (const id of mealIds) autoRequested.current.delete(id);
        setRequestError("request_failed");
        await status.refetch().catch(() => undefined);
      } finally {
        busyRef.current = false;
        setRequesting(false);
      }
    },
    [generate, status],
  );

  const statusData = status.data as MenuImagesStatusResponse | undefined;
  const provider = statusData?.provider ?? DEFAULT_PROVIDER;

  useEffect(() => {
    if (!signedIn || !statusData?.provider.ready) return;
    const ids = allMealIds.filter(
      (id) =>
        !hasBundledMealImage(id) &&
        statusData.images[id]?.status === "pending" &&
        !autoRequested.current.has(id),
    );
    if (ids.length === 0) return;
    for (const id of ids) autoRequested.current.add(id);
    void request(ids);
  }, [signedIn, statusData, allMealIds, request]);

  const images = useMemo(() => {
    const out: Record<string, { status: MenuImageClientStatus; uri: string | null; bundled: boolean; errorCode: string | null }> = {};
    for (const id of allMealIds) {
      const entry = statusData?.images[id];
      out[id] = {
        status: entry?.status ?? "pending",
        uri: entry?.status === "available" && entry.url ? resolveMenuImageUri(entry.url) : null,
        bundled: entry?.bundled ?? hasBundledMealImage(id),
        errorCode: entry?.errorCode ?? null,
      };
    }
    return out;
  }, [allMealIds, statusData]);

  const pendingIds = useMemo(
    () => allMealIds.filter((id) => !hasBundledMealImage(id) && images[id]?.status === "pending"),
    [allMealIds, images],
  );
  const failedIds = useMemo(
    () => allMealIds.filter((id) => !hasBundledMealImage(id) && images[id]?.status === "error"),
    [allMealIds, images],
  );

  const retry = useCallback((mealId: string) => request([mealId]), [request]);
  const retryFailed = useCallback(() => request(failedIds), [failedIds, request]);
  const generatePending = useCallback(() => request(pendingIds), [pendingIds, request]);

  return {
    signedIn,
    statusLoading: status.isLoading,
    statusData,
    provider,
    images,
    pendingIds,
    failedIds,
    requestError,
    requesting,
    retry,
    retryFailed,
    generatePending,
  };
}
