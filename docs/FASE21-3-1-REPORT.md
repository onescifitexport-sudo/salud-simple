# FASE 21.3.1 — SALUD SIMPLE / AMPLIACIÓN DE FASE 21.3 — PERFIL DE AMINOÁCIDOS Y METABOLISMO DEL NITRÓGENO

Rama: `feature/obsidian-glass-ui` · Base: `637acd9` · Cambios **sin commit, sin push** (pendiente de tu revisión).
Sin cambios en `main`, `STORAGE_KEY`, `drizzle/schema.ts`, `package.json`, alergias ni claves. Sin dependencias nuevas.

---

## BLOQUE 1 — AMPLIACIÓN OBLIGATORIA: TRES MINERALES (11 nutrientes)

### Contrato de datos
| Pieza | Archivo | Detalle |
|---|---|---|
| `NutrientProfile` | `lib/salud/data.ts` | Añadidos `potassiumMg`, `magnesiumMg`, `calciumMg` como `number \| null` (obligatorios, ausencia = `null`, nunca 0). `nutrientEvidence?: Partial<Record<NutrientField, NutrientEvidence>>` opcional para no romper perfiles históricos. Los 42 registros de `FOOD_NUTRITION` añaden los tres como `null`: no se inventa ningún valor. |
| Evidencia individual | `lib/salud/sources.ts` | `NutrientEvidenceMethod` (`measured`, `derived`, `converted`, `transcribed`, `estimated`, `user-entered`), `NutrientEvidenceStatus`, `NutrientEvidence { sourceId, recordId?, nutrientCode?, sourceName?, origin, method, accessedAt?, sourceUpdatedAt?, status, note? }`. `NUTRIENT_FIELD_KEYS` con 11 claves. |
| Lista de nutrientes | `lib/salud/nutrition.ts` | `NutrientField` y `NUTRIENT_FIELDS` con 11 entradas en mg; `NUTRIENT_FIELD_NAMES`; `evidenceForField(profile, field)`: usa `nutrientEvidence[field]` si existe; si no, hereda fuente/fecha del perfil e infiere método (`commercial-label`→`transcribed`, `user-entered`, `basis:"serving"`→`derived`, `estimated-conversion`→`converted`, resto `measured`). `classifyNutrientOrigin` sin cambios de semántica. |
| Normalización del diario | `lib/salud/diary-utils.ts` | `PROFILE_FIELDS` con 11 campos (tope 100 000 mg); `normalizeEvidence`/`normalizeEvidenceMap` validan origen, método y estado; los perfiles guardados sin los tres minerales se normalizan a `null`. `entryNutrients` y `dailyTotals` (devuelve `{ totals, complete }`) recorren los 11. `goalProgress` sin cambios. |
| Adaptador USDA | `lib/salud/usda.ts` | 11 nutrientes: potasio 1092, magnesio 1090, calcio 1087 (números USDA); `nutrientEvidence` por campo para el perfil 100 g (`measured`) y para el derivado por porción (`derived`). Ausente = `null`. |
| Adaptador Open Food Facts | `lib/salud/scanner-utils.ts` | `mineralMg` solo lee `nutriments.potassium_100g`, `magnesium_100g`, `calcium_100g` (g/100 g → mg, 1 decimal). Si el campo no existe queda `null`. No estima desde proteína/cenizas; descartado `mineral_100g`. |
| Planificación de menús | `lib/salud/menu-plan-utils.ts` | `NUTRIENT_FIELDS` con 11; un nutriente desconocido en un ingrediente deja el total de ese nutriente en `null`. |
| UI ficha nutricional | `components/salud/nutrition-profile.tsx` | `FIELD_LABELS` con 11; cada fila muestra valor + evidencia individual (fuente, registro, fecha, método, estado). `METHOD_LABELS`. |
| Comparador | `app/comparison.tsx` → `remote-nutrition.tsx` | El comparador usa la misma ficha (`NutrientProfileView`) y `foodId={food.id}`; no tenía listas fijas de nutrientes. |
| Diario | `app/diary.tsx` | Sin listas fijas: usa `entryNutrients`/`dailyTotals` ya actualizados; aviso de total parcial existente. |
| Pruebas | `tests/salud.minerals.test.ts` (nuevo, 10 pruebas) + 8 fixtures actualizados | Cubren: 11 campos, `null` en los 42 registros, `evidenceForField` (explícita, heredada, métodos inferidos), normalización de perfiles históricos de 8 nutrientes, `entryNutrients` por 100 g y por porción, `dailyTotals` completo/parcial, `offProductToScanned` (g→mg, ausente `null`, `mineral_100g` ignorado), `usdaFoodToProfiles` (11 nutrientes, perfil 100 g y derivado por porción). |

