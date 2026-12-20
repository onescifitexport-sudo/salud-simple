import { beforeEach, describe, expect, it, vi } from "vitest";
import { AI_CONSENT_VERSION } from "../shared/ai-consents";

const mocks = vi.hoisted(() => ({
  latest: vi.fn(),
  appendAudit: vi.fn(async () => undefined),
  reserve: vi.fn(() => "ok"),
  generate: vi.fn(async () => ({ reply: "ok", suggestions: [], declaredAllergens: [], ingredientsText: "", summary: "" })),
}));

vi.mock("../server/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../server/db")>();
  return {
    ...actual,
    appendAuditLog: mocks.appendAudit,
    getLatestAiConsent: mocks.latest,
  };
});

vi.mock("../server/_core/gemini", () => ({
  generateGeminiJson: mocks.generate,
  getAiUsageStats: () => ({ requestsToday: 0 }),
  isGeminiConfigured: () => false,
  reserveGeminiRequest: mocks.reserve,
}));

import { appRouter } from "../server/routers";
import { resetRateLimiter } from "../server/_core/ratelimit";

const granted = (key: string) => ({
  meta: JSON.stringify({ granted: true, version: AI_CONSENT_VERSION }),
  createdAt: new Date(),
});

function makeCaller(userId: number | null, ip = "203.0.113.1") {
  return appRouter.createCaller({
    req: { ip, socket: { remoteAddress: ip }, headers: {} } as never,
    res: {} as never,
    user: userId === null ? null : ({ id: userId } as never),
  });
}

const inputs: Record<string, any> = {
  assistantChat: { message: "hola", language: "es", consentGranted: true },
  suggestMenus: {
    language: "es",
    consentGranted: true,
    members: [],
    catalog: [{ id: "m1", title: "Lentejas", titleEn: "Lentils", ingredients: [] }],
  },
  shoppingSuggestions: {
    language: "es",
    consentGranted: true,
    members: [],
    catalog: [{ id: "f1", nameEs: "Lentejas", nameEn: "Lentils" }],
    currentListNames: [],
  },
  analyzeLabel: { language: "es", consentGranted: true, members: [], text: "Sal, agua" },
};

beforeEach(() => {
  resetRateLimiter();
  mocks.latest.mockReset();
  mocks.appendAudit.mockClear();
  mocks.reserve.mockClear();
  mocks.generate.mockClear();
});

