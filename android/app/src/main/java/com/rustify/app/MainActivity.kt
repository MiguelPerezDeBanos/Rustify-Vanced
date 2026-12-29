package com.rustify.app

import android.Manifest
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.core.view.WindowCompat
import androidx.core.graphics.ColorUtils
import android.view.inputmethod.InputMethodManager
import android.graphics.drawable.GradientDrawable
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.ComposeView
import androidx.lifecycle.lifecycleScope
import com.rustify.app.bridge.RustCore
import com.rustify.app.model.SpicetifyDesktopConfig
import com.rustify.app.model.SpicetifyThemeItem
import com.rustify.app.model.UpdateInfo
import com.rustify.app.player.GeckoPlaybackService
import com.rustify.app.player.NativeAudioFx
import com.rustify.app.ui.screens.SpicetifyMarketplaceDrawer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSessionSettings
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.MediaSession
import org.mozilla.geckoview.WebExtension
import org.mozilla.geckoview.WebRequestError
import java.io.File

class MainActivity : ComponentActivity() {
    companion object {
        private const val SPOTIFY_WEB_URL = "https://open.spotify.com/"
        private const val SPOTIFY_LOGIN_URL =
            "https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F"

        private var runtime: GeckoRuntime? = null
        private var extensionResult: GeckoResult<WebExtension>? = null

        // The page outlives the Activity: a recreated Activity re-attaches instead of reloading
        // Spotify, so music never stops on a configuration change.
        private var sharedSession: GeckoSession? = null
        private var nativePort: WebExtension.Port? = null
        private var lastUrl = SPOTIFY_WEB_URL

        private fun isSpotifyHost(uri: Uri): Boolean {
            val host = uri.host?.lowercase() ?: return false
            return uri.scheme == "https" && (host == "spotify.com" || host.endsWith(".spotify.com"))
        }

        /** Turns a spotify: URI or an open.spotify.com link into its URI parts, or null if it is neither. */
        private fun parseSpotifyLink(raw: String?): List<String>? {
            val text = raw?.trim().orEmpty()
            val parts = if (text.startsWith("spotify:")) {
                text.removePrefix("spotify:").substringBefore('?').split(':')
            } else {
                val uri = Uri.parse(text)
                if (uri.scheme != "https" || uri.host != "open.spotify.com") return null
                uri.pathSegments.filterNot { it.startsWith("intl-") }
            }
            val safe = Regex("[A-Za-z0-9._%-]+")
            return parts.takeIf { (it.size >= 2 || it == listOf("search")) && it.all(safe::matches) }
        }
    }

    private lateinit var rootFrame: FrameLayout
    private lateinit var geckoView: GeckoView
    private lateinit var session: GeckoSession
    private lateinit var drawerView: ComposeView

    private var canGoBack = false
    private var fullScreen = false
    private var mainColor = 0xFF121212.toInt()
    private var pageColor: Int? = null
    private var dockHeight = 0
    private var keyboardOpen = false
    @Volatile private var pageOverlayOpen = false
    private var loadFailed = false
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    private var themesState by mutableStateOf<List<SpicetifyThemeItem>>(emptyList())
    private var configState by mutableStateOf(SpicetifyDesktopConfig())
    private var showDrawerState by mutableStateOf(false)
    private var availableUpdateState by mutableStateOf<UpdateInfo?>(null)
    private var lastCrashMs = 0L
    private var recentCrashes = 0

    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Initialize Rust core before GeckoView extension connects
        val dataDir = File(filesDir, "rustify_data").absolutePath
        RustCore.init(dataDir)
        configState = RustCore.getSpicetifyConfig().getOrDefault(SpicetifyDesktopConfig())
        themesState = RustCore.getSpicetifyThemes().getOrDefault(emptyList())
        NativeAudioFx.apply(configState.eqEnabled, configState.eqPreset, configState.bassBoost)

