# Activación de servicios reales — Salud Simple

Las tres claves se leen **solo en el servidor** (`server/_core/env.ts`) y nunca llegan al cliente, a Git ni a los logs. Si una variable falta, el diagnóstico del Perfil muestra `not_configured` y la app sigue funcionando con datos locales (nutrientes N/D, sin inventar).

## Variables

| Variable | Para qué | Dónde obtenerla |
|---|---|---|
| `USDA_FDC_API_KEY` | Búsqueda de alimentos verificados (FoodData Central) | fdc.nal.usda.gov/api-key-signup |
| `GOOGLE_MAPS_API_KEY` | Google Places en el Smart Food Locator | console.cloud.google.com → Places API (New) |
| `GEMINI_API_KEY` | Asistente/menús/etiquetas/compras (solo con consentimiento) | aistudio.google.com/apikey |

## Dónde configurarlas

- **Desarrollo local:** copia `.env.example` a `.env` en la raíz del repo y rellena los valores. `.env` está en `.gitignore`.
- **Servidor desplegado:** en las variables de entorno del proveedor de hosting (nunca en el cliente ni en el repositorio).
- **Restringe la clave de Google Maps** por aplicación/IP y solo a las APIs usadas (Places API New), siguiendo las condiciones de Google.

## Verificación

Perfil → estado de servicios: USDA / Google Maps / Open Food Facts / Gemini muestran `connected`, `not_configured`, `error` o sin conexión, de forma independiente. Open Food Facts no requiere clave.

## Costos a vigilar

- USDA FoodData Central y Open Food Facts: sin costo por clave.
- Google Places: se factura por solicitud; la app pide solo los campos necesarios (FieldMask) y cachea en memoria 5 minutos.
- Gemini: consumo por token; la app aplica límites diarios y por IP configurables en el servidor.

No compartas estas claves por chat ni las subas a Git. Si una se expone, rótala en su consola.
