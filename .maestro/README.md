# Pruebas E2E con Maestro — Salud Simple

Flujos versionados para Maestro (validados con **Maestro 2.0.0**). Cubren las
15 áreas de la Fase 15 sin usar cuentas ni datos personales reales: escriben
solo valores de ejemplo evidentes en el almacenamiento local del dispositivo
de prueba.

| Flujo | Áreas |
|---|---|
| `01-launch-navigation.yaml` | 1. Inicio y navegación |
| `02-profile-preferences-consents.yaml` | 2. Perfil · 3. Consentimientos IA |
| `03-foods-detail-comparison.yaml` | 4. Alimentos y detalle · 5. Comparador |
| `04-scanner.yaml` | 6. Escáner (alternativa manual + código no válido) |
| `05-locator.yaml` | 7. Localizador Google Places |
| `06-shopping-menus.yaml` | 8. Compras · 9. Menús |
| `07-assistant.yaml` | 10. Asistente Gemini |
| `08-checkin-history.yaml` | 11. Check-in · 12. Historial y gráficas · 13. Objetivos · 14. Exportación |
| `09-sync-logout.yaml` | 15. Sincronización y logout |

## Cómo ejecutar

Requiere un **dispositivo físico Android/iOS o un emulador** con la app
instalada (build de desarrollo de Expo con el `appId`
`space.manus.saludapp.t132728761931367`) y Maestro instalado:

```bash
maestro test .maestro/           # todos los flujos
maestro test .maestro/01-launch-navigation.yaml   # uno solo
```

Notas de entorno:

- **Cámara (área 6):** en un dispositivo real el primer acceso solicita el
  permiso de cámara; responde con `tapOn: { text: "Permitir" }`. La
  `CameraView` real solo se ejercita con cámara física o emulador con cámara
  virtual. El flujo incluye la alternativa manual, que no necesita cámara.
- **Servicios reales:** USDA, Google Places y Gemini dependen de claves solo
  en el servidor (`USDA_FDC_API_KEY`, `GOOGLE_MAPS_API_KEY`,
  `GEMINI_API_KEY`). Sin clave configurada, el comportamiento correcto —y el
  que el flujo verifica— es el estado «sin configuración», nunca resultados
  inventados ni una conexión simulada.
- **Gemini (área 10):** sin el consentimiento del asistente activado, la
  respuesta es el ejemplo local etiquetado como tal. Con consentimiento y
  clave en el servidor, la burbuja real se etiqueta «Gemini»; verifícalo en
  la captura del dispositivo.

## Estado de validación en esta fase

Los 9 flujos fueron validados con el parser de Maestro 2.0.0 instalado en el
entorno de trabajo: los nueve superan la validación de sintaxis y comandos y
se detienen únicamente en el control de dispositivo («Not enough devices»),
porque el entorno no dispone de emulador ni dispositivo físico. **Ningún
flujo se ejecutó contra la app**: no se afirma ninguna ejecución E2E exitosa
en esta fase. La evidencia de esta fase es la auditoría visual web y la
batería `pnpm check / lint / test / build` (ver `docs/fase15/FASE15-REPORT.md`).
