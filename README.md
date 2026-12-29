<div align="center">

<img src="ios/RustifyVanced/Assets.xcassets/AppIcon.appiconset/icon-1024.png" width="96" alt="Icono de Rustify Vanced">

# Rustify Vanced

Spotify Web adaptado a móvil, con temas y plugins de Spicetify.

[![Última versión](https://img.shields.io/github/v/release/MiguelPerezDeBanos/Rustify-Vanced?label=versi%C3%B3n&color=CBA6F7)](https://github.com/MiguelPerezDeBanos/Rustify-Vanced/releases/latest)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-CBA6F7)](LICENSE)
![Android 8+](https://img.shields.io/badge/Android-8%2B-CBA6F7)
![iOS 16+](https://img.shields.io/badge/iOS-16%2B%20(experimental)-CBA6F7)

[**Descargar para Android**](https://github.com/MiguelPerezDeBanos/Rustify-Vanced/releases/latest) &nbsp;|&nbsp; [iPhone](#iphone) &nbsp;|&nbsp; [Aviso legal](#aviso-legal) &nbsp;|&nbsp; [Privacidad](#privacidad)

</div>

> [!IMPORTANT]
> Proyecto independiente, sin relación con Spotify AB, Google, YouTube, Apple ni Mozilla. No bloquea anuncios, no elude DRM, no descarga música y no desbloquea funciones de pago.

## Capturas

<table>
<tr>
<td align="center"><img src="docs/screenshots/home.webp" width="230" alt="Pantalla de inicio"><br>Inicio</td>
<td align="center"><img src="docs/screenshots/search.webp" width="230" alt="Resultados de búsqueda"><br>Buscar</td>
<td align="center"><img src="docs/screenshots/player.webp" width="230" alt="Reproductor a pantalla completa"><br>Reproductor</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/album.webp" width="230" alt="Página de un álbum"><br>Álbum</td>
<td align="center"><img src="docs/screenshots/playlist.webp" width="230" alt="Página de una lista"><br>Lista</td>
<td align="center"><img src="docs/screenshots/player-menu.webp" width="230" alt="Menú del reproductor"><br>Menú del reproductor</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/store.webp" width="230" alt="Tienda de plugins y temas"><br>Tienda</td>
<td align="center"><img src="docs/screenshots/plugins.webp" width="230" alt="Plugins instalados"><br>Plugins</td>
<td align="center"><img src="docs/screenshots/themes.webp" width="230" alt="Selector de temas"><br>Temas</td>
</tr>
</table>

Capturas de Android tomadas en un emulador, con la reproducción simulada. Las portadas y fotografías pertenecen a sus titulares y solo ilustran la interfaz.

## Qué hace

| | Android | iPhone (experimental) |
|---|---|---|
| Base | Spotify Web en Mozilla GeckoView | App SwiftUI propia |
| Música | La de tu cuenta de Spotify, con sus anuncios y límites | Catálogo abierto de Audius, archivos tuyos y reproductor oficial de YouTube |
| Spotify | Interfaz completa adaptada a táctil | Solo web, para gestionar listas; WebKit no reproduce su audio |
| Temas de Spicetify | 16 incluidos y los de la tienda | 16 incluidos y los de la tienda (colores) |
| Plugins de Spicetify | Sí, con [límites](#compatibilidad-de-plugins) | No |
| Letras sincronizadas, temporizador, bucle A-B, velocidad | Sí | Sí |
| Ecualizador | Sí | No |

### Compatibilidad de plugins

La app reproduce buena parte de la API `window.Spicetify` de escritorio: reproductor, cola, listas, biblioteca, menús y GraphQL. Los plugins que dependen de funciones exclusivas del cliente de escritorio no funcionan, y los de bloqueo de anuncios o suscripción no tienen soporte: esas rutas están cerradas a propósito. Si un plugin da problemas, activa **Modo seguro** en Spicetify → Plugins.

## Instalación

### Android

1. Descarga `RustifyVanced-vX.Y.Z-arm64.apk` de la [última versión](https://github.com/MiguelPerezDeBanos/Rustify-Vanced/releases/latest).
2. Ábrelo y permite la instalación. Necesitas Android 8 o posterior de 64 bits (arm64).
3. Las siguientes versiones se instalan desde **Spicetify → Ajustes → Actualizaciones**.

Cada versión incluye `SHA256SUMS.txt` para comprobar la descarga.

### iPhone

La versión de iOS es **experimental**. Si la última versión incluye un archivo `.ipa`, fírmalo e instálalo con tu propio Apple ID mediante [AltStore](https://altstore.io/), [SideStore](https://sidestore.io/) o [Sideloadly](https://sideloadly.io/). Con una cuenta gratuita de Apple hay que renovar la firma cada 7 días. Si no lo incluye, puedes [compilarla](#ios-macos).

## Aviso legal

- **Sin afiliación.** Spotify es una marca de Spotify AB; YouTube, de Google LLC. Los nombres se usan solo para describir compatibilidad. La app no es un producto oficial ni está aprobada por ellos.
- **Sin elusión.** No se aceptan funciones para bloquear anuncios, saltarse DRM, descargar audio protegido ni obtener funciones de pago.
- **Condiciones de cada servicio.** Necesitas tu propia cuenta y aceptas sus condiciones. Las de Spotify restringen modificar su servicio, y un cliente no oficial como este puede contravenirlas y afectar a tu cuenta. Léelas y decide si quieres usarlo: la responsabilidad es tuya.
- **Contenido de terceros.** Música, portadas y letras pertenecen a sus titulares. Este repositorio no aloja canciones ni letras.
- **Sin garantía.** El software se ofrece tal cual, según la [licencia MIT](LICENSE).

¿Eres titular de derechos y ves algo que deba corregirse? Abre un [issue](https://github.com/MiguelPerezDeBanos/Rustify-Vanced/issues) y se revisará.

## Privacidad

El proyecto no tiene servidores propios, ni analítica, ni publicidad propia. Tu sesión de Spotify se inicia en la web de Spotify y se guarda en tu dispositivo. La app se conecta a:

| Servicio | Para qué | Qué recibe |
|---|---|---|
| Spotify | Usar Spotify Web | Lo mismo que en un navegador, incluidas sus cookies |
| LRCLIB | Buscar letras | Título, artista y duración de la canción |
| GitHub | Tienda, temas, plugins y actualizaciones | Tus búsquedas en la tienda y, si lo configuras, tu token |
| Audius (iOS) | Catálogo abierto | Búsquedas y reproducciones |
| YouTube (iOS) | Vídeos que abras | Lo que recoge su reproductor oficial |

Todos ven tu dirección IP, como cualquier web.

> [!WARNING]
> Los plugins son código de terceros que se ejecuta dentro de tu sesión de Spotify. Instala solo los que te merezcan confianza. Pueden conectarse a otros servicios.

## Compilar

### Android

Necesitas Rust con el destino `aarch64-linux-android`, NDK r27c, JDK 17 o 21 y Android SDK.

```powershell
# Windows
.\build-apk.ps1
```

```bash
# Linux o macOS, con cargo-ndk
cd rust-core && cargo ndk -t arm64-v8a -o ../android/app/src/main/jniLibs build --release
cd ../android && ./gradlew assembleRelease
```

### iOS (macOS)

Necesitas Xcode 16 y [XcodeGen](https://github.com/yonaskolb/XcodeGen).

```bash
cd ios
xcodegen generate
xcodebuild archive -project RustifyVanced.xcodeproj -scheme RustifyVanced \
  -configuration Release -sdk iphoneos -archivePath build/RustifyVanced.xcarchive \
  CODE_SIGN_IDENTITY="" CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=NO
```

Para compilarla en GitHub Actions, copia `ci/ios.yml` a `.github/workflows/ios.yml`.

## Contribuir y licencias

Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un pull request.

El código propio tiene [licencia MIT](LICENSE). La app incluye o adapta Spotiboost (MIT), Mozilla GeckoView (MPL 2.0), AndroidX y Kotlin (Apache 2.0) y varias bibliotecas de Rust. Los avisos completos están en [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).
