# FASE 21.3 — AUDITORÍA DEL SISTEMA DE INTELIGENCIA NUTRICIONAL

> Salud Simple · repositorio `onescifitexport-sudo/salud-simple`
> Alcance: auditoría y planificación exclusivamente. No se modificó código, catálogo, esquema, dependencias ni configuración. No se ejecutaron migraciones, servicios externos ni pruebas contra APIs reales.

Convención de este informe:

- **[CONFIRMADO]** — hecho observado directamente en el código indicado (ruta y línea).
- **[RECOMENDACIÓN]** — propuesta de diseño o plan, aún no implementada.
- **[RIESGO]** — consecuencia posible de un cambio futuro, derivada de lo observado.

---

## 1. Estado inicial de Git

| Comprobación | Resultado |
|---|---|
| Rama actual | `feature/obsidian-glass-ui` [CONFIRMADO] |
| HEAD | `637acd9` (`feat(ui): obsidian glass phase 21.1-21.2 visual system and mobile validation`) [CONFIRMADO] |
| Rama principal | `main` en `1b7ae0d`, intacta; no se tocó [CONFIRMADO] |
| Archivos modificados | Ninguno en staging ni en worktree [CONFIRMADO] |
| Archivos no rastreados | `?? .agents/` y `?? docs/FASE21-2-capturas/` (se conservan intactos, no se incluyen en ningún commit de esta fase) [CONFIRMADO] |
| Validaciones de la fase | No se ejecutaron pruebas ni linters (la fase es solo lectura de archivos; no hubo cambio de código que validar) |

Reglas respetadas: sin `git reset`, `git clean`, `git add -A`, push, merge, rebase, deploy, commits ni instalación de dependencias. Sin claves reales ni llamadas a servicios externos.

---

## 2. Arquitectura nutricional encontrada

El sistema nutricional actual es **local, estático y puro en el cliente**, con un único puente opcional al servidor (USDA). Sus piezas son:

```
lib/salud/data.ts            Catálogo FOODS (42 fichas) + FOOD_NUTRITION (42 registros) + tipos FoodCard / NutrientProfile
lib/salud/nutrition.ts       Campos NUTRIENT_FIELDS, mergeRemoteProfiles, selectDisplayProfile, formato N/D
lib/salud/sources.ts         Registro FOOD_SOURCES (4 fuentes) + NutrientOrigin + classifyNutrientOrigin + catalogSourceStats
lib/salud/catalog-utils.ts   Códigos de país, búsqueda de nombres, regionalNameFor, profileProvenance, catalogSummary
lib/salud/usda.ts            Mapper puro USDA → NutrientProfile (sin red)
lib/salud/scanner-utils.ts   Open Food Facts → ScannedProduct + NutrientProfile (status "estimated") + evaluateProductSafety
lib/salud/allergy-utils.ts   Coincidencia por nombre de alimento / alérgeno declarado (sin ingredientes ocultos)
lib/salud/compatibility.ts   Motor central: compatible / conflict / not-verifiable
lib/salud/diary-utils.ts     Normaliza y escala perfiles; totales diarios con null = N/D
lib/salud/menu-plan-utils.ts Planes de menú filtrados por país
server/_core/usda.ts         Proxy server-side USDA con clave en servidor, caché en memoria 5 min
server/routers.ts            Endpoint tRPC `nutrition.searchUsda` (público, rate-limited)
components/salud/nutrition-profile.tsx   Ficha por nutriente con origen, fuente y fecha
components/salud/remote-nutrition.tsx    Combina perfil local + resultado USDA
drizzle/schema.ts            Solo users, userSyncStates, auditLogs (NO existe tabla de alimentos ni de nutrientes)
```

### Hechos estructurales clave [CONFIRMADO]

1. **El catálogo es código fuente, no base de datos.** `FOODS` y `FOOD_NUTRITION` viven en `lib/salud/data.ts` (líneas 235 y 658). No hay tablas Drizzle para alimentos, nutrientes, fuentes ni nombres regionales; `drizzle/schema.ts` solo declara `users`, `userSyncStates` y `auditLogs`.
2. **Ningún alimento tiene valores nutricionales cargados.** `lib/salud/data.ts` contiene 42 registros en `FOOD_NUTRITION` y los 42 tienen un perfil `status: "unavailable"` con los ocho campos numéricos en `null`. `sourceName`, `sourceId`, `sourceUrl`, `accessedAt` y `origin` son `null` o ausentes en todos (0 coincidencias de `sourceName: "` en el archivo).
3. **Los únicos números que existen son estimados de lista de compras**, no nutricionales: `SAMPLE_ESTIMATES` (`lib/salud/data.ts:703`) asigna importes por nombre de ingrediente de menú y se adjunta a ítems de compra como `sampleEstimate` (`app/menus.tsx:172,202`), con datos de demostración en `lib/salud/model.ts:275-281`. No se presentan como kcal ni como valores por 100 g.
4. **La procedencia hoy es por perfil completo, no por nutriente.** `NutrientProfile` (`lib/salud/data.ts:201`) tiene un único bloque `status` / `sourceName` / `sourceId` / `sourceUrl` / `accessedAt` compartido por los ocho nutrientes.
5. **La trazabilidad por nutriente se simula en la UI** (`components/salud/nutrition-profile.tsx`): cada fila muestra nombre, valor, unidad, base, un `NutrientOrigin` derivado del perfil completo y la misma fuente/fecha para todos los campos. Un nutriente `null` se pinta como "N/D" con origen `unavailable` aunque otros campos del mismo perfil sí tengan origen.
6. **USDA solo enriquece dos pantallas**: ficha de alimento (`app/food-detail.tsx:36`) y comparador (`app/comparison.tsx:102`), mediante `RemoteNutritionProfiles`. Sin clave, `searchUsdaProfiles` devuelve `available:false` y la UI conserva el estado local honesto.
7. **Open Food Facts se consulta directamente desde el cliente** en el escáner (`app/scanner.tsx`, `offApiUrl` en `lib/salud/scanner-utils.ts`), sin clave, y el resultado se etiqueta como `status: "estimated"` con origen `commercial-label`.
8. **Los perfiles se congelan en el diario como instantánea.** `MealLogEntry.profile` (`lib/salud/diary-utils.ts:5-13`) guarda una copia del perfil al registrar; `normalizeProfile` (líneas 42-66) admite `origin` y los campos de fuente. Los totales usan `null` como "desconocido" (`entryNutrients` en línea 115, `dailyTotals` en líneas 132-148).
9. **La persistencia local usa `STORAGE_KEY = "salud-simple-local-v1"`** (`lib/salud/model.ts:239`), un único documento de estado serializado. Ampliar perfiles con campos opcionales no requiere cambiar esta clave.

