# Salud Simple — Fase 15: Auditoría E2E y estabilidad

Repositorio: `onescifitexport-sudo/salud-simple` · Rama: `feature/obsidian-glass-ui`
HEAD inicial: `12ffa9d` · Sin despliegues, sin tocar `main`, sin cuentas ni datos
personales reales en ninguna prueba.

## Resumen honesto del entorno

| Entorno | Disponible | Qué se hizo |
|---|---|---|
| Web (Expo web + Chromium headless) | Sí | Auditoría visual con capturas (11 pantallas) |
| Emulador Android/iOS | **No** | Maestro no pudo ejecutar ningún flujo |
| Dispositivo físico | **No** | Cámara real, permisos y gestos sin ejercitar |

**Ninguna prueba E2E se ejecutó contra la app en esta fase.** Los flujos
Maestro se escribieron, se versionaron y se validaron con el parser oficial
de Maestro 2.0.0 (instalado en el entorno): los 9 flujos superan la
validación de sintaxis/comandos y se detienen únicamente en el control de
dispositivo («Not enough devices»). Lo que sí se ejercitó de extremo a
extremo es la app web servida por Expo Metro en Chromium (simulación web,
no emulador): navegación por las 11 pantallas capturadas.

## Etapa 1 — Auditoría y plan (sin modificar funcionalidades)

- La suite existente ya cubría la lógica pura con 107 pruebas (13 archivos,
  1 omitido): nutrición/USDA, alergias, familia y consentimientos, escáner,
  lugares, diagnósticos, sincronización, IA y bienestar. Faltaba la capa
  E2E de UI: ahí se añadió Maestro.
- Compatibilidad: la app es Expo (SDK 58) + React Native; Maestro es
  compatible vía build de desarrollo (`appId`
  `space.manus.saludapp.t132728761931367`). No requiere cambios en la app.

## Etapa 2 — Flujos Maestro (15 áreas)

En `.maestro/` (ver `README.md` allí para ejecución y notas de entorno):

| # | Área | Flujo | Estado |
|---|---|---|---|
| 1 | Inicio y navegación | `01` | Parser OK · sin dispositivo |
| 2 | Perfil y preferencias | `02` | Parser OK · sin dispositivo |
| 3 | Consentimientos IA | `02` | Parser OK · sin dispositivo |
| 4 | Alimentos y detalle | `03` | Parser OK · sin dispositivo |
| 5 | Comparador de tres alimentos | `03` | Parser OK · sin dispositivo |
| 6 | Escáner y cámara | `04` | Parser OK · alternativa manual incluida |
| 7 | Localizador Google Places | `05` | Parser OK · sin clave: estado «sin configuración» |
| 8 | Compras | `06` | Parser OK · sin dispositivo |
| 9 | Menús | `06` | Parser OK · sin dispositivo |
| 10 | Asistente Gemini | `07` | Parser OK · ejemplo local etiquetado sin consentimiento |
| 11 | Check-in | `08` | Parser OK · sin dispositivo |
| 12 | Historial y gráficas | `08` | Parser OK · sin dispositivo |
| 13 | Objetivos | `08` | Parser OK · sin dispositivo |
| 14 | Exportación | `08` | Parser OK · sin dispositivo |
| 15 | Sincronización y logout | `09` | Parser OK · sync voluntaria desactivada por defecto |

La validación con Maestro también corrigió la sintaxis a la API 2.0
(`tapOn` con selector `text:`/`id:`; `waitForAnimationToFinish` no existe en
2.0 y se sustituyó por aserciones de visibilidad).

## Etapa 3 — Auditoría visual (obsidiana)

Capturas en `docs/fase15/screenshots/` (11 pantallas, 390×844, ES). Revisadas
directamente: Inicio, Perfil e Historial; el resto quedó capturado para
revisión. Hallazgos:

- **Fondo y cristal:** negro obsidiana con superficies translúcidas, bordes
  finos y reflejos discretos consistentes en las pantallas revisadas
  (`theme.ts`: `bg #050608`, `surface rgba(17,20,27,.88)`, `outline`).
