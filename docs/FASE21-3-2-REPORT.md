# FASE 21.3.2 — BASE NUTRICIONAL CIENTÍFICA Y PERFIL REAL DE AMINOÁCIDOS

Estado: implementado en la rama `feature/obsidian-glass-ui`, **sin commit ni push**, sin migraciones, sin dependencias nuevas y sin tocar `main`, `STORAGE_KEY`, los 11 nutrientes existentes, alergias ni claves.

Clasificación usada en todo el informe: **CONFIRMADO** (comprobado en código/datos), **VERIFICADO** (comprobado contra la fuente con consulta reproducible), **ESTIMADO** (calculado a partir de otro dato, declarado como tal), **NO DISPONIBLE** (la fuente no lo trae), **PENDIENTE** (requiere trabajo o autorización posterior).

---

## 1. Fuentes identificadas

| Fuente | Perfil de aminoácidos | Estado |
| --- | --- | --- |
| USDA FoodData Central · SR Legacy (CSV 2018-04) | Sí: nutrientes 1210–1227 en g/100 g (17 aminoácidos). 4 737 de 7 793 alimentos con los 18 códigos | **VERIFICADO** — usada para el catálogo de esta fase |
| USDA FoodData Central · Foundation Foods (CSV 2025-04-24) | Parcial: ~433 alimentos con aminoácidos; cisteína 241; sin asparagina ni glutamina | **VERIFICADO** (conteo); no usada todavía |
| USDA FoodData Central · Branded Foods | Etiquetas; no incluye aminoácidos en general | **PENDIENTE** de análisis |
| API FoodData Central | Existe, requiere clave de servidor (`USDA_FDC_API_KEY`); no activada | **NO DISPONIBLE** en esta fase (sin claves) |
| FAO/INFOODS | Directorio de tablas con aminoácidos por región; el portal responde | **PENDIENTE**: no hay API ni descarga directa verificada; no se descargó ningún dato |
| Open Food Facts (API v2) | Solo nutrientes generales (`nutriments`): energía, macros, minerales declarados; **no** aminoácidos | **VERIFICADO** (sondeo); descartada para aminoácidos |

Nota USDA SR Legacy: los nutrientes 1231 (asparagina), 1232 (cisteína) y 1233 (glutamina) existen pero valen **0** en todos los registros → se tratan como **NO DISPONIBLE**. El nutriente 1216 es **cistina** (forma oxidada), no cisteína, y no se reasigna.

---

## 2. Alimentos con perfiles completos (27 de 42 del catálogo)

Archivo nuevo `lib/salud/amino-acid-data.ts` (generado sin retoques desde `food.csv` / `food_nutrient.csv` / `food_protein_conversion_factor.csv` de SR Legacy). Cada valor lleva `foodId`, preparación, `aminoAcidId`, `amountMg` (mg/100 g), `basis: "100g"`, `sourceId`, `recordId` (fdc_id), `sourceName`, `sourceUrl`, `accessedAt`, `method`, `verification` y `evidence`; el perfil añade `proteinG`, `preparation` y `proteinConversionFactor`.