### Verificación de cálculos
- Escalado 100 g → porción en el diario: `valor * gramos / 100` (y `valor * gramos / servingSizeGrams` si la base es porción); nutriente ausente en cualquier ingrediente ⇒ total de ese nutriente `null` y `complete[field] = false`.
- OFF: `g/100 g × 1000 → mg`, redondeo a 1 decimal (`Math.round(v * 1000 * 10) / 10`), no se confunde `sodium_100g` (mg nativo) con los tres nuevos.
- USDA: valores por 100 g tal cual; por porción `valor * servingSizeGrams / 100` con redondeo a 1 decimal y evidencia `derived`.

---

## BLOQUE 2 — PERFIL DE AMINOÁCIDOS Y METABOLISMO DEL NITRÓGENO

Módulo puro `lib/salud/protein-profile.ts` (401 líneas) + UI `components/salud/protein-profile.tsx` (198 líneas), montada dentro de `NutrientProfileView` (`components/salud/nutrition-profile.tsx:182`) después de las notas. `foodId` se propaga desde `remote-nutrition.tsx` (`food.id`) y `app/scanner.tsx` (`localMatch.id`).

### A. Perfil de aminoácidos
- `AMINO_ACIDS`: los 20 con id estable, nombre es/en y `essential`. 9 esenciales: Histidina, Isoleucina, Leucina, Lisina, Metionina, Fenilalanina, Treonina, Triptófano, Valina. 11 no esenciales/condicionalmente esenciales: Alanina, Arginina, Asparagina, Ácido aspártico, Cisteína, Glutamina, Ácido glutámico, Glicina, Prolina, Serina, Tirosina.
- `AminoAcidAmount`: `amountMg: number | null`, `basis` (`100g` | `100ml` | `serving`), `servingSizeGrams?`, `sourceId`, `sourceName`, `recordId?`, `accessedAt`, `method` (`analytical` | `calculated` | `bibliographic` | `label` | `unknown`), `verification`, `evidence?`. Ausencia = `null`, nunca 0.
- `FOOD_AMINO_ACID_PROFILES = {}`: vacío por defecto; no hay composición inventada. La UI muestra las tres secciones con `N/D` cuando no hay perfil con fuente.

### B. Conexión con la proteína
- `aminoAcidForGrams(entry, grams)`: 100 g → `mg × g / 100`; porción → `mg × g / servingSizeGrams` (si falta el tamaño de porción ⇒ `null`); `100ml` ⇒ `null` (falta densidad).
- `aminoAcidPerGramProtein(mg, proteinG)` y `profilePerGramProtein`: mg/g solo si ambos válidos y `proteinG > 0`.
- `totalEssentialAminoAcids`: suma de los 9 esenciales solo si los 9 están presentes y en la misma base.
- `limitingAminoAcid(profile, pattern)`: ratio mínimo `mg/g ÷ patrón` únicamente si los 9 esenciales, la proteína y el patrón (con fuente) están completos; si no, `null`.
- `compareProteinProfiles(a, b)`: filas con mg/g de ambos y diferencia; desconocido `null`.
- Nunca se multiplica la proteína total por porcentajes genéricos.

### C. Nitrógeno
- `GENERAL_NITROGEN_FACTOR = 6.25` (factor general de referencia); factores específicos solo por parámetro con fuente.
- `estimateNitrogenFromProtein(proteinG, { conversionFactor?, sourceName?, accessedAt? })`: `nitrogenG = proteinG / factor`, `nitrogenMg` con 1 decimal, `type: "estimated"`, `method`, `conversionFactor`, `verification: "estimated"`.
- `ingestedNitrogenForPortion`: mismo cálculo con `kind: "ingested-portion"` — es nitrógeno **ingerido**, no producido por el organismo.
- `NitrogenValue.kind`: `total-measured` | `estimated-from-protein` | `non-protein` | `ingested-portion`. La UI declara «Nitrógeno total medido: N/D» y «Nitrógeno no proteico: N/D» mientras no exista medición.

### D. Balance nitrogenado
- `nitrogenBalance({ ingestedMg, excretedMg, urinaryLossMg, otherLossesMg })`: estructura conceptual; `clinicallyValid: false` siempre; sin ingesta o sin excreción (directa o urinaria + otras) ⇒ `balanceMg: null`, `status: "N/D"`; `missingFields` lista lo que falta. La UI lo muestra como N/D con la explicación.