---

## 3. Inventario de modelos, tablas y campos

### 3.1 `FoodCard` — `lib/salud/data.ts:174-197` [CONFIRMADO]

| Campo | Tipo | Uso real en los 42 alimentos |
|---|---|---|
| `id` | string | Todos |
| `title`, `titleEn` | string | Todos |
| `category`, `categoryEn` | string | Todos |
| `note`, `noteEn` | string | Todos (texto de estado/aviso) |
| `status` | `"reference" \| "estimated" \| "unavailable"` | 1 `reference` (greek-yogurt), 1 `estimated` (lentils), 40 `unavailable` |
| `emoji` | string | Todos |
| `countries` | `string[]?` | 20 alimentos lo definen con códigos ISO2 |
| `aliases` | `string[]?` | 4 alimentos (black-beans, corn-tortilla, arepa, ripe-plantain) |
| `regionalNames` | `Record<país, string>?` | **0 alimentos lo usan** (solo probado en tests) |
| `state` | `"raw" \| "cooked" \| "processed" \| "other"?` | 4 alimentos |
| `externalIds` | `{source, id}[]?` | **0 alimentos** |

### 3.2 `NutrientProfile` — `lib/salud/data.ts:201-223` [CONFIRMADO]

| Campo | Tipo | Notas |
|---|---|---|
| `basis` | `"100g" \| "100ml" \| "serving"` | 42 perfiles, todos `100g` |
| `servingSizeGrams` | number \| null | Todos null |
| `energyKcal`, `proteinG`, `carbohydratesG`, `sugarsG`, `fatG`, `saturatedFatG`, `fiberG`, `sodiumMg` | number \| null | Ocho nutrientes; todos null en el catálogo local |
| `status` | `"verified" \| "estimated" \| "unavailable"` | Todos `unavailable` |
| `sourceName`, `sourceId`, `sourceUrl`, `accessedAt` | string \| null | Todos null |
| `preparation` | string \| null | Usado en 2 fichas (lentils, oats) |
| `notes` | string | Explicación legible del estado |
| `origin` | `NutrientOrigin?` | Ausente en el catálogo; se deriva con `classifyNutrientOrigin` |

Unidades: definidas en `NUTRIENT_FIELDS` (`lib/salud/nutrition.ts:18-27`): kcal, g, g, g, g, g, g, mg.

### 3.3 `NutrientOrigin` — `lib/salud/sources.ts:92-100` [CONFIRMADO]

`"official-source" | "commercial-label" | "user-entered" | "estimated-conversion" | "unavailable"`. Se deriva en `classifyNutrientOrigin` (líneas 113-122) a partir de `profile.origin` o, si falta, de `sourceName` + `status` (regex sobre `usuario|user-entered|ingresado` y `open food facts|etiqueta|label`).

### 3.4 `FoodSource` — `lib/salud/sources.ts:15-30` [CONFIRMADO]

Campos: `id`, `name`, `coverage`, `organization`, `kind`, `infoType`, `referenceUrl`, `knownUpdatedAt`, `connection`, `qualityNote`, `termsNote`. Cuatro entradas en `FOOD_SOURCES`: `usda-fdc` (`requires-server-key`), `open-food-facts` (`active-no-key`), `google-places` (`requires-server-key`, solo establecimientos), `fao-infoods` (`directory-only`). `knownUpdatedAt` es `null` en las cuatro.

### 3.5 Fuente de cada número fuera del catálogo

- **USDA** (`lib/salud/usda.ts:109-156`): `status: "verified"`, `sourceName: "USDA FoodData Central"`, `sourceId: String(fdcId)`, `sourceUrl` y `accessedAt` (fecha del día de consulta). Genera perfil `100g` con los nutrientes hallados y, si existe porción con `gramWeight`, un perfil `serving` derivado aritméticamente y anotado como derivado en `notes`. Nutrientes ausentes quedan `null`. No genera `100ml`.
- **Open Food Facts** (`lib/salud/scanner-utils.ts:66-106`): `status: "estimated"`, `sourceId: barcode`, `sourceUrl` al producto, `accessedAt` de la consulta. Convierte `energy_100g` kJ a kcal si falta kcal; convierte `sodium_100g` (g) a mg.
- **Diario** (`lib/salud/diary-utils.ts:42-66`): conserva `origin` y metadatos si son válidos; acota valores numéricos a rangos máximos; descarta el perfil si `basis` no es válido.

### 3.6 Base de datos y API [CONFIRMADO]

- `drizzle/schema.ts`: `users`, `userSyncStates`, `auditLogs`. No hay tablas nutricionales.
- `server/routers.ts:96-105`: único endpoint nutricional `nutrition.searchUsda` (`publicProcedure`, entrada `query` de 1-100 caracteres, `enforceSearchLimit`). Devuelve `{ available, profiles, matchedDescription }`.
- El servidor no persiste resultados USDA (caché en memoria de 5 minutos y 100 entradas, `server/_core/usda.ts:30-50`).

---

## 4. Flujo actual de los datos nutricionales

### 4.1 Catálogo local [CONFIRMADO]

1. `FOODS` y `FOOD_NUTRITION` se importan directamente en pantallas y utilidades.
2. Buscador (`app/(tabs)/foods.tsx:21-28`): filtra por país con `filterFoodsByCountry`, indexa `searchNamesForFood` (título ES/EN + `aliases` + `regionalNames`).
3. Lista de alimentos: muestra estado de `FoodCard.status` con icono, y `profileProvenance(getPrimaryProfile(...))` para indicar fuente o "sin perfil verificado".
4. Ficha (`app/food-detail.tsx:36`) y comparador (`app/comparison.tsx:102`): `RemoteNutritionProfiles` consulta `nutrition.searchUsda` con el título del alimento en el idioma activo; `mergeRemoteProfiles` sustituye el perfil local de la misma `basis` solo si el remoto tiene `sourceName` + `sourceId` + `accessedAt` + algún valor; `selectDisplayProfile` prefiere el perfil usable.
5. `NutrientProfileView` renderiza uno o varios perfiles (100 g y porción) con origen calculado y fuente/fecha por fila.
6. La ficha también comprueba alergias por nombre (`findAllergyConflicts(food.title, ...)` y `food.titleEn`).

### 4.2 Escáner [CONFIRMADO]

