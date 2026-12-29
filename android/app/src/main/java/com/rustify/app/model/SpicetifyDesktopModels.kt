package com.rustify.app.model

import org.json.JSONArray
import org.json.JSONObject

data class SpicetifyThemeItem(
    val id: String,
    val name: String,
    val author: String = "Spicetify",
    val tagline: String = "",
    val mainHex: String = "#121212",
    val sidebarHex: String = "#000000",
    val cardHex: String = "#181818",
    val accentHex: String = "#1DB954",
    val textHex: String = "#FFFFFF",
    val subtextHex: String = "#B3B3B3",
    val extraCss: String = "",
    val schemes: JSONArray = JSONArray(),
    val scheme: String = ""
) {
    val schemeNames: List<String>
        get() = List(schemes.length()) { schemes.getJSONObject(it).optString("name") }

    fun toJsonObject(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("author", author)
        put("tagline", tagline)
        put("main_hex", mainHex)
        put("sidebar_hex", sidebarHex)
        put("card_hex", cardHex)
        put("accent_hex", accentHex)
        put("text_hex", textHex)
        put("subtext_hex", subtextHex)
        put("extra_css", extraCss)
        put("schemes", schemes)
        put("scheme", scheme)
    }

    companion object {
        fun fromJson(obj: JSONObject): SpicetifyThemeItem = SpicetifyThemeItem(
            id = obj.optString("id", "spotify_classic"),
            name = obj.optString("name", "Spotify Classic"),
            author = obj.optString("author", "Spicetify"),
            tagline = obj.optString("tagline", ""),
            mainHex = obj.optString("main_hex", "#121212"),
            sidebarHex = obj.optString("sidebar_hex", "#000000"),
            cardHex = obj.optString("card_hex", "#181818"),
            accentHex = obj.optString("accent_hex", "#1DB954"),
            textHex = obj.optString("text_hex", "#FFFFFF"),
            subtextHex = obj.optString("subtext_hex", "#B3B3B3"),
            extraCss = obj.optString("extra_css", ""),
            schemes = obj.optJSONArray("schemes") ?: JSONArray(),
            scheme = obj.optString("scheme", "")
        )

        fun listFromJson(arr: JSONArray?): List<SpicetifyThemeItem> {
            if (arr == null) return emptyList()
            return List(arr.length()) { i -> fromJson(arr.getJSONObject(i)) }
        }
    }
}

data class SpicetifyExtensionItem(
    val id: String,
    val name: String,
    val description: String = "",
    val author: String = "",
    val sourceUrl: String = "",
    val code: String = "",
    val enabled: Boolean = true,
    val builtin: Boolean = false
) {
    fun toJsonObject(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("description", description)
        put("author", author)
        put("source_url", sourceUrl)
        put("code", code)
        put("enabled", enabled)
        put("builtin", builtin)
    }

    companion object {
        fun fromJson(obj: JSONObject): SpicetifyExtensionItem = SpicetifyExtensionItem(
            id = obj.optString("id"),
            name = obj.optString("name", "Extension"),
            description = obj.optString("description", ""),
            author = obj.optString("author", ""),
            sourceUrl = obj.optString("source_url", ""),
            code = obj.optString("code", ""),
            enabled = obj.optBoolean("enabled", true),
            builtin = obj.optBoolean("builtin", false)
        )

        fun listFromJson(arr: JSONArray?): List<SpicetifyExtensionItem> {
            if (arr == null) return emptyList()
            return List(arr.length()) { i -> fromJson(arr.getJSONObject(i)) }
        }
    }
}

/** Community CSS snippet installed from the Marketplace. */
data class InstalledSnippet(val title: String, val code: String) {
    fun toJsonObject(): JSONObject = JSONObject().put("title", title).put("code", code)

    companion object {
        fun listFromJson(arr: JSONArray?): List<InstalledSnippet> {
            if (arr == null) return emptyList()
            return List(arr.length()) { i ->
                arr.getJSONObject(i).let { InstalledSnippet(it.optString("title"), it.optString("code")) }
            }
        }
    }
}

