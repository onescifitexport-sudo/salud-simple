# FASE 21.2 — SALUD SIMPLE / VALIDACIÓN VISUAL, EXPERIENCIA MÓVIL Y PERFECCIONAMIENTO OBSIDIAN GLASS + APPLE CRYSTAL + LIME NEON

Fecha: 2026-12-11. Trabajo realizado sobre la rama `feature/obsidian-glass-ui`. Sin commits, sin push, sin merge, sin despliegue y sin activar claves API.

Criterio de lectura: cada apartado distingue **Validado** (comprobado en la app ejecutada), **Corregido** (cambio aplicado y re-medido), **Pendiente** y **No verificable en este entorno**.

---

## 1. Estado inicial de Git

- Rama actual: `feature/obsidian-glass-ui`.
- HEAD: `4d607bb` (`feat(fase20): international food intelligence ecosystem`).
- `main`: `1b7ae0d`, sin modificar.
- `git log --oneline main..HEAD`: 3 commits (`4d607bb`, `137290e`, `5c61581`). Diff acumulado frente a `main`: 105 archivos, 9471 inserciones, 157 eliminaciones (incluye Fases 18–21.1).
- 20 archivos modificados y sin commit (estado arrastrado de la Fase 21.1): `app/(tabs)/_layout.tsx`, `app/(tabs)/checkin.tsx`, `app/(tabs)/foods.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/profile.tsx`, `app/(tabs)/shopping.tsx`, `app/_layout.tsx`, `app/assistant.tsx`, `app/comparison.tsx`, `app/dev/theme-lab.tsx`, `app/diary.tsx`, `app/food-detail.tsx`, `app/history.tsx`, `app/menus.tsx`, `app/pantry.tsx`, `app/scanner.tsx`, `components/salud/nutrition-profile.tsx`, `components/salud/ui.tsx`, `theme.config.d.ts`, `theme.config.js`.
- Sin seguimiento: `.agents/`, `docs/FASE21-1-REPORT.md`, `hooks/use-reduced-motion.ts`, `lib/salud/theme.ts`, `tests/salud.visual.test.ts`.
- Ningún cambio existente fue descartado ni sobrescrito. No se ejecutaron `git reset`, `git clean`, merge, rebase ni push.

## 2. Archivos modificados en la Fase 21.2

Todos ya figuraban como modificados antes de esta fase; no se creó ningún archivo de código nuevo.

| Archivo | Cambio |
| --- | --- |
| `components/salud/ui.tsx` | `safeArea` con `overflow: "hidden"`; `GlassModal` con backdrop `Pressable` que cierra, `aria-modal`, `accessibilityRole="none"` y cierre de 48 px. |
| `app/(tabs)/profile.tsx` | Modal nativo sustituido por `GlassModal`; estilos de modal duplicados eliminados; tallas táctiles a 48 px; `minWidth: 0` y `flexWrap` en filas de inputs. |
| `app/(tabs)/checkin.tsx` | Escala de energía con `flexWrap`; botones y chips a `Touch.min`. |
| `app/(tabs)/shopping.tsx` | Chips de escala/categoría y fila de localización a 48 px. |
| `app/(tabs)/foods.tsx` | Botón de acción a `Touch.action` (48 px). |
| `app/comparison.tsx` | Chip de selección a 48 px. |
| `app/diary.tsx` | `StateMessage` vacío cuando no hay registros del día; input a 48 px. |
| `app/history.tsx`, `app/pantry.tsx` | Inputs a 48 px. |
| `app/scanner.tsx` | Carga con `StateMessage` (se retira `ActivityIndicator`); `inlineRow` con `flexWrap`; botón pequeño a 48 px; input a 48 px; estilo muerto `loadingRow` eliminado. |
| `app/assistant.tsx` | Carga con `StateMessage`; chips de tema con `Pressable`, `accessibilityRole="button"` y `accessibilityState`. |
| `app/admin.tsx` | Revisado; sin cambios (ya usa `Button`/`Card` del sistema y no tiene estados de carga inconsistentes). |

## 3. Pantallas revisadas

