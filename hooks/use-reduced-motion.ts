import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/**
 * FASE 21.1 — respeta "reducir movimiento" (iOS, Android y web vía
 * prefers-reduced-motion). Los componentes usan esto para omitir escalas y
 * desplazamientos; nunca para ocultar información.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setReduced(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      if (mounted) setReduced(value);
    });
    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  return reduced;
}