1. `offApiUrl(barcode)` (cliente, sin clave) → `offProductToScanned` → `ScannedProduct` con perfil OFP.
2. `evaluateProductSafety` decide `blocked` / `unknown` / `compatible`: sin texto de ingredientes o sin `allergens_tags` declarados → `unknown`, nunca `compatible`.
3. Se muestran perfil OFP y, si existe, perfil local prioritario del catálogo coincidente.

### 4.3 Diario y menús [CONFIRMADO]

1. Al registrar comida se guarda una instantánea de `NutrientProfile` en la entrada.
2. `entryNutrients` escala por `100g`, `100ml` o `serving` (con `servingSizeGrams`); cualquier valor `null` o base no escalable da `null`.
3. `dailyTotals` suma solo valores conocidos y marca el total como `null` si no hay ninguno; no estima campos faltantes.
4. Los menús filtran alimentos por `state.profile.country` y adjuntan `sampleEstimate` a la lista de compra.

### 4.4 Puntos donde el flujo "pierde" trazabilidad [CONFIRMADO]

- El usuario no puede introducir datos nutricionales manualmente: no existe pantalla ni campo para crear un `NutrientProfile` con `origin: "user-entered"`; el origen existe en el tipo y en el clasificador, pero nada lo produce.
- La etiqueta comercial solo entra por Open Food Facts (escáner); no hay transcripción manual de etiqueta.
- El perfil remoto USDA **no se persiste** en el catálogo local: cada consulta depende de la red y de la clave; en el diario solo queda si el usuario registró la entrada mientras el perfil remoto estaba en pantalla.
- No hay registro de discrepancias entre fuentes: `mergeRemoteProfiles` simplemente reemplaza por `basis`.

---

## 5. Problemas de trazabilidad detectados

### 5.1 Confirmados en código

| # | Problema | Evidencia | Impacto |
|---|---|---|---|
| T1 | Procedencia a nivel de **perfil**, no de nutriente | `NutrientProfile` (`lib/salud/data.ts:201-223`) tiene un solo `sourceName/sourceId/accessedAt/status`; `NutrientProfileView` (`components/salud/nutrition-profile.tsx:83-84,122-146`) aplica el mismo origen a las ocho filas | No se puede importar un alimento de dos fuentes (p. ej. energía de USDA y sodio de etiqueta), ni marcar campos faltantes con una fuente distinta |
| T2 | Clasificación por heurística de texto | `classifyNutrientOrigin` (`lib/salud/sources.ts:113-122`) usa regex sobre `sourceName` | Un `sourceName` que no coincida con los patrones y sin `origin` explícito cae a `unavailable` aunque tenga valores; un `sourceName: "USDA"` sin valor numérico también da `unavailable` (cierto), pero un `status: "verified"` sin `sourceId` se muestra como "Fuente oficial" en la ficha |
| T3 | **Dos criterios distintos de "verificable"** | `profileProvenance` (`lib/salud/catalog-utils.ts:48-64`) exige `status` distinto de `unavailable`, `sourceName` y (`sourceId` **o** `sourceUrl`), pero no exige fecha; `profileHasVerifiableSource` (`lib/salud/nutrition.ts:54-57`) exige `sourceName` + `sourceId` + `accessedAt`, pero no mira `status`. La ficha muestra "Fuente oficial" cuando `classifyNutrientOrigin` (`lib/salud/sources.ts:113-122`) lo deriva de `status: "verified"` + `sourceName`, sin exigir `sourceId` | Un perfil con `sourceUrl` pero sin `sourceId` cuenta como verificable en el catálogo y como no usable en `mergeRemoteProfiles`; etiquetas contradictorias |
| T4 | `status: "verified"` equivale a "oficial" sin distinguir laboratorio/etiqueta | `lib/salud/usda.ts:122` marca todo USDA como `verified`, incluso `dataType: "Branded"` si es el único hit (`pickUsdaHit`, líneas 79-84) | Un producto de marca USDA aparece como "Fuente oficial" en lugar de etiqueta comercial |
| T5 | `serving` derivado se etiqueta igual que el dato medido | `lib/salud/usda.ts:138-152` calcula la porción multiplicando por `gramWeight/100`; `origin` sigue siendo `official-source` y el `status` `verified`; solo `notes` lo aclara | Origen "oficial" para un valor calculado; la UI no muestra `notes` en la meta de cada fila, solo al pie |
| T6 | La porción OFP no es por porción: es por 100 g | `lib/salud/scanner-utils.ts:75` (`basis: "100g"`) aunque la etiqueta declare por porción | No se puede registrar el valor tal como aparece en el envase (por 100 ml o por ración) sin conversión |
| T7 | kJ→kcal y sodio g→mg se calculan | `lib/salud/scanner-utils.ts:68-72,84` | Son conversiones unitarias legítimas, pero no se marca `estimated-conversion` en el campo afectado; todo el perfil OFP queda `status: "estimated"` / `commercial-label` |
| T8 | Sin dato de "por qué falta" | Todos los `null` se muestran "N/D" sin distinguir "no consultado", "fuente no reporta", "no aplica" | El usuario no puede saber si el nutriente existe en la fuente |
| T9 | No hay registro de discrepancias | `mergeRemoteProfiles` (`lib/salud/nutrition.ts:73-90`) sustituye el perfil local por el remoto de la misma `basis` sin conservar el anterior | Se pierde el valor local y no queda constancia de la diferencia |
| T10 | `FoodCard.status` y `NutrientProfile.status` describen cosas distintas con etiquetas solapadas | `reference` en la ficha de greek-yogurt (nota: "la composición varía según marca") frente a `unavailable` en todos los perfiles | En la lista, el icono de "reference" sugiere algo respaldado aunque el perfil no tenga valores |
| T11 | El botón "Nutrición prioritaria del catálogo" del escáner no filtra por perfil verificable | `app/scanner.tsx:219-223` muestra `localProfile` si `localMatch` existe; hoy siempre es `unavailable` con todo N/D | Funciona por accidente: si el catálogo llegara a tener valores, mostraría un perfil sin chequeo de base ni porción |
| T12 | `externalIds` y `regionalNames` existen pero no se usan en el catálogo | 0 alimentos con `externalIds`, 0 con `regionalNames` (`lib/salud/data.ts`) | Sin enlace estable al registro original (FDC ID, ID BEDCA) ni nombre regional cargado |
| T13 | `origin: "user-entered"` no tiene productor | Búsqueda en `app/`, `components/`, `lib/`, `server/`: solo aparece en tipos, parser del diario y tests | Un dato introducido por el usuario solo podría llegar editando el almacenamiento a mano |

### 5.2 Estructura conceptual objetivo vs. realidad actual