Se revisaron en la app web exportada (`npx expo export --platform web`) servida en local y abierta con Chromium headless vía CDP, midiendo cada ruta en 360, 390, 430, 768 y 1280 px:

Inicio, Alimentos, Ficha nutricional, Comparador, Menús, Compras, Despensa, Localizador, Escáner, Diario, Check-in, Historial, Perfil, Asistente IA y Administración (15 rutas × 5 anchos = 75 mediciones). Además se abrió y midió el modal de borrado de datos del Perfil a 390 px.

La medición automática comprueba, por pantalla: ancho de scroll frente al viewport (`scrollW == vw`), desbordamiento horizontal de página, elementos interactivos que sobresalen del viewport (excluyendo el halo decorativo y los carruseles horizontales internos) y objetivos táctiles menores de 44 px.

## 4. Pantallas realmente validadas

**Validado con medición real (75/75 sin desbordamiento de página, sin objetivos pequeños):** las 15 rutas a los 5 anchos. En la última pasada `/tmp/lemon_measure_final.txt`: `overflowX` verdadero en 0 de 75 mediciones, `smallCount` = 0 en todas, y el único `overCount` distinto de cero es `/comparison` (7 elementos en los 5 anchos), que corresponde al `ScrollView horizontal` del selector de alimentos: es scroll interno esperado y no produce scroll de página (`scrollW == vw`).

**Validado con interacción real:** modal de Perfil («¿Borrar los datos de esta app?») a 390 px: tarjeta 342×286 centrada, fondo `rgba(22, 26, 35, 0.84)` con `backdrop-filter: blur(22px) saturate(1.5)`, botón cerrar 48 px y botones Cancelar / Borrar datos de 48 px; se cierra con el botón cerrar y desaparece del DOM.

**No validado con revisión visual humana ni por el modelo de visión:** la inspección pixel a pixel de las capturas. El modelo de visión disponible devolvió descripciones erróneas de las imágenes (describió una pantalla ajena), por lo que no se usa como evidencia. La revisión visual cualitativa (jerarquía, legibilidad, estética) queda **pendiente** de revisión humana sobre las capturas adjuntas.

## 5. Problemas visuales encontrados

| Problema | Dónde | Estado |
| --- | --- | --- |
| Scroll horizontal de página causado por el halo decorativo de `Page` | Inicio y resto de pantallas con halo | **Corregido** (`overflow: "hidden"` en `safeArea`) y re-medido. |
| Modal de borrado con estilos propios duplicados y botón de cierre < 48 px | `profile.tsx` | **Corregido** con `GlassModal`. |
| Estado de carga con `ActivityIndicator` + `Notice` distinto al resto | `scanner.tsx`, `assistant.tsx` | **Corregido** con `StateMessage`. |
| Estado vacío del Diario sin mensaje | `diary.tsx` | **Corregido** con `StateMessage`. |
| Objetivos táctiles de 43 px (botones `Ver ficha`, `Comparar`, `Dónde comprar`) | `foods.tsx`, más 8 pantallas con 43 px | **Corregido** a 48 px y re-medido. |
| Inputs de Peso y Estatura desbordados a 360 px (`[244,444]`, `[451,651]`) | `profile.tsx`, fila de perfil nutricional | **Corregido**: fila con `flexWrap`, inputs con `flexBasis: 140` y `minWidth: 0`; re-medido sin desbordes. |
| Botón desbordado a 360 px en la fila de acciones del Escáner | `scanner.tsx` | **Corregido** con `flexWrap` en `inlineRow`; re-medido. |
| Fila de escala de energía sin salto de línea | `checkin.tsx` | **Corregido** con `flexWrap`. |
| Elementos «Reload» de 74×31 en pantallas caídas | Servidor estático de pruebas | **Corregido** en la herramienta de medición (servidor estable con fallback `.html`); no es un defecto de la app. |

No se detectaron desbordamientos ni objetivos pequeños tras las correcciones en ninguna de las 75 mediciones.

## 6. Correcciones realizadas

