# Fase 20 — Ecosistema internacional de inteligencia alimentaria

Fecha: 2026-12-11 · Rama: `feature/obsidian-glass-ui` · Base: `137290e` (Fase 19)
Identidad: exclusivamente alimentación y nutrición. No se añadió ninguna función de ejercicio ni actividad física.

## A. Auditoría y mapa de arquitectura

Estado real al iniciar la fase: catálogo local `lib/salud/data.ts` (alimentos por país, perfiles nutricionales), motor nutricional `lib/salud/nutrition.ts`, catálogo/país `lib/salud/catalog-utils.ts`, seguridad de productos `lib/salud/scanner-utils.ts`, alergias `lib/salud/allergy-utils.ts`, planificación `lib/salud/menu-plan-utils.ts`, persistencia local `components/salud/provider.tsx` + `lib/salud/sync-utils.ts`, backend tRPC (`server/`) con USDA, Gemini y Places solo en servidor, panel `app/admin.tsx` con auditoría.

Puntos débiles encontrados y corregidos en esta fase:
- No existía registro de fuentes ni trazabilidad explícita del origen de un nutriente.
- La búsqueda solo miraba título ES/EN; no había nombres regionales ni alias.
- El perfil solo tenía un `country`; no se distinguía residencia de mercado de compra.
- La validación de alergias estaba repartida en varias pantallas, sin un único motor.
- La despensa solo descontaba al generar compras desde menús; no había correspondencia directa lista de compras ↔ despensa.

## B. Modelo internacional (países, mercados, preferencias)

`lib/salud/model.ts`:
- `residenceCountry?`, `marketCountry?`, `numberFormat?: "comma" | "dot"` (opcionales para no romper estados guardados).
- `internationalContext(profile)`: residencia cae a `country` si falta (compatibilidad con perfiles antiguos); mercado cae a residencia si no se definió; formato por defecto `comma`.
- `country` se conserva como alias de residencia: menús y localizador siguen funcionando sin migración.
- `formatDecimalForProfile(value, profile)`: separador decimal del hogar.
- `DEFAULT_STATE.profile` incluye los tres campos. `provider.tsx` los normaliza al hidratar (dos rutas: carga y `replaceState`), así que cambiar uno nunca borra los demás datos.

`app/(tabs)/profile.tsx`: dos campos ISO independientes (residencia y país de compra) + chips de formato decimal (1,5 / 1.5). Cambiar residencia actualiza también `country` para mantener compatibilidad.

## C. Registro de fuentes y trazabilidad de nutrientes

`lib/salud/sources.ts` (nuevo):
- `FOOD_SOURCES`: Registro Internacional con `id`, nombre, cobertura, organización, tipo (`nutrient-database`, `product-label-database`, `establishment-locator`, `reference-directory`), tipo de información, URL, fecha conocida (null si no documentada), conexión, nota de calidad y condiciones de uso.
- Conexiones reales hoy: `usda-fdc` (requiere clave de servidor), `open-food-facts` (activo sin clave), `google-places` (requiere clave de servidor), `fao-infoods` (solo directorio, no conectada como feed; se declara así, no se inventa integración).
- Comentario y UI dejan explícito que estar en el directorio no garantiza calidad.
- `NutrientOrigin`: `official-source | commercial-label | user-entered | estimated-conversion | unavailable`; `classifyNutrientOrigin(profile)` lo deriva de `origin` explícito o de estado/fuente; un perfil sin valores es siempre `unavailable`.
- `catalogSourceStats(foods, records)`: total, alimentos sin fuente verificable, perfiles no disponibles, países cubiertos.
- `NutrientProfile.origin?` añadido en `lib/salud/data.ts`; `normalizeProfile` en `lib/salud/diary-utils.ts` lo conserva solo si es un valor válido.

## D. Identidad canónica de alimentos

`lib/salud/data.ts` (`FoodCard`): `aliases?`, `regionalNames?` (por código ISO), `state?` (`raw|cooked|processed|other`), `externalIds?` (p. ej. id USDA FDC). Los productos comerciales siguen siendo entidades separadas (marca, código de barras, mercado) en el escáner; no se fusionan por nombre.

`lib/salud/catalog-utils.ts`: `searchNamesForFood` (título ES/EN + alias + nombres regionales) y `regionalNameFor(food, country, language)`. `app/(tabs)/foods.tsx` busca con todos esos nombres y muestra los nombres regionales cuando existen.

Cobertura real declarada en el catálogo local (calculada sobre `FOODS`): MX (4), CO (4), VE (3), BR (3), ES (3), US (3), AR (2), JP (4), TH (1), CN (1); el resto son alimentos genéricos sin país. No se añadieron países ficticios. Solo 4 alimentos tienen alias; ningún alimento tiene todavía `regionalNames` (campo listo, sin datos inventados).

## E. Motor central de restricciones y compatibilidad

`lib/salud/compatibility.ts` (nuevo): `evaluateFoodCompatibility(names, members, applyPreferences)`, `evaluateProductCompatibility(product, members)`, `isBlocked`, `compatibilityLabelKey`.
- Reutiliza la protección existente: `foodNameMatchesAllergy` / `isMeatName` / `memberIsVegetarian` y el guardián de productos `evaluateProductSafety`. No duplica reglas.
- Las alergias nunca dependen de preferencias: poner `applyPreferences=false` (vegetariano) no desactiva alergias.
- Producto con etiqueta incompleta → `not-verifiable` (nunca "seguro").
- El escáner (`app/scanner.tsx`) sigue usando su guardián; la lista de compras mantiene `findAllergyConflicts` en cada artículo y al mover a despensa valida alergias antes.