| Requisito de la fase | Existe | Dónde | Falta |
|---|---|---|---|
| Nutriente | Parcial | `NUTRIENT_FIELDS` (8 campos fijos) | Catálogo extensible de nutrientes (micros, ácidos grasos, etc.) |
| Valor | Sí (tipo) | `NutrientProfile` | Valores reales cargados |
| Unidad | Sí | `NUTRIENT_FIELDS.spec.unit` | Unidad por valor cuando la fuente use otra (µg, UI) |
| Fuente | Sí (perfil) | `sourceName`, `FoodSource` | Vínculo por nutriente a un `FoodSource.id` |
| Identificador del registro original | Sí (perfil) | `sourceId` | Por nutriente cuando la fuente use códigos distintos (p. ej. nutrient NBD id) |
| Tipo de fuente | Parcial | `NutrientOrigin` / `FoodSource.kind` | Un solo vocabulario oficial/etiqueta/estimado/usuario por valor |
| Fecha de consulta/actualización | Sí (perfil) | `accessedAt` | Fecha de actualización de la fuente vs. fecha de consulta |
| Estado de verificación | Parcial | `status` + `origin` | Estado por nutriente y evidencia exigida (revisar T3) |
| Método de obtención/cálculo | Parcial | `notes`, texto libre | Campo estructurado (`measured`, `derived`, `converted`, `transcribed`, `estimated`) |

---

## 6. Evaluación de las fuentes alimentarias

> No se conectó ningún servicio, no se descargaron datos y no se verificaron en línea licencias ni estructuras: lo que sigue distingue lo que el proyecto ya documenta (`FOOD_SOURCES`, `docs/FASE20-REPORT.md`) de conocimiento general que **debe confirmarse** antes de importar nada.

### 6.1 USDA FoodData Central [CONFIRMADO en código; estructura a confirmar al importar]

- **Ya integrada**: API v1 (`https://api.nal.usda.gov/fdc/v1/foods/search`, `server/_core/usda.ts:14`), clave `USDA_FDC_API_KEY` en servidor, 5 resultados por consulta, timeout 8 s.
- **Cobertura**: genéricos y de marca de EE. UU.; `pickUsdaHit` prioriza `Foundation` y `SR Legacy` sobre `Branded`.
- **Identificadores**: `fdcId` numérico; el mapper usa ids de nutriente (`1008`, `1003`, …) y números legacy (`208`, `203`, …) (`lib/salud/usda.ts:39-60`).
- **Estructura**: `foodNutrients[]` con `nutrientId`, `nutrientNumber`, `nutrientName`, `unitName`, `value`; `foodPortions[]` con `gramWeight`, `portionDescription`; `dataType`; `description`.
- **Unidades**: el mapper solo acepta energía en kcal (descarta kJ, línea 99); el resto se copia sin validar la unidad declarada.
- **Limitaciones del uso actual**: búsqueda por texto libre del título en español (p. ej. "Aguacate"), sin verificación de que el hit corresponda a la especie/preparación; no se compara `dataType` para decidir `verified` vs etiqueta (T4).
- **Licencia / uso**: datos públicos del gobierno de EE. UU.; la clave es gratuita pero personal. Condiciones exactas: confirmar en fdc.nal.usda.gov antes de redistribuir.
- **Estrategia [RECOMENDACIÓN]**: importación puntual y curada (no en tiempo de ejecución) de un subconjunto por `fdcId` explícito, guardando `fdcId`, `dataType`, fecha de consulta y versión de la tabla; el proxy en vivo se conserva como complemento de solo lectura, nunca como fuente de verdad del catálogo.

### 6.2 BEDCA (Base de Datos Española de Composición de Alimentos) — [RECOMENDACIÓN]

- **Estado**: no está en `FOOD_SOURCES`. Solo existe `usda-fdc`, `open-food-facts`, `google-places`, `fao-infoods`.
- **Observado en esta auditoría (solo lectura de la página pública, sin descargar datos)**: el portal `https://www.bedca.net/bdpub/index.php` está activo y muestra un pie de página con «Copyright © 2007 [Consorcio BEDCA y Agencia Española de Seguridad Alimentaria y Nutrición], todos los derechos reservados»; la navegación de consulta es dinámica (enlaces `javascript:void(0)`), no se ha verificado desde aquí un fichero CSV/XML descargable ni el texto exacto de la licencia.
- **Utilidad**: tabla oficial española, referencia natural para los alimentos con `countries: ["ES"]` del catálogo (`olive-oil`, `iberico-ham`, `hake`).
- **A confirmar antes de usar**: identificador de alimento y de nutriente, unidad y base (por 100 g), licencia y condiciones de reutilización, disponibilidad de descarga (CSV/hoja), versión/fecha de actualización.
- **Estrategia [RECOMENDACIÓN]**: añadirla primero como entrada `directory-only` en `FOOD_SOURCES`; cuando se autorice, importar un subconjunto curado con su identificador propio.

### 6.3 Otras bases pertinentes — [RECOMENDACIÓN]

| Fuente | Utilidad para Salud Simple | Cobertura esperada | Estado |
|---|---|---|---|
| FAO/INFOODS (`fao-infoods`) | Directorio de tablas nacionales; encaja con los alimentos de `MX`, `CO`, `VE`, `BR`, `AR` | Global por país | Ya en `FOOD_SOURCES` como `directory-only` |
| Tablas nacionales de América Latina (p. ej. la tabla de composición de alimentos del INCAP para Centroamérica, TBCA para Brasil) | Cobertura de alimentos regionales (`arepa`, `feijao-carioca`, `acai`, `dulce-de-leche`, `campesino-cheese`) | Por país | No registradas |
| Open Food Facts | Etiquetas comerciales por código de barras; ya en uso en el escáner | Global (productos de marca) | `active-no-key` |

Criterio [RECOMENDACIÓN]: añadir una fuente a `FOOD_SOURCES` no es "verificarla"; `connection: "directory-only"` + `knownUpdatedAt: null` debe seguir siendo el estado por defecto hasta que exista importación real con fecha y licencia comprobadas.

### 6.4 Fuentes de datos por origen y evidencia necesaria [RECOMENDACIÓN]

| `NutrientOrigin` actual | Nombre de cara al usuario | Evidencia mínima | Lo que NO significa |
|---|---|---|---|
| `official-source` | Oficial | `FoodSource` identificado + id del registro original + fecha de consulta + método distinto de "estimado" | No significa que otra entidad lo haya verificado de forma independiente |
| `commercial-label` | Etiqueta comercial | Fabricante o marca, envase/presentación, mercado, fecha de lectura, id (código de barras o transcripción) | No es una tabla oficial; la fórmula puede cambiar entre lotes |
| `estimated-conversion` | Estimado | Método documentado (cálculo, conversión de unidad, derivación de porción) | No debe mostrarse con la misma insignia que "oficial" |
| `user-entered` | Usuario | Quién lo introdujo y cuándo; queda claro que no está contrastado | No es verificable |
| `unavailable` | No disponible | — | No es "cero" ni "seguro" |