- `components/salud/ui.tsx`: `styles.safeArea` recorta el halo decorativo con `overflow: "hidden"`; `GlassModal` añade backdrop pulsable accesible y `aria-modal`.
- Perfil: migración completa a `GlassModal` conservando los textos y acciones originales (Cancelar / Borrar datos → `resetLocalData`); eliminación de `modalBackdrop`, `modalCard`, `modalTitle`, `modalActions` duplicados; icono de modal 44×44 centrado; `allergyInput` flexible y filas con salto de línea.
- Nueve pantallas con altura mínima táctil de 48 px usando los tokens `Touch.min` / `Touch.action` (sin valores mágicos).
- `scanner.tsx`: carga con `StateMessage`, fila de acciones con `flexWrap`, eliminado el estilo huérfano `loadingRow`.
- `assistant.tsx`: chips de tema con `Pressable` y estado accesible; carga con `StateMessage`.
- `diary.tsx`: mensaje de estado vacío con `StateMessage` bilingüe (es/en).

## 7. Componentes perfeccionados

En `components/salud/ui.tsx` (304 líneas), sin cambiar props públicas:

- **Page**: recorte del halo decorativo (`overflow: "hidden"`) para eliminar scroll horizontal.
- **GlassModal**: cierre por backdrop y por botón (ambos 48 px), etiqueta accesible «Cerrar»/«Close», `aria-modal` y `accessibilityViewIsModal`, tarjeta con cristal (`CrystalShadow.raised`, borde especular) y `maxWidth: 440`.
- **StateMessage**: usado como estado de carga en Escáner y Asistente y como estado vacío en Diario.
- **Touch tokens**: `Touch.min` y `Touch.action` aplicados en las pantallas revisadas.
- Se conservaron sin cambios de interfaz: `BrandHeader`, `Eyebrow`, `PageTitle`, `SectionTitle`, `Card`, `Button`, `Chip`, `IconTile`, `Notice`, `ProgressBar`, `StatusPill`. Su comportamiento de estados (pressed/disabled/loading/selected) ya provenía de la Fase 21.1.

## 8. Resultados de accesibilidad

- **Contraste WCAG AA (Validado por cálculo):** texto `#FFFFFF` sobre `#050608`/`#11141B`/`#171B24` = 20.27 / 18.43 / 17.23; texto secundario `#D5DCE8` = 14.70 / 13.36 / 12.50; verde lima `#CCFF00` sobre fondos = 17.25 / 15.68 / 14.66; `#B6FF00` sobre `#050608` = 16.69; texto `#050608` sobre botón `#CCFF00` = 17.25; color atenuado `#A3ADBF` = 8.96 / 8.15 / 7.62. Todos superan 4.5:1 (y 7:1 en la mayoría).
- **Objetivos táctiles:** 0 elementos interactivos menores de 44 px en las 75 mediciones finales.
- **Etiquetas y estados:** `GlassModal` tiene etiqueta de cierre y semántica modal; los chips de tema del Asistente declaran rol y estado `disabled`; `Button` mantiene `accessibilityRole` y `accessibilityState`.
- **Pendiente / No verificable:** lectura con lector de pantalla real (NVDA/VoiceOver/TalkBack), navegación completa por teclado en web más allá del orden de foco del DOM, y `useReducedMotion` en dispositivo (solo comprobado estáticamente).

## 9. Resultados de pruebas técnicas

Ejecutadas tras los últimos cambios:

| Comando | Resultado |
| --- | --- |
| `npx tsc --noEmit` | exit 0, sin errores. |
| `npx vitest run` | exit 0: 20 archivos pasados, 1 omitido; 170 pruebas pasadas, 1 omitida. |
| `npx expo lint` | exit 0 (solo avisos de entorno: `MODULE_TYPELESS_PACKAGE_JSON`, `node-linker`). |
| `npm run build` | exit 0, `dist/index.js 70.4kb` en 6 ms. |
| `npx expo export --platform web --output-dir /tmp/lemon_web` | exit 0, «Exported: /tmp/lemon_web». |

No se modificó ninguna prueba. Los cinco comandos se ejecutaron después del último cambio de código (eliminación del estilo huérfano `loadingRow` en `scanner.tsx`).

## 10. Capturas reales disponibles

