# SALUD SIMPLE — FASE 19: ACTIVACIÓN REAL Y EXPANSIÓN NUTRICIONAL INTERNACIONAL

Rama: `feature/obsidian-glass-ui` · Sin tocar `main` · Sin despliegue.

## 1. Auditoría inicial

- Punto de partida verificado: HEAD `5c61581` (Fase 18), limpio salvo `?? .agents/` (skills locales, fuera del commit).
- Presencia de credenciales (solo presencia, nunca valores): `USDA_FDC_API_KEY` **ABSENT**, `GOOGLE_MAPS_API_KEY` **ABSENT**, `GEMINI_API_KEY` **ABSENT**, `DATABASE_URL` **ABSENT**. Los estados siguen `not_configured` para USDA/Places/Gemini y `connected` para Open Food Facts (sin clave). Nada se simuló como conectado.
- Dónde configurarlas (solo servidor, nunca en la app ni en Git): USDA en https://fdc.nal.usda.gov/api-key-signup · Gemini en https://aistudio.google.com/apikey · Google Places (API New) en https://console.cloud.google.com/apis/credentials con clave de servidor restringida a Places API (New) — la clave de navegador de Firebase del proyecto no sirve como clave de servidor.
- Catálogo real al iniciar: 3 alimentos y 3 menús. El locator ya tenía las 7 categorías de establecimiento y el disclaimer de inventario; Gemini ya validaba respuestas contra alergias.

## 2. Funcionalidades implementadas

### Expansión del catálogo internacional (§2)
39 alimentos nuevos reales (42 en total) con identificación, procedencia por país cuando está verificada (`countries`: MX, CO, VE, AR, BR, ES, US, TH, JP, CN) y categorías fruta/verdura/cereal/legumbre/carne/pescado/lácteo/huevo/fruto seco/tradicional regional. Incluye tradicionales: arepa (CO/VE), frijoles negros (MX/CO/VE), tortilla de maíz (MX), queso campesino (CO), dulce de leche (AR), frijoles carioca y açaí (BR), jamón ibérico y aceite de oliva (ES), tofu/nori/miso/edamame (JP), arroz jazmín (TH).
**Sin valores inventados:** cada ficha nueva tiene perfil `unavailable` con todos los nutrientes N/D y nota explícita de que se requiere fuente verificable (USDA por alimento/preparación específica, etiqueta o tabla oficial) antes de importar cifras. 6 menús regionales nuevos (arepa con queso y huevos, arroz con frijoles negros y plátano maduro, plato carioca, bowl de açaí, merluza con papas, tofu con arroz jazmín) usan esos ingredientes.

### Motor de equivalencias verificables (§3)
`findVerifiedSubstitutions` en `lib/salud/menu-plan-utils.ts`: mismo orden de seguridad que un menú — guardia central de alergias siempre, luego vegetarianismo y restricciones culturales si las preferencias están activas, dentro del catálogo del país seleccionado. Ranking por similitud verificable 0..1 (energía y proteína, misma base) solo cuando ambos perfiles son comparables; si no, se ofrece como «misma categoría del catálogo» con similitud `null` (nunca una puntuación falsa). Lo incompatible nunca se sustituye: simplemente no aparece. Se muestra en Menús para los ingredientes sin perfil verificado.

### Menús semanales de 7 días (§4)
`buildWeekPlan`: rota determinísticamente las comidas adecuadas de cada tipo por día durante 7 días, reporta ingredientes reutilizados (3+ días) y produce planes diarios listos para `shoppingFromPlans` (descuenta despensa, bloquea alergias, deduplica). UI nueva en Menús: «Plan semanal (7 días)» + botón de compras semanales del hogar. N/D se mantiene donde no hay fuente.

### Locator (§5)
El área por defecto ahora se precarga con la ciudad/país del perfil (texto que el usuario escribió; nunca coordenadas guardadas) y sigue siendo editable. Las 7 categorías ya existían; se mantiene el aviso de no afirmar inventario sin confirmación del comercio.