| foodId | fdc_id | Preparación | Proteína g/100 g | Factor N | Método |
| --- | --- | --- | --- | --- | --- |
| lentils | 172421 | cooked | 9.02 | 6.25 | unknown (derivación vacía) |
| white-rice | 169757 | cooked | 2.69 | 5.95 | unknown |
| black-beans | 173735 | cooked | 8.86 | 6.25 | unknown |
| chickpeas | 173757 | cooked | 8.86 | 6.25 | unknown |
| corn-tortilla | 173241 | cooked | 5.70 | 6.2 | unknown |
| arepa | 168070 | cooked | 5.48 | null → 6.25 | analytical |
| ripe-plantain | 169131 | cooked | 1.52 | 6.25 | analytical |
| tuna-canned | 171986 | canned | 25.51 | 6.25 | analytical |
| avocado | 171705 | raw | 2.00 | 6.25 | calculated (deriv. 14) |
| banana | 173944 | raw | 1.09 | 6.25 | analytical |
| apple | 171688 | raw | 0.26 | 6.25 | analytical |
| spinach | 168462 | raw | 2.86 | 6.25 | unknown |
| broccoli | 170379 | raw | 2.82 | 6.25 | analytical |
| tomato | 170457 | raw | 0.88 | 6.25 | analytical (agregado, deriv. 42) |
| potato | 170026 | raw | 2.05 | 6.25 | analytical |
| sweet-potato | 168482 | raw | 1.57 | 6.25 | analytical |
| cranberries | 171722 | raw | 0.46 | 6.25 | analytical |
| almonds | 170567 | raw | 21.15 | 5.18 | analytical |
| walnuts | 170187 | raw | 15.23 | 5.3 | analytical |
| pecans | 170182 | raw | 9.17 | 5.3 | analytical |
| oats | 173904 | dry | 13.15 | 5.83 | analytical |
| peanut-butter | 174294 | processed | 21.93 | 5.46 | analytical |
| tofu | 172476 | raw | 8.08 | 6.25 | calculated (deriv. 51) |
| miso | 172442 | fermented | 12.79 | 6.25 | analytical |
| edamame | 168411 | cooked | 11.91 | 6.25 | analytical |
| whole-milk | 171265 | fluid | 3.15 | 6.38 | analytical |
| olive-oil | 171413 | processed | 0.00 | null | unknown |

`method`: `analytical` = derivación USDA 1/42; `calculated` = derivación 14/51; `unknown` = derivación vacía en el CSV. `verification: "verified"` significa **fuente y registro verificados**, no que el laboratorio haya medido cada aminoácido (ver columna Método).

Sin perfil (**NO DISPONIBLE**, la UI muestra «Sin perfil de aminoácidos con fuente» y N/D): `greek-yogurt`, `chicken-breast`, `ground-beef`, `salmon`, `eggs`, `fresh-cheese`, `campesino-cheese`, `dulce-de-leche`, `feijao-carioca`, `acai`, `cassava-flour`, `iberico-ham`, `hake`, `jasmine-rice`, `nori`.

---

## 3. Aminoácidos disponibles y faltantes

- **Disponibles (17)**: los 9 esenciales (histidina, isoleucina, leucina, lisina, metionina, fenilalanina, treonina, triptófano, valina) y 8 no esenciales (alanina, arginina, ácido aspártico, ácido glutámico, glicina, prolina, serina, tirosina). **CONFIRMADO** en catálogo y pruebas.
- **Faltantes (3)**: asparagina, cisteína, glutamina → `null` en los 27 perfiles, nunca 0. **NO DISPONIBLE** en SR Legacy.
- Ningún valor se estima multiplicando la proteína por porcentajes genéricos.

---

## 4. Cálculos verificados (Bloque 3)

- mg/100 g: transcripción directa ×1000 (CSV en gramos). **VERIFICADO** con prueba de lisina de lentejas = 630 mg.
- mg/g de proteína: `aminoAcidPerGramProtein` (redondeo 1 decimal). Lentejas: 630 / 9.02 = **69.8 mg/g**. **VERIFICADO**.
- Total de aminoácidos esenciales: `totalEssentialAminoAcids` exige los 9 con la misma base. Lentejas: **3 302 mg/100 g**. **VERIFICADO**.
- Aminoácido limitante: **N/D** — no hay patrón de referencia cargado con fuente en esta fase (no se descargó la ingesta de referencia FAO 2013). No se inventa puntaje. **PENDIENTE**.
- DIAAS: **N/D** — no hay digestibilidad ileal por aminoácido con fuente. **NO DISPONIBLE**.
- PDCAAS: **N/D** — no hay digestibilidad fecal con fuente. **NO DISPONIBLE**.
- Factor de conversión de nitrógeno: por alimento si USDA lo documenta (arroz 5.95, leche 6.38, almendras 5.18, nueces/pecanas 5.3, avena 5.83, mantequilla de maní 5.46, tortilla de maíz 6.2); si no, referencia general 6.25. `arepa` no tiene factor propio en la tabla → 6.25. `olive-oil` USDA 0 → `null` → 6.25 con proteína 0 g (nitrógeno 0 explícito, no N/D).