Estados de UI actuales (`components/salud/nutrition-profile.tsx:26-32`): ya existen chip con icono + etiqueta ("Fuente oficial", "Etiqueta comercial", "Dato del usuario", "Conversión estimada", "No disponible"). El vocabulario de la fase (Oficial / Etiqueta comercial / Estimado / Usuario) se corresponde uno a uno con `NutrientOrigin`; la brecha es que **se aplica al perfil entero**, no a cada nutriente.

---

## 7. Evaluación de nombres regionales

### 7.1 Lo que existe [CONFIRMADO]

- `FoodCard.title` / `titleEn`: nombre principal bilingüe (42/42).
- `FoodCard.aliases?: string[]`: 4 alimentos (`black-beans`, `corn-tortilla`, `arepa`, `ripe-plantain`); `searchNamesForFood` los indexa en el buscador (`lib/salud/catalog-utils.ts:22-24`).
- `FoodCard.regionalNames?: Record<string, string>`: tipo y renderizado en la lista (`app/(tabs)/foods.tsx:53`) y en `regionalNameFor` (`lib/salud/catalog-utils.ts:27-32`), pero **ningún alimento lo tiene cargado**.
- `FoodCard.countries?: string[]`: 20 alimentos; funciona como "alcance geográfico de la ficha" (`foodAppliesToCountry`), no como "región donde se usa este nombre".
- `FoodCard.state`: 4 alimentos (`cooked`); no hay distinción por nombre regional.
- Tests: `tests/salud.fase20.test.ts:64` usa `regionalNames` y `aliases` de ejemplo; `tests/salud.catalog.test.ts` cubre `filterFoodsByCountry`.

### 7.2 Brechas [CONFIRMADO → RECOMENDACIÓN]

| Necesidad de la fase | Cobertura actual | Recomendación |
|---|---|---|
| Nombre principal | `title` / `titleEn` | Conservar |
| Sinónimos | `aliases` (4 alimentos) | Mantener `aliases`; ampliar con evidencia |
| Variantes regionales con país | `regionalNames` por código ISO | Cargar `regionalNames` (p. ej. `black-beans`: `{ MX: "frijol", VE: "caraotas", CO: "fríjol", BR: "feijão preto" }`) solo con revisión; no inventar |
| Idioma de la variante | Implícito (español) | Añadir estructura opcional `regionalNames: Record<ISO, { name: string; lang: string }>` o un campo paralelo `regionalNameLanguages`; **sin romper** el tipo actual `Record<string, string>` |
| Identificador del alimento relacionado | `externalIds` (0 usados) | Poblar `externalIds` con FDC ID / BEDCA ID cuando exista importación |

### 7.3 Prevención de duplicados [RECOMENDACIÓN]

- El `id` estable (slug) es la única clave del alimento; nombres y alias nunca crean fichas nuevas (`id` único en `FOODS`).
- Regla de diseño: un alimento genérico distinto por especie, variedad, preparación o procesado **sí** es otra ficha (p. ej. arroz blanco cocido vs. arroz crudo); una diferencia solo de nombre, ortografía o país es un alias o un `regionalNames`.
- El buscador ya funciona por nombre normalizado sin diacríticos (`normalizeFoodName`, `lib/salud/model.ts:308-310`). El riesgo de duplicado está en la importación futura: exigir coincidencia de `externalIds` o revisión manual antes de crear un `id` nuevo.

---

## 8. Evaluación de alergias y restricciones

### 8.1 Lo que existe [CONFIRMADO]

| Pieza | Ubicación | Comportamiento |
|---|---|---|
| Alergias declaradas | `FamilyMember.allergies: string[]` (`lib/salud/model.ts`) | Texto libre por miembro |
| Coincidencia por nombre | `foodNameMatchesAllergy` (`lib/salud/allergy-utils.ts:33-40`; singularización en 22-31) | Normaliza, parte en tokens y singulariza plurales simples; **solo compara palabras del nombre** |
| Restricciones culturales/dietéticas | `FamilyMember.restrictions?: string[]` (`lib/salud/model.ts:27-29`) | Palabras libres ("halal", "kosher", "vegan", "sin cerdo") |
| Vegetariano | `isMeatName`, `memberIsVegetarian` (`lib/salud/family-utils.ts`) | Preferencia; nunca desactiva la protección de alergias |
| Motor central | `evaluateFoodCompatibility`, `evaluateProductCompatibility` (`lib/salud/compatibility.ts`) | Veredicto `compatible` / `conflict` / `not-verifiable` |
| Producto escaneado | `evaluateProductSafety` (`lib/salud/scanner-utils.ts:108-128`) | `blocked` si hay conflicto; `unknown` si falta `ingredientsText` o `allergens_tags` no declarado; `compatible` solo con ambos presentes y sin conflicto |
| Alérgenos y trazas OFP | `allergens_tags`, `traces_tags` → `allergens`, `traces` | Se limpian etiquetas (`en:milk` → `milk`) |
| Advertencias de UI | `app/food-detail.tsx:38`, `app/scanner.tsx:202-215` | Aviso de alergia declarada, aviso de no garantía de seguridad |

### 8.2 Brechas y riesgos [CONFIRMADO → RECOMENDACIÓN]