### Gemini (§6)
El prompt de `suggestMenus` ahora instruye explícitamente: USDA tiene prioridad sobre cualquier cifra generada (nunca afirmar números nutricionales), y las sustituciones solo pueden ser alimentos del catálogo que pasen alergias/vegetarianismo/restricciones. La validación existente en servidor sigue re-descartando lo que el modelo proponga mal. Los cinco consentimientos siguen independientes y por defecto apagados.

### UX (§7)
Procedencia por país visible en cada tarjeta de Alimentos (`MX · genérico`, etc.); sustituciones seguras y plan semanal integrados en Menús con textos ES/EN. El diseño obsidiana/glassmorphism existente no cambió de arquitectura.

## 3. Archivos modificados

- `lib/salud/data.ts` — +39 alimentos, +39 perfiles N/D, +6 menús regionales.
- `lib/salud/menu-plan-utils.ts` — `findVerifiedSubstitutions`, `buildWeekPlan`.
- `app/menus.tsx` — plan semanal, compras semanales, línea de sustituciones verificadas, país en la entrada del plan.
- `app/(tabs)/foods.tsx` — procedencia por país en la tarjeta.
- `app/locator.tsx` — área por defecto desde ciudad/país del perfil.
- `server/routers.ts` — prompt de menús Gemini (prioridad USDA + sustituciones solo del catálogo).
- `tests/salud.week-substitutions.test.ts` — 8 pruebas nuevas.
- `docs/FASE19-REPORT.md` — este informe.

## 4. Servicios conectados (real vs no)

| Servicio | Estado real | Nota |
|---|---|---|
| Open Food Facts | connected | Sin clave; verificación por código de barras ya existente. |
| USDA FoodData Central | not_configured | Falta `USDA_FDC_API_KEY` en el servidor. El catálogo nuevo queda N/D hasta verificar por alimento. |
| Google Places (New) | not_configured | Falta `GOOGLE_MAPS_API_KEY` de servidor. El locator muestra el estado honesto y enlaces externos a Maps. |
| Gemini | not_configured | Falta `GEMINI_API_KEY`. Código y validaciones probados por tests; sin conexión real. |
| MySQL/sync | not_configured | Falta `DATABASE_URL` desplegada + migración 0001. |

## 5. Pruebas ejecutadas

- `pnpm check` ✔ (tsc sin errores)
- `pnpm lint` ✔ (0 errores; 1 warning preexistente en foods.tsx:26, línea no tocada en esta fase)
- `pnpm test` ✔ 154 passed | 1 skipped (8 nuevas: ranking verificado, null sin perfiles, guardia de alergias en sustituciones, filtro por país, rotación semanal, reutilización, alergia nunca servida en 7 días)
- `pnpm build` ✔ dist/index.js 70.3kb

## 6. Limitaciones

- Los 39 alimentos nuevos son fichas de catálogo N/D: sus nutrientes se importarán solo alimento por alimento desde USDA/etiqueta/tabla oficial (requiere la clave de servidor).
- Sin las 3 claves de servidor, USDA/Places/Gemini siguen `not_configured` (nada simulado).
- No verificado en dispositivo físico (cámara/render); validado por tests, check, lint y build.
- Sin despliegue en esta fase, por regla.

## 7. Costos potenciales (al activar)

- USDA FoodData Central: gratuito con clave (límites por hora/día del programa).
- Google Places API (New): capa gratuita mensual limitada; Text Search/Place Details tienen costo por solicitud más allá del crédito — mantener FieldMask mínimo (ya implementado).
- Gemini API: cuota gratuita limitada en AI Studio; el texto/chat consume tokens — ya hay límites diarios/por IP en servidor.
- MySQL: depende del hosting elegido al desplegar.

## 8. Commits

- `feat(fase19): international catalog, verified substitutions, 7-day plans` (este commit, solo `feature/obsidian-glass-ui`).
