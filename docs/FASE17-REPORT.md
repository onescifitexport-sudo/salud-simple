# FASE 17 — Activación e integración real de servicios

- Repo: `onescifitexport-sudo/salud-simple` · Rama: `feature/obsidian-glass-ui`
- HEAD al auditar: `96cb6b8` (el brief citaba `1134614`; `96cb6b8` es el arreglo
  de targets táctiles 44px posterior, ya publicado). `main` intacto, sin deploy.

## Estado real de servicios (probes reales ejecutados, 2026-12-11)

| Servicio | Estado | Evidencia |
|---|---|---|
| USDA FoodData Central | `not_configured` (sin clave en este workspace) | `getServiceStatuses()` vía tsx; clave pública DEMO solo para sonda: pollo FDC 2038064 (107 kcal, 21.4 proteina/100g), lentejas FDC 2383170 (250 kcal, 25.0), leche FDC 2078244 (62 kcal, 3.75), tapenade FDC 2710092 (282 kcal, sodio 835). La cuota DEMO se agotó tras 4 consultas. |
| Google Places | `not_configured` | Probe sin clave; código de búsqueda, FieldMask y navegación ya integrados (Fase 10). Sin clave no se pueden probar establecimientos reales ni afirmar inventario. |
| Open Food Facts | **`connected`** | Producto real `3017620422003` Nutella/Ferrero: 539 kcal/100g, proteina 6.3, sodio 0.0428 g; `5449000000996` Coca-Cola: 44 kcal/100g. |
| Gemini | `not_configured` | Probe sin clave; asistente/menús/etiquetas/compras implementados con los 5 consentimientos independientes (Fases 13/13B). |

Credenciales verificadas **solo por presencia**: `USDA_FDC_API_KEY`, `GOOGLE_MAPS_API_KEY`,
`GEMINI_API_KEY` ausentes en este workspace. Dónde configurarlas (solo servidor):
ver `docs/SERVICIOS.md`. Nunca en cliente ni en Git.

## Integración funcional verificada (grep de código en HEAD)

- Routers servidor: `nutrition.searchUsda`, `places.search`, `ai.*`
  (assistantChat, suggestMenus, shoppingSuggestions, analyzeLabel),
  `services.status`, `sync.*` (protegidos), `auth.*`.
- Cliente consume esos routers en: profile, shopping, assistant, locator,
  menus, scanner.
- Enlaces cruzados: locator (4 entradas), comparison (2), diary, pantry,
  menus, scanner, history, admin, tabs.
- Internacionalización: perfil con `country` (ISO), `currency` (ISO 4217,
  `formatHouseholdMoney`), idioma ES/EN y unidades; catálogo con filtro por
  país del perfil y procedencia por alimento (Fase 10/2, commit `8dc97eb`).

## Validación

- `pnpm check` ✔ · `pnpm lint` ✔ (1 warning preexistente, 0 errores)
- `pnpm test` ✔ 124 passed | 1 skipped · `pnpm build` ✔
- Sin errores nuevos que corregir; no se modificó código de la app en esta fase
  (solo este informe).

## Limitaciones pendientes (requieren acción del dueño, no del código)

1. Configurar las 3 claves en el servidor real → USDA/Places/Gemini pasan a
   `connected` y se pueden probar alimentos/establecimientos/asistente reales.
2. Despliegue: sigue sin hacerse (prohibido sin autorización); hasta entonces
   todo vive en la rama `feature/obsidian-glass-ui`.
3. E2E Maestro en dispositivo físico y cámara real: pendientes de dispositivo.
