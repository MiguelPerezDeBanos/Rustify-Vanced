# Rustify Vanced

> **Aviso legal / Legal Notice:** Rustify Vanced es un proyecto open-source independiente bajo licencia **MIT**. **No** está afiliado, patrocinado ni respaldado por Spotify AB, Google LLC ni YouTube.  
> Esta aplicación **no distribuye binarios ni assets con copyright de terceros**, **no bloquea anuncios**, **no elude DRM (Widevine/FairPlay)** y **no desbloquea suscripciones de pago**. Todo el contenido se reproduce respetando el plan oficial y las condiciones del servicio que utilice el usuario.

Cliente móvil open-source con núcleo en **Rust** y personalización estilo **Spicetify** para **Android** (GeckoView + WebExtension nativa + Spicetify Marketplace) e **iOS** (app SwiftUI nativa instalable vía AltStore / SideStore / Sideloadly).

---

## Capturas

<table>
<tr>
<td align="center"><img src="docs/screenshots/home.webp" width="220" alt="Inicio"><br>Inicio</td>
<td align="center"><img src="docs/screenshots/search.webp" width="220" alt="Buscar"><br>Buscar</td>
<td align="center"><img src="docs/screenshots/album.webp" width="220" alt="Álbum"><br>Álbum</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/player.webp" width="220" alt="Reproductor"><br>Reproductor</td>
<td align="center"><img src="docs/screenshots/player-menu.webp" width="220" alt="Menú del reproductor"><br>Menú del reproductor</td>
<td align="center"><img src="docs/screenshots/store.webp" width="220" alt="Tienda de Spicetify"><br>Tienda de Spicetify</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/plugins.webp" width="220" alt="Plugins"><br>Plugins</td>
<td align="center"><img src="docs/screenshots/themes.webp" width="220" alt="Temas"><br>Temas</td>
<td align="center"><img src="docs/screenshots/playlist.webp" width="220" alt="Playlist"><br>Playlist</td>
</tr>
</table>

---

## Características

### Android (`android/` + `rust-core/`)
- **Motor Mozilla GeckoView (Rust/C++)**: reproducción Widevine oficial de `open.spotify.com` con soporte de audio en segundo plano, controles de pantalla de bloqueo, `AudioFocus` (pausa en llamadas) y pausa automática al desconectar auriculares.
- **Spicetify real en el móvil**:
  - **Spicetify Marketplace en vivo** (plugins, temas multi-esquema `color.ini` y snippets comunitarios con la lista negra de seguridad oficial y caché en disco).
  - **16 temas integrados** + editor de paleta `#HEX` + traductor automático de selectores CSS de escritorio → web (`css_compat.rs`).
  - **API `window.Spicetify` compatible** (`Platform`, `Player`, `URI`, `CosmosAsync`, `PopupModal`, `Menu`, `Topbar`, `Playbar`, `ContextMenu`, `React`/`ReactDOM`) con hoja táctil de **Acciones de plugins** y **Modo Seguro**.
- **UX móvil nativa**:
  - Mini-reproductor flotante con gestos (deslizar lateral para cambiar canción, hacia arriba para expandir) y reproductor a pantalla completa teñido por la carátula.
  - **Spicy Lyrics** (letras karaoke sincronizadas + LRCLIB), **Bucle A-B**, **Temporizador de apagado**, **Velocidad y Pitch (`0.5x–2.0x`)** y **Ecualizador Android + Bass Boost**.
  - Deep links (`open.spotify.com` y `spotify:`) sin cortar la reproducción.
- **Auto-actualización por GitHub Releases** con verificación **SHA-256**.

### iOS (`ios/`)
- **App nativa en SwiftUI** compilada automáticamente como **`.ipa` sin firmar** en cada GitHub Release (`macos-15` + XcodeGen).
- **Motor de temas Spicetify (`color.ini`)**: los mismos 16 temas integrados + buscador e instalador de temas del **Spicetify Marketplace** en vivo + editor de acento, radio y animaciones de carátula.
- **Reproductor estilo Demus + controles Pro**:
  - Catálogo abierto (**Audius** con audio nativo `AVPlayer` en segundo plano y pantalla de bloqueo), importador de **archivos locales** (`.mp3`, `.m4a`, `.flac`, `.wav`), reproductor oficial embebido **YouTube IFrame** y **Spicy Lyrics** (LRCLIB).
  - Importador de playlists públicas por enlace, **Temporizador de apagado**, **Bucle A-B**, **Velocidad (`0.5x–2.0x`)** y modo **Spotify Web + Spicetify** (para gestión de listas y control remoto vía Spotify Connect).
  - *Nota técnica sobre iOS*: iOS impone WebKit (`WKWebView`), que no incluye Google Widevine DRM; por eso la reproducción directa en iPhone usa el motor nativo SwiftUI (Audius / archivos locales / YouTube IFrame oficial) mientras el modo Web + Spicetify sirve para gestionar tu cuenta y controlar dispositivos por Spotify Connect.

---

## Instalación

Descarga el archivo correspondiente desde la pestaña **[Releases](https://github.com/MiguelPerezDeBanos/Rustify-Vanced/releases)**:

### Android
1. Descarga `RustifyVanced-vX.Y.Z-arm64.apk`.
2. Instálalo en tu móvil Android 8.0+ (`arm64-v8a`).
3. Las actualizaciones futuras se pueden instalar directamente desde **Spicetify → Ajustes → Actualizaciones**.

### iPhone (iOS 16+)
1. Descarga `RustifyVanced-vX.Y.Z-iOS-unsigned.ipa` desde Releases.
2. Instálalo con tu Apple ID gratuito usando **[AltStore](https://altstore.io/)**, **[SideStore](https://sidestore.io/)** o **[Sideloadly](https://sideloadly.io/)**.
3. En el iPhone, ve a **Ajustes → General → Gestión de dispositivos y VPN** y confía en tu perfil de desarrollador.

---

## Compilación desde el código fuente

### Android (Windows / Linux / macOS)
Requisitos: Rust (`aarch64-linux-android`), Android NDK r27c, JDK 17/21 y Android SDK.

```powershell
# Windows
.\build-apk.ps1
```

```bash
# Linux / macOS
cd rust-core && cargo ndk -t arm64-v8a -o ../android/app/src/main/jniLibs build --release
cd ../android && ./gradlew assembleRelease
```

### iOS (macOS / GitHub Actions)
Requisitos: macOS con Xcode 16+ y `xcodegen`.

```bash
cd ios
xcodegen generate
xcodebuild archive -project RustifyVanced.xcodeproj -scheme RustifyVanced \
  -configuration Release -sdk iphoneos -archivePath build/RustifyVanced.xcarchive \
  CODE_SIGN_IDENTITY="" CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=NO
```

---

## Contribuir y Licencias

- Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un Pull Request. **No se aceptan** PRs de bloqueo de anuncios, elusión de DRM o desbloqueo de funciones de pago.
- Licencia del proyecto: **[MIT](LICENSE)**.
- Créditos y licencias de terceros (Spotiboost MIT, Mozilla GeckoView MPL-2.0, Spicetify Marketplace, LRCLIB, Audius): **[THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES)**.
