import { beforeEach, describe, expect, it } from "vitest";

import { classifyProbe } from "../server/_core/diagnostics";
import { allowRequest, resetRateLimiter } from "../server/_core/ratelimit";

describe("classifyProbe", () => {
  it("reports not_configured when the service has no key", () => {
    expect(classifyProbe({ configured: false, httpStatus: 200, networkError: false })).toBe("not_configured");
  });

  it("reports connected on 2xx and on declared-reachable statuses", () => {
    expect(classifyProbe({ configured: true, httpStatus: 200, networkError: false })).toBe("connected");
    expect(
      classifyProbe({ configured: true, httpStatus: 404, networkError: false, reachableStatuses: [404] }),
    ).toBe("connected");
  });

  it("reports offline when the request never completed", () => {
    expect(classifyProbe({ configured: true, httpStatus: null, networkError: true })).toBe("offline");
  });

  it("reports error on non-reachable HTTP failures", () => {
    expect(classifyProbe({ configured: true, httpStatus: 403, networkError: false })).toBe("error");
    expect(classifyProbe({ configured: true, httpStatus: 503, networkError: false })).toBe("error");
  });
});

describe("allowRequest rate limiter", () => {
  beforeEach(() => resetRateLimiter());

  it("allows up to the limit and then refuses repeats", async () => {
    const t0 = 1_700_000_000_000;
    expect(await allowRequest("usda", "1.2.3.4", 3, t0)).toBe(true);
    expect(await allowRequest("usda", "1.2.3.4", 3, t0 + 100)).toBe(true);
    expect(await allowRequest("usda", "1.2.3.4", 3, t0 + 200)).toBe(true);
    expect(await allowRequest("usda", "1.2.3.4", 3, t0 + 300)).toBe(false);
  });

  it("keeps budgets independent per namespace and per client", async () => {
    const t0 = 1_700_000_000_000;
    await allowRequest("usda", "1.2.3.4", 1, t0);
    expect(await allowRequest("usda", "1.2.3.4", 1, t0 + 1)).toBe(false);
    expect(await allowRequest("places", "1.2.3.4", 1, t0 + 1)).toBe(true);
    expect(await allowRequest("usda", "5.6.7.8", 1, t0 + 1)).toBe(true);
  });

  it("forgets hits after the one-minute window", async () => {
    const t0 = 1_700_000_000_000;
    await allowRequest("usda", "1.2.3.4", 1, t0);
    expect(await allowRequest("usda", "1.2.3.4", 1, t0 + 60_001)).toBe(true);
  });
});