        rootFrame = FrameLayout(this).apply {
            setBackgroundColor(0xFF121212.toInt())
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setOnApplyWindowInsetsListener { v, insets ->
                if (fullScreen) {
                    v.setPadding(0, 0, 0, 0)
                } else {
                    v.setPadding(
                        insets.systemWindowInsetLeft,
                        insets.systemWindowInsetTop,
                        insets.systemWindowInsetRight,
                        insets.systemWindowInsetBottom
                    )
                }
                keyboardOpen = insets.systemWindowInsetBottom > 160 * resources.displayMetrics.density
                layoutStudio()
                insets
            }
        }

        geckoView = GeckoView(this).apply {
            autofillEnabled = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        drawerView = ComposeView(this).apply {
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setContent {
                if (showDrawerState) {
                    SpicetifyMarketplaceDrawer(
                        themes = themesState,
                        config = configState,
                        availableUpdate = availableUpdateState,
                        onClose = { showStudio(false) },
                        onConfigChanged = { newCfg, reinject ->
                            persistAndPushBundle(newCfg, reinject)
                        },
                        onReloadThemes = { reloadThemes() },
                        onReloadPage = { session.reload() },
                        onGoLogin = { session.loadUri(SPOTIFY_LOGIN_URL) },
                        onClearCookies = {
                            runtime?.storageController?.clearData(
                                org.mozilla.geckoview.StorageController.ClearFlags.SITE_DATA
                            )
                            session.loadUri(SPOTIFY_LOGIN_URL)
                        },
                        onToggleBackgroundAudio = { enabled ->
                            persistAndPushBundle(configState.copy(backgroundAudio = enabled), false)
                        },
                        onToggleDesktopMode = { enabled ->
                            persistAndPushBundle(configState.copy(desktopMode = enabled), false)
                            session.settings.userAgentMode = if (enabled) {
                                GeckoSessionSettings.USER_AGENT_MODE_DESKTOP
                            } else {
                                GeckoSessionSettings.USER_AGENT_MODE_MOBILE
                            }
                            session.reload()
                        },
                        onOpenPluginActions = {
                            showStudio(false)
                            sendPageCommand(JSONObject().put("openPlugins", true))
                        },
                        onOpenExternalUrl = { url -> openExternally(Uri.parse(url)) },
                        onSendSleepTimer = { mins, endOfTrack ->
                            sendPageCommand(
                                JSONObject().put(
                                    "sleepTimer",
                                    JSONObject()
                                        .put("minutes", mins)
                                        .put("endOfTrack", endOfTrack)
                                )
                            )
                        }
                    )
                }
            }
        }

        rootFrame.addView(geckoView)
        rootFrame.addView(drawerView)
        setContentView(rootFrame)
        applySystemBarsFromTheme(configState, themesState)

        if (runtime == null) {
            // Essential GeckoView prefs for Spotify Web Player:
            // - media.autoplay.default=0 & blocking_policy=0: play() fires after network round-trip
            // - dom.serviceWorkers.enabled=false: prevents Spotify SW from breaking i.scdn.co cover art CORS in Gecko
            val cfgFile = File(filesDir, "geckoview-config.yaml")
            cfgFile.writeText(
                "prefs:\n" +
                    "  media.autoplay.default: 0\n" +
                    "  media.autoplay.blocking_policy: 0\n" +
                    "  dom.serviceWorkers.enabled: false\n" +
                    // Single-site app: skip the spare content process and in-memory page snapshots.
                    "  dom.ipc.processPrelaunch.enabled: false\n" +
                    "  browser.sessionhistory.max_total_viewers: 0\n" +
                    // Pages opened from a link or by a plugin must also be reachable with Back.
                    "  browser.navigation.requireUserInteraction: false\n"
            )
            val rt = GeckoRuntime.create(
                this,
                GeckoRuntimeSettings.Builder()
                    .configFilePath(cfgFile.absolutePath)
                    .consoleOutput(BuildConfig.DEBUG)
                    .remoteDebuggingEnabled(BuildConfig.DEBUG)
                    .preferredColorScheme(GeckoRuntimeSettings.COLOR_SCHEME_DARK)
                    .build()
            )
            runtime = rt
            extensionResult = rt.webExtensionController.ensureBuiltIn(
                "resource://android/assets/spicetify_ext/",
                "spicetify@rustify.local"
            )
        }

        // Desktop UA (full Spotify Web Player) + Mobile Viewport Mode (1:1 crisp phone rendering!)
        val reattached = sharedSession?.takeIf { it.isOpen }
        session = reattached ?: GeckoSession(
            GeckoSessionSettings.Builder()
                .userAgentMode(
                    if (configState.desktopMode) GeckoSessionSettings.USER_AGENT_MODE_DESKTOP
                    else GeckoSessionSettings.USER_AGENT_MODE_MOBILE
                )
                .viewportMode(GeckoSessionSettings.VIEWPORT_MODE_MOBILE)
                .build()
        )

        session.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onFullScreen(s: GeckoSession, on: Boolean) {
                fullScreen = on
                window.decorView.systemUiVisibility = if (on) {
                    View.SYSTEM_UI_FLAG_FULLSCREEN or
                        View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                        View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                        View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                } else {
                    View.SYSTEM_UI_FLAG_VISIBLE
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    val lp = window.attributes
                    lp.layoutInDisplayCutoutMode = if (on) {
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                    } else {
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
                    }
                    window.attributes = lp
                }
                rootFrame.requestApplyInsets()
            }

            // Android may kill the content process under memory pressure: bring the page back.
            override fun onCrash(s: GeckoSession) = recoverSession()
            override fun onKill(s: GeckoSession) = recoverSession()
        }

