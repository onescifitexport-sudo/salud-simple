import themeConfig from "../../theme.config";

/**
 * FASE 21.1 — Tokens del sistema visual Salud Simple
 * (Obsidian Glass + Apple Crystal + Lime Neon).
 *
 * Módulo PURO (sin React Native): se puede importar desde Vitest.
 * `theme.config.js` es la única fuente de verdad; este archivo sólo lee sus
 * valores y añade escalas (radio, espaciado, tipografía, alturas táctiles).
 * Componentes y pantallas deben consumir `C` desde `@/components/salud/ui`,
 * que re-exporta estos tokens.
 */

type Swatch = { light: string; dark: string };
type ThemeColorTokens = Record<string, Swatch>;

const swatches = themeConfig.themeColors as ThemeColorTokens;

function readScheme(scheme: "light" | "dark"): Record<string, string> {
  const out: Record<string, string> = {};
  Object.keys(swatches).forEach((name) => {
    out[name] = swatches[name][scheme];
  });
  return out;
}

const palette = readScheme("dark");

/** Igual a `theme.config.js` + alias visuales de Fase 21.1. */
const ALIASES = {
  ...palette,
  // Alias de lectura (mismo valor que el token de theme.config.js)
  obsidian: palette.black,
  lime: palette.green,
  limeSoft: palette.greenSoft,
  limeInk: palette.greenText,
  limeTint: palette.greenTint,
  limeTintSoft: palette.greenTintSoft,
  limeBorder: palette.greenBorder,
  card: palette.glass,
  cardStrong: palette.glassStrong,
};

/**
 * Paleta completa: todas las claves de theme.config.js + alias de Fase 21.1.
 * Se tipa como Record<string, string> porque las claves vienen del .js; el test
 * de tokens comprueba que las claves esperadas existen.
 */
export const C: Record<keyof typeof swatches, string> & Record<keyof typeof ALIASES, string> = { ...palette, ...ALIASES };

/** Escala de radios (Apple Crystal: consistente, 14–26). */
export const Radius = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 28,
  pill: 99,
} as const;

/** Alturas mínimas táctiles (WCAG / accesibilidad: 44 mínimo, 48 en acciones). */
export const Touch = {
  min: 48,
  action: 48,
} as const;

/** Duración de microanimaciones (respetar movimiento reducido en el componente). */
export const Motion = {
  fast: 140,
  base: 220,
} as const;

/** Perfiles de "cristal" según plataforma y movimiento reducido. */
export const CrystalBlur = {
  /** Web: desenfoque real de fondo (react-native-web reenvía backdropFilter). */
  web: "blur(22px) saturate(150%)",
  webSubtle: "blur(14px) saturate(135%)",
  /** Apple Liquid Glass: cristal más profundo para superficies elevadas. */
  webDeep: "blur(34px) saturate(170%)",
} as const;

/** Sombras suaves + reflejo superior (Apple Liquid Glass over Obsidian). */
export const CrystalShadow = {
  card: "0 18px 44px rgba(0, 0, 0, 0.42), 0 2px 8px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.14)",
  raised: "0 24px 60px rgba(0, 0, 0, 0.5), 0 4px 12px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
  limeGlow: "0 0 0 1px rgba(204, 255, 0, 0.18), 0 10px 30px rgba(204, 255, 0, 0.10)",
  /** Borde luminoso + profundidad multicapa para tarjetas de plato. */
  liquidCard: "0 28px 70px rgba(0, 0, 0, 0.52), 0 6px 18px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.24), inset 0 -1px 0 rgba(255, 255, 255, 0.05)",
  liquidPhoto: "0 16px 36px rgba(0, 0, 0, 0.46), inset 0 1px 0 rgba(255, 255, 255, 0.2)",
  limeSoft: "0 0 0 1px rgba(204, 255, 0, 0.16), 0 14px 40px rgba(204, 255, 0, 0.12)",
} as const;

/** Tintes semánticos de estado (siempre acompañados de icono/etiqueta, nunca sólo color). */
export type Tone = "lime" | "blue" | "yellow" | "red" | "neutral";

export const ToneTokens: Record<Tone, { color: string; tint: string; border: string; icon: string }> = {
  lime: { color: C.green, tint: C.greenTint, border: C.greenBorder, icon: C.green },
  blue: { color: C.blue, tint: C.blueTint, border: C.blueBorder, icon: C.blue },
  yellow: { color: C.yellow, tint: C.yellowTint, border: C.yellowBorder, icon: C.yellow },
  red: { color: C.red, tint: C.redTint, border: C.redBorder, icon: C.red },
  neutral: { color: C.muted, tint: C.specularSoft, border: C.outline, icon: C.muted },
};
