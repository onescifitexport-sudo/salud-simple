# FASE 21.1 — SALUD SIMPLE / UNIFICACIÓN DEL SISTEMA VISUAL OBSIDIAN GLASS + APPLE CRYSTAL + LIME NEON

- Rama: `feature/obsidian-glass-ui` (base Fase 20 `4d607bb`). `main` (`1b7ae0d`) sin tocar. Sin push, sin merge, sin despliegue, sin claves API.
- Estado: sistema visual unificado aplicado a componentes compartidos y a las 15 pantallas; validación técnica ejecutada. La validación en dispositivo físico queda pendiente (ver Limitaciones).

## 1. Tokens visuales (única fuente de verdad)

`theme.config.js` es la única fuente de verdad; `theme.config.d.ts` regenerado; `lib/salud/theme.ts` lo consume y añade alias y escalas (`C`, `ToneTokens`, `CrystalShadow`, `CrystalBlur`, `Motion`, `Radius`, `Touch`). `components/salud/ui.tsx` re-exporta todo. `light` y `dark` comparten la paleta obsidian (se elimina la contradicción Obsidian vs. colores globales) y `lib/_core/theme.ts`, `constants/theme.ts`, `hooks/use-colors.ts` y NativeWind la heredan sin quitar NativeWind.

| Uso | Token | Valor |
|---|---|---|
| Acento principal | `primary` / `C.green` / `C.lime` | `#CCFF00` |
| Texto sobre acento | `primaryInk` / `C.greenText` / `C.limeInk` | `#0A1200` |
| Fondo principal | `background` / `C.black` / `C.obsidian` | `#050608` |
| Superficie oscura | `surface` | `#11141B` |
| Superficie elevada | `surfaceRaised` | `#171B24` |
| Texto principal | `foreground` / `C.text` | `#FFFFFF` |
| Texto secundario | `textSecondary` | `#D5DCE8` |
| Texto atenuado | `muted` | `#A3ADBF` |
| Bordes | `border` / `borderStrong` | `rgba(180,195,220,0.16)` / `0.26` |
| Verde luminoso secundario | `greenSoft` / `C.limeSoft` | `#B6FF00` |
| Éxito | `success` | `#CCFF00` |
| Advertencia | `warning` | `#FFD60A` |
| Error | `error` | `#FF5C52` |
| Info | `info` / `C.blue` | `#6FD8FF` |
| Cristal / specular | `glass`, `glassStrong`, `specular`, `specularSoft` | negro translúcido + reflejo superior claro |
| Sombra | `shadow`, `scrim` | `#000000`, `rgba(3,4,6,0.74)` |

Escalas: `Touch.min = 48`, `Touch.action = 48` (botones y controles ≥ 48 px), `Radius`, `Motion` (140/220 ms) y `CrystalShadow` (`card`, `raised`, `limeGlow` con `inset 0 1px 0` de reflejo superior). `CrystalBlur` aporta `backdropFilter` sólo en web; en nativo y en plataformas sin blur se usa el cristal translúcido (`C.glass` + borde + specular) sin degradar legibilidad.

Contraste WCAG (tests): lime sobre `#050608` 17.25:1, sobre `#11141B` 15.68:1; blanco 20.27:1 / 18.43:1; texto secundario 14.70:1 / 13.36:1; muted 8.96:1 / 8.15:1; info 12.49:1; warning 14.36:1; danger 6.66:1; `limeInk` sobre lime 16.26:1 — todos ≥ AA (4.5:1) y la mayoría ≥ AAA.

## 2. Componentes compartidos (`components/salud/ui.tsx`)

Reescrito conservando todas las exportaciones y props previas: `C`, `Page`, `BrandHeader`, `PageTitle`, `SectionTitle`, `Card`, `Button`, `Chip`, `IconTile`, `Notice`, `ProgressBar`, `Eyebrow`. Añadidos: `StatusPill`, `StateMessage` (estados `loading`, `error`, `empty` con icono + texto), `GlassModal`, y re-exportación de `CrystalBlur`, `CrystalShadow`, `Motion`, `Radius`, `ToneTokens`, `Touch`, tipo `Tone`.

