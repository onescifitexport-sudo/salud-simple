import { ENV } from "./env";

/**
 * Server-only Gemini client (Google AI Studio REST). The API key lives
 * exclusively in the server environment (`GEMINI_API_KEY`, never
 * `EXPO_PUBLIC_*`) and is sent as the `x-goog-api-key` header. This follows
 * the same proxy pattern as the USDA and Places services, instead of putting
 * a model SDK/key in the Expo client (Firebase AI Logic would require a
 * Firebase project and client-side credentials, deliberately not adopted).
 *
 * Cost controls: small output caps per call, short timeouts, an in-memory
 * daily request cap, and usage counters kept in process memory only. Nothing
 * about family data is persisted here.
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT_MS = 20_000;
const DAILY_LIMIT = Number(process.env.GEMINI_DAILY_LIMIT ?? "300");

let requestCountToday = 0;
let requestDay = "";
let tokensToday = 0;

export interface AiUsageStats {
  model: string;
  requestsToday: number;
  tokensToday: number;
  dailyLimit: number;
}

export function getAiUsageStats(): AiUsageStats {
  rollDay();
  return {
    model: ENV.geminiModel,
    requestsToday: requestCountToday,
    tokensToday,
    dailyLimit: DAILY_LIMIT,
  };
}

function rollDay() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== requestDay) {
    requestDay = today;
    requestCountToday = 0;
    tokensToday = 0;
  }
}

export function isGeminiConfigured(): boolean {
  return ENV.geminiApiKey.trim().length > 0;
}

export type GeminiQuotaState = "ok" | "notConfigured" | "dailyCapReached";

/**
 * Reserve one unit of the daily budget. Returns the quota state so routers
 * can degrade to `available: false` instead of erroring when unconfigured
 * or capped — the app must keep working fully without AI.
 */
export function reserveGeminiRequest(): GeminiQuotaState {
  if (!isGeminiConfigured()) return "notConfigured";
  rollDay();
  if (requestCountToday >= DAILY_LIMIT) return "dailyCapReached";
  requestCountToday += 1;
  return "ok";
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] } }[];
  usageMetadata?: { totalTokenCount?: number };
}

/**
 * One structured-JSON generation. `imageBase64` (jpeg/png) enables vision
 * label reading; the image is forwarded to Google only for this request and
 * never stored. Throws on transport/provider errors; callers map failures to
 * an unavailable result rather than inventing content.
 */
export async function generateGeminiJson(params: {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxOutputTokens?: number;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<unknown> {
  const parts: GeminiPart[] = [{ text: params.prompt }];
  if (params.imageBase64) {
    parts.push({
      inlineData: {
        mimeType: params.imageMimeType ?? "image/jpeg",
        data: params.imageBase64,
      },
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(
      `${GEMINI_BASE}/models/${encodeURIComponent(ENV.geminiModel)}:generateContent`,
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": ENV.geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.system }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: params.maxOutputTokens ?? 768,
            responseMimeType: "application/json",
            responseSchema: params.schema,
          },
        }),
      },
    );
    if (!response.ok) {
      // Never surface provider payloads (they may echo request details).
      throw new Error(`Gemini request failed with HTTP ${response.status}`);
    }
    const data = (await response.json()) as GeminiResponse;
    tokensToday += data.usageMetadata?.totalTokenCount ?? 0;
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();
    if (!text) throw new Error("Gemini returned no content");
    return JSON.parse(text) as unknown;
  } finally {
    clearTimeout(timer);
  }
}