describe("AI endpoints require authentication (S1)", () => {
  it.each(["assistantChat", "suggestMenus", "shoppingSuggestions", "analyzeLabel"] as const)(
    "%s rejects a caller without a session before any AI work",
    async (name) => {
      const caller = makeCaller(null);
      await expect((caller.ai as any)[name](inputs[name])).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(mocks.generate).not.toHaveBeenCalled();
      expect(mocks.reserve).not.toHaveBeenCalled();
    },
  );

  it("setConsents also requires a session", async () => {
    await expect(
      makeCaller(null).ai.setConsents({ version: AI_CONSENT_VERSION, consents: { assistant: true } }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("AI endpoints validate server-side consent (S1)", () => {
  it.each(["assistantChat", "suggestMenus", "shoppingSuggestions", "analyzeLabel"] as const)(
    "%s rejects consentGranted:true when the server has no grant, even with a valid session",
    async (name) => {
      mocks.latest.mockResolvedValue(null);
      const caller = makeCaller(7);
      await expect((caller.ai as any)[name](inputs[name])).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(mocks.generate).not.toHaveBeenCalled();
      expect(mocks.reserve).not.toHaveBeenCalled();
    },
  );

  it("rejects a stale consent version, a malformed record and an expired grant", async () => {
    const caller = makeCaller(7);
    mocks.latest.mockResolvedValue({
      meta: JSON.stringify({ granted: true, version: AI_CONSENT_VERSION + 1 }),
      createdAt: new Date(),
    });
    await expect(caller.ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "FORBIDDEN" });

    mocks.latest.mockResolvedValue({ meta: "not-json", createdAt: new Date() });
    await expect(caller.ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "FORBIDDEN" });

    mocks.latest.mockResolvedValue({
      meta: JSON.stringify({ granted: true, version: AI_CONSENT_VERSION }),
      createdAt: new Date(Date.now() - 366 * 24 * 60 * 60 * 1000),
    });
    await expect(caller.ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "FORBIDDEN" });

    mocks.latest.mockResolvedValue({
      meta: JSON.stringify({ granted: false, version: AI_CONSENT_VERSION }),
      createdAt: new Date(),
    });
    await expect(caller.ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("each endpoint checks its own purpose key", async () => {
    const caller = makeCaller(7);
    mocks.latest.mockImplementation(async (_userId: number, action: string) =>
      action === "ai.consent.menuSuggestions" ? granted(action) : null,
    );
    await expect(caller.ai.suggestMenus(inputs.suggestMenus)).resolves.toBeDefined();
    await expect(caller.ai.shoppingSuggestions(inputs.shoppingSuggestions)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.ai.analyzeLabel(inputs.analyzeLabel)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.latest).toHaveBeenCalledWith(7, "ai.consent.menuSuggestions");
  });

  it("setConsents records decisions in the audit trail", async () => {
    const result = await makeCaller(7).ai.setConsents({
      version: AI_CONSENT_VERSION,
      consents: { assistant: true, labelReading: false },
    });
    expect(result.recorded).toBe(2);
    expect(mocks.appendAudit).toHaveBeenCalledWith(7, "ai.consent.assistant", JSON.stringify({ granted: true, version: AI_CONSENT_VERSION }));
    expect(mocks.appendAudit).toHaveBeenCalledWith(7, "ai.consent.labelReading", JSON.stringify({ granted: false, version: AI_CONSENT_VERSION }));
  });
});

describe("AI endpoints enforce per-user and per-IP limits (S1/S3)", () => {
  it("blocks the 11th assistant call in a minute for the same user and IP", async () => {
    mocks.latest.mockResolvedValue(granted("ai.consent.assistant"));
    const caller = makeCaller(7, "203.0.113.1");
    for (let i = 0; i < 10; i++) {
      await expect(caller.ai.assistantChat(inputs.assistantChat)).resolves.toBeDefined();
    }
    await expect(caller.ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(mocks.generate).toHaveBeenCalledTimes(10);
  });

  it("a different user on another IP keeps their own quota", async () => {
    mocks.latest.mockResolvedValue(granted("ai.consent.assistant"));
    const first = makeCaller(7, "203.0.113.1");
    for (let i = 0; i < 10; i++) await first.ai.assistantChat(inputs.assistantChat);
    await expect(first.ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    await expect(makeCaller(8, "203.0.113.2").ai.assistantChat(inputs.assistantChat)).resolves.toBeDefined();
  });

  it("the same IP exhausts its window even for another signed-in user", async () => {
    mocks.latest.mockResolvedValue(granted("ai.consent.assistant"));
    const first = makeCaller(7, "203.0.113.1");
    for (let i = 0; i < 10; i++) await first.ai.assistantChat(inputs.assistantChat);
    await expect(makeCaller(8, "203.0.113.1").ai.assistantChat(inputs.assistantChat)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("keeps differentiated limits per operation", async () => {
    mocks.latest.mockImplementation(async () => granted("any"));
    const caller = makeCaller(7, "203.0.113.1");
    // Exhaust the label namespace (limit 6) without touching the assistant one (limit 10).
    for (let i = 0; i < 6; i++) await caller.ai.analyzeLabel(inputs.analyzeLabel);
    await expect(caller.ai.analyzeLabel(inputs.analyzeLabel)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    await expect(caller.ai.assistantChat(inputs.assistantChat)).resolves.toBeDefined();
  });

  it("a global Gemini quota refusal still returns the existing soft-unavailable shape", async () => {
    mocks.latest.mockResolvedValue(granted("ai.consent.assistant"));
    mocks.reserve.mockReturnValueOnce("daily");
    const result = await makeCaller(7).ai.assistantChat(inputs.assistantChat);
    expect(result).toEqual({ available: false, reply: null });
    expect(mocks.generate).not.toHaveBeenCalled();
  });
});
