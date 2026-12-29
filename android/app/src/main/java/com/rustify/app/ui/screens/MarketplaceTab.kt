package com.rustify.app.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.rustify.app.bridge.RustCore
import com.rustify.app.model.InstalledSnippet
import com.rustify.app.model.MarketplaceItem
import com.rustify.app.model.SpicetifyDesktopConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.text.NumberFormat

private val KINDS = listOf("extensions" to "Plugins", "themes" to "Temas", "snippets" to "Snippets")

private const val MAX_IMAGE_BYTES = 8 * 1024 * 1024
private val previewCache = object : LruCache<String, Bitmap>(24 * 1024) {
    override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount / 1024
}

private fun loadPreview(url: String): Bitmap? {
    if (!url.startsWith("https://")) return null
    previewCache.get(url)?.let { return it }
    var conn: HttpURLConnection? = null
    return try {
        conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 8000
            readTimeout = 12000
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", "RustifyVanced/3.3")
        }
        val bytes = conn.inputStream.use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buf = ByteArray(16 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                out.write(buf, 0, n)
                if (out.size() > MAX_IMAGE_BYTES) return null
            }
            out.toByteArray()
        }
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        opts.inSampleSize = 1
        while (opts.outWidth / (opts.inSampleSize * 2) >= 720) opts.inSampleSize *= 2
        opts.inJustDecodeBounds = false
        opts.inPreferredConfig = Bitmap.Config.RGB_565
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)?.also { previewCache.put(url, it) }
    } catch (_: Exception) {
        null
    } finally {
        conn?.disconnect()
    }
}

@Composable
fun MarketplaceTab(
    config: SpicetifyDesktopConfig,
    onConfigChanged: (SpicetifyDesktopConfig, Boolean) -> Unit,
    onReloadThemes: () -> Unit,
    onNeedsReload: () -> Unit,
    onOpenExternalUrl: (String) -> Unit,
    onStatus: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val colors = MaterialTheme.colorScheme
    var kind by remember { mutableStateOf("extensions") }
    var input by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }
    var page by remember { mutableIntStateOf(1) }
    var attempt by remember { mutableIntStateOf(0) }
    var items by remember { mutableStateOf<List<MarketplaceItem>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var endReached by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf<MarketplaceItem?>(null) }
    var confirm by remember { mutableStateOf<MarketplaceItem?>(null) }

    fun restart(newKind: String = kind, newQuery: String = query) {
        kind = newKind
        query = newQuery
        page = 1
        items = emptyList()
        endReached = false
        attempt++
    }

    LaunchedEffect(kind, query, page, attempt) {
        loading = true
        error = null
        val res = withContext(Dispatchers.IO) { RustCore.browseMarketplace(kind, query, page) }
        res.onSuccess { found ->
            items = if (page == 1) found else (items + found).distinct()
            endReached = found.isEmpty()
        }.onFailure { error = it.message ?: "No se pudo cargar la tienda. Revisa tu conexión" }
        loading = false
    }

    fun install(item: MarketplaceItem) {
        if (item.kind == "snippets") {
            onConfigChanged(config.copy(installedSnippets = config.installedSnippets + InstalledSnippet(item.name, item.code)), true)
            onStatus("${item.name} aplicado")
            return
        }
        busy = item
        scope.launch {
            val res = withContext(Dispatchers.IO) {
                if (item.kind == "extensions") RustCore.installSpicetifyExtension(item.name, item.mainUrl)
                else RustCore.installSpicetifyTheme(item.name, item.schemesUrl, item.cssUrl)
            }
            busy = null
            res.onSuccess {
                onConfigChanged(it, true)
                if (item.kind == "themes") onReloadThemes()
                onStatus("${item.name} instalado")
            }.onFailure { onStatus(it.message ?: "No se pudo instalar ${item.name}") }
        }
    }

    fun uninstall(item: MarketplaceItem) {
        when (item.kind) {
            "snippets" -> {
                onConfigChanged(config.copy(installedSnippets = config.installedSnippets.filterNot { it.title == item.name }), true)
                onStatus("${item.name} quitado")
            }
            "themes" -> {
                val remaining = config.customThemes.filterNot { it.name.equals(item.name, ignoreCase = true) }
                val activeWasRemoved = config.customThemes.any { it.id == config.themeId && it.name.equals(item.name, ignoreCase = true) }
                onConfigChanged(
                    config.copy(
                        customThemes = remaining,
                        themeId = if (activeWasRemoved) "catppuccin_mocha" else config.themeId
                    ),
                    true
                )
                onReloadThemes()
                onStatus("${item.name} quitado")
            }
            else -> {
                onConfigChanged(config.copy(extensions = config.extensions.filterNot { it.sourceUrl == item.mainUrl }), true)
                onNeedsReload()
                onStatus("${item.name} quitado")
            }
        }
    }

    confirm?.let { item ->
        AlertDialog(
            onDismissRequest = { confirm = null },
            containerColor = colors.surface,
            title = { Text("¿Instalar ${item.name}?", color = colors.onBackground) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Es código de terceros (${item.repo}). Se ejecuta dentro de tu sesión de Spotify y puede actuar con tu cuenta. " +
                            "Instálalo solo si confías en su autor.",
                        color = colors.onSurfaceVariant
                    )
                    if (item.repo.isNotBlank()) {
                        TextButton(onClick = { onOpenExternalUrl("https://github.com/${item.repo}") }) {
                            Text("Ver código en GitHub", color = colors.primary, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { confirm = null; install(item) }) {
                    Text("Instalar", color = colors.primary, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text("Cancelar", color = colors.onBackground) } }
        )
    }

    LazyColumn(modifier = Modifier.fillMaxSize(), contentPadding = PaddingValues(top = 16.dp, bottom = 88.dp)) {
        item(key = "head") {
            StudioField(
                value = input,
                onChange = {
                    input = it
                    if (it.isEmpty() && query.isNotEmpty()) restart(newQuery = "")
                },
                label = "Buscar en la tienda",
                labelled = false,
                leading = Icons.Outlined.Search,
                onClear = {
                    input = ""
                    if (query.isNotEmpty()) restart(newQuery = "")
                },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { restart(newQuery = input.trim()) }),
                modifier = Modifier.padding(horizontal = Gutter)
            )
            Spacer(Modifier.height(4.dp))
            ChipRow(KINDS, kind) { if (it != kind) restart(newKind = it) }
            Spacer(Modifier.height(4.dp))
        }

        itemsIndexed(items) { index, item ->
            if (index == items.lastIndex && !loading && !endReached && error == null) {
                LaunchedEffect(items.size) { page++ }
            }
            val installed = when (item.kind) {
                "extensions" -> config.extensions.any { it.sourceUrl == item.mainUrl }
                "snippets" -> config.installedSnippets.any { it.title == item.name }
                "themes" -> config.customThemes.any { it.name.equals(item.name, ignoreCase = true) }
                else -> false
            }
            ShopItem(
                item = item,
                installed = installed,
                reinstall = false,
                busy = busy == item,
                enabled = busy == null,
                onInstall = { if (item.kind == "extensions") confirm = item else install(item) },
                onUninstall = { uninstall(item) }
            )
        }

        item(key = "foot") {
            Column(
                modifier = Modifier.fillMaxWidth().padding(Gutter),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                when {
                    loading && items.isEmpty() -> ShopSkeleton(kind == "themes")
                    loading -> CircularProgressIndicator(color = colors.primary, modifier = Modifier.size(24.dp), strokeWidth = 2.dp)
                    error != null -> {
                        Text(error.orEmpty(), style = MaterialTheme.typography.bodyLarge)
                        QuietButton("Reintentar") { attempt++ }
                    }
                    items.isEmpty() -> Text(
                        "Nada coincide con “$query”. Prueba con otra palabra.",
                        style = MaterialTheme.typography.bodyLarge,
                        color = colors.onSurfaceVariant
                    )
                }
            }
        }
    }
}

