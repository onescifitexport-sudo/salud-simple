# FASE 21.4 — VALIDACIÓN CIENTÍFICA E INTEGRACIÓN NUTRICIONAL DE SALUD SIMPLE

Fecha de ejecución: 2026-12-11 · Rama: `feature/obsidian-glass-ui` · Base: `637acd9` + cambios locales de 21.3.1–21.4 (sin commit ni push).
Alcance: validación de los 11 nutrientes, 20 aminoácidos, nitrógeno, VB/PDCAAS/DIAAS e integración en ficha, comparador y diario. Sin dependencias nuevas, sin claves reales, sin despliegue.

## Resumen por bloque

| # | Bloque | Estado | Resultado |
|---|--------|--------|-----------|
| 1 | Auditoría de los 11 nutrientes | Verificado sobre el código y la UI | Los 11 nutrientes se muestran desde `FOOD_NUTRITION` con `N/D` cuando falta dato; ninguno se rellenó con cero. La ficha de lentejas conserva «Proteína N/D» y el perfil USDA aparte (9,02 g), ahora con nota explícita de que son fuentes distintas. |
| 2 | Perfiles verificables de los 20 aminoácidos | Verificado | 7 perfiles (27 alimentos en `SOURCE_FOODS`) con los 20 aminoácidos por alimento; 17 con valor y 3 en `N/D` (asparagina, cisteína, glutamina) porque SR Legacy no los informa. Cada valor lleva fuente, `fdc_id`, preparación, fecha, método y estado. |
| 3 | Patrones FAO/OMS de referencia | Limitación documentada | No se obtuvo ningún documento legible con los patrones. `REFERENCE_PATTERNS` permanece vacío (`[]`): no se incrustaron cifras de memoria. Consecuencia: limitante, PDCAAS y DIAAS quedan `N/D`. |
| 4 | Aminoácidos por gramo de proteína | Verificado y probado | `profilePerGramProtein` divide por la proteína del propio perfil; `N/D` si falta un miembro. Nueva prueba de pares Met+Cys y Phe+Tyr. |
| 5 | Metabolismo y balance nitrogenado | Verificado | 8 filas; solo «Nitrógeno estimado desde la proteína» tiene valor (lentejas 1 443,2 mg/100 g, tipo estimado). Ingerido por porción, total medido, no proteico, fecal, urinario, otras pérdidas y balance quedan `N/D` si faltan mediciones. El ingerido nunca se presenta como producido. |
| 6 | Inconsistencias entre perfiles | Corregidas las controlables; resto documentado | Ver detalle abajo. |
| 7 | VB, PDCAAS y DIAAS | Validado y reforzado | VB solo con nitrógeno ingerido, fecal y urinario medidos; PDCAAS siempre `N/D` (sin digestibilidad fecal); DIAAS solo con patrón y digestibilidad ileal completa de cada unidad puntuable. DIAAS nunca modifica la proteína declarada. |
| 8 | Integración en ficha, comparador y diario | Implementada y comprobada en navegador | Ficha: nota de discrepancia de proteína y contador real de patrones. Comparador: nueva sección «3 · Perfil de aminoácidos (mg/g de proteína)». Diario: esenciales del día solo con alimentos de perfil USDA y gramos conocidos, con cobertura. |
| 9 | Regresiones y UI | Ejecutado | Ver comandos y resultados abajo. |
| 10 | Informe y preparación para producción | Entregado | Este documento. Producción no se ejecutó por instrucción de la fase. |

## Bloque 6 — Inconsistencias encontradas y decisión

1. **Fecha de consulta `2026-12-17` frente a la fecha real `2026-12-11`** → corregida en `lib/salud/amino-acid-data.ts` y en `tests/salud.amino-acids.test.ts`.
2. **«Proteína N/D» en la ficha frente a 9,02 g del perfil USDA (lentejas)** → no se sobrescribe la ficha histórica; la ficha de proteína muestra una nota que compara ambas fuentes y explica que los mg/g usan la del perfil USDA.
3. **DIAAS ignoraba los patrones combinados Met+Cys y Phe+Tyr** → `evaluateProteinQuality` y `limitingAminoAcid` comparten ahora `scoringUnits`; un par exige digestibilidad de ambos miembros (incluida cisteína/tirosina, aunque no sean esenciales) y suma los mg digeridos antes de dividir por la referencia combinada.
4. **Texto del comparador afirmaba que no existían valores nutricionales verificados** → actualizado: solo se muestran valores con fuente y el resto queda `N/D`.
5. **Contador de patrones fijo en «0»** → ahora usa `REFERENCE_PATTERNS.length`.
6. **7 perfiles con `method: "unknown"` y `derivation_id` vacío / `data_points 0` en SR Legacy** → se conserva `unknown` de forma honesta; no se deduce «analítico» ni «calculado» sin evidencia. Los valores siguen marcados como `verified` en el sentido de transcripción fiel de la base oficial, no de método analítico confirmado.
7. **`arepa` sin factor propio** → `proteinConversionFactor: null`; el nitrógeno estimado usa el factor general 6,25 y así se etiqueta. No se inventó un factor.
8. **Aceite de oliva** → perfil USDA con proteína 0 medida y aminoácidos 0; sin cocientes mg/g (proteína 0 → `N/D`).