- **Estados**: `Button` con `loading` (ActivityIndicator + accesibilidad), `disabled` (opacidad + `accessibilityState`), pressed con atenuación y microescala; `Chip` con `active`, `disabled`, `loading` implícito; `Notice`/`StatusPill` por `tone` (lime/blue/yellow/red/neutral) siempre con icono y texto, nunca sólo color; `StateMessage` para carga/error/sin datos; `GlassModal` con scrim, cierre accesible y `onRequestClose`.
- **Apple Crystal**: `Card` con variantes `glass` (cristal translúcido + blur web + borde + reflejo superior), `solid` (`#11141B`) y `accent` (cristal Lime), sombras suaves de `CrystalShadow`, radios consistentes (`Radius`) y profundidad por capas.
- **Movimiento reducido**: `hooks/use-reduced-motion.ts` escucha `AccessibilityInfo.isReduceMotionEnabled` y `reduceMotionChanged`; las microanimaciones se omiten cuando está activo.
- **Accesibilidad**: `accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `accessibilityLiveRegion`, `minHeight: 48` en `Touch.action`/`Touch.min`.

## 3. Archivos modificados / creados

- Tokens: `theme.config.js`, `theme.config.d.ts`, `lib/salud/theme.ts` (nuevo), `hooks/use-reduced-motion.ts` (nuevo).
- UI: `components/salud/ui.tsx`, `components/salud/nutrition-profile.tsx`.
- Navegación/global: `app/_layout.tsx` (fondo `C.black`), `app/dev/theme-lab.tsx` (tokens Obsidian, `Card`, `StatusPill`, `StateMessage`, paleta light/dark).
- Pantallas adaptadas (sustitución de literales hex/rgba por tokens `C.*`; sin cambios de navegación, lógica, datos ni persistencia): `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/foods.tsx`, `app/(tabs)/checkin.tsx`, `app/(tabs)/shopping.tsx`, `app/(tabs)/profile.tsx`, `app/assistant.tsx`, `app/comparison.tsx`, `app/diary.tsx`, `app/food-detail.tsx`, `app/history.tsx`, `app/menus.tsx`, `app/pantry.tsx`, `app/scanner.tsx`. Sin literales de color hardcodeados en `app/` y `components/` (salvo comentarios y el laboratorio/theme config).
- Tests: `tests/salud.visual.test.ts` (nuevo, 7 pruebas: tokens obligatorios, contraste WCAG, sombras de cristal, clasificación de origen por nutriente).

## 4. Ficha nutricional con trazabilidad por nutriente

`components/salud/nutrition-profile.tsx` muestra por cada nutriente: nombre, valor, unidad, base de referencia (100 g / 100 ml / porción), fuente, fecha de consulta y estado de verificación (`Fuente oficial`, `Etiqueta comercial`, `Dato del usuario`, `Conversión estimada`, `No disponible`), cada uno con icono + etiqueta. Los valores ausentes se muestran como `N/D`; no se inventan valores ni fuentes. Se conserva `NutrientProfileView` con las mismas props (`profile`, `language`, `profiles`).

## 5. Pruebas ejecutadas y resultados

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores (exit 0) |
| `npx vitest run` | 20 archivos pasan, 1 omitido (21); 170 tests pasan, 1 omitido (171) |
| `npx expo lint` | 0 errores, 0 avisos |
| `npm run build` | OK (`dist/index.js 70.4kb`) |
| Export web `npx expo export --platform web` | OK; `/` (Inicio) y `/dev/theme-lab` renderizados y revisados en navegador local |

Pruebas visuales: captura real de Inicio (fondo `#050608`, superficies `#11141B`/cristal, acento `#CCFF00`, navegación inferior presente) y de Theme Lab (Tokens, tarjetas, estados Normal/Activo/Error/Sin datos, paleta `#CCFF00`, `#050608`, `#11141B`, etc.). El análisis de color de los PNG confirma los tokens.

## 6. Problemas encontrados y resueltos

- `C` en `lib/salud/theme.ts` sólo exponía los alias y no las claves del `theme.config.js` → tipado corregido a la paleta completa + alias; `tsc` verde.
- El script de sustitución de literales generó referencias entrecomilladas (`"C.glass"`) y atributos JSX inválidos (`color=C.x`) → corregidos a expresiones válidas; verificado con `tsc`.
- `app/_layout.tsx` quedó con `backgroundColor: "C.shadow"` → `C.black` con import de tokens.
- `nutrition-profile` antiguo ocultaba todos los valores si el perfil no tenía fuente verificada → ahora muestra fila por nutriente con `N/D` y estado honesto.
- Fixture del test de origen sin campos requeridos de `NutrientProfile` → completado.
- `expo lint` marcaba import duplicado y `ThemedView` sin uso en `theme-lab` → limpiado.

## 7. Limitaciones visuales

- El `backdropFilter` (blur real) sólo se aplica en web; en iOS/Android sin `expo-blur` instalado se usa el cristal translúcido de respaldo (no se añadieron dependencias).
- No hay dispositivo físico ni emulador en este entorno: no se probó iOS/Android reales. En web no se pudo fijar ancho de móvil desde el navegador; el diseño es responsive por flex/wrap y `useWindowDimensions` en `Page`.
- Las capturas se analizaron por color y estructura del DOM; el modelo de visión disponible no describió las imágenes correctamente.

## 8. Pendientes Fase 21.2

- Revisión visual en dispositivo real (iOS/Android) y en anchos de móvil/tablet.
- Opcional: `expo-blur` para blur nativo real y gradientes con `expo-linear-gradient`.
- Extender el patrón de estados `StateMessage`/`GlassModal` a las pantallas que aún usan `Modal` o estados propios (p. ej. `profile.tsx`).
- Sustituir `TouchableOpacity` heredados por `Button`/`Pressable` con feedback homogéneo donde aporte valor.
- Confirmar con el usuario el trailer `Co-authored-by` y, cuando lo autorice, commit en la rama y publicación/claves reales (pospuestas).
