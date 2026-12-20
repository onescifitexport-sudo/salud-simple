# SALUD SIMPLE — FASE 21.3 (ORQUESTACIÓN MAESTRA)
## INTELIGENCIA NUTRICIONAL CIENTÍFICA INTEGRAL

Fecha de trabajo: 2026-12-11 (fecha local informada). Entrega **sin commit, sin push, sin despliegue y sin tocar `main`**.

---

## 1. Estado inicial de Git

| Dato | Valor |
|---|---|
| Rama de trabajo | `feature/obsidian-glass-ui` |
| HEAD de trabajo | `637acd9de0443f9fd7dcc30f10cf757da931e5ec` ("feat(ui): obsidian glass phase 21.1-21.2 visual system and mobile validation") |
| `main` | `1b7ae0d60b77b636081464c92516838478c15c99` (intacta) |
| Remoto | `https://github.com/onescifitexport-sudo/salud-simple.git` |
| Estado | 18 archivos modificados sin commit (trabajo 21.3.1/21.3.2) + archivos nuevos sin seguimiento (módulos, pruebas, informes, capturas) |
| Autor configurado | `onescifitexport-sudo <229622066+onescifitexport-sudo@users.noreply.github.com>` |

No se ejecutó `git reset`, `git clean`, `git add`, commit, push, merge ni rebase. Todos los cambios previos de 21.3.1 y 21.3.2 se conservaron íntegros.

## 2. Arquitectura encontrada

- **Contrato nutricional**: `lib/salud/data.ts` (`NutrientProfile`, `FOOD_NUTRITION` con 42 fichas y 40 con perfil, `FOODS` con 42 alimentos) y `lib/salud/nutrition.ts` (`NUTRIENT_FIELDS`, `evidenceForField`, 11 campos).
- **Evidencia individual**: `lib/salud/sources.ts` (`NutrientEvidenceMethod`, `NutrientEvidence`, `NUTRIENT_FIELD_KEYS`, `FOOD_SOURCES`). La evidencia es aditiva sobre el perfil; no hay tabla nueva.
- **Motor puro de proteínas** (21.3.1–21.3.2): `lib/salud/protein-profile.ts` (calcula, no inventa; `null` = N/D).
- **Datos de aminoácidos** (21.3.2): `lib/salud/amino-acid-data.ts` (27 alimentos, 17 aminoácidos por alimento, fuente USDA SR Legacy 2018-04).
- **UI**: `components/salud/protein-profile.tsx` (secciones «PERFIL DE AMINOÁCIDOS», «METABOLISMO DEL NITRÓGENO», «CALIDAD PROTEICA» dentro de la ficha).
- **Resto**: diario (`diary-utils.ts`), menús (`menu-plan-utils.ts`), escáner (`scanner-utils.ts`), USDA (`usda.ts`, `server/_core/usda.ts`), persistencia (`model.ts`, `STORAGE_KEY = "salud-simple-local-v1"`).

## 3. Cambios realizados en esta fase maestra

### 3.1 `lib/salud/protein-profile.ts`
- `ReferencePattern` ampliado con `sourceId`, `sourceUrl`, `methionineCysteineMgPerGramProtein` y `phenylalanineTyrosineMgPerGramProtein` (los patrones FAO/OMS puntúan Met+Cys y Phe+Tyr como pares).
- `REFERENCE_PATTERNS` se deja **vacío a propósito**: el informe FAO 2013 no pudo descargarse en este entorno y nunca se incrustan valores numéricos de memoria. `referencePatternById(sourceId)` busca por `sourceId`.
- `limitingAminoAcid` reescrito: puntúa los 9 esenciales; agrupa Met+Cys y Phe+Tyr cuando el patrón trae el valor combinado; si no lo trae, puntúa solo los miembros que el patrón lista individualmente (compatibilidad con pruebas y patrones previos). Devuelve `null` si falta cualquier unidad, proteína o patrón.
- Nuevo modelo de nitrógeno medido: `MeasuredNitrogen`, `NitrogenMeasurements` (`totalMeasuredMg`, `nonProteinMg`, `faecalMg`, `urinaryMg`, `otherLossesMg`), campo opcional `nitrogenMeasurements` en `AminoAcidProfile`. `type: "measured"` solo si lo reporta la fuente; proteína/factor siempre `"estimated"`.
- Nueva función `nitrogenRowsForProfile(profile, { portionGrams })` → 8 filas: `estimated-from-protein`, `ingested-portion`, `total-measured`, `non-protein`, `faecal`, `urinary`, `other-losses`, `balance`.
  - `estimated-from-protein` = proteína del perfil / factor del alimento (6,25 general o factor USDA documentado).
  - `ingested-portion` = N/D si no se pasa porción en gramos.
  - `balance` = N/D salvo que existan nitrógeno ingerido, fecal, urinario y otras pérdidas; el eliminado es urinario + fecal + otras pérdidas. Nota fija «Balance conceptual, no clínico».