data class MarketplaceItem(
    val kind: String,
    val name: String,
    val description: String,
    val author: String,
    val repo: String,
    val stars: Int,
    val previewUrl: String,
    val mainUrl: String,
    val cssUrl: String,
    val schemesUrl: String,
    val code: String
) {
    companion object {
        fun listFromJson(arr: JSONArray?): List<MarketplaceItem> {
            if (arr == null) return emptyList()
            return List(arr.length()) { i ->
                val o = arr.getJSONObject(i)
                MarketplaceItem(
                    kind = o.optString("kind"),
                    name = o.optString("name"),
                    description = o.optString("description"),
                    author = o.optString("author"),
                    repo = o.optString("repo"),
                    stars = o.optInt("stars"),
                    previewUrl = o.optString("preview_url"),
                    mainUrl = o.optString("main_url"),
                    cssUrl = o.optString("css_url"),
                    schemesUrl = o.optString("schemes_url"),
                    code = o.optString("code")
                )
            }
        }
    }
}

data class SpicetifySnippetsConfig(
    val mobileAdapter: Boolean = true,
    val hideRightSidebar: Boolean = true,
    val hideUpsellBanners: Boolean = true,
    val roundedCovers: Boolean = true,
    val neonProgressBar: Boolean = true,
    val compactTrackRows: Boolean = false,
    val smoothCoverGlow: Boolean = true,
    val floatingMiniPlayer: Boolean = true,
    val ambientPlayerBg: Boolean = true,
    val animatedCoverZoom: Boolean = true,
    val cleanMobileTracklists: Boolean = true,
    val glassmorphism: Boolean = false,
    val compactBottomNav: Boolean = false,
    val hidePodcastShelves: Boolean = false,
    val performanceMode: Boolean = true
) {
    fun toJsonObject(): JSONObject = JSONObject().apply {
        put("mobile_adapter", mobileAdapter)
        put("hide_right_sidebar", hideRightSidebar)
        put("hide_upsell_banners", hideUpsellBanners)
        put("rounded_covers", roundedCovers)
        put("neon_progress_bar", neonProgressBar)
        put("compact_track_rows", compactTrackRows)
        put("smooth_cover_glow", smoothCoverGlow)
        put("floating_mini_player", floatingMiniPlayer)
        put("ambient_player_bg", ambientPlayerBg)
        put("animated_cover_zoom", animatedCoverZoom)
        put("clean_mobile_tracklists", cleanMobileTracklists)
        put("glassmorphism", glassmorphism)
        put("compact_bottom_nav", compactBottomNav)
        put("hide_podcast_shelves", hidePodcastShelves)
        put("performance_mode", performanceMode)
    }

    companion object {
        fun fromJson(obj: JSONObject?): SpicetifySnippetsConfig {
            if (obj == null) return SpicetifySnippetsConfig()
            return SpicetifySnippetsConfig(
                mobileAdapter = obj.optBoolean("mobile_adapter", true),
                hideRightSidebar = obj.optBoolean("hide_right_sidebar", true),
                hideUpsellBanners = obj.optBoolean("hide_upsell_banners", true),
                roundedCovers = obj.optBoolean("rounded_covers", true),
                neonProgressBar = obj.optBoolean("neon_progress_bar", true),
                compactTrackRows = obj.optBoolean("compact_track_rows", false),
                smoothCoverGlow = obj.optBoolean("smooth_cover_glow", true),
                floatingMiniPlayer = obj.optBoolean("floating_mini_player", true),
                ambientPlayerBg = obj.optBoolean("ambient_player_bg", true),
                animatedCoverZoom = obj.optBoolean("animated_cover_zoom", true),
                cleanMobileTracklists = obj.optBoolean("clean_mobile_tracklists", true),
                glassmorphism = obj.optBoolean("glassmorphism", false),
                compactBottomNav = obj.optBoolean("compact_bottom_nav", false),
                hidePodcastShelves = obj.optBoolean("hide_podcast_shelves", false),
                performanceMode = obj.optBoolean("performance_mode", true)
            )
        }
    }
}