### E. Calidad proteica
- `evaluateProteinQuality({ profile, pattern, ilealDigestibility?, biologicalValueInput? })` devuelve `indispensableProfile`, `limiting`, `pdcaas` (siempre `null` hoy: no hay digestibilidad fecal con fuente), `diaas` (solo si hay patrón con fuente **y** digestibilidad ileal por aminoácido), `biologicalValue`, `missing`, `declaredProteinG` (informativo, nunca se modifica por DIAAS).
- **Valor biológico (VB):** `biologicalValue({ ingestedNitrogenMg, faecalNitrogenMg, urinaryNitrogenMg, sourceName?, sourceId? })` calcula `VB = (N retenido / N absorbido) × 100`, con absorbido = ingerido − fecal y retenido = absorbido − urinario. Exige los tres valores de nitrógeno medidos, no negativos, y absorbido > 0; si falta cualquiera o el absorbido es ≤ 0, `valuePercent: null` (N/D) y `missingFields` indica qué falta. Nunca se estima desde la proteína ni desde el DIAAS. `type: "measured"` solo con datos completos. Entra en `evaluateProteinQuality` mediante `biologicalValueInput`; si queda N/D, `missing` incluye `"biologicalValue"`.
- UI con cuatro filas: Aminoácido limitante, Valor biológico (VB), PDCAAS, DIAAS, cada una con N/D y motivo; con VB medido muestra el porcentaje, la fuente y la fórmula.

### F. Fuentes
- La evaluación de USDA FoodData Central y FAO/INFOODS está en `docs/FASE21-3-AUDIT-REPORT.md` (sección de fuentes). El modelo distingue `method`: `analytical` (analítico), `calculated` (calculado), `bibliographic` (bibliográfico), `label` (etiqueta), `unknown`; conserva `sourceId`, `recordId`, `accessedAt`, `evidence` por aminoácido.

### G. Interfaz
- `ProteinProfileSections` muestra «PERFIL DE AMINOÁCIDOS» (20 filas con esencial/no esencial, mg, base, método, verificación, fuente, fecha, evidencia; total de esenciales), «METABOLISMO DEL NITRÓGENO» (ingerido estimado con método y fecha; balance conceptual) y «CALIDAD PROTEICA». Usa tokens de `lib/salud/theme.ts` (`C`, `Radius`, `ToneTokens`); sin cambios a la identidad Obsidian Glass + Apple Crystal + Lime Neon.

### H. Compatibilidad
- Perfiles históricos de 8 nutrientes: se normalizan añadiendo `null`; `nutrientEvidence` es opcional. No se tocan registros del diario ni `STORAGE_KEY`. Los 11 nutrientes siguen en diario, totales, menús, comparador, ficha y adaptadores. Sin valores inventados.

---

## Pruebas y validaciones (ejecutadas tras el último cambio de código, incluido el valor biológico)
| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | exit 0, sin errores |
| `npx vitest run` | 23 archivos: 22 passed, 1 skipped; 194 pruebas: 193 passed, 1 skipped |
| `npx expo lint` | exit 0 |
| `npm run build` | OK, `dist/index.js` 72.2 kb |
| `npx expo export --platform web` | OK, exportado a `/tmp/lemon_audit_web_2131` |

Pruebas nuevas: `tests/salud.protein.test.ts` (20 aminoácidos, esenciales, escala por gramos, mg/g proteína, esenciales totales solo completos, limitante con/sin patrón, comparación, nitrógeno estimado y por porción, balance N/D, calidad proteica sin DIAAS/PDCAAS, DIAAS solo con digestibilidad ileal) y `tests/salud.minerals.test.ts` (descrito arriba).

`vitest.config.ts` (nuevo, en la raíz): añade el alias `@` que ya tenía `tsconfig.json` y sustituye en tiempo de prueba los `require()` de imágenes de `lib/salud/data.ts` por `null` (vitest no resuelve assets y ninguna prueba los lee). No afecta al build de la app.

### Cobertura de revisión de esta fase
- Revisados: `lib/salud/protein-profile.ts` (completo), `components/salud/protein-profile.tsx` (completo), `lib/salud/menu-plan-utils.ts` (totales), `app/diary.tsx` (totales), `app/comparison.tsx` (usa la ficha), `lib/salud/usda.ts`, `scanner-utils.ts`, `nutrition.ts`, `sources.ts`, `diary-utils.ts`, fixtures de pruebas.
- Otros archivos tocados en 21.3.1 son los listados en «Contrato de datos».

## Limitaciones y pendientes (no verificable aquí)
- `FOOD_AMINO_ACID_PROFILES` está vacío: no hay todavía perfiles de aminoácidos con fuente para ningún alimento; hasta entonces la UI muestra N/D. Igual para nitrógeno total medido y no proteico (no existe campo en `NutrientProfile` para ellos; el modelo `NitrogenValue` está preparado).
- No hay patrón de referencia, digestibilidad ileal ni datos de nitrógeno (ingerido/fecal/urinario) con fuente cargados: limitante, valor biológico, PDCAAS y DIAAS quedan N/D por diseño. No existe aún un campo por alimento para el VB con fuente; el modelo `BiologicalValueInput`/`BiologicalValueResult` está preparado.
- No verificado en dispositivo nativo/simulador, lector de pantalla ni revisión humana de capturas; sin claves reales ni servicios externos.
- Sin commit ni push: a la espera de tu revisión.