1. **No hay modelo de ingredientes ni de alérgenos por alimento del catálogo.** Las fichas solo tienen nombre y notas; una alergia se contrasta contra `title`/`titleEn`. Un alimento compuesto ("Tortilla de maíz") no tiene lista de ingredientes. [CONFIRMADO]
2. **"Sin coincidencia de nombre" no es "sin alérgeno".** La documentación del código lo reconoce (`lib/salud/allergy-utils.ts:17-21`); la UI lo advierte con `allergyWarning`, pero el veredicto `compatible` en el catálogo no distingue "ingredientes completos y sin alérgeno" de "no hay datos de ingredientes". Recomendación: añadir `ingredientsDeclared?: boolean` / `allergens?: string[]` por alimento; si no está, el motor debe devolver `not-verifiable` para miembros con alergias, igual que ya hace en el escáner.
3. **Los sinónimos de alérgenos no están cubiertos.** `foodNameMatchesAllergy("Leche entera", "lácteos")` no coincide por nombre. Recomendación: tabla estática de alias de alérgenos (leche ↔ lácteos ↔ lactosa; huevo ↔ huevos; cacahuete ↔ maní ↔ cacahuate; fruto seco ↔ nuez/almendra…) con prueba unitaria. No generar garantías.
4. **Contaminación cruzada**: el escáner usa `traces_tags` como texto de búsqueda, pero no se muestra de forma explícita "puede contener trazas de X". Recomendación: mostrar `product.traces` como aviso separado y conservar la regla de no garantía.
5. **Ausencia de información vs. ausencia confirmada**: hoy implementado solo para el producto OFP (`allergenInfoDeclared`). Para el catálogo, la ausencia de ingredientes debe mapearse a "no verificable" y mostrarse como tal, nunca como seguro.
6. **No hay campo de alérgenos por nutriente ni por ingrediente en `NutrientProfile`**, y no debe añadirse ahí: es una propiedad del alimento/producto, no del nutriente.

---

## 9. Riesgos técnicos y de compatibilidad

| # | Riesgo | Afecta | Mitigación [RECOMENDACIÓN] |
|---|---|---|---|
| R1 | Añadir campos obligatorios a `NutrientProfile` o `FoodCard` rompe datos persistidos en `salud-simple-local-v1` y las instantáneas del diario | Diario, perfiles, escáner | Todo campo nuevo **opcional**; los lectores (`normalizeProfile` en `lib/salud/diary-utils.ts:42-66`, `normalizeMealLogEntries`) deben ignorar campos desconocidos y conservar el comportamiento actual cuando falten |
| R2 | Cambiar `NutrientOrigin` o semántica de `status` cambia etiquetas visibles en ficha, lista y escáner | `nutrition-profile.tsx`, `foods.tsx`, `admin.tsx` | Mantener los 5 valores actuales; añadir vocabulario nuevo solo si es aditivo; no reescribir etiquetas sin prueba visual |
| R3 | Hacer obligatorio `externalIds` o `regionalNames` obligaría a revisar 42 fichas | Catálogo, tests | Opcionales y poblados solo con fuente comprobada |
| R4 | Importar datos reales cambia el estado "todo N/D" que hoy asumen tests y UI | `tests/salud.*`, `foods.tsx`, `food-detail.tsx`, `diary` | Los tests existentes comprueban que el catálogo actual no tiene valores; la importación debe hacerse en un módulo de datos separado con pruebas propias y la UI ya soporta ambos estados (valores y N/D) |
| R5 | Sustituir el proxy USDA en vivo por datos importados puede dejar sin dato a alimentos fuera del subconjunto | Ficha y comparador | Conservar `RemoteNutritionProfiles` y `mergeRemoteProfiles`; los datos importados pasan a ser el perfil local prioritario |
| R6 | La clave `USDA_FDC_API_KEY` y la caché en memoria no son persistencia | Servidor | No usar el endpoint como origen del catálogo; si se persiste, hacerlo en tabla/servidor con fecha y sin exponer la clave |
| R7 | Sin tabla de alimentos en Drizzle, cualquier propuesta de persistencia en servidor requiere migración nueva | `drizzle/schema.ts`, `server/db.ts` | No es necesaria para la primera etapa: el catálogo curado puede seguir en código versionado. La BD solo hace falta si el usuario/admin editará alimentos |
| R8 | El escáner consulta Open Food Facts desde el cliente sin límite de tasa propio | `app/scanner.tsx`, `scanner-utils.ts` | Fuera del alcance de 21.3; documentar que un proxy server-side sería el siguiente paso si se observa abuso |
| R9 | Al mostrar "Oficial" con `status: "verified"` sin `sourceId`, la UI puede exagerar la evidencia (T2/T3) | `nutrition-profile.tsx`, `catalog-utils.ts` | Unificar la regla de "verificable" en una sola función y usarla en UI y cálculo antes de cargar datos reales |
| R10 | El perfil `serving` derivado de USDA se muestra con origen "oficial" (T5) | Ficha, comparador, diario | Campo de método (`derived`/`measured`) y chip "Calculado a partir de" para porciones derivadas |
| R11 | Multi-fuente por nutriente: si un alimento tiene energía USDA y hierro BEDCA, el actual `basis` único puede duplicar perfiles | `NutrientProfileView`, `mergeRemoteProfiles` | Estructura opcional `nutrientEvidence?: Partial<Record<NutrientField, NutrientEvidence>>` en `NutrientProfile`; el perfil sigue siendo la unidad de base (100 g/100 ml/porción) y cada campo puede sobrescribir procedencia |
| R12 | Pruebas existentes (21 archivos, 170 passed/1 skipped antes de esta fase) dependen de datos locales | `tests/` | No modificar datos del catálogo en la fase de implementación de estructura; añadir pruebas nuevas sin tocar las existentes |

---

## 10. Modelo de datos recomendado

Objetivo: **procedencia individual por nutriente sin romper el modelo actual**. No se necesita tabla nueva para lograrlo; el modelo `NutrientProfile` puede ampliarse.

### 10.1 Extensión aditiva de `NutrientProfile` [RECOMENDACIÓN]

```ts
export type NutrientEvidenceMethod =
  | "measured"      // valor analítico/laboratorio publicado por la fuente
  | "derived"       // calculado por la app desde otro valor de la misma fuente (p. ej. porción)
  | "converted"     // conversión de unidad (kJ→kcal, g→mg)
  | "transcribed"   // copiado de etiqueta o tabla
  | "estimated"     // estimación documentada
  | "user-entered"; // introducido por el usuario

export interface NutrientEvidence {
  sourceId: string;               // FoodSource.id (usda-fdc, bedca, open-food-facts, user…)
  recordId?: string | null;       // id del registro original (fdcId, id BEDCA, código de barras)
  nutrientCode?: string | null;   // id/código del nutriente en esa fuente (p. ej. 1008, "ENERC")
  origin: NutrientOrigin;         // official-source | commercial-label | estimated-conversion | user-entered
  method: NutrientEvidenceMethod;
  accessedAt?: string | null;     // fecha de consulta (ISO)
  sourceUpdatedAt?: string | null;// fecha de actualización de la fuente si se conoce
  status: "verified" | "estimated" | "unavailable";
  note?: string | null;
}

export interface NutrientProfile {
  // …campos actuales sin cambios…
  /** Evidencia por nutriente. Un campo ausente hereda la evidencia del perfil
   *  (sourceName/sourceId/accessedAt/status/origin) — compatibilidad total. */
  nutrientEvidence?: Partial<Record<NutrientField, NutrientEvidence>>;
  /** Estado por nutriente cuando falta: "not-reported" | "not-consulted" | "not-applicable". */
  missingReason?: Partial<Record<NutrientField, "not-reported" | "not-consulted" | "not-applicable">>;
  /** Registro de discrepancias detectadas frente a otra fuente, sin borrar la anterior. */
  conflicts?: Array<{
    field: NutrientField;
    otherValue: number | null;
    otherSourceId: string;
    otherRecordId?: string | null;
    note?: string;
  }>;
}
```

