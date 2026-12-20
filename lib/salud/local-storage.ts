import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * P1: on native devices the household's health data is stored encrypted at
 * rest through the OS keystore (SecureStore), split into bounded chunks so a
 * large state never hits the per-entry size limit. A generation manifest is
 * written last, so an interrupted save leaves the previous complete copy.
 * Web has no equivalent keystore available in this project; it keeps
 * AsyncStorage and the privacy policy states that limitation.
 */
const MANIFEST_KEY = "salud_secure_state_manifest_v1";
const CHUNK_PREFIX = "salud_secure_state_v1_";
const CHUNK_SIZE = 1500;

type Manifest = { generation: string; chunks: number };

function chunkKey(generation: string, index: number): string {
  return `${CHUNK_PREFIX}${generation}_${index}`;
}

function useSecure(): boolean {
  return Platform.OS !== "web";
}

export async function readLocalState(legacyKey: string): Promise<string | null> {
  if (useSecure()) {
    try {
      const rawManifest = await SecureStore.getItemAsync(MANIFEST_KEY);
      if (rawManifest) {
        const manifest = JSON.parse(rawManifest) as Manifest;
        if (manifest && typeof manifest.generation === "string" && Number.isInteger(manifest.chunks) && manifest.chunks > 0) {
          const parts: string[] = [];
          for (let i = 0; i < manifest.chunks; i++) {
            const part = await SecureStore.getItemAsync(chunkKey(manifest.generation, i));
            if (part === null) return null;
            parts.push(part);
          }
          return parts.join("");
        }
      }
    } catch {
      // Fall through to the non-destructive migration path below.
    }
    const legacy = await AsyncStorage.getItem(legacyKey);
    if (legacy) {
      const migrated = await writeLocalState(legacyKey, legacy);
      if (migrated) await AsyncStorage.removeItem(legacyKey).catch(() => undefined);
    }
    return legacy;
  }
  return AsyncStorage.getItem(legacyKey);
}

export async function writeLocalState(legacyKey: string, value: string): Promise<boolean> {
  if (!useSecure()) {
    await AsyncStorage.setItem(legacyKey, value).catch(() => undefined);
    return true;
  }
  try {
    const previousRaw = await SecureStore.getItemAsync(MANIFEST_KEY);
    const previous = previousRaw ? (JSON.parse(previousRaw) as Manifest) : null;
    const generation = `${Date.now()}`;
    const chunks = Math.max(1, Math.ceil(value.length / CHUNK_SIZE));
    if (chunks > 500) return false;
    for (let i = 0; i < chunks; i++) {
      await SecureStore.setItemAsync(chunkKey(generation, i), value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
    }
    await SecureStore.setItemAsync(MANIFEST_KEY, JSON.stringify({ generation, chunks } satisfies Manifest));
    if (previous?.generation && previous.generation !== generation) {
      for (let i = 0; i < previous.chunks; i++) {
        await SecureStore.deleteItemAsync(chunkKey(previous.generation, i)).catch(() => undefined);
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function removeLocalState(legacyKey: string): Promise<void> {
  if (useSecure()) {
    try {
      const rawManifest = await SecureStore.getItemAsync(MANIFEST_KEY);
      if (rawManifest) {
        const manifest = JSON.parse(rawManifest) as Manifest;
        if (manifest?.generation) {
          for (let i = 0; i < manifest.chunks; i++) {
            await SecureStore.deleteItemAsync(chunkKey(manifest.generation, i)).catch(() => undefined);
          }
        }
      }
      await SecureStore.deleteItemAsync(MANIFEST_KEY).catch(() => undefined);
    } catch {
      // Best effort: the AsyncStorage copy is still removed below.
    }
  }
  await AsyncStorage.removeItem(legacyKey).catch(() => undefined);
}