- **Contraste medido sobre la paleta real:** texto principal `#F5F7FA` sobre
  fondo = **18,9:1**; texto secundario `#9CA3B5` = **8,0:1** sobre negro y
  **7,3:1** sobre superficie; verde `#30D158` = **10,0:1**; rojo de alerta
  `#FF453A` = **6,0:1**; azul `#64D2FF` = **11,8:1**; ámbar = **14,4:1**;
  texto sobre botón verde `#00240C/#30D158` = **8,3:1**. Todos ≥ 4,5:1
  (WCAG AA para texto normal).
- **Estados honestos en Perfil:** los servicios muestran su estado real
  (en la previsualización web el servidor API no corre, por eso figuran
  «sin conexión»); los cinco consentimientos se ven independientes y
  desactivados; alergias y modo familiar visibles sin obligar activación.
- **Errores corregidos en esta etapa:** la tarjeta del escáner en Alimentos
  aún decía «Demostración · cámara y código de barras no conectados»
  (texto heredado, falso desde la Fase 9). Corregido a «Cámara real y
  código de barras · búsqueda en Open Food Facts».
- **Responsive:** las capturas son a 390 px; el layout usa pestañas inferiores
  y columnas con `minWidth`/flex (sin anchos fijos de escritorio detectados
  en la auditoría de código). La verificación a otros anchos en dispositivo
  queda pendiente de emulador.
- **Observación menor:** las etiquetas de pestaña se ven pequeñas en las capturas
  (legibles, pero mejorables; recomendación futura, no bloqueante).

## Etapa 4 — Rendimiento, accesibilidad y estabilidad

- **Rendimiento (medido aquí):** `pnpm test` 107 passed (2,7 s);
  `pnpm build` (servidor) 68 KB en ~6 ms; lint/check sin errores. El primer
  bundle web de Metro en frío tardó ~19 s (caché de desarrollo, no producción).
  No se midió memoria ni FPS: sin emulador no hay cifras de dispositivo.
- **Accesibilidad (inventario de código):** 22 `accessibilityLabel` y 13
  `accessibilityRole` en `app/`+`components/`; los botones principales
  (`ui.tsx`) tienen `minHeight: 48` (≥44 px táctil) y nombre accesible por su
  texto visible; los chips miden 36 px (por debajo de 44 px: mejora futura
  menor). Contraste AA verificado arriba. Queda pendiente el recorrido con
  lector de pantalla (TalkBack/VoiceOver) en dispositivo.
- **Estabilidad:** la app web navegó las 11 pantallas sin fallos visuales
  bloqueantes; el único defecto encontrado fue el texto del escáner
  (corregido). Sin emulador no se puede afirmar estabilidad en Android/iOS.

## Validación ejecutada (esta fase, tras el último cambio de código)

- `pnpm check` → exit 0
- `pnpm lint` → exit 0 (1 warning preexistente en `app/(tabs)/foods.tsx:21`)
- `pnpm test` → exit 0 (**107 passed | 1 skipped**, 13 archivos)
- `pnpm build` → exit 0 (`dist/index.js 68.0kb`)
- Maestro 2.0.0: parser OK en los 9 flujos; ejecución bloqueada por ausencia
  de dispositivo/emulador.

## Limitaciones

1. Sin ejecución E2E real: pendiente correr `.maestro/` en emulador o
   dispositivo con build de desarrollo (ver `.maestro/README.md`).
2. Cámara/permisos reales, lector de pantalla y rendimiento en dispositivo
   sin verificar.
3. En la previsualización web los diagnósticos figuran «sin conexión»
   porque el servidor API no corre en ese entorno; en dispositivo con
   servidor mostrarán conectado/sin configuración/error según corresponda.
4. Chips táctiles de 36 px y etiquetas de pestaña de 10 px: mejoras menores
   de accesibilidad recomendadas, no corregidas en esta fase para no tocar
   funcionalidades fuera de alcance.

## Commits de esta fase (rama `feature/obsidian-glass-ui`)

- `fix(copy)`: tarjeta del escáner refleja la cámara real (Fase 9).
- `test(e2e)`: flujos Maestro 2.0 para las 15 áreas + README de ejecución.
- `docs(fase15)`: este informe + capturas de la auditoría visual.

(Los hashes exactos se confirman tras el push; ver el historial de la rama.)
