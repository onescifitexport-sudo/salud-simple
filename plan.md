# Plan de implementación — Salud Simple

## Enfoque aprobado

Construir sobre el starter administrado Expo Router / React Native / TypeScript ya inicializado por WebDev. La app será una experiencia móvil bilingüe ES/EN con navegación integrada y diseño basado en los dos sistemas visuales y las pantallas móviles del ZIP. La primera entrega será una demo realmente utilizable con estado guardado en el dispositivo; no afirmará que Firebase, Gemini, lector de códigos, cámara, precios en vivo, sincronización o mapas estén conectados. Datos de nutrición/precio incluidos como ejemplo se identificarán como muestra, referencia o estimación y se distinguirán de los verificados/no disponibles.

## Alcance funcional

- Cinco áreas primarias: Inicio, Alimentos, Compras, Check-in y Perfil; enlaces contextuales a Menús, Escáner, Comparador, Detalle de alimento y Asistente desde las áreas relevantes.
- Inicio: saludo cálido, resumen del día y accesos directos a menú, lista, check-in, alimentos y asistente.
- Menús: tres comidas visuales del material (yogur con frutos rojos y nueces; salmón con quinoa; pollo con camote y hojas verdes), selector de porciones 1×/2×/4× y acción que agrega ingredientes a la lista local, fusionándolos por nombre normalizado. La foto generada del tercer plato usa la ruta pública de almacenamiento proporcionada por la plataforma y mantiene fallback ilustrado cuando no carga.
- Compras: cinco categorías, añadir/revisar artículos, selector de tamaño familiar, progreso de presupuesto con datos demo etiquetados, confirmar compra, deshacer última acción y optimización que presenta alternativas de ejemplo, sin inventar ahorro como hecho de mercado.
- Check-in: energía, vasos de agua, descanso y microhábitos con registro del día persistido localmente; tono de cero culpa.
- Alimentos: exploración y búsqueda de una ficha de alimento de muestra, interpretación con fuente/estado visible, comparación y ruta de escaneo demostrativa; no solicitará permisos de cámara ni insinuará lectura real de códigos.
- Perfil: idioma ES/EN, contexto familiar editable de forma sencilla, preferencias/restricciones claramente separadas de alergias, y controles de privacidad y borrado de datos locales.
- Asistente: interfaz contextual con accesos a comidas, compras, hábitos, lectura de etiqueta, semana y bienestar; identifica respuestas como ejemplos locales en preparación, sin llamar Gemini ni simular que hay una conexión.

## Arquitectura y archivos

- `app/(tabs)/_layout.tsx`: barra inferior de cinco destinos primarios y comportamiento/íconos coherentes con el tema.
- `app/(tabs)/index.tsx`, `foods.tsx`, `shopping.tsx`, `checkin.tsx`, `profile.tsx`: pantallas principales de uso con componentes React Native, adaptadas a anchura móvil y desplazamiento vertical.
- `app/menus.tsx`, `scanner.tsx`, `food-detail.tsx`, `comparison.tsx`, `assistant.tsx`: flujos secundarios accesibles por acciones desde las pestañas; Stack mantiene el contexto y la navegación de regreso.
- `components/salud/`: encabezado, tarjetas, chips, controles, avisos de procedencia y componentes visuales compartidos; mantener el árbol y los adapters del starter, sin sustituir Expo ni usar DOM en rutas nativas.
- `lib/salud/`: diccionario ES/EN, tipos/modelos de dominio, catálogo de demo y reglas comprobables, persistencia AsyncStorage con inicialización segura y actualización optimista, utilidades de fusión de compras y transiciones de check-in.
- `assets/images/`: marca/ícono de app y recursos de platos reutilizados del ZIP; la tercera foto usa almacenamiento gestionado, con fallback local ilustrado. La identidad nativa se actualiza en iconos de launcher/adaptive/splash/favicon y en `app.config.ts`.
- `plan.md` y `TODO.md`: decisiones aceptadas y seguimiento por resultados.

No se agregarán dependencias salvo necesidad demostrable. No se habilitarán integraciones externas ni se guardarán secretos en el cliente. El backend/API del starter se conserva, pero las pantallas demo no lo invocan ni interpretan su mera presencia como una integración.

## Diseño

### Dirección elegida

Apple-style dark wellness del sistema visual `salud_simple_design_system.md`, con recursos de las pantallas Salud Simple del ZIP y patrones útiles del sistema Entrenador Personal Pro solo donde sean compatibles. Base negra/obsidiana, superficies de vidrio oscuro, verde esmeralda `#30D158`, azul cielo `#64D2FF`, alto contraste, ritmo táctil y espacios amplios para uso con una mano.

- **Movimiento:** wellness digital Apple-inspired, cálido y sobrio, sin estética clínica ni gamificada.
- **Principios:** claridad antes que datos; decisiones reversibles; cero culpa; procedencia explícita y seguridad familiar visible.
- **Color:** negro `#000000` para dar calma, superficies `#0D0F14`/`#161922`, texto claro; verde `#30D158` para acciones/estado favorable, azul `#64D2FF` para contexto/enlaces, amarillo `#FFD60A` y rojo `#FF453A` reservados para avisos alimentarios, nunca para avergonzar.
- **Paradigma de layout:** flujo vertical móvil con encabezados de contexto, tarjetas horizontales anchas, barra inferior fija; botones grandes y controles de una mano, no dashboard denso en cuadrícula.
- **Motivos:** marca semilla/hoja simple, chips tipo cápsula y trazos finos/gradientes de esmeralda en indicadores de progreso.
- **Interacción y movimiento:** controles accesibles con retroalimentación breve, transiciones de estado suaves (~150 ms), conservar visible el resultado (por ejemplo, artículo añadido o check-in guardado), evitar animación ornamental o presión por rachas.
- **Tipografía:** jerarquía de sistema legible inspirada en Inter; SF Pro/system en iOS, Roboto/system en Android y sans-serif de sistema en Web, títulos semibold con tracking compacto y cuerpo regular con interlineado amplio. Etiquetas y valores usarán tamaños diferenciados y contraste AA como objetivo.
- **Esencia:** bienestar y compras cotidianas para personas y familias reales, explicado sin culpa ni claims mágicos; personalidad clara, amable y confiable.
- **Voz:** titular breve, útil y afirmativo; microcopy sencillo, español latinoamericano por defecto y alternativa inglesa completa. Ejemplos: “Un paso sencillo también cuenta.” y “Tu lista, a tu ritmo.”
- **Marca:** logotipo geométrico propio de semilla/hoja con gesto de corazón, sin texto en icono de launcher; esmeralda `#30D158` como color de marca.

## Flujo de desarrollo

Mantener Expo Router y TypeScript del starter. Definir el modelo de estado local central y traducciones compartidas, crear componentes comunes, después rutas de pestañas y flujos secundarios. Conservar separados alergias confirmadas y preferencias; usar una sola fuente local para contexto, escala y lista. Ejecutar checks TypeScript/lint y tests de lógica de persistencia/lista/check-in; arrancar/verificar API y Metro con los comandos administrados ya declarados para que Preview pueda mostrar el bundle. No hacer un checkpoint ni publicación hasta revisar los cambios completos y confirmar el estado canónico de Git.