---

## 5. Nitrógeno (Bloque 4)

**CONFIRMADO** que siguen separados: nitrógeno estimado desde proteína (`kind: "estimated-from-protein"`, `type: "estimated"`, nunca presentado como medido), nitrógeno total medido (`N/D`), nitrógeno no proteico (`N/D`), nitrógeno ingerido por porción (derivado del estimado) y balance nitrogenado (`N/D` sin excreciones). El texto de la UI dice «Nitrógeno ingerido (estimado)», «Tipo: estimado, no medido» y aclara que el nitrógeno ingerido no es producido por el organismo.

---

## 6. Minerales y nutrientes (Bloque 5)

**CONFIRMADO**: los 11 nutrientes (`NUTRIENT_FIELDS`), sus tres minerales obligatorios `number | null`, `nutrientEvidence` y `evidenceForField` no se modificaron; las pruebas existentes (`salud.minerals`, `salud.nutrition`, `salud.diary`, `salud.usda`, `salud.fase20`, etc.) pasan sin cambios.

---

## 7. Integración visual (Bloque 6)

- `NutrientProfileView` (ficha de alimento, escáner con coincidencia local y nutrición remota) sigue montando `ProteinProfileSections` con `foodId`; el perfil se resuelve por `FOOD_AMINO_ACID_PROFILES[foodId]`.
- Cambios de esta fase en `components/salud/protein-profile.tsx`: línea de fuente con preparación y factor de nitrógeno del alimento; cada fila muestra preparación junto a base/método; no se tocaron tokens, colores, tipografía ni Obsidian Glass / Apple Crystal / Lime Neon.
- Diario, menús y comparador no se modificaron. La fila «Valor biológico (VB)» sigue en N/D.
- Comprobación en navegador (export web, `/food-detail?id=lentils`): se ven los 17 aminoácidos con mg, «N/D» en asparagina/cisteína/glutamina, esenciales totales 3 302 mg y nitrógeno estimado 1 443.2 mg con `nitrogenG = proteinG / 6.25`. **CONFIRMADO**.

---

## 8. Errores y hallazgos detectados

1. **Ficha y perfil de aminoácidos con proteína distinta (contradicción visible)**: la ficha de lentejas (y casi todas) sigue mostrando «Proteína N/D» porque `FOOD_NUTRITION` no se tocó; la sección de aminoácidos muestra proteína 9.02 g de SR Legacy. Es coherente con la regla de no modificar los valores del catálogo en esta fase, pero conviene resolverlo en la siguiente (importar el perfil nutricional completo del mismo registro). **PENDIENTE**.
2. **Preparación de la carta frente al registro USDA**: la tarjeta «Avena» es genérica y el registro elegido es avena **seca**; «Tortilla de maíz» usa un registro USDA de tortilla lista para hornear/freír; «Tofu» es crudo con cuajo de sulfato de calcio; «Plátano» maduro es horneado. No se mezclan crudos/cocidos dentro de un perfil, pero la etiqueta de preparación de la ficha debe revisarse o mostrarse con claridad. **PENDIENTE**.
3. `derivation_id` vacío en SR Legacy para 7 perfiles (método «unknown»: lentils, white-rice, black-beans, chickpeas, corn-tortilla, spinach, olive-oil) y `data_points 0` en la mayoría: el número de determinaciones analíticas no está en el CSV de nutrición. Se declaró como evidencia, no se ocultó. **VERIFICADO**.
4. `arepa` (168070) no tiene fila en `food_nutrient_conversion_factor.csv` y `olive-oil` tiene factor 0: ambos caen a 6.25; para aceite el nitrógeno da 0 porque la proteína es 0. **CONFIRMADO**.
5. Fecha de consulta `accessedAt = 2026-12-17` tomada de las cabeceras HTTP del entorno de descarga, que no coincide con la fecha local informada por el sistema (2026-12-11). Revisar antes de publicar. **PENDIENTE**.
6. Branded Foods y FAO/INFOODS no se analizaron en profundidad (ver sección 1). **PENDIENTE**.
7. Sin persistencia del VB por alimento (limitación heredada). **PENDIENTE**.