## Cambios de código en esta fase

- `lib/salud/protein-profile.ts`: `scoringUnits` compartido; DIAAS con pares combinados y validación 0–1 de digestibilidad; nueva `essentialAminoAcidsForGrams`.
- `lib/salud/amino-acid-data.ts`: fecha de consulta `2026-12-11`.
- `components/salud/protein-profile.tsx`: nota de discrepancia ficha vs perfil; contador real de patrones.
- `app/comparison.tsx`: sección de perfil de aminoácidos por alimento; texto de la sección 4 corregido; secciones renumeradas 3–5.
- `app/diary.tsx`: esenciales del día con cobertura; sin sobrescribir totales N/D.
- `tests/salud.amino-acids.test.ts`: fecha esperada actualizada.
- `tests/salud.fase214.test.ts` (nuevo, 6 pruebas): patrones vacíos, limitante con par, N/D si falta un miembro, DIAAS con pares, conversión por gramos, trazabilidad y pertenencia al catálogo.
- `docs/FASE21-4-REPORT.md` (este informe).

No se tocaron `main`, `model.ts`, `allergy-utils.ts`, `drizzle/schema.ts`, `package.json` ni los 11 nutrientes de `FOOD_NUTRITION`.

## Cálculos verificados

- Lentejas cocidas (USDA SR Legacy `172421`, 100 g): esenciales totales 3 302 mg; 180 g → 3 302 × 180 / 100 = **5 943,6 mg** (visto en el diario, cobertura 1/1).
- Nitrógeno estimado: 9,02 g / 6,25 = **1 443,2 mg** por 100 g; etiquetado como estimado, no medido.
- DIAAS sintético con patrón de pares: SAA digerible = 10×0,9 + 5×0,5 = 11,5 mg/g; 11,5 / 22 = **0,52**.
- Sin digestibilidad de cisteína o tirosina el par correspondiente no se puntúa y DIAAS queda `N/D`.

## Pruebas y validaciones ejecutadas

| Comando | Resultado |
|---------|-----------|
| `npx tsc --noEmit` | exit 0 |
| `npx vitest run` | exit 0 — 25 archivos pasados, 1 omitido; 225 pruebas pasadas, 1 omitida |
| `npx expo lint` | exit 0 |
| `npm run build` | exit 0 — `dist/index.js 72.2kb` |
| `npx expo export --platform web --output-dir /tmp/lemon_audit_web_214` | exit 0 |
| Navegador `/comparison` | Sección «3 · Perfil de aminoácidos (mg/g de proteína)» visible con lentejas (p. ej. lisina 69,8 mg/g) y `N/D` en el resto; nota de proteína ficha N/D vs perfil 9,02 g |
| Navegador `/diary` | Registro de lentejas 180 g: «Aminoácidos esenciales … 5943.6 mg · cobertura 1/1»; totales de energía y proteína siguen `N/D` |

## Limitaciones y riesgos

- **Patrones FAO/OMS no disponibles**: todas las descargas intentadas fallaron o devolvieron documentos distintos. Hasta cargar un patrón con fuente citada, limitante, PDCAAS y DIAAS seguirán `N/D`; es el comportamiento correcto, no un error.
- **Sin digestibilidad ni mediciones de nitrógeno** en las fuentes cargadas: VB, PDCAAS, DIAAS y balance siguen `N/D`. No se estiman.
- **Método desconocido en 7 perfiles** y `derivation_id` vacío en SR Legacy: se documenta; requeriría otra fuente (p. ej. Foundation Foods o documentación USDA) para clasificarlo como analítico o calculado.
- **Discrepancia lentejas**: la ficha de nutrientes sigue sin proteína verificada; la nota evita confusión, pero la ficha no se completa desde el perfil de aminoácidos por la regla de no mezclar fuentes sin decisión explícita.
- **No verificado**: dispositivo iOS/Android físico, lector de pantalla, revisión humana de capturas, claves reales y despliegue. No se probaron anchos de 360 px en el navegador (el navegador de la herramienta no fija ancho móvil); la tabla nueva usa celdas flexibles y texto de 10 px, conviene revisarla en dispositivo real.
- El repositorio sigue sin commit ni push; los cambios de 21.3.1–21.4 permanecen locales a la espera de autorización.
