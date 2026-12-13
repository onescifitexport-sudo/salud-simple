# FASE 18 — Nutrición inteligente y personalización internacional

Rama: `feature/obsidian-glass-ui` · Sin tocar `main` · Sin despliegue.

## 1. Perfil nutricional personalizado (`lib/salud/model.ts`, `app/(tabs)/profile.tsx`)
Cada integrante puede declarar opcionalmente: edad, sexo (solo para la ecuación
publicada; "otro"/sin declarar = sin estimación), peso, estatura, objetivo
nutricional (`maintain|lose|gain|muscle|health`) y restricciones culturales/
alimentarias como palabras clave libres. Todo es opcional y tolerante a null:
los estados guardados previos siguen cargando igual. En Perfil se captura con
commit al perder foco (vacío = sin declarar, nunca adivinado) y se muestra la
estimación o los datos faltantes.

## 2. Motor de requerimientos (`lib/salud/requirements-utils.ts`)
- Energía: Mifflin-St Jeor (adultos) × factor 1.4 (rango 1.2–1.55); ajuste por
  objetivo (−300 perder, +300 ganar, +150 músculo), nunca por debajo del BMR.
- Proteínas g/kg por objetivo (0.8 RDA mantener/salud; 1.2 perder/ganar; 1.6 músculo).
- Carbohidratos 50 % y grasas 30 % de la energía objetivo (4 y 9 kcal/g).
- Fibra 14 g por cada 1000 kcal. Micronutrientes prioritarios: tabla RDA adulta por sexo.
- Menores: sin tabla de micronutrientes. Sin sexo válido o sin peso/estatura/edad:
  resultado nulo ("no calculado"), jamás un número inventado.
- Todo valor del motor es **estimado** y se etiqueta como tal; nunca diagnóstico médico.

## 3. Menús inteligentes (`lib/salud/menu-plan-utils.ts`, `app/menus.tsx`)
Plan del día por integrante (desayuno/almuerzo/cena/meriendas del catálogo real)
con porciones escaladas por la energía estimada (×0.75–×1.5). Orden de filtros:
guardia central de alergias → preferencia vegetariana → restricciones →
catálogo del país. Una comida no apta se reporta con sus motivos, nunca se
sirve en silencio. Nutrición por comida: suma solo de ingredientes con perfil
verificable usable en su base; el resto se nombra como N/D. Incluye
sustituciones cuando un ingrediente es rechazado.

## 4. Compras y despensa
`shoppingFromPlans` agrega las necesidades del hogar, descuenta existencias de
la despensa (marcando cobertura parcial/total) y evita duplicados; desde Menús
se genera la lista con el botón "Generar compras del hogar" (la guardia de
alergias del provider sigue aplicando). Enlace a establecimientos cercanos por
Google Places (sin clave: estado `not_configured`, sin inventar resultados).

## 5. Gemini como asistente nutricional
Sin cambios de arquitectura: los cinco consentimientos siguen siendo
independientes y por defecto desactivados; el modelo nunca aporta cifras
nutricionales (USDA es la única fuente numérica). Novedad fase 18: las
restricciones culturales viajan al servidor (`restrictions` opcional en
`aiMemberInput`) y `validateMenuSuggestions`/`validateShoppingSuggestions`
las re-aplican en la validación posterior, igual que alergias y vegetarianismo:
una respuesta del modelo que viole una restricción se descarta y se reporta.

## 6. Experiencia internacional
El plan usa el catálogo filtrado por el país del perfil, idioma ES/EN en toda
la UI nueva, y las preferencias de unidades/moneda existentes. Sin cambios de
formato de datos previos.

## 7. Validación
- `pnpm check` ✔ · `pnpm lint` ✔ (1 warning preexistente en foods.tsx)
- `pnpm test` ✔ 146 passed | 1 skipped (nuevos: requirements 11, menu-plan 10,
  restricción en validación IA 1)
- `pnpm build` ✔

## Limitaciones
- Claves de servidor siguen sin configurar en este workspace (USDA/Places/Gemini
  `not_configured`); la estimación nutricional es local y transparente, los
  valores verificados por alimento dependen del catálogo local y de USDA si
  hay clave.
- El catálogo local es pequeño (3 comidas): el motor lo degrada con honestidad
  (N/D por ingrediente), no rellena con datos inventados.
- Restricciones culturales: solo se refuerzan reglas conocidas (halal/kosher,
  vegan, sin cerdo); texto libre desconocido no rechaza nada y se muestra tal cual.
- No verificado en dispositivo físico (cámara/render); validado por tests y build.