Ventajas:

- **Compatible hacia atrás**: `nutrientEvidence` es opcional; los 42 perfiles actuales y las instantáneas del diario siguen siendo válidos; `classifyNutrientOrigin` puede leer primero `profile.nutrientEvidence?.[field]?.origin` y caer al comportamiento actual.
- **Cumple los nueve requisitos de trazabilidad** (nutriente = campo, valor = `NutrientProfile[field]`, unidad = `NUTRIENT_FIELDS`, fuente = `sourceId`, id original = `recordId`, tipo = `origin`/`method`, fecha = `accessedAt`/`sourceUpdatedAt`, estado = `status`, método = `method`).
- **Sin tabla nueva ni migración de base de datos**: los datos nutricionales siguen en `lib/salud/data.ts`. Si en el futuro se persiste en servidor, `NutrientEvidence` se serializa tal cual como JSON o en tablas normalizadas sin cambiar los tipos de dominio.

### 10.2 Extensión aditiva de `FoodCard` [RECOMENDACIÓN]

```ts
export interface FoodCard {
  // …campos actuales sin cambios…
  ingredients?: string[];              // ingredientes declarados con fuente documentada
  allergens?: string[];                // alérgenos declarados por la fuente
  crossContamination?: string[];       // advertencias documentadas de contaminación cruzada
  allergenInfoDeclared?: boolean;      // true solo si la fuente documentó ingredientes/alérgenos
}
```

`regionalNames` puede ampliarse de forma aditiva con un campo paralelo `regionalNameLanguages?: Record<string, string>` en lugar de cambiar el tipo actual.

### 10.3 Vocabulario y regla única de evidencia [RECOMENDACIÓN]

- Un solo helper `evidenceForField(profile, field): NutrientEvidence | null` en `lib/salud/nutrition.ts` que resuelve `nutrientEvidence[field]` → fallback del perfil → `unavailable`.
- `isOfficial(evidence)` = `origin === "official-source" && method !== "estimated" && sourceId` (y `recordId` presente o justificación documentada).
- `isUsable(profile)` para `mergeRemoteProfiles` pasa a usar este helper en lugar de la tripleta actual.
- La ficha y el diario consumen el helper; no leen campos crudos por su cuenta.

---

## 11. Estrategia de migración sin pérdida de datos

1. **Sin migración de base de datos.** No hay tablas nutricionales; `users`, `userSyncStates`, `auditLogs` no se tocan. [CONFIRMADO]
2. **Sin cambio de `STORAGE_KEY`.** `salud-simple-local-v1` se mantiene; los campos nuevos de `NutrientProfile` son opcionales y `normalizeProfile` ya descarta lo desconocido y reconstruye un perfil válido. Añadir la validación de `nutrientEvidence`, `missingReason` y `conflicts` (con límites de tamaño y lista blanca de valores) al mismo parser es suficiente para preservar datos existentes. [RECOMENDACIÓN]
3. **Datos del catálogo**: la ampliación de tipos en `lib/salud/data.ts` no obliga a reescribir las 42 fichas; los campos nuevos quedan ausentes hasta que se carguen con evidencia. Los datos actuales (todos `unavailable`) se conservan byte a byte.
4. **Instantáneas del diario**: las entradas ya guardadas no tienen `nutrientEvidence`; al mostrarse usan el fallback del perfil (comportamiento actual). Un mismo alimento registrado antes y después de una importación puede mostrar distinta procedencia porque la instantánea es histórica: eso es correcto y debe documentarse.
5. **Rollback**: los cambios de estructura son aditivos y no alteran datos; revertir la implementación no deja datos huérfanos porque los campos extra se ignoran. Cualquier carga de datos reales debe ir en un commit separado del cambio de tipos para poder revertir solo los números.
6. **Orden seguro**: (a) tipos + helper + pruebas; (b) UI que use el helper sin cambiar datos; (c) importación curada de un alimento piloto en un archivo de datos separado; (d) revisión de la ficha y del diario; (e) resto de alimentos por lotes.

---

## 12. Plan de implementación incremental

| Etapa | Contenido | Archivos previstos | Pruebas | Riesgo |
|---|---|---|---|---|
| 21.4 — Contrato de evidencia | Añadir `NutrientEvidence`, `nutrientEvidence`, `missingReason`, `conflicts` a tipos; helper único de evidencia; unificar "verificable"; `classifyNutrientOrigin` acepta evidencia por campo | `lib/salud/data.ts`, `lib/salud/sources.ts`, `lib/salud/nutrition.ts`, `lib/salud/catalog-utils.ts` | Unitarias nuevas + existentes verdes | Bajo |
| 21.5 — Ficha y lista por nutriente | `NutrientProfileView` usa evidencia por campo (fuente, id, fecha, método, chip por fila); aviso separado para "derivado"; lista muestra estado real del perfil | `components/salud/nutrition-profile.tsx`, `app/(tabs)/foods.tsx`, `app/scanner.tsx` | Tests de render existentes + nuevas | Bajo/Medio |
| 21.6 — Alérgenos del catálogo | Campos opcionales de ingredientes/alérgenos/trazas; sinónimos de alérgenos; `not-verifiable` cuando faltan datos y hay miembros con alergias | `lib/salud/data.ts`, `lib/salud/allergy-utils.ts`, `lib/salud/compatibility.ts` | Casos con y sin ingredientes; regresión de seguridad | Medio (toca seguridad) |
| 21.7 — Fuentes y registro | Añadir BEDCA y tablas nacionales como `directory-only`; `knownUpdatedAt` y notas de licencia; sin conexión | `lib/salud/sources.ts`, `app/admin.tsx` | Tests de registro | Bajo |
| 21.8 — Importación piloto | Un alimento (p. ej. `olive-oil` con BEDCA o `banana` con USDA Foundation) en archivo de importación separado con `fdcId`/id BEDCA, fecha, tipo, método y licencia; revisión visual | nuevo `lib/salud/imported/*` + referencia en `lib/salud/data.ts` | Tests de datos y presentación | Medio |
| 21.9 — Carga por lotes | Resto de alimentos priorizados por países (`MX/CO/VE/BR/AR/ES/US`), cada lote con su fuente trazada; USDA Branded siempre `commercial-label` | `lib/salud/imported/*` | Cobertura de invariantes (sin valores sin fuente) | Medio |
| 21.10 — Nombres regionales | Cargar `regionalNames` con revisión y evitar duplicados; identificador del alimento relacionado vía `externalIds` | `lib/salud/data.ts`, `lib/salud/catalog-utils.ts` | Tests de búsqueda y de duplicados | Bajo |