### 3.2 `components/salud/protein-profile.tsx`
- Reparada la sección «METABOLISMO DEL NITRÓGENO» (quedó inconsistente a mitad de edición): ahora usa `nitrogenRowsForProfile(aa)` y pinta las 8 filas con valor en mg, tipo (medido / estimado, no medido / no disponible), fuente, método, nota y fecha de consulta.
- Se añaden notas explícitas: proteína/factor es estimación y no medición; nitrógeno ingerido ≠ producido por el organismo; porción N/D sin gramos definidos.
- En «CALIDAD PROTEICA» se añade la fila «Digestibilidad ileal por aminoácido: N/D» con el recuento de patrones verificados cargados (0).
- Se eliminó el import y uso de `GENERAL_NITROGEN_FACTOR` en el componente (ya no se calcula allí).

### 3.3 `tests/salud.master.test.ts` (nuevo, 19 pruebas)
Cubre: contrato y compatibilidad histórica; conversión de unidades y porciones; desconocidos; aminoácido limitante individual y por pares; nitrógeno estimado, por porción, medido y balance; DIAAS/PDCAAS/VB con datos ausentes y completos.

## 4. Fuentes científicas

| Fuente | Estado | Cobertura | Limitaciones |
|---|---|---|---|
| USDA FoodData Central — SR Legacy (2018-04) | Descargada en `/tmp/lemon_fdc/sr/` y usada para los 27 perfiles | Proteína, factor de conversión y 17 aminoácidos por alimento | No informa asparagina (1231), glutamina (1233) ni cisteína (1232); su 1216 es cistina y no se reasigna a cisteína; no trae nitrógeno total (1002) |
| USDA FoodData Central — Foundation Foods (2025-04-24) | Descargada e inspeccionada en `/tmp/lemon_fdc/found/` | `nutrient.csv` contiene 1002 N total, 1003 proteína y 1210–1227 aminoácidos; 433 alimentos distintos con lisina | No se importó a la app en esta fase; queda como línea de trabajo |
| FAO/INFOODS (patrones de referencia) | **No descargable**: 401/403/404 en `fao.org`, `openknowledge.fao.org` y `who.int`; sin `pdftotext`/`pypdf` | — | Por eso `REFERENCE_PATTERNS` está vacío; no se inventan patrones |
| Open Food Facts | Ya integrado en el escáner (fase previa) | Etiqueta comercial | Sin cambios en esta fase |

No se activaron conexiones externas ni se introdujeron claves.

## 5. Nutrientes integrados (Bloque B)

Los 11 nutrientes del contrato siguen intactos: energía (kcal), proteína (g), carbohidratos (g), azúcares (g), grasa total (g), grasa saturada (g), fibra (g), sodio (mg), potasio (mg), magnesio (mg), calcio (mg). Cada valor no nulo tiene evidencia individual (`evidenceForField`) con fuente, `recordId`, fecha de consulta, método y estado; **verificado por prueba** sobre las 42 fichas. Ausente = `null` → «N/D», nunca 0.

## 6. Aminoácidos disponibles (Bloque C)

- 20 aminoácidos declarados (9 esenciales, 11 no esenciales/condicionalmente esenciales).
- 27 alimentos del catálogo con perfil verificado procedente de USDA SR Legacy 2018-04 (`sourceId = "usda-fdc-sr-legacy-2018-04"`, `accessedAt = "2026-12-17"`).
- 17 aminoácidos con valor por alimento; asparagina, cisteína y glutamina quedan en `null` (N/D) en todos porque la fuente no los informa.
- Cada aminoácido lleva: mg, base (`100g`), id y nombre de fuente, `recordId` (fdc_id), fecha de consulta, método, estado de verificación, preparación y evidencia individual. No se mezclan crudos, cocidos y procesados: cada perfil tiene una sola `preparation`.

## 7. Cálculos y fórmulas (Bloque D)

- Ingreso según gramos consumidos: base 100 g → `mg × g / 100`; base porción → `mg × g / servingSizeGrams`; base 100 ml → `null` (falta densidad). Negativos o no finitos → `null`.
- mg/g de proteína: `amountMg / proteinG` (redondeo 1 decimal) solo si ambos son válidos y `proteinG > 0`.
- Esenciales totales: suma de los 9 esenciales solo si todos están disponibles y comparten base; si no, `null`.
- Aminoácido limitante: menor cociente `mg/g proteína ÷ referencia mg/g proteína` entre los 9 esenciales (pares Met+Cys y Phe+Tyr según el patrón). Sin patrón, sin proteína o con cualquier esencial ausente → `null`.