- 15 capturas a 390 px (una por pantalla) y 1 captura del modal de Perfil en `docs/FASE21-2-capturas/`:
  `final390_home.png`, `final390_foods.png`, `final390_food-detail.png`, `final390_comparison.png`, `final390_menus.png`, `final390_shopping.png`, `final390_pantry.png`, `final390_locator.png`, `final390_scanner.png`, `final390_diary.png`, `final390_checkin.png`, `final390_history.png`, `final390_profile.png`, `final390_assistant.png`, `final390_admin.png`, `modal_profile_390.png`.
- 75 capturas (15 rutas × 5 anchos) en `/tmp/lemon_shots/final{360,390,430,768,1280}_*.png` (fuera del repositorio, temporales).
- Todas son capturas reales tomadas del export web ejecutado; no hay maquetas.

## 11. Limitaciones del entorno

- No hay emulador iOS/Android ni dispositivo físico: la validación es web (react-native-web). El comportamiento nativo de `Modal`, `blur` y sombras no se pudo observar.
- `inspect_image_with_vision` devolvió descripciones incorrectas; no se usó como evidencia. La revisión estética de las capturas requiere ojo humano.
- Chromium headless sin GPU: `backdrop-filter` se comprobó en su valor CSS calculado, pero el render del desenfoque real no se evaluó visualmente.
- Sin lector de pantalla ni pruebas de teclado completas.
- El servidor de pruebas estático es una herramienta temporal en `/tmp`, no forma parte del proyecto.
- No se verificó el modo oscuro/claro por separado (comparten paleta obsidian).

## 12. Dependencias que podrían incorporarse posteriormente

No se instaló ninguna dependencia. Evaluación:

- **`expo-blur`**: permitiría blur nativo en iOS/Android. La identidad ya tiene fallback translúcido y blur web; su valor es la paridad nativa. Propuesta: evaluar en Fase 21.3 con autorización expresa; coste bajo en tamaño, requiere re-test en dispositivo.
- **`expo-linear-gradient`**: los reflejos superiores ya se consiguen con bordes especulares (`borderTopColor: C.specular`) y `boxShadow`. Valor marginal; no recomendado salvo que se busque un gradiente real en nativo.
- Se recomienda **no instalar ninguna** en 21.2. Queda a la espera de autorización del usuario.

## 13. Pendientes para Fase 21.3

- Revisión humana de las capturas de `docs/FASE21-2-capturas/` e iteración estética si procede.
- Pruebas en emulador/dispositivo real (iOS y Android): modal nativo, blur, orientación y safe areas.
- Sustituir los `TouchableOpacity` heredados restantes en `components/ui/collapsible.tsx` (3 usos) y `app/dev/theme-lab.tsx` (11 usos) — fuera de las pantallas de producto.
- Auditar con lector de pantalla y recorrido completo por teclado en web.
- Decidir sobre `expo-blur` / `expo-linear-gradient` (ver apartado 12).
- Commit de Fase 21.1 + 21.2 pendiente de autorización expresa y de la decisión sobre el trailer `Co-authored-by: Lemon Code <hello@lemoncode.ai>`.
- Claves reales y publicación: pospuestas por el usuario.

---

## Resumen técnico

- **Validado:** 15 pantallas × 5 anchos sin desbordamiento horizontal ni objetivos táctiles pequeños; modal de Perfil funcional con `GlassModal`; contraste de paleta ≥ 7.6:1; `tsc`, `vitest`, `expo lint`, `npm run build` y export web sin errores.
- **Corregido:** scroll horizontal por halo, modal duplicado del Perfil, estados de carga/vacío inconsistentes, 10+ objetivos táctiles de 43 px, desbordes de inputs en Perfil a 360 px, botón desbordado en Escáner a 360 px.
- **Pendiente:** revisión visual humana de capturas, pruebas en dispositivo/emulador, lector de pantalla, `TouchableOpacity` heredados fuera de producto, decisión sobre dependencias y autorización de commit.
- **No verificable aquí:** render nativo (iOS/Android), blur nativo, lectores de pantalla y dispositivo físico.