Cada etapa: rama `feature/obsidian-glass-ui`, sin tocar `main`, commits solo con autorización, sin modificar `STORAGE_KEY` ni datos existentes, y validación con `npx tsc --noEmit`, `npx vitest run`, `npx expo lint`, `npm run build`, `npx expo export --platform web`.

---

## 13. Pruebas necesarias y criterios de aceptación

### 13.1 Pruebas nuevas recomendadas

1. **Compatibilidad de tipos**: un `NutrientProfile` sin campos nuevos y sin `nutrientEvidence` produce el mismo origen y la misma ficha que antes.
2. **Evidencia por nutriente**: un perfil con `energyKcal` de `usda-fdc` (method `measured`) y `sodiumMg` de `open-food-facts` (method `transcribed`, origin `commercial-label`) muestra dos filas con orígenes distintos.
3. **Fallback**: campo sin `nutrientEvidence` usa `sourceName/sourceId/accessedAt/status` del perfil.
4. **Valor nulo**: sigue mostrándose "N/D"; con `missingReason` muestra el motivo sin inventar valor.
5. **Derivado**: la porción USDA se marca `method: "derived"` y no `measured`.
6. **Conversión**: `energyKcal` desde kJ y `sodiumMg` desde g se marcan `method: "converted"`.
7. **Datos de marca**: un hit `Branded` de USDA se clasifica `commercial-label`, no `official-source`.
8. **Una sola regla de verificable**: `profileProvenance`, `mergeRemoteProfiles` y la UI coinciden para los mismos datos de entrada.
9. **Discrepancias**: `mergeRemoteProfiles` conserva el valor local en `conflicts` en lugar de perderlo.
10. **Alergias**: alimento sin ingredientes declarados → `not-verifiable` para miembros con alergia; con ingredientes que no contienen el alérgeno → `compatible`; sinónimos (leche ↔ lácteos) detectados; vegetariano no desactiva alergias.
11. **Persistencia**: `normalizeMealLogEntries`/`normalizeProfile` conservan `nutrientEvidence` válido, rechazan formas inválidas (tipos erróneos, objetos enormes, `method` desconocido) sin lanzar excepción.
12. **Catálogo**: invariante permanente — ningún perfil con algún valor numérico sin `sourceId` + `accessedAt` + origen; ningún perfil `official-source` con `method: "estimated"`.
13. **Regresión**: los 21 archivos de prueba existentes y `npx tsc --noEmit`, `npx expo lint`, `npm run build`, `npx expo export --platform web` siguen pasando.
14. **Visual**: la ficha sigue sin desbordes a 360/390/430/768/1280 px y los chips usan icono + texto, no solo color.

### 13.2 Criterios de aceptación por etapa

- Ningún dato numérico se muestra sin una procedencia identificable (fuente, id del registro cuando existe, fecha y método).
- Una estimación o un valor derivado nunca aparece con la etiqueta "Oficial".
- La ausencia de datos se muestra como "N/D" con motivo cuando se conozca, nunca como 0 ni como seguro.
- Los registros existentes del diario y del almacenamiento local se leen sin cambios y sin pérdida.
- No se inventan valores, fuentes, fechas ni nombres regionales: cada número o nombre cargado apunta a una fuente verificada por quien lo importa.
- Las pruebas que cubren alergias permanecen en verde y las nuevas demuestran el comportamiento `not-verifiable`.

---

## 14. Archivos que necesitarían modificarse en la siguiente etapa

### 21.4 — Contrato de evidencia (mínimo cambio seguro)

| Archivo | Cambio previsto | Motivo |
|---|---|---|
| `lib/salud/data.ts` | Añadir tipos `NutrientEvidence`, `NutrientEvidenceMethod` y campos opcionales en `NutrientProfile`; sin tocar los 42 registros | Contrato de trazabilidad por nutriente |
| `lib/salud/sources.ts` | `classifyNutrientOrigin` acepta evidencia por campo; helper de `origin` | Clasificación coherente |
| `lib/salud/nutrition.ts` | `evidenceForField`, `isOfficial`, unificar `profileHasVerifiableSource` | Regla única de evidencia |
| `lib/salud/catalog-utils.ts` | `profileProvenance` usa la regla única | Evitar criterios contradictorios |
| `tests/salud.nutrition.test.ts`, `tests/salud.catalog.test.ts`, `tests/salud.fase20.test.ts` | Casos nuevos; no modificar los existentes | Cobertura |

### Etapas posteriores (referencia)

- `components/salud/nutrition-profile.tsx` — chip por campo, aviso de derivado.
- `app/(tabs)/foods.tsx`, `app/food-detail.tsx`, `app/comparison.tsx`, `app/scanner.tsx` — mostrar procedencia por campo y estado real.
- `lib/salud/diary-utils.ts`, `app/diary.tsx` — conservar `nutrientEvidence` en instantáneas.
- `lib/salud/allergy-utils.ts`, `lib/salud/compatibility.ts`, `lib/salud/family-utils.ts` — sinónimos de alérgenos y `not-verifiable` sin ingredientes declarados.
- `app/admin.tsx` — recuento de alimentos con dato oficial/etiqueta/estimado por fuente.
- `lib/salud/usda.ts`, `server/_core/usda.ts` — distinguir `Branded` de `Foundation`/`SR Legacy` en el origen; sin cambiar el contrato del endpoint.
- `lib/salud/scanner-utils.ts` — `basis` declarada por la etiqueta cuando OFP la ofrezca; `method: "converted"` en kJ→kcal y g→mg.
- Nuevo(s) `lib/salud/imported/*.ts` — datos importados con evidencia por nutriente, separados del catálogo base.

### Lo que NO debe modificarse en la siguiente etapa

- `main`, `STORAGE_KEY`, los 42 registros actuales de `FOOD_NUTRITION`/`FOODS`, `drizzle/schema.ts`, `package.json`, las reglas de alergias que ya bloquean correctamente, ni las claves/secretos.

---

*Fin del informe de auditoría de la Fase 21.3. No se implementó ningún cambio funcional.*