---

## 9. Pruebas ejecutadas (Bloque 7)

| Comando | Resultado |
| --- | --- |
| `npx tsc --noEmit` | exit 0, 0 errores |
| `npx vitest run` | 23 archivos pasados + 1 omitido; **200 pruebas pasadas**, 1 omitida |
| `npx expo lint` | exit 0 (solo aviso de Node sobre `MODULE_TYPELESS_PACKAGE_JSON`) |
| `npm run build` | exit 0, `dist/index.js 72.2kb` |
| `npx expo export --platform web --output-dir /tmp/lemon_audit_web_2132` | exit 0, exportado; el bundle contiene el catálogo y la ficha de lentejas lo renderiza |

Pruebas nuevas (`tests/salud.amino-acids.test.ts`, 6): 27 perfiles y pertenencia al catálogo; 20 aminoácidos con 3 en `null`; fuente/registro/URL/fecha/método/verificación/preparación en cada valor; no mezcla crudo/cocido frente a la descripción USDA; mg/g de proteína y esenciales totales de lentejas; factores de nitrógeno; N/D en aceite y ausencia de perfiles inventados. En `tests/salud.protein.test.ts` se sustituyó la aserción del catálogo vacío por la de un `foodId` inexistente. **CONFIRMADO**.

Compatibilidad histórica: `NutrientProfile`, diario, menús y perfiles previos no cambian de forma (campos nuevos opcionales); todas las pruebas previas pasan.

---

## 10. Riesgos

- Los valores marcados `analytical`/`calculated`/`unknown` proceden de SR Legacy 2018: datos estáticos, no récord de laboratorio reciente; el campo `verification` no debe leerse como «medido».
- Elección de registro USDA por tarjeta: puede no coincidir con la preparación real del plato del usuario (ver hallazgo 2). La UI muestra preparación y `fdc_id` para que sea rastreable.
- La contradicción proteína N/D en la ficha frente a proteína del perfil de aminoácidos puede confundir; se atenúa mostrando la fuente y preparación, no se oculta.
- Factores de conversión específicos no disponibles para todos los alimentos (arepa) → 6.25 general, declarado como estimado.
- Sin digestibilidad ni patrón de referencia no hay puntuación de calidad (limitante, PDCAAS, DIAAS permanecen N/D), por diseño.

---

## 11. Plan de la siguiente fase (propuesta, pendiente de autorización)

1. Importar el patrón de referencia de aminoácidos (ingesta de referencia FAO 2013) con fuente verificable y calcular aminoácido limitante y cociente de esenciales; mantener DIAAS/PDCAAS en N/D.
2. Reconciliar `FOOD_NUTRITION` con los mismos registros USDA usados para aminoácidos (proteína y 11 nutrientes con evidencia individual), corrigiendo la contradicción del hallazgo 1.
3. Revisar la preparación/variedad de cada tarjeta (hallazgo 2) y añadir los perfiles faltantes usando Foundation Foods y, si se autoriza, Branded Foods o FAO/INFOODS.
4. Persistir el nitrógeno total medido y el VB por alimento cuando exista estudio con fuente.
5. Confirmar la fecha real de consulta antes de publicar.