## 8. Nitrógeno y balance (Bloque F)

- `nitrogenG = proteinG / factor`; factor general 6,25 o el factor USDA documentado por alimento (p. ej. 5,95 para arroz blanco). **Siempre estimación**, nunca medición.
- Filas diferenciadas: nitrógeno estimado desde proteína (por 100 g), nitrógeno ingerido en porción (solo con gramos de porción), nitrógeno total medido, nitrógeno no proteico, fecal, urinario, otras pérdidas y balance.
- Mediciones solo si la fuente las aporta (`type: "measured"`); cualquier ausencia es N/D, nunca cero.
- Balance conceptual = ingerido − (urinario + fecal + otras pérdidas); N/D si falta cualquiera de las fracciones. Ingerido ≠ producido, absorbido o retenido.
- VB: solo con nitrógeno ingerido, fecal y urinario medidos; `absorbido = ingerido − fecal`, `retenido = absorbido − urinario`, `VB = retenido / absorbido × 100`.

## 9. Calidad proteica (Bloque E)

- `evaluateProteinQuality` devuelve perfil de indispensables en mg/g, limitante, PDCAAS, DIAAS, VB y lista `missing`.
- **DIAAS** solo se calcula con patrón de referencia y digestibilidad ileal por aminoácido completos; nunca modifica la proteína declarada.
- **PDCAAS** queda en `null` (falta digestibilidad fecal con fuente).
- Con el estado actual (sin patrones ni digestibilidad) la UI muestra N/D en limitante, VB, digestibilidad, PDCAAS y DIAAS.

## 10. Integración de pantallas (Bloque H)

- **Ficha nutricional** (`/food-detail`): verificada en navegador con la exportación web (`/food-detail?id=lentils`). Muestra 20 aminoácidos (17 con valor, 3 N/D), esenciales totales 3 302 mg, las 8 filas de nitrógeno (estimado 1 443,2 mg; resto N/D), y calidad proteica todo en N/D con sus notas. Consistente con los datos.
- **Catálogo, comparador, escáner, diario, menús, despensa y lista de compras**: no se modificaron en esta fase; los cambios son aditivos (campos opcionales, módulos nuevos) y las 219 pruebas existentes + nuevas pasan, incluidas las de catálogo, diario, menús, escáner y compatibilidad visual. La tarjeta de comparación usa `compareProteinProfiles` del mismo módulo puro.
- **Deuda visual detectada (no introducida aquí)**: la ficha de lentejas muestra «Proteína N/D» arriba (ficha histórica sin valores en `FOOD_NUTRITION`) mientras el perfil de aminoácidos declara 9,02 g de proteína de la fuente USDA. Es la contradicción heredada de 21.3.2 y queda listada en pendientes.

## 11. Pruebas ejecutadas (Bloque I)

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| `npx vitest run` | 24 archivos pasan, 1 omitido; **219 pruebas pasan, 1 omitida** (incluye 19 nuevas en `tests/salud.master.test.ts`) |
| `npx expo lint` | 0 errores, 0 avisos |
| `npm run build` | OK — `dist/index.js 72.2kb` |
| `npx expo export --platform web --output-dir /tmp/lemon_audit_web_213m` | OK |

Cobertura de las pruebas nuevas: conversión de unidades (100 g, 100 ml, porción), escalado por porciones, valores desconocidos/negativos/no finitos, trazabilidad individual de los 11 nutrientes y de cada aminoácido, aminoácidos (20/9, N/D de SR Legacy), limitante individual y por pares Met+Cys / Phe+Tyr, nitrógeno estimado/porción/medido/balance, calidad proteica (DIAAS solo completo, PDCAAS nulo, VB con tres nitrógenos), perfiles históricos y compatibilidad de `STORAGE_KEY` y del catálogo.

## 12. Validación visual

- Exportación web servida en local y abierta en el navegador: `/food-detail?id=lentils`.
- Captura disponible en la observación de la sesión; el contenido textual se revisó completo.
- La ficha conserva la estructura Obsidian Glass / Apple Crystal / Lime Neon existente (no se añadieron estilos nuevos ni tokens): las filas nuevas reutilizan los estilos `row`, `rowTop`, `label`, `value`, `valueMissing`, `meta`, `note` ya usados por las secciones de aminoácidos.
- No se hizo validación física en iOS/Android, lector de pantalla ni revisión humana de capturas.

## 13. Riesgos y limitaciones