        session.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(
                s: GeckoSession,
                url: String?,
                perms: MutableList<GeckoSession.PermissionDelegate.ContentPermission>,
                hasUserGesture: Boolean
            ) {
                if (url != null && isSpotifyHost(Uri.parse(url))) lastUrl = url
            }

            override fun onLoadRequest(
                s: GeckoSession,
                request: GeckoSession.NavigationDelegate.LoadRequest
            ): GeckoResult<AllowOrDeny> {
                val uri = Uri.parse(request.uri)
                if (uri.scheme == "spotify") {
                    openSpotifyLink(request.uri)
                    return GeckoResult.deny()
                }
                val host = uri.host?.lowercase().orEmpty()
                val path = uri.path?.lowercase().orEmpty()
                // Never redirect to Spotify's app download page or Play Store install prompt.
                if ((host == "spotify.com" || host.endsWith(".spotify.com")) && path.startsWith("/download")) {
                    return GeckoResult.deny()
                }
                if (host == "play.google.com" && request.uri.contains("com.spotify.music", ignoreCase = true)) {
                    return GeckoResult.deny()
                }
                // Links that would open a new tab have nowhere to go here: Spotify pages stay in the
                // app, everything else goes to the browser.
                if (request.target == GeckoSession.NavigationDelegate.TARGET_WINDOW_NEW) {
                    if (isSpotifyHost(uri)) s.loadUri(request.uri) else openExternally(uri)
                    return GeckoResult.deny()
                }
                return GeckoResult.allow()
            }

            override fun onLoadError(s: GeckoSession, uri: String?, error: WebRequestError): GeckoResult<String>? {
                loadFailed = true
                return GeckoResult.fromValue(offlinePage())
            }

