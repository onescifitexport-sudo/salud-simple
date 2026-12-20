# Política de privacidad — Salud Simple (versión 1)

Fecha de entrada: 2026-12-11. Responsable: el titular de la instalación de Salud Simple. Contacto: el canal de soporte de la instalación.

## Qué datos guardamos y dónde
- **En tu dispositivo**: nombre del perfil, país, preferencias, miembros del hogar, alergias, restricciones, diario de comidas, despensa, lista de compras, bienestar y consentimientos de IA. En iOS/Android se guardan cifrados con el almacén seguro del sistema (`expo-secure-store`). En la versión web quedan en `localStorage`/IndexedDB del navegador y **no** se cifran en reposo; esa limitación es técnica de esta versión.
- **En el servidor, solo si activas la sincronización**: una copia del estado de salud y del diario, asociada a tu cuenta OAuth, para restaurarla en otro dispositivo. El servidor no recibe datos si la sincronización está desactivada.
- **Registro de auditoría del servidor**: inicio y cierre de sesión, rotación de sesión, consentimientos de IA e IA usada (sin contenido de los mensajes). Se conserva mientras exista la cuenta y se borra con ella.

## Finalidades y base
- Nutrición, lista de compras, despensa y diario: ejecución del servicio que pides.
- Sincronización: tu activación expresa.
- IA (asistente, etiquetas, menús, compras, bienestar): tu consentimiento independiente por finalidad, desactivado por defecto. Puedes retirarlo en Perfil.
- Open Food Facts y USDA: consulta puntual que inicias tú; el aviso correspondiente aparece antes.

## Servicios externos y minimización
- **Open Food Facts** (openfoodfacts.org): recibe solo el código de barras.
- **USDA FoodData Central**: recibe solo el término de búsqueda del alimento.
- **Google Places**: recibe el texto de búsqueda de comercios.
- **Google Gemini**: recibe tu mensaje; si activas el contexto familiar, alias («Persona 1») y listas de alergias/restricciones sin nombres reales; en lectura de etiquetas, el texto pegado o un **recorte central** de la foto reducido a 1024 px. El servidor elimina correos y teléfonos del resumen familiar antes de enviarlo. No enviamos tu nombre, correo, identificador de cuenta ni historial completo.
- No vendemos datos ni los usamos para publicidad. No hay analítica de terceros en el código.

## Conservación y eliminación
- Datos locales: hasta que pulses «Borrar datos» en Perfil o desinstales la app.
- Datos de servidor: hasta que elimines la cuenta. «Eliminar mi cuenta y todos mis datos» borra en una sola operación la cuenta, la copia sincronizada, tus consentimientos y el registro de auditoría asociado, y después limpia los datos locales del dispositivo. La acción es irreversible.
- Una persona administradora puede limpiar registros huérfanos sin duración de cuenta asociada.

## Tus derechos
Acceso y portabilidad: `sync.exportData` devuelve tu copia. Rectificación: editable en la app. Supresión: «Eliminar mi cuenta». Oposición/retirada: desactiva cada consentimiento en Perfil. Puedes presentar una reclamación ante la autoridad de protección de datos de tu país.

## Menores y datos sensibles
La app puede contener datos de salud y alergias de menores del hogar bajo responsabilidad de la persona adulta usuaria. No está dirigida a menores que se registren solos.

## Seguridad
Sesiones con caducidad máxima de 30 días, rotación de token y revocación al cerrar sesión; TLS en producción; cookies `HttpOnly`, `SameSite=Lax` y `Secure` cuando el acceso es HTTPS directo o tras proxy de confianza configurado; límites de tasa; validación estricta de la sincronización. Ningún sistema es infalible: si detectas un incidente, contacta con el soporte de la instalación.

## Cambios
Si esta política cambia se incrementa la versión y la app pedirá aceptarla de nuevo; las aceptaciones quedan registradas con finalidad y versión.