1. `REFERENCE_PATTERNS` vacío: el aminoácido limitante y el DIAAS siempre dan N/D hasta cargar un patrón con fuente descargada.
2. Sin digestibilidad fecal ni ileal por alimento: PDCAAS y DIAAS no pueden calcularse; VB solo procede de entradas medidas que hoy no existen en el catálogo.
3. La fuente SR Legacy no informa asparagina, cisteína ni glutamina; no se reasignó cistina a cisteína (decisión documentada).
4. 7 perfiles tienen método `unknown` (la fuente no documenta el método analítico); se muestran como tales.
5. `arepa` usa factor general 6,25 (sin factor propio documentado).
6. Fecha de consulta de los datos nutricionales `2026-12-17` frente a fecha local informada `2026-12-11`: se conserva la fecha registrada en los datos; conviene unificarla con la fuente.
7. Contradicción de UI: proteína N/D en la ficha histórica frente a proteína 9,02 g del perfil de aminoácidos.
8. La estimación de nitrógeno por porción redondea a mg entero (639 → 679 mg en 150 g de arroz cocido), coherente con `estimateNitrogenFromProtein`.

## 14. Elementos pendientes

- Descargar el informe FAO/OMS de patrones (2013) y añadir `REFERENCE_PATTERNS` con su `sourceUrl` y valores verificados; entonces limitante y DIAAS cobrarán vida.
- Incorporar digestibilidad ileal por aminoácido y digestibilidad fecal con fuente para DIAAS/PDCAAS.
- Importar USDA Foundation Foods (ya inspeccionada: 433 alimentos con lisina, nitrógeno total 1002) para ampliar cobertura de aminoácidos y nitrógeno medido.
- Resolver la contradicción «Proteína N/D» vs perfil de aminoácidos y el desajuste preparación tarjeta–registro USDA.
- Revisar los 7 perfiles con método `unknown`, el factor de `arepa`, el factor 0 de `olive-oil` y las fechas de consulta.
- Profundizar en Branded Foods y FAO/INFOODS; persistencia del VB por alimento.
- Validación física iOS/Android, lector de pantalla y revisión humana de capturas.
- Decisión sobre `expo-blur`/`expo-linear-gradient` y `TouchableOpacity` heredados.

## 15. Estado final de Git

- Rama `feature/obsidian-glass-ui`, HEAD `637acd9de0443f9fd7dcc30f10cf757da931e5ec` (sin commits nuevos), `main` en `1b7ae0d60b77b636081464c92516838478c15c99`.
- Modificados sin commit (18, +309/−65 en total): `app/scanner.tsx`, `components/salud/nutrition-profile.tsx`, `components/salud/remote-nutrition.tsx`, `lib/salud/data.ts`, `lib/salud/diary-utils.ts`, `lib/salud/menu-plan-utils.ts`, `lib/salud/nutrition.ts`, `lib/salud/scanner-utils.ts`, `lib/salud/sources.ts`, `lib/salud/usda.ts`, `tests/salud.catalog.test.ts`, `tests/salud.diary.test.ts`, `tests/salud.fase20.test.ts`, `tests/salud.menu-plan.test.ts`, `tests/salud.nutrition.test.ts`, `tests/salud.usda.test.ts`, `tests/salud.visual.test.ts`, `tests/salud.week-substitutions.test.ts`.
- Nuevos sin seguimiento: `components/salud/protein-profile.tsx`, `lib/salud/protein-profile.ts` (675 líneas), `lib/salud/amino-acid-data.ts` (387 líneas), `tests/salud.master.test.ts` (297 líneas), `tests/salud.amino-acids.test.ts`, `tests/salud.minerals.test.ts`, `tests/salud.protein.test.ts`, `vitest.config.ts`, `docs/FASE21-3-AUDIT-REPORT.md`, `docs/FASE21-3-1-REPORT.md`, `docs/FASE21-3-2-REPORT.md`, `docs/FASE21-3-MASTER-REPORT.md`, `docs/FASE21-2-capturas/`, `.agents/`.
- Sin staging, sin commit, sin push, sin merge/rebase, sin despliegue.

## 16. Recomendaciones para Fase 21.4

1. Fuente de patrones de referencia con descarga verificable (FAO 2013) y prueba que compare un alimento real contra el patrón.
2. Digestibilidad por aminoácido y fecal desde fuente primaria; activar DIAAS/PDCAAS solo cuando existan.
3. Integrar Foundation Foods para cobertura y nitrógeno total medido (1002), con su propio `sourceId` y fecha.
4. Unificar la ficha histórica con los perfiles científicos para eliminar el «Proteína N/D» contradictorio.
5. Revisión de UI en dispositivo físico y lector de pantalla, manteniendo Obsidian Glass / Apple Crystal / Lime Neon y objetivos táctiles ≥ 48 px.
6. Antes de publicar: decisión sobre claves reales de servidor y despliegue, hoy pospuestos.