            override fun onCanGoBack(s: GeckoSession, can: Boolean) {
                canGoBack = can
            }
        }

        // Grant Widevine DRM (EME) and Autoplay for Spotify origins -> makes REAL audio playback work!
        session.permissionDelegate = object : GeckoSession.PermissionDelegate {
            override fun onContentPermissionRequest(
                s: GeckoSession,
                perm: GeckoSession.PermissionDelegate.ContentPermission
            ): GeckoResult<Int> {
                val isSpotify = isSpotifyHost(Uri.parse(perm.uri))
                val allowedType = perm.permission == GeckoSession.PermissionDelegate.PERMISSION_MEDIA_KEY_SYSTEM_ACCESS ||
                    perm.permission == GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_AUDIBLE ||
                    perm.permission == GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_INAUDIBLE
                val ans = if (isSpotify && allowedType) {
                    GeckoSession.PermissionDelegate.ContentPermission.VALUE_ALLOW
                } else {
                    GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY
                }
                return GeckoResult.fromValue(ans)
            }
        }

        // Native <select> choice dialogs for Spotify login/signup forms
        session.promptDelegate = object : GeckoSession.PromptDelegate {
            override fun onChoicePrompt(
                s: GeckoSession,
                prompt: GeckoSession.PromptDelegate.ChoicePrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                var answered = false
                // Gecko throws if a prompt is answered twice, so the answer is only built the first time.
                fun finish(answer: () -> GeckoSession.PromptDelegate.PromptResponse) {
                    if (answered || prompt.isComplete) return
                    answered = true
                    result.complete(answer())
                }
                val opts = mutableListOf<GeckoSession.PromptDelegate.ChoicePrompt.Choice>()
                fun flatten(arr: Array<GeckoSession.PromptDelegate.ChoicePrompt.Choice>?) {
                    arr?.forEach { c ->
                        if (!c.separator) {
                            if (c.items != null) flatten(c.items) else opts.add(c)
                        }
                    }
                }
                flatten(prompt.choices)
                val labels = opts.map { it.label }.toTypedArray()
                val selectedIdx = opts.indexOfFirst { it.selected }
                AlertDialog.Builder(this@MainActivity, android.R.style.Theme_Material_Dialog_Alert)
                    .setTitle(prompt.message.orEmpty())
                    .setSingleChoiceItems(labels, selectedIdx) { dlg, i ->
                        val item = opts[i]
                        finish { if (item.disabled) prompt.dismiss() else prompt.confirm(item.id) }
                        dlg.dismiss()
                    }
                    .setOnDismissListener { finish { prompt.dismiss() } }
                    .show()
                return result
            }
        }

        // Native Android MediaSession + Lock-Screen Controls + Screen-Off Playback
        session.mediaSessionDelegate = object : MediaSession.Delegate {
            override fun onActivated(s: GeckoSession, m: MediaSession) {
                GeckoPlaybackService.gecko = m
                GeckoPlaybackService.poke(this@MainActivity)
            }

            override fun onDeactivated(s: GeckoSession, m: MediaSession) {
                if (GeckoPlaybackService.gecko == m) {
                    GeckoPlaybackService.gecko = null
                    GeckoPlaybackService.playing = false
                    GeckoPlaybackService.poke(this@MainActivity)
                }
            }

            override fun onMetadata(s: GeckoSession, m: MediaSession, md: MediaSession.Metadata) {
                GeckoPlaybackService.title = md.title.orEmpty()
                GeckoPlaybackService.artist = md.artist.orEmpty()
                GeckoPlaybackService.album = md.album.orEmpty()
                GeckoPlaybackService.art = null
                md.artwork?.getBitmap(512)?.accept(
                    { bmp ->
                        GeckoPlaybackService.art = bmp
                        GeckoPlaybackService.poke(this@MainActivity)
                    },
                    {}
                )
                GeckoPlaybackService.poke(this@MainActivity)
            }

            override fun onFeatures(s: GeckoSession, m: MediaSession, f: Long) {
                GeckoPlaybackService.features = f
                GeckoPlaybackService.poke(this@MainActivity)
            }

            override fun onPlay(s: GeckoSession, m: MediaSession) {
                GeckoPlaybackService.playing = true
                session.setPriorityHint(GeckoSession.PRIORITY_HIGH)
                GeckoPlaybackService.poke(this@MainActivity)
            }

            override fun onPause(s: GeckoSession, m: MediaSession) {
                GeckoPlaybackService.playing = false
                session.setPriorityHint(GeckoSession.PRIORITY_DEFAULT)
                GeckoPlaybackService.poke(this@MainActivity)
            }

            override fun onStop(s: GeckoSession, m: MediaSession) = onPause(s, m)

            override fun onPositionState(s: GeckoSession, m: MediaSession, ps: MediaSession.PositionState) {
                GeckoPlaybackService.pos = ps.position
                GeckoPlaybackService.dur = ps.duration
                GeckoPlaybackService.rate = ps.playbackRate
                GeckoPlaybackService.poke(this@MainActivity)
            }
        }

        // Bidirectional WebExtension port <-> Rust Spicetify Core.
        // Wait for ensureBuiltIn to complete before loading open.spotify.com so document_start scripts always run.
        if (reattached == null) session.open(runtime!!)
        sharedSession = session
        geckoView.coverUntilFirstPaint(0xFF121212.toInt())
        geckoView.setSession(session)
        nativePort?.setDelegate(portDelegate)

        val startUrl = parseSpotifyLink(linkFrom(intent))?.let { "https://open.spotify.com/" + it.joinToString("/") }
            ?: SPOTIFY_WEB_URL
        var initialLoaded = reattached != null
        fun loadSpotifyOnce() {
            if (!initialLoaded) {
                initialLoaded = true
                session.loadUri(startUrl)
            }
        }

        val extRes = extensionResult
        if (extRes != null) {
            extRes.accept(
                { ext ->
                    ext?.setMessageDelegate(
                        object : WebExtension.MessageDelegate {
                            override fun onConnect(port: WebExtension.Port) {
                                nativePort = port
                                sendPageCommand(JSONObject().put("deviceName", resolveDeviceName()))
                                pushCurrentBundleToExtension()
                                loadFailed = false
                                port.setDelegate(portDelegate)
                            }
                        },
                        "rustify"
                    )
                    loadSpotifyOnce()
                },
                { _ -> loadSpotifyOnce() }
            )
        } else {
            loadSpotifyOnce()
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    showDrawerState -> showStudio(false)
                    fullScreen -> session.exitFullScreen()
                    pageOverlayOpen && nativePort != null -> {
                        sendPageCommand(JSONObject().put("back", true))
                    }
                    canGoBack -> session.goBack()
                    else -> {
                        // Leaving must not end playback: go to the background like any music app.
                        moveTaskToBack(true)
                    }
                }
            }
        })

        requestNotificationPermissionIfNeeded()
        reloadWhenBackOnline()
        checkForUpdatesSilently()
    }

    private val portDelegate = object : WebExtension.PortDelegate {
        override fun onPortMessage(message: Any, from: WebExtension.Port) {
            val obj = message as? JSONObject ?: return
            if (obj.has("overlay")) pageOverlayOpen = obj.optBoolean("overlay", false)
            if (obj.optBoolean("haptic", false)) {
                geckoView.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            }
            if (obj.optBoolean("openSpicetify", false)) {
                showStudio(true)
            }
            if (obj.optBoolean("closeSpicetify", false)) showStudio(false)
            obj.optJSONObject("frame")?.let { f ->
                pageColor = try { Color.parseColor(f.optString("top")) } catch (_: Exception) { null }
                dockHeight = f.optInt("dock", 0)
                layoutStudio()
                paintSystemBars()
            }
            if (obj.optBoolean("requestBundle", false)) pushCurrentBundleToExtension()
            if (obj.has("keepScreenOn")) {
                if (obj.optBoolean("keepScreenOn", false) && configState.keepScreenOnLyrics) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
            if (obj.has("setSpeed")) {
                val spd = obj.optDouble("setSpeed", 1.0).toFloat().coerceIn(0.5f, 2.0f)
                persistAndPushBundle(configState.copy(playbackSpeed = spd), true)
            }
        }

        override fun onDisconnect(from: WebExtension.Port) {
            if (nativePort == from) {
                nativePort = null
                pageOverlayOpen = false
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        linkFrom(intent)?.let(::openSpotifyLink)
    }

    private fun linkFrom(intent: Intent?): String? = when (intent?.action) {
        Intent.ACTION_VIEW -> intent.dataString
        Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            ?.let { Regex("(https://open\\.spotify\\.com/|spotify:)\\S+").find(it)?.value }
        else -> null
    }

    /** Opens a link inside the running web app when possible, so the current song keeps playing. */
    private fun openSpotifyLink(raw: String) {
        val parts = parseSpotifyLink(raw) ?: return
        if (nativePort != null && !loadFailed) {
            sendPageCommand(JSONObject().put("navigateUri", "spotify:" + parts.joinToString(":")))
        } else {
            session.loadUri("https://open.spotify.com/" + parts.joinToString("/"))
        }
    }

    private fun openExternally(uri: Uri) {
        if (uri.scheme != "https" && uri.scheme != "http") return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
        }
    }

    private fun recoverSession() {
        val now = System.currentTimeMillis()
        recentCrashes = if (now - lastCrashMs < 30_000L) recentCrashes + 1 else 1
        lastCrashMs = now
        // Two crashes within 30s -> auto-enable Safe Mode so a buggy third-party plugin never bricks the app.
        if (recentCrashes >= 2 && !configState.safeMode) {
            persistAndPushBundle(configState.copy(safeMode = true), false)
        }
        nativePort = null
        pageOverlayOpen = false
        GeckoPlaybackService.gecko = null
        GeckoPlaybackService.playing = false
        GeckoPlaybackService.poke(this)
        if (!session.isOpen) session.open(runtime!!)
        session.loadUri(lastUrl)
    }

    private fun checkForUpdatesSilently() {
        if (!configState.autoCheckUpdates || configState.githubRepo.isBlank()) return
        lifecycleScope.launch {
            val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
            val res = withContext(Dispatchers.IO) {
                RustCore.checkUpdate(configState.githubRepo, BuildConfig.VERSION_NAME, abi, configState.githubToken)
            }
            res.onSuccess { info ->
                if (info.updateAvailable) availableUpdateState = info
            }
        }
    }

    private fun offlinePage(): String {
        val html = """<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">
            <body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#121212;color:#fff;font:16px system-ui;text-align:center">
            <b style="font-size:22px">Sin conexión con Spotify</b>
            <span style="color:#b3b3b3;max-width:30ch">Se volverá a cargar solo en cuanto haya internet.</span>
            <a href="$SPOTIFY_WEB_URL" style="margin-top:12px;padding:14px 28px;border-radius:99px;background:#1db954;color:#000;font-weight:700;text-decoration:none">Reintentar</a>"""
        return "data:text/html;charset=utf-8," + Uri.encode(html)
    }

    private fun reloadWhenBackOnline() {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                if (!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) return
                runOnUiThread {
                    if (loadFailed && session.isOpen) {
                        loadFailed = false
                        session.loadUri(lastUrl)
                    }
                }
            }
        }
        cm.registerDefaultNetworkCallback(cb)
        networkCallback = cb
    }

    override fun onDestroy() {
        networkCallback?.let { getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(it) }
        if (isFinishing) NativeAudioFx.release()
        geckoView.releaseSession()
        super.onDestroy()
    }

    override fun onStart() {
        super.onStart()
        session.setActive(true)
    }

    override fun onStop() {
        super.onStop()
        // Stops rendering and slows page timers while hidden; audio keeps playing.
        session.setActive(false)
        if (!configState.backgroundAudio && GeckoPlaybackService.playing) {
            GeckoPlaybackService.gecko?.pause()
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 101)
        }
    }

    @Suppress("DEPRECATION")
    private fun applySystemBarsFromTheme(cfg: SpicetifyDesktopConfig, themes: List<SpicetifyThemeItem>) {
        val active = themes.find { it.id == cfg.themeId } ?: themes.firstOrNull()
        val rawMain = cfg.customMainHex.takeIf { it.isNotBlank() } ?: active?.mainHex ?: "#121212"
        mainColor = try { Color.parseColor(if (rawMain.startsWith("#")) rawMain else "#$rawMain") } catch (_: Exception) { 0xFF121212.toInt() }
        geckoView.setBackgroundColor(mainColor)
        paintSystemBars()
    }

    // The status bar continues the artwork colour of the page or player on screen; the bottom follows the theme.
    @Suppress("DEPRECATION")
    private fun paintSystemBars() {
        val top = pageColor?.takeIf { !showDrawerState } ?: mainColor
        rootFrame.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(top, mainColor))
        window.statusBarColor = top
        window.navigationBarColor = mainColor
        WindowCompat.getInsetsController(window, rootFrame).apply {
            isAppearanceLightStatusBars = ColorUtils.calculateLuminance(top) > 0.5
            isAppearanceLightNavigationBars = ColorUtils.calculateLuminance(mainColor) > 0.5
        }
    }

    // Spicetify opens as one more tab: the page keeps its navigation bar and mini player visible below it.
    private fun showStudio(open: Boolean) {
        if (open == showDrawerState) return
        showDrawerState = open
        sendPageCommand(JSONObject().put("studio", open))
        drawerView.animate().cancel()
        if (open) {
            drawerView.alpha = 0f
            drawerView.visibility = View.VISIBLE
            drawerView.animate().alpha(1f).setDuration(160).start()
        } else {
            drawerView.visibility = View.GONE
            (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(drawerView.windowToken, 0)
        }
        paintSystemBars()
    }

    private fun layoutStudio() {
        if (!::drawerView.isInitialized) return
        val lp = drawerView.layoutParams as FrameLayout.LayoutParams
        val margin = if (keyboardOpen) 0 else dockHeight
        if (lp.bottomMargin != margin) {
            lp.bottomMargin = margin
            drawerView.layoutParams = lp
        }
    }

    private fun reloadThemes() {
        lifecycleScope.launch {
            themesState = withContext(Dispatchers.IO) {
                RustCore.getSpicetifyThemes().getOrDefault(themesState)
            }
            applySystemBarsFromTheme(configState, themesState)
        }
    }

    private fun persistAndPushBundle(newCfg: SpicetifyDesktopConfig, push: Boolean) {
        configState = newCfg
        NativeAudioFx.apply(newCfg.eqEnabled, newCfg.eqPreset, newCfg.bassBoost)
        applySystemBarsFromTheme(newCfg, themesState)
        lifecycleScope.launch {
            withContext(Dispatchers.IO) { RustCore.saveSpicetifyConfig(newCfg) }
            themesState = withContext(Dispatchers.IO) { RustCore.getSpicetifyThemes().getOrDefault(themesState) }
            applySystemBarsFromTheme(newCfg, themesState)
            if (push) pushCurrentBundleToExtension()
        }
    }

    private fun sendPageCommand(payload: JSONObject) {
        try {
            nativePort?.postMessage(payload)
        } catch (_: Exception) {
        }
    }

    private fun resolveDeviceName(): String {
        val globalName = try {
            Settings.Global.getString(contentResolver, Settings.Global.DEVICE_NAME)?.trim()
        } catch (_: Exception) {
            null
        }
        if (!globalName.isNullOrBlank()) return globalName.take(48)

        val btName = try {
            Settings.Secure.getString(contentResolver, "bluetooth_name")?.trim()
        } catch (_: Exception) {
            null
        }
        if (!btName.isNullOrBlank()) return btName.take(48)

        val brand = Build.MANUFACTURER.orEmpty().trim()
        val model = Build.MODEL.orEmpty().trim()
        val fallback = when {
            model.isBlank() -> "Android"
            brand.isBlank() || model.startsWith(brand, ignoreCase = true) -> model
            else -> "${brand.replaceFirstChar { it.uppercase() }} $model"
        }
        return fallback.take(48)
    }

    private fun pushCurrentBundleToExtension() {
        lifecycleScope.launch {
            val bundle = withContext(Dispatchers.IO) {
                RustCore.buildSpicetifyBundleJson().getOrNull()
            } ?: return@launch
            bundle.put("deviceName", resolveDeviceName())
            sendPageCommand(JSONObject().put("bundle", bundle))
        }
    }
}
