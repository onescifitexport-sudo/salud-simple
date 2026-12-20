/** Per-purpose AI consents. All default off and are enforced on the server. */
export const AI_CONSENT_KEYS = [
  "assistant",
  "labelReading",
  "menuSuggestions",
  "shoppingOptimization",
  "wellbeingAnalysis",
] as const;

export type AiConsentKey = (typeof AI_CONSENT_KEYS)[number];

/** Bump when the consent wording or scope changes; older grants stop counting. */
export const AI_CONSENT_VERSION = 1;