/** Holds the shape of the list while GitHub answers. */
@Composable
private fun ShopSkeleton(pictures: Boolean) {
    val block = MaterialTheme.colorScheme.surfaceVariant
    Column(verticalArrangement = Arrangement.spacedBy(28.dp)) {
        repeat(if (pictures) 2 else 6) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (pictures) Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(12.dp)).background(block))
                Box(Modifier.width(160.dp).height(16.dp).clip(RoundedCornerShape(4.dp)).background(block))
                Box(Modifier.width(248.dp).height(12.dp).clip(RoundedCornerShape(4.dp)).background(block))
            }
        }
    }
}

@Composable
private fun ShopItem(
    item: MarketplaceItem,
    installed: Boolean,
    reinstall: Boolean,
    busy: Boolean,
    enabled: Boolean,
    onInstall: () -> Unit,
    onUninstall: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val type = MaterialTheme.typography
    Column(Modifier.fillMaxWidth().padding(horizontal = Gutter, vertical = 12.dp)) {
        if (item.kind == "themes" && item.previewUrl.isNotEmpty()) {
            val preview by produceState(previewCache.get(item.previewUrl), item.previewUrl) {
                if (value == null) value = withContext(Dispatchers.IO) { loadPreview(item.previewUrl) }
            }
            Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(12.dp)).background(colors.surfaceVariant)) {
                preview?.let {
                    Image(it.asImageBitmap(), null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                }
            }
            Spacer(Modifier.height(12.dp))
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = 16.dp)) {
                Text(item.name, style = type.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(item.author, style = type.bodyMedium, color = colors.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    if (item.stars > 0) {
                        Spacer(Modifier.width(12.dp))
                        Icon(Icons.Outlined.StarOutline, "Estrellas en GitHub", tint = colors.onSurfaceVariant, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(NumberFormat.getIntegerInstance().format(item.stars), style = type.bodyMedium, color = colors.onSurfaceVariant)
                    }
                }
            }
            when {
                installed -> QuietButton("Quitar", enabled = enabled, onClick = onUninstall)
                busy -> Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = colors.primary, modifier = Modifier.size(24.dp), strokeWidth = 2.dp)
                }
                else -> FilledTonalButton(
                    onClick = onInstall,
                    enabled = enabled,
                    colors = ButtonDefaults.filledTonalButtonColors(containerColor = colors.surfaceVariant, contentColor = colors.onBackground)
                ) { Text(if (reinstall) "Reinstalar" else "Instalar", style = type.labelLarge) }
            }
        }
        if (item.description.isNotBlank()) {
            Text(
                item.description,
                style = type.bodyMedium,
                color = colors.onSurfaceVariant,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 4.dp)
            )
        }
    }
}
