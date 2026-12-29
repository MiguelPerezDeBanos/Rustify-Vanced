# Contribuir a Rustify Vanced

¡Gracias por ayudar a mantener y mejorar este proyecto open-source!

## Política estricta del repositorio (obligatoria)

Para mantener el repositorio sano, legal y disponible para toda la comunidad en GitHub, **NO se aceptarán Pull Requests ni Issues** que incluyan o soliciten:
- Bloqueadores de anuncios o scripts para saltar publicidad.
- Elusión de DRM (Widevine, FairPlay u otros sistemas de protección).
- Desbloqueo de funciones de suscripción de pago sin cuenta válida.
- Descargadores de flujos protegidos o redistribución de binarios/assets con copyright de terceros.

## Cómo contribuir

1. Haz un fork del repositorio y crea una rama descriptiva (`fix/...`, `feat/...`).
2. Antes de abrir un PR:
   - En `rust-core/`: ejecuta `cargo test` y asegúrate de que todos los tests pasan sin warnings.
   - En `android/app/src/main/assets/spicetify_ext/`: valida sintaxis JS (`node --check *.js`).
   - En `android/`: compila `./gradlew assembleRelease`.
   - En `ios/`: verifica compilación con `xcodegen generate` y `xcodebuild` (el workflow de GitHub Actions también valida iOS automáticamente).
3. Nunca subas archivos `.jks`, `.keystore`, `.env`, tokens ni binarios compilados (`.apk`, `.ipa`, `.so`).

Al contribuir, aceptas que tus aportaciones se licencien bajo la misma licencia **MIT** del proyecto ([LICENSE](LICENSE)).
