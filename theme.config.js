/**
 * FASE 21.1 — ÚNICA FUENTE DE VERDAD del sistema visual
 * SALUD SIMPLE · OBSIDIAN GLASS + APPLE CRYSTAL + LIME NEON.
 *
 * Salud Simple es una app de tema oscuro (obsidian). `light` y `dark` comparten
 * la misma paleta para que NativeWind, `useColors()` y el ThemeProvider nunca
 * contradigan a `C` (components/salud/ui.tsx).
 *
 * Reglas de la paleta:
 * - `primary` = Lime Neon #CCFF00 (color principal obligatorio).
 * - Fondo principal #050608; superficie oscura #11141B; cristal translúcido.
 * - Texto principal blanco; secundario gris claro; verde luminoso secundario #B6FF00.
 * - Todo texto/acento sobre obsidian, superficie o cristal cumple WCAG AA
 *   (comprobado en tests/salud.visual.test.ts).
 */

function pair(value) {
  return { light: value, dark: value };
}

const themeColors = {
  // Identidad y jerarquía (claves heredadas del tema global NativeWind)
  primary: pair("#CCFF00"),
  primaryInk: pair("#0A1200"),
  background: pair("#050608"),
  surface: pair("#11141B"),
  surfaceRaised: pair("#171B24"),
  foreground: pair("#FFFFFF"),
  textSecondary: pair("#D5DCE8"),
  muted: pair("#A3ADBF"),
  border: pair("rgba(180, 195, 220, 0.16)"),
  borderStrong: pair("rgba(180, 195, 220, 0.26)"),
  success: pair("#CCFF00"),
  warning: pair("#FFD60A"),
  error: pair("#FF5C52"),
  info: pair("#6FD8FF"),

  // Obsidian Glass — superficies
  black: pair("#050608"),
  obsidian: pair("#050608"),
  surface2: pair("#171B24"),
  surface3: pair("#222833"),
  field: pair("rgba(24, 28, 37, 0.72)"),
  glass: pair("rgba(17, 20, 27, 0.62)"),
  glassSoft: pair("rgba(17, 20, 27, 0.44)"),
  glassStrong: pair("rgba(22, 26, 35, 0.84)"),
  specular: pair("rgba(255, 255, 255, 0.16)"),
  specularSoft: pair("rgba(255, 255, 255, 0.08)"),
  outline: pair("rgba(180, 195, 220, 0.16)"),
  outline2: pair("rgba(180, 195, 220, 0.26)"),

  // Lime Neon (principal) + verde luminoso secundario
  green: pair("#CCFF00"),
  greenSoft: pair("#B6FF00"),
  greenText: pair("#0A1200"),
  greenTint: pair("rgba(204, 255, 0, 0.10)"),
  greenTintSoft: pair("rgba(204, 255, 0, 0.045)"),
  greenBorder: pair("rgba(204, 255, 0, 0.34)"),

  // Acentos semánticos (texto/icono, nunca sólo color)
  blue: pair("#6FD8FF"),
  blueTint: pair("rgba(111, 216, 255, 0.10)"),
  blueBorder: pair("rgba(111, 216, 255, 0.28)"),
  yellow: pair("#FFD60A"),
  yellowTint: pair("rgba(255, 214, 10, 0.10)"),
  yellowBorder: pair("rgba(255, 214, 10, 0.32)"),
  red: pair("#FF5C52"),
  redTint: pair("rgba(255, 92, 82, 0.10)"),
  redBorder: pair("rgba(255, 92, 82, 0.34)"),

  // Apple Liquid Glass — capas, reflejos y ambiente (FASE 22.4)
  glassEdge: pair("rgba(255, 255, 255, 0.22)"),
  glassSheen: pair("rgba(255, 255, 255, 0.055)"),
  glassSheenStrong: pair("rgba(255, 255, 255, 0.11)"),
  liquidLime: pair("rgba(204, 255, 0, 0.16)"),
  liquidAqua: pair("rgba(111, 216, 255, 0.12)"),
  liquidViolet: pair("rgba(150, 132, 255, 0.10)"),
  photoScrim: pair("rgba(5, 6, 8, 0.82)"),
  photoScrimSoft: pair("rgba(5, 6, 8, 0.30)"),

  // Texto
  text: pair("#FFFFFF"),
  onAccent: pair("#0A1200"),

  // Tab bar, velo de modales, sombras
  tabBar: pair("rgba(9, 11, 15, 0.88)"),
  scrim: pair("rgba(3, 4, 6, 0.74)"),
  shadow: pair("#000000"),
  clear: pair("transparent"),
};

module.exports = { themeColors };
