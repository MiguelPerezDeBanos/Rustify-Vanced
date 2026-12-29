package com.rustify.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.Login
import androidx.compose.material.icons.outlined.Backup
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Extension
import androidx.compose.material.icons.outlined.GraphicEq
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.PhoneAndroid
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.SystemUpdate
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.rustify.app.BuildConfig
import com.rustify.app.bridge.RustCore
import com.rustify.app.model.SpicetifyDesktopConfig
import com.rustify.app.model.SpicetifyExtensionItem
import com.rustify.app.model.SpicetifySnippetsConfig
import com.rustify.app.model.SpicetifyThemeItem
import com.rustify.app.model.UpdateInfo
import com.rustify.app.player.NativeAudioFx
import com.rustify.app.ui.theme.parseHexColor
import com.rustify.app.updater.ApkInstaller
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

private enum class Page(val title: String, val hint: String = "", val icon: ImageVector? = null) {
    Shop("Tienda"),
    Themes("Temas"),
    Plugins("Plugins"),
    Settings("Ajustes"),
    Look("Apariencia", "Reproductor, listas, letra y bordes", Icons.Outlined.PhoneAndroid),
    Sound("Sonido", "Velocidad, tono y temporizador", Icons.Outlined.GraphicEq),
    Account("Cuenta", "Iniciar o cerrar sesión en Spotify", Icons.Outlined.PersonOutline),
    Code("CSS y JavaScript", "Tu propio código sobre Spotify", Icons.Outlined.Code),
    Backup("Copia de seguridad", "Llevar tu configuración a otro móvil", Icons.Outlined.Backup),
    Update("Actualizaciones", "Rustify ${BuildConfig.VERSION_NAME}", Icons.Outlined.SystemUpdate)
}

private val TABS = listOf(Page.Shop, Page.Themes, Page.Plugins, Page.Settings)
private val SETTINGS = listOf(Page.Look, Page.Sound, Page.Account, Page.Code, Page.Backup, Page.Update)

