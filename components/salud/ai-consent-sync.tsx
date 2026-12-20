import { useEffect, useRef } from "react";
import { useSalud } from "@/components/salud/provider";
import { AI_CONSENT_KEYS, normalizeAiConsents } from "@/lib/salud/model";
import type { AiConsentKey } from "@/lib/salud/model";
import { trpc } from "@/lib/trpc";
import { AI_CONSENT_VERSION } from "../../shared/ai-consents";

/**
 * Mirrors the local AI consent toggles to the server for signed-in users so
 * the AI endpoints can enforce them. Local profile data stays the source of
 * truth for the UI; this only records the decision tied to this account.
 */
export function AiConsentSync() {
  const { state } = useSalud();
  const me = trpc.auth.me.useQuery(undefined, { retry: false, staleTime: 30_000 });
  const setConsents = trpc.ai.setConsents.useMutation();
  const previous = useRef<{ userId: number; values: Record<AiConsentKey, boolean> } | null>(null);

  useEffect(() => {
    const user = me.data as { id?: unknown } | null | undefined;
    if (!user || typeof user.id !== "number" || user.id <= 0) {
      previous.current = null;
      return;
    }
    const values = normalizeAiConsents(state.profile.aiConsents);
    const patch: Partial<Record<AiConsentKey, boolean>> = {};
    let changed = 0;

    if (!previous.current || previous.current.userId !== user.id) {
      // First sync for this account: only grants need a server record; absent
      // records already mean denied. Revocations are sent on later toggles.
      for (const key of AI_CONSENT_KEYS) {
        if (values[key]) {
          patch[key] = true;
          changed += 1;
        }
      }
      previous.current = { userId: user.id, values };
    } else {
      for (const key of AI_CONSENT_KEYS) {
        if (previous.current.values[key] !== values[key]) {
          patch[key] = values[key];
          changed += 1;
        }
      }
      if (changed === 0) return;
      previous.current = { userId: user.id, values };
    }

    if (changed > 0) {
      setConsents.mutate({ version: AI_CONSENT_VERSION, consents: patch });
    }
  }, [me.data, setConsents, state.profile.aiConsents]);

  return null;
}