## F. Integración menús · despensa · compras

- Menús → compras ya descontaba despensa (`shoppingFromPlans`), sin cambios.
- `lib/salud/pantry-list.ts` (nuevo): `applyPantryCoverage(list, pantry, today)` descuenta de la despensa solo artículos con el mismo nombre normalizado y stock en unidades contables (`""`, u, ud, uds, unidad, unidades, unit, units, pza, pzas). kg/g/ml nunca se convierten (no se inventa densidad). Stock vencido no cubre. Cantidad insuficiente o nombre distinto deja el artículo en la lista.
- `components/salud/provider.tsx`: nuevas acciones `applyPantryToList()` y `moveListItemToPantry(id)` (guarda `lastListUndo` para deshacer). La segunda valida alergias y rechaza el movimiento si hay conflicto.
- `app/(tabs)/shopping.tsx`: botón «Descontar lo que ya tengo», acción «Ya lo compré · guardar en despensa» por artículo, mensajes claros de conflicto o de "no cubierto".
- `app/scanner.tsx`: botón «Guardar en despensa» (bloqueado si la alergia está en conflicto; no se ofrece con producto bloqueado). El producto comercial se guarda con su nombre de etiqueta, sin afirmar que sea idéntico a un alimento canónico.

## G. Interfaz internacional y panel admin

- `app/(tabs)/foods.tsx`: tarjeta con país de residencia, mercado de compra (indica si difieren) y número de alimentos; línea de nombres regionales.
- `app/(tabs)/profile.tsx`: residencia, mercado, formato decimal.
- `app/admin.tsx` (solo rol admin): sección «Fuentes alimentarias internacionales» con registro, estado de conexión, cobertura, nota de calidad, condiciones de uso, alimentos sin fuente verificable, perfiles no disponibles, países cubiertos y orígenes de nutrientes presentes. No muestra ninguna clave.

## H. Pruebas y verificación

`tests/salud.fase20.test.ts` (nuevo, 9 pruebas, automatizado):
1. Alergia bloquea alimento aunque se desactiven preferencias.
2. Conflicto vegetariano; alergias independientes de `applyPreferences`.
3. Producto con etiqueta incompleta → `not-verifiable`, nunca seguro.
4. Búsqueda encuentra nombres regionales/alias; no fusiona alimentos.
5. Registro: conexiones reales (`usda-fdc` requiere clave de servidor, `fao-infoods` solo directorio); el texto del registro solo menciona nombres de variables, no valores.
6. Perfil vacío es `unavailable`; estadísticas del catálogo calculadas.
7. Despensa cubre y descuenta inventario en unidades.
8. kg/g/ml, vencido, cantidad insuficiente o nombre distinto no cubren.
9. Normalización de nombres (mayúsculas/espacios) antes de emparejar.

Comandos ejecutados el 2026-12-11 (todos con salida revisada):
- `npx tsc --noEmit` → sin errores.
- `npx vitest run` → 19 archivos pasan, 1 omitido (`auth.logout.test.ts`, requiere sesión/BD); 163 pruebas pasan, 1 omitida.
- `npx expo lint` → 0 errores (muestra un aviso de configuración de Node/eslint, no del código).
- `npm run build` → `dist/index.js` 70.4 kb, correcto.

Limitaciones de verificación:
- Pruebas de navegador (Expo web/emulador) no ejecutadas en esta fase: el entorno no mostró la app en dispositivo. Los cambios de UI están tipados y compilados, pero no vistos en pantalla.
- Pruebas en dispositivo físico (escáner/cámara) no ejecutadas.
- No se probó el flujo real contra USDA/Open Food Facts/Google Places (requiere claves de servidor que el usuario aplazó).

## Variables de entorno (solo nombres, sin valores)

- `USDA_FDC_API_KEY` (servidor) — USDA FoodData Central.
- `GOOGLE_MAPS_API_KEY` (servidor) — Google Places.
- `GEMINI_API_KEY` (servidor) — asistente con consentimientos independientes.
Ninguna clave vive en el cliente ni se mostró en esta fase.

## Archivos de la fase

Nuevos: `lib/salud/compatibility.ts`, `lib/salud/pantry-list.ts`, `lib/salud/sources.ts`, `tests/salud.fase20.test.ts`, `docs/FASE20-REPORT.md`.
Modificados: `lib/salud/model.ts`, `lib/salud/data.ts`, `lib/salud/catalog-utils.ts`, `lib/salud/diary-utils.ts`, `components/salud/provider.tsx`, `app/(tabs)/foods.tsx`, `app/(tabs)/shopping.tsx`, `app/(tabs)/profile.tsx`, `app/admin.tsx`, `app/scanner.tsx`.

## Git

- Rama: `feature/obsidian-glass-ui` (commit de la fase pendiente al cierre de este informe).
- `main` no fue modificada.
- No se hizo push ni despliegue; pendiente de autorización expresa.
- El directorio `.agents/` (skills locales del usuario) no se incluyó en el commit.

## Pendiente para la siguiente fase (propuesta)

1. Añadir nombres regionales con fuente verificable a los alimentos del catálogo (hoy el campo existe pero está vacío).
2. Mostrar en la ficha de cada alimento el origen del nutriente (oficial/etiqueta/usuario/estimado/no disponible).
3. Conectar filtros de mercado en menús y localizador usando `internationalContext`.
4. Pruebas de navegador/dispositivo de los flujos nuevos (despensa ↔ compras) cuando el entorno lo permita.
5. Activar claves reales en servidor y publicar (pospuesto por el usuario).