@Composable
fun SpicetifyMarketplaceDrawer(
    themes: List<SpicetifyThemeItem>,
    config: SpicetifyDesktopConfig,
    availableUpdate: UpdateInfo?,
    onClose: () -> Unit,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit,
    onReloadThemes: () -> Unit,
    onReloadPage: () -> Unit,
    onGoLogin: () -> Unit,
    onClearCookies: () -> Unit,
    onToggleBackgroundAudio: (Boolean) -> Unit,
    onToggleDesktopMode: (Boolean) -> Unit,
    onOpenPluginActions: () -> Unit,
    onOpenExternalUrl: (String) -> Unit,
    onSendSleepTimer: (Int, Boolean) -> Unit
) {
    var page by rememberSaveable { mutableStateOf(Page.Shop) }
    var notice by remember { mutableStateOf<String?>(null) }
    var needsReload by rememberSaveable { mutableStateOf(false) }

    val theme = themes.find { it.id == config.themeId } ?: themes.firstOrNull()
    val accent = parseHexColor(config.customAccentHex) ?: theme?.accentHex?.let(::parseHexColor) ?: Color(0xFF1DB954)
    val bg = parseHexColor(config.customMainHex) ?: theme?.mainHex?.let(::parseHexColor) ?: Color(0xFF121212)
    val card = parseHexColor(config.customCardHex) ?: theme?.cardHex?.let(::parseHexColor) ?: Color(0xFF181818)
    val text = theme?.textHex?.let(::parseHexColor) ?: Color.White
    val raised = text.copy(alpha = 0.09f).compositeOver(bg)
    val dim = readableOn(theme?.subtextHex?.let(::parseHexColor) ?: Color(0xFFB3B3B3), text, listOf(bg, card, raised))

    LaunchedEffect(notice) {
        if (notice != null) {
            delay(3500)
            notice = null
        }
    }
    BackHandler(page !in TABS) { page = Page.Settings }

    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = accent,
            onPrimary = if (accent.luminance() > 0.3f) Color.Black else Color.White,
            background = bg,
            surface = card,
            surfaceVariant = raised,
            onBackground = text,
            onSurface = text,
            onSurfaceVariant = dim,
            outline = dim.copy(alpha = 0.5f),
            error = Color(0xFFFF7B7B)
        ),
        typography = StudioType
    ) {
        CompositionLocalProvider(LocalContentColor provides text) {
            Box(Modifier.fillMaxSize().background(bg).clickable(interactionSource = null, indication = null) {}) {
                Column(Modifier.fillMaxSize()) {
                    TopBar(page, onBack = { page = Page.Settings }) {
                        needsReload = false
                        onReloadPage()
                        notice = "Recargando Spotify"
                    }
                    if (page in TABS) TabStrip(page) { page = it }

                    if (availableUpdate?.updateAvailable == true && page != Page.Update) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(accent.copy(alpha = 0.16f))
                                .clickable { page = Page.Update }
                                .padding(horizontal = Gutter, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Outlined.SystemUpdate, null, tint = accent, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(10.dp))
                            Text(
                                "Nueva versión v${availableUpdate.latestVersion} disponible · Toca para instalar",
                                style = MaterialTheme.typography.titleSmall,
                                color = accent,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    if (page == Page.Shop) {
                        MarketplaceTab(
                            config = config,
                            onConfigChanged = onConfigChanged,
                            onReloadThemes = onReloadThemes,
                            onNeedsReload = { needsReload = true },
                            onOpenExternalUrl = onOpenExternalUrl,
                            onStatus = { notice = it }
                        )
                    } else {
                        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 88.dp)) {
                            when (page) {
                                Page.Themes -> themesPage(themes, theme, config, onConfigChanged, onReloadThemes) { notice = it }
                                Page.Plugins -> pluginsPage(config, onConfigChanged, onOpenPluginActions, { needsReload = true }) { notice = it }
                                Page.Settings -> items(SETTINGS) { p ->
                                    LinkRow(p.title, p.hint, p.icon, trailing = {
                                        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }) { page = p }
                                }
                                Page.Look -> lookPage(config, onConfigChanged)
                                Page.Sound -> soundPage(config, onConfigChanged, onToggleBackgroundAudio, onSendSleepTimer) { notice = it }
                                Page.Account -> accountPage(config, onClose, onGoLogin, onClearCookies, onToggleDesktopMode)
                                Page.Code -> codePage(config, onConfigChanged, onReloadPage) { notice = it }
                                Page.Backup -> backupPage(config, onConfigChanged, onReloadThemes) { notice = it }
                                Page.Update -> updatePage(config, availableUpdate, onConfigChanged)
                                else -> Unit
                            }
                        }
                    }
                }

                val bar = notice ?: if (needsReload) "Recarga Spotify para terminar de quitar el plugin" else null
                if (bar != null) {
                    Row(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(text)
                            .heightIn(min = 48.dp)
                            .padding(start = 16.dp, end = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(bar, style = MaterialTheme.typography.bodyMedium, color = bg, modifier = Modifier.weight(1f).padding(vertical = 12.dp))
                        if (needsReload) {
                            Text(
                                "Recargar",
                                style = MaterialTheme.typography.labelLarge,
                                color = bg,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable(role = Role.Button) {
                                        needsReload = false
                                        notice = null
                                        onReloadPage()
                                    }
                                    .padding(horizontal = 12.dp, vertical = 14.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TopBar(page: Page, onBack: () -> Unit, onReload: () -> Unit) {
    val sub = page !in TABS
    Row(
        Modifier.fillMaxWidth().height(64.dp).padding(start = if (sub) 4.dp else Gutter, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (sub) {
            IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Volver a Ajustes") }
            Spacer(Modifier.width(4.dp))
        }
        Text(
            if (sub) page.title else "Rustify Vanced",
            style = MaterialTheme.typography.headlineSmall,
            modifier = Modifier.weight(1f).semantics { heading() }
        )
        IconButton(onClick = onReload, modifier = Modifier.size(48.dp)) { Icon(Icons.Outlined.Refresh, "Recargar Spotify") }
    }
}

@Composable
private fun TabStrip(current: Page, onSelect: (Page) -> Unit) {
    val colors = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp)) {
        TABS.forEach { p ->
            val on = p == current
            Column(
                Modifier
                    .weight(1f)
                    .selectable(on, role = Role.Tab) { onSelect(p) }
                    .height(48.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    Text(
                        p.title,
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = if (on) FontWeight.Bold else FontWeight.Medium),
                        color = if (on) colors.onBackground else colors.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Box(
                    Modifier
                        .width(36.dp)
                        .height(3.dp)
                        .clip(RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp))
                        .background(if (on) colors.primary else Color.Transparent)
                )
            }
        }
    }
    Box(Modifier.fillMaxWidth().height(1.dp).background(colors.surfaceVariant))
}

// ---------------------------------------------------------------- Temas

private fun LazyListScope.themesPage(
    themes: List<SpicetifyThemeItem>,
    active: SpicetifyThemeItem?,
    config: SpicetifyDesktopConfig,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit,
    onReloadThemes: () -> Unit,
    say: (String) -> Unit
) {
    if (active != null && active.schemeNames.size > 1) {
        item(key = "schemes") {
            StudioSection("Variantes de ${active.name}") {
                ChipRow(active.schemeNames.map { it to it }, active.scheme) { name ->
                    onConfigChanged(
                        config.copy(customThemes = config.customThemes.map { if (it.id == active.id) it.copy(scheme = name) else it }),
                        true
                    )
                }
            }
        }
    }
    item(key = "accents") { AccentPicker(config, onConfigChanged) }
    item(key = "themes") {
        var search by rememberSaveable { mutableStateOf("") }
        val shown = remember(themes, search) {
            val q = search.trim().lowercase(Locale.getDefault())
            if (q.isEmpty()) themes else themes.filter {
                it.name.lowercase(Locale.getDefault()).contains(q) ||
                    it.tagline.lowercase(Locale.getDefault()).contains(q)
            }
        }
        StudioSection("Temas (${shown.size})") {
            StudioField(
                value = search,
                onChange = { search = it },
                label = "Filtrar temas...",
                labelled = false,
                leading = Icons.Outlined.Search,
                onClear = { search = "" },
                modifier = Modifier.padding(horizontal = Gutter).padding(bottom = 14.dp)
            )
            Column(Modifier.padding(horizontal = Gutter), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                shown.chunked(2).forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        pair.forEach { t ->
                            ThemePreview(t, t.id == active?.id, Modifier.weight(1f)) {
                                onConfigChanged(
                                    config.copy(themeId = t.id, customAccentHex = "", customMainHex = "", customCardHex = "", customSidebarHex = ""),
                                    true
                                )
                                say("Tema ${t.name} aplicado")
                            }
                        }
                        if (pair.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
    }
    if (active != null && config.customThemes.any { it.id == active.id }) {
        item(key = "remove") {
            LinkRow("Quitar ${active.name}", "Vuelve al tema original", Icons.Outlined.Delete, MaterialTheme.colorScheme.error) {
                onConfigChanged(config.copy(customThemes = config.customThemes.filterNot { it.id == active.id }, themeId = themes.first().id), true)
                onReloadThemes()
                say("${active.name} quitado")
            }
        }
    }
    item(key = "palette") {
        Spacer(Modifier.height(16.dp))
        PaletteForm(config, onConfigChanged, say)
        ThemeImportForm(onConfigChanged, onReloadThemes, say)
    }
}

/** A tiny Rustify screen painted with the theme, so the choice is made by looking. */
@Composable
private fun ThemePreview(theme: SpicetifyThemeItem, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val bg = parseHexColor(theme.mainHex) ?: Color(0xFF121212)
    val card = parseHexColor(theme.cardHex) ?: Color(0xFF181818)
    val accent = parseHexColor(theme.accentHex) ?: Color(0xFF1DB954)
    val text = parseHexColor(theme.textHex) ?: Color.White
    val dim = parseHexColor(theme.subtextHex) ?: Color(0xFFB3B3B3)
    val block = text.copy(alpha = 0.12f).compositeOver(card)
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(12.dp)
    Column(modifier.selectable(selected, interactionSource = null, indication = null, role = Role.RadioButton, onClick = onClick)) {
        Column(
            Modifier
                .fillMaxWidth()
                .aspectRatio(1.25f)
                .border(if (selected) 2.dp else 1.dp, if (selected) colors.primary else colors.surfaceVariant, shape)
                .padding(if (selected) 4.dp else 1.dp)
                .clip(RoundedCornerShape(if (selected) 8.dp else 11.dp))
                .background(bg)
                .padding(10.dp)
        ) {
            Text("Aa", style = MaterialTheme.typography.titleMedium, color = text)
            Spacer(Modifier.height(6.dp))
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(3) { Box(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(4.dp)).background(block)) }
            }
            Spacer(Modifier.height(8.dp))
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(4.dp)).background(card).padding(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.width(44.dp).height(4.dp).clip(CircleShape).background(text))
                    Box(Modifier.width(28.dp).height(4.dp).clip(CircleShape).background(dim))
                }
                Box(Modifier.size(18.dp).clip(CircleShape).background(accent))
            }
        }
        Text(
            theme.name,
            style = MaterialTheme.typography.titleSmall,
            color = if (selected) colors.primary else colors.onBackground,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 8.dp)
        )
    }
}

private val ACCENTS = listOf(
    "#1DB954" to "Verde", "#CBA6F7" to "Lavanda", "#60CDFF" to "Azul", "#FF4D6D" to "Rojo", "#FACC15" to "Amarillo",
    "#00F5D4" to "Turquesa", "#FF8C42" to "Naranja", "#F472B6" to "Rosa", "#FFFFFF" to "Blanco"
)

@Composable
private fun AccentPicker(config: SpicetifyDesktopConfig, onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit) {
    val colors = MaterialTheme.colorScheme
    StudioSection("Color de acento") {
        LazyRow(contentPadding = PaddingValues(horizontal = 10.dp)) {
            item { AccentDot(null, "El del tema", config.customAccentHex.isBlank()) { onConfigChanged(config.copy(customAccentHex = ""), true) } }
            items(ACCENTS) { (hex, name) ->
                AccentDot(parseHexColor(hex) ?: colors.primary, name, config.customAccentHex.equals(hex, true)) {
                    onConfigChanged(config.copy(customAccentHex = hex), true)
                }
            }
        }
    }
}

@Composable
private fun AccentDot(color: Color?, name: String, selected: Boolean, onClick: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Box(
        Modifier
            .size(48.dp)
            .clip(CircleShape)
            .selectable(selected, role = Role.RadioButton, onClick = onClick)
            .semantics { contentDescription = name }
            .padding(5.dp)
            .border(2.dp, if (selected) colors.onBackground else Color.Transparent, CircleShape)
            .padding(4.dp)
            .clip(CircleShape)
            .background(color ?: colors.surfaceVariant),
        contentAlignment = Alignment.Center
    ) {
        if (color == null) Text("Auto", style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp, fontWeight = FontWeight.SemiBold), color = colors.onBackground, maxLines = 1, softWrap = false)
    }
}

@Composable
private fun PaletteForm(config: SpicetifyDesktopConfig, onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit, say: (String) -> Unit) {
    var accent by remember(config.customAccentHex) { mutableStateOf(config.customAccentHex) }
    var main by remember(config.customMainHex) { mutableStateOf(config.customMainHex) }
    var card by remember(config.customCardHex) { mutableStateOf(config.customCardHex) }
    var side by remember(config.customSidebarHex) { mutableStateOf(config.customSidebarHex) }
    val valid = listOf(accent, main, card, side).all { it.isBlank() || parseHexColor(it.trim()) != null }
    FoldRow("Colores a medida", "Escribe cada color en hexadecimal") {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            StudioField(accent, { accent = it }, "Acento", Modifier.weight(1f), "#1DB954")
            StudioField(main, { main = it }, "Fondo", Modifier.weight(1f), "#121212")
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            StudioField(card, { card = it }, "Tarjetas", Modifier.weight(1f), "#1E1E2E")
            StudioField(side, { side = it }, "Laterales", Modifier.weight(1f), "#000000")
        }
        if (!valid) Text("Usa seis cifras hexadecimales, como #1DB954.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MainButton("Aplicar colores", modifier = Modifier.weight(1f), enabled = valid) {
                onConfigChanged(
                    config.copy(customAccentHex = accent.trim(), customMainHex = main.trim(), customCardHex = card.trim(), customSidebarHex = side.trim()),
                    true
                )
                say("Colores aplicados")
            }
            QuietButton("Del tema", modifier = Modifier.weight(1f)) {
                onConfigChanged(config.copy(customAccentHex = "", customMainHex = "", customCardHex = "", customSidebarHex = ""), true)
                say("Colores del tema restaurados")
            }
        }
    }
}

@Composable
private fun ThemeImportForm(onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit, onReloadThemes: () -> Unit, say: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var ini by remember { mutableStateOf("") }
    var css by remember { mutableStateOf("") }
    FoldRow("Instalar tema desde un enlace", "Con su color.ini y su user.css") {
        StudioField(name, { name = it }, "Nombre")
        StudioField(ini, { ini = it }, "Enlace a color.ini")
        StudioField(css, { css = it }, "Enlace a user.css")
        MainButton("Instalar tema", enabled = ini.isNotBlank() || css.isNotBlank(), busy = busy) {
            scope.launch {
                busy = true
                val res = withContext(Dispatchers.IO) { RustCore.installSpicetifyTheme(name, ini, css) }
                busy = false
                res.onSuccess {
                    onConfigChanged(it, true)
                    onReloadThemes()
                    name = ""
                    ini = ""
                    css = ""
                    say("Tema instalado")
                }.onFailure { say(it.message ?: "No se pudo descargar el tema. Revisa los enlaces") }
            }
        }
    }
}

// ---------------------------------------------------------------- Plugins

private fun LazyListScope.pluginsPage(
    config: SpicetifyDesktopConfig,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit,
    onOpenPluginActions: () -> Unit,
    onNeedsReload: () -> Unit,
    say: (String) -> Unit
) {
    val (own, added) = config.extensions.partition { it.builtin }
    item(key = "actions") {
        Spacer(Modifier.height(8.dp))
        LinkRow("Acciones de los plugins", "Los botones y menús que añaden a Spotify", Icons.Outlined.Extension, trailing = {
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }, onClick = onOpenPluginActions)
        ToggleRow(
            "Modo seguro",
            "Pausa temporalmente plugins de terceros y custom.js si algo falla",
            config.safeMode
        ) {
            onConfigChanged(config.copy(safeMode = it), true)
            onNeedsReload()
            say(if (it) "Modo seguro activado" else "Modo seguro desactivado")
        }
    }
    fun toggle(ext: SpicetifyExtensionItem, on: Boolean) {
        onConfigChanged(config.copy(extensions = config.extensions.map { if (it.id == ext.id) it.copy(enabled = on) else it }), true)
        if (!on && !ext.builtin) onNeedsReload()
    }
    item(key = "addedTitle") {
        StudioSection("Instalados") {
            if (added.isEmpty()) {
                Text(
                    "Aún no has instalado ninguno. En Tienda están los del Marketplace de Spicetify.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = Gutter)
                )
            }
        }
    }
    items(added, key = { it.id }) { ext ->
        PluginRow(ext, onToggle = { toggle(ext, it) }) {
            onConfigChanged(config.copy(extensions = config.extensions.filterNot { it.id == ext.id }), true)
            onNeedsReload()
            say("${ext.name} quitado")
        }
    }
    item(key = "ownTitle") { StudioSection("Incluidos en Rustify") {} }
    items(own, key = { it.id }) { ext -> ToggleRow(ext.name, ext.description, ext.enabled) { toggle(ext, it) } }
    item(key = "add") {
        Spacer(Modifier.height(16.dp))
        PluginUrlForm(onConfigChanged, say)
        PluginCodeForm(config, onConfigChanged, say)
    }
}

@Composable
private fun PluginRow(ext: SpicetifyExtensionItem, onToggle: (Boolean) -> Unit, onRemove: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(start = Gutter, end = Gutter), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            Text(ext.name, style = MaterialTheme.typography.bodyLarge)
            if (ext.description.isNotBlank()) {
                Text(ext.description, style = MaterialTheme.typography.bodyMedium, color = colors.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
        IconButton(onClick = onRemove, modifier = Modifier.size(48.dp)) { Icon(Icons.Outlined.Delete, "Quitar ${ext.name}", tint = colors.onSurfaceVariant) }
        Spacer(Modifier.width(4.dp))
        StudioSwitch(ext.enabled, onToggle)
    }
}

@Composable
private fun PluginUrlForm(onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit, say: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var url by remember { mutableStateOf("") }
    FoldRow("Instalar plugin desde un enlace", "Un archivo .js publicado en GitHub") {
        StudioField(name, { name = it }, "Nombre (opcional)")
        StudioField(url, { url = it }, "Enlace al archivo .js")
        Text(
            "Se ejecuta dentro de tu sesión de Spotify. Instala solo código de autores en los que confíes.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        MainButton("Instalar plugin", enabled = url.isNotBlank(), busy = busy) {
            scope.launch {
                busy = true
                val res = withContext(Dispatchers.IO) { RustCore.installSpicetifyExtension(name, url) }
                busy = false
                res.onSuccess {
                    onConfigChanged(it, true)
                    name = ""
                    url = ""
                    say("Plugin instalado")
                }.onFailure { say(it.message ?: "No se pudo descargar el plugin. Revisa el enlace") }
            }
        }
    }
}

@Composable
private fun PluginCodeForm(config: SpicetifyDesktopConfig, onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit, say: (String) -> Unit) {
    var name by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    FoldRow("Escribir un plugin", "Con la API de Spicetify") {
        StudioField(name, { name = it }, "Nombre")
        StudioField(code, { code = it }, "Código JavaScript", lines = 4..10)
        MainButton("Guardar y activar", enabled = name.isNotBlank() && code.isNotBlank()) {
            onConfigChanged(
                config.copy(
                    extensions = config.extensions + SpicetifyExtensionItem(
                        id = "local_ext_${System.currentTimeMillis()}",
                        name = name.trim(),
                        description = "Creado en este móvil",
                        author = "Usuario",
                        code = code,
                        enabled = true,
                        builtin = false
                    )
                ),
                true
            )
            say("${name.trim()} activado")
            name = ""
            code = ""
        }
    }
}

// ---------------------------------------------------------------- Ajustes

private fun LazyListScope.lookPage(config: SpicetifyDesktopConfig, onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit) {
    val sn = config.snippets
    fun set(next: SpicetifySnippetsConfig) = onConfigChanged(config.copy(snippets = next), true)
    item {
        ToggleRow("Modo fluido", "Quita desenfoques y animaciones pesadas", sn.performanceMode) { set(sn.copy(performanceMode = it)) }
        StudioSection("Texto y tamaño") {
            GroupLabel("Tipo de letra")
            ChipRow(listOf("system" to "Spotify", "rounded" to "Redondeada", "serif" to "Con remates", "mono" to "Monoespaciada"), config.fontFamily) {
                onConfigChanged(config.copy(fontFamily = it), true)
            }
            GroupLabel("Tamaño de la interfaz")
            ChipRow(listOf(0.90f to "90 %", 0.95f to "95 %", 1.0f to "100 %", 1.06f to "106 %"), config.uiScale) {
                onConfigChanged(config.copy(uiScale = it), true)
            }
            GroupLabel("Esquinas de las carátulas")
            ChipRow(listOf(0 to "Rectas", 6 to "Suaves", 12 to "Medias", 18 to "Redondas", 24 to "Muy redondas"), config.borderRadius) {
                onConfigChanged(config.copy(borderRadius = it), true)
            }
        }
        StudioSection("Reproductor") {
            ToggleRow("Mini reproductor flotante", "Separado de los bordes de la pantalla", sn.floatingMiniPlayer) { set(sn.copy(floatingMiniPlayer = it)) }
            ToggleRow("Encoger la carátula en pausa", "Crece de nuevo al reproducir", sn.animatedCoverZoom) { set(sn.copy(animatedCoverZoom = it)) }
            ToggleRow("Carátula difuminada de fondo", "Necesita el modo fluido apagado", sn.ambientPlayerBg) { set(sn.copy(ambientPlayerBg = it)) }
            ToggleRow("Barra de progreso con brillo", "Un halo del color de acento", sn.neonProgressBar) { set(sn.copy(neonProgressBar = it)) }
        }
        StudioSection("Listas y pantallas") {
            ToggleRow("Listas para móvil", "Carátula, título y menú, sin columnas de escritorio", sn.cleanMobileTracklists) { set(sn.copy(cleanMobileTracklists = it)) }
            ToggleRow("Filas compactas", "Caben más canciones en pantalla", sn.compactTrackRows) { set(sn.copy(compactTrackRows = it)) }
            ToggleRow("Barra inferior sin texto", "Solo iconos", sn.compactBottomNav) { set(sn.copy(compactBottomNav = it)) }
            ToggleRow("Aplicar esquinas a todas las portadas", "También en listas y carruseles", sn.roundedCovers) { set(sn.copy(roundedCovers = it)) }
            ToggleRow("Sombra de color en portadas", "Con el tono de acento", sn.smoothCoverGlow) { set(sn.copy(smoothCoverGlow = it)) }
            ToggleRow("Barras y menús translúcidos", "Consume más batería", sn.glassmorphism) { set(sn.copy(glassmorphism = it)) }
            ToggleRow("Ocultar podcasts en Inicio", "Deja solo música", sn.hidePodcastShelves) { set(sn.copy(hidePodcastShelves = it)) }
        }
    }
}

private fun LazyListScope.soundPage(
    config: SpicetifyDesktopConfig,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit,
    onToggleBackgroundAudio: (Boolean) -> Unit,
    onSendSleepTimer: (Int, Boolean) -> Unit,
    say: (String) -> Unit
) {
    item {
        val colors = MaterialTheme.colorScheme
        var speed by remember(config.playbackSpeed) { mutableFloatStateOf(config.playbackSpeed) }
        ToggleRow("Seguir sonando en segundo plano", "Con la pantalla apagada o en otra app", config.backgroundAudio, onToggleBackgroundAudio)
        StudioSection("Velocidad") {
            Row(Modifier.padding(horizontal = Gutter), verticalAlignment = Alignment.CenterVertically) {
                Slider(
                    value = speed,
                    onValueChange = { speed = (it * 20f).roundToInt() / 20f },
                    onValueChangeFinished = { onConfigChanged(config.copy(playbackSpeed = speed), true) },
                    valueRange = 0.5f..2f,
                    colors = SliderDefaults.colors(thumbColor = colors.primary, activeTrackColor = colors.primary, inactiveTrackColor = colors.surfaceVariant),
                    modifier = Modifier.weight(1f).semantics { contentDescription = "Velocidad" }
                )
                Text(
                    String.format(Locale.getDefault(), "%.2fx", speed),
                    style = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum"),
                    modifier = Modifier.padding(start = 16.dp)
                )
            }
            val presets = listOf(0.75f, 0.85f, 1f, 1.15f, 1.25f, 1.5f)
            ChipRow(presets.map { it to "${it.toString().removeSuffix(".0")}x" }, presets.find { abs(it - config.playbackSpeed) < 0.02f }) {
                onConfigChanged(config.copy(playbackSpeed = it), true)
            }
            ToggleRow("Mantener el tono", "Apágalo para que la voz suba o baje con la velocidad", config.preservesPitch) {
                onConfigChanged(config.copy(preservesPitch = it), true)
            }
        }
        StudioSection("Temporizador") {
            Text(
                "Pausa la música cuando pase el tiempo.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = Gutter)
            )
            val options = listOf(5 to "5 min", 15 to "15 min", 30 to "30 min", 45 to "45 min", 60 to "60 min", -1 to "Al acabar la canción", 0 to "Desactivar")
            ChipRow(options, null) { m ->
                onSendSleepTimer(maxOf(m, 0), m < 0)
                say(
                    when {
                        m < 0 -> "La música parará al acabar la canción"
                        m == 0 -> "Temporizador desactivado"
                        else -> "La música parará en $m minutos"
                    }
                )
            }
        }
        StudioSection("Ecualizador Android") {
            ToggleRow("Ecualizador y Bass Boost", "Aplica perfiles de sonido nativos del sistema", config.eqEnabled) {
                onConfigChanged(config.copy(eqEnabled = it), false)
            }
            if (config.eqEnabled) {
                ChipRow(NativeAudioFx.PRESETS.map { it.first to it.first }, config.eqPreset) { preset ->
                    onConfigChanged(config.copy(eqPreset = preset), false)
                    say("Perfil $preset aplicado")
                }
                var bass by remember(config.bassBoost) { mutableFloatStateOf(config.bassBoost.toFloat()) }
                GroupLabel("Refuerzo de graves (${(bass / 10f).roundToInt()}%)")
                Slider(
                    value = bass,
                    onValueChange = { bass = it },
                    onValueChangeFinished = { onConfigChanged(config.copy(bassBoost = bass.roundToInt()), false) },
                    valueRange = 0f..1000f,
                    colors = SliderDefaults.colors(thumbColor = colors.primary, activeTrackColor = colors.primary, inactiveTrackColor = colors.surfaceVariant),
                    modifier = Modifier.padding(horizontal = Gutter)
                )
            }
        }
        StudioSection("Letras") {
            ToggleRow("Mantener la pantalla encendida", "Mientras se ve la letra", config.keepScreenOnLyrics) {
                onConfigChanged(config.copy(keepScreenOnLyrics = it), true)
            }
        }
    }
}

private fun LazyListScope.accountPage(
    config: SpicetifyDesktopConfig,
    onClose: () -> Unit,
    onGoLogin: () -> Unit,
    onClearCookies: () -> Unit,
    onToggleDesktopMode: (Boolean) -> Unit
) {
    item {
        LinkRow("Iniciar sesión", "Abre la página de acceso de Spotify", Icons.AutoMirrored.Outlined.Login) {
            onGoLogin()
            onClose()
        }
        LinkRow("Cerrar sesión", "Borra los datos de Spotify de este móvil", Icons.Outlined.Delete, MaterialTheme.colorScheme.error) {
            onClearCookies()
            onClose()
        }
        StudioSection("Compatibilidad") {
            ToggleRow("Versión de escritorio", "Necesaria para el reproductor y los plugins", config.desktopMode, onToggleDesktopMode)
        }
    }
}

private fun LazyListScope.codePage(
    config: SpicetifyDesktopConfig,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit,
    onReloadPage: () -> Unit,
    say: (String) -> Unit
) {
    item {
        var css by remember(config.customCss) { mutableStateOf(config.customCss) }
        var js by remember(config.customJs) { mutableStateOf(config.customJs) }
        Column(Modifier.padding(horizontal = Gutter, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            StudioField(css, { css = it }, "CSS", lines = 6..14)
            StudioField(js, { js = it }, "JavaScript", lines = 5..12)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MainButton("Aplicar", modifier = Modifier.weight(1f), enabled = css != config.customCss || js != config.customJs) {
                    onConfigChanged(config.copy(customCss = css, customJs = js), true)
                    say("Código aplicado")
                }
                QuietButton("Borrar todo", modifier = Modifier.weight(1f), enabled = css.isNotBlank() || js.isNotBlank()) {
                    css = ""
                    js = ""
                    onConfigChanged(config.copy(customCss = "", customJs = ""), true)
                    onReloadPage()
                    say("Código borrado")
                }
            }
        }
    }
}

private fun LazyListScope.backupPage(
    config: SpicetifyDesktopConfig,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit,
    onReloadThemes: () -> Unit,
    say: (String) -> Unit
) {
    item {
        val context = LocalContext.current
        var json by remember { mutableStateOf("") }
        Column(Modifier.padding(horizontal = Gutter, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                "Copia tu configuración, guárdala donde quieras y pégala aquí en otro móvil.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            MainButton("Copiar configuración") {
                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Rustify", config.toJson()))
                say("Configuración copiada")
            }
            Spacer(Modifier.height(8.dp))
            StudioField(json, { json = it }, "Configuración copiada", lines = 3..6)
            QuietButton("Restaurar configuración", enabled = json.isNotBlank()) {
                try {
                    onConfigChanged(SpicetifyDesktopConfig.fromJson(JSONObject(json.trim())), true)
                    onReloadThemes()
                    json = ""
                    say("Configuración restaurada")
                } catch (_: Exception) {
                    say("El texto está incompleto. Cópialo entero y vuelve a pegarlo")
                }
            }
        }
        Spacer(Modifier.height(16.dp))
        LinkRow("Volver a los valores de fábrica", "Quita temas y plugins instalados", Icons.Outlined.Delete, MaterialTheme.colorScheme.error) {
            onConfigChanged(
                SpicetifyDesktopConfig(
                    extensions = config.extensions.filter { it.builtin }.map { it.copy(enabled = it.id != "ext_chameleon_accent" && it.id != "ext_vinyl_cover") }
                ),
                true
            )
            onReloadThemes()
            say("Valores de fábrica restaurados")
        }
    }
}

private fun LazyListScope.updatePage(
    config: SpicetifyDesktopConfig,
    preloadedUpdate: UpdateInfo?,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit
) {
    item {
        val context = LocalContext.current
        val scope = rememberCoroutineScope()
        var repo by remember(config.githubRepo) { mutableStateOf(config.githubRepo) }
        var token by remember(config.githubToken) { mutableStateOf(config.githubToken) }
        var info by remember(preloadedUpdate) { mutableStateOf(preloadedUpdate) }
        var status by remember(preloadedUpdate) {
            mutableStateOf(
                if (preloadedUpdate?.updateAvailable == true) "Nueva versión v${preloadedUpdate.latestVersion} lista para instalar"
                else null
            )
        }
        var busy by remember { mutableStateOf(false) }
        ToggleRow("Comprobar al iniciar", "Busca nuevas releases en GitHub automáticamente", config.autoCheckUpdates) {
            onConfigChanged(config.copy(autoCheckUpdates = it), false)
        }
        Column(Modifier.padding(horizontal = Gutter, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            StudioField(repo, { repo = it }, "Repositorio de GitHub", placeholder = "MiguelPerezDeBanos/Rustify-Vanced")
            StudioField(token, { token = it }, "Token GitHub opcional (evita límites en Tienda)", placeholder = "ghp_... (opcional)")
            status?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
            val found = info?.takeIf { it.updateAvailable }
            if (found == null) {
                MainButton("Buscar actualización", busy = busy) {
                    val cleanRepo = repo.trim()
                    val cleanToken = token.trim()
                    val updatedCfg = config.copy(githubRepo = cleanRepo, githubToken = cleanToken)
                    onConfigChanged(updatedCfg, false)
                    scope.launch {
                        busy = true
                        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
                        val res = withContext(Dispatchers.IO) {
                            RustCore.saveSpicetifyConfig(updatedCfg)
                            RustCore.checkUpdate(cleanRepo, BuildConfig.VERSION_NAME, abi, cleanToken)
                        }
                        busy = false
                        res.onSuccess {
                            info = it
                            status = if (it.updateAvailable) "Hay una versión nueva: v${it.latestVersion}" else "Tienes la última versión (v${BuildConfig.VERSION_NAME})"
                        }.onFailure { status = it.message ?: "No se pudo consultar GitHub" }
                    }
                }
            } else {
                MainButton("Instalar v${found.latestVersion}", busy = busy) {
                    scope.launch {
                        busy = true
                        val dest = File(File(context.cacheDir, "updates"), "rustify-vanced-${found.latestVersion}.apk")
                        val res = withContext(Dispatchers.IO) { RustCore.downloadApk(found.downloadUrl, dest.absolutePath, found.sha256) }
                        busy = false
                        res.onSuccess { ApkInstaller.installApk(context, it) }
                            .onFailure { status = it.message ?: "No se pudo descargar. Inténtalo de nuevo" }
                    }
                }
            }
        }
        Text(
            "Aviso legal: proyecto independiente, sin relación con Spotify AB, Google ni YouTube. No bloquea anuncios, no elude DRM y no desbloquea funciones de pago. Las marcas, portadas y letras pertenecen a sus titulares. Licencias de terceros en el repositorio de GitHub (THIRD_PARTY_NOTICES).",
            Modifier.padding(horizontal = Gutter, vertical = 24.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

/** Secondary text moved towards [text] until it reaches 4.5:1 on every surface; some themes ship it too dark for a phone. */
private fun readableOn(color: Color, text: Color, surfaces: List<Color>): Color {
    fun contrast(a: Color, b: Color): Float {
        val x = a.luminance() + 0.05f
        val y = b.luminance() + 0.05f
        return maxOf(x, y) / minOf(x, y)
    }
    for (step in 0..20) {
        val c = lerp(color, text, step / 20f)
        if (surfaces.all { contrast(c, it) >= 4.5f }) return c
    }
    return text
}