data class SpicetifyDesktopConfig(
    val themeId: String = "catppuccin_mocha",
    val customAccentHex: String = "",
    val customMainHex: String = "",
    val customCardHex: String = "",
    val customSidebarHex: String = "",
    val fontFamily: String = "system",
    val borderRadius: Int = 12,
    val uiScale: Float = 1.0f,
    val desktopMode: Boolean = true,
    val backgroundAudio: Boolean = true,
    val playbackSpeed: Float = 1.0f,
    val preservesPitch: Boolean = true,
    val keepScreenOnLyrics: Boolean = true,
    val safeMode: Boolean = false,
    val eqEnabled: Boolean = false,
    val eqPreset: String = "Flat",
    val bassBoost: Int = 0,
    val snippets: SpicetifySnippetsConfig = SpicetifySnippetsConfig(),
    val customThemes: List<SpicetifyThemeItem> = emptyList(),
    val extensions: List<SpicetifyExtensionItem> = emptyList(),
    val customCss: String = "",
    val customJs: String = "",
    val installedSnippets: List<InstalledSnippet> = emptyList(),
    val githubRepo: String = "MiguelPerezDeBanos/Rustify-Vanced",
    val githubToken: String = "",
    val autoCheckUpdates: Boolean = true
) {
    fun toJson(): String = JSONObject().apply {
        put("theme_id", themeId)
        put("custom_accent_hex", customAccentHex)
        put("custom_main_hex", customMainHex)
        put("custom_card_hex", customCardHex)
        put("custom_sidebar_hex", customSidebarHex)
        put("font_family", fontFamily)
        put("border_radius", borderRadius)
        put("ui_scale", uiScale.toDouble())
        put("desktop_mode", desktopMode)
        put("background_audio", backgroundAudio)
        put("playback_speed", playbackSpeed.toDouble())
        put("preserves_pitch", preservesPitch)
        put("keep_screen_on_lyrics", keepScreenOnLyrics)
        put("safe_mode", safeMode)
        put("eq_enabled", eqEnabled)
        put("eq_preset", eqPreset)
        put("bass_boost", bassBoost)
        put("snippets", snippets.toJsonObject())
        put("custom_themes", JSONArray(customThemes.map { it.toJsonObject() }))
        put("extensions", JSONArray(extensions.map { it.toJsonObject() }))
        put("custom_css", customCss)
        put("custom_js", customJs)
        put("installed_snippets", JSONArray(installedSnippets.map { it.toJsonObject() }))
        put("github_repo", githubRepo)
        put("github_token", githubToken)
        put("auto_check_updates", autoCheckUpdates)
    }.toString()

    companion object {
        fun fromJson(obj: JSONObject): SpicetifyDesktopConfig = SpicetifyDesktopConfig(
            themeId = obj.optString("theme_id", "catppuccin_mocha"),
            customAccentHex = obj.optString("custom_accent_hex", ""),
            customMainHex = obj.optString("custom_main_hex", ""),
            customCardHex = obj.optString("custom_card_hex", ""),
            customSidebarHex = obj.optString("custom_sidebar_hex", ""),
            fontFamily = obj.optString("font_family", "system"),
            borderRadius = obj.optInt("border_radius", 12).coerceIn(0, 28),
            uiScale = obj.optDouble("ui_scale", 1.0).toFloat().coerceIn(0.85f, 1.15f),
            desktopMode = obj.optBoolean("desktop_mode", true),
            backgroundAudio = obj.optBoolean("background_audio", true),
            playbackSpeed = obj.optDouble("playback_speed", 1.0).toFloat().coerceIn(0.5f, 2.0f),
            preservesPitch = obj.optBoolean("preserves_pitch", true),
            keepScreenOnLyrics = obj.optBoolean("keep_screen_on_lyrics", true),
            safeMode = obj.optBoolean("safe_mode", false),
            eqEnabled = obj.optBoolean("eq_enabled", false),
            eqPreset = obj.optString("eq_preset", "Flat"),
            bassBoost = obj.optInt("bass_boost", 0).coerceIn(0, 1000),
            snippets = SpicetifySnippetsConfig.fromJson(obj.optJSONObject("snippets")),
            customThemes = SpicetifyThemeItem.listFromJson(obj.optJSONArray("custom_themes")),
            extensions = SpicetifyExtensionItem.listFromJson(obj.optJSONArray("extensions")),
            customCss = obj.optString("custom_css", ""),
            customJs = obj.optString("custom_js", ""),
            installedSnippets = InstalledSnippet.listFromJson(obj.optJSONArray("installed_snippets")),
            githubRepo = obj.optString("github_repo", "MiguelPerezDeBanos/Rustify-Vanced"),
            githubToken = obj.optString("github_token", ""),
            autoCheckUpdates = obj.optBoolean("auto_check_updates", true)
        )
    }
}
