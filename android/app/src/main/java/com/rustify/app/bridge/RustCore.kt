package com.rustify.app.bridge

import com.rustify.app.model.MarketplaceItem
import com.rustify.app.model.SpicetifyDesktopConfig
import com.rustify.app.model.SpicetifyThemeItem
import com.rustify.app.model.UpdateInfo
import org.json.JSONArray
import org.json.JSONObject

object RustCore {
    init {
        System.loadLibrary("rustify_core")
    }

    private external fun nativeInit(dataDir: String): String
    private external fun nativeGetSpicetifyThemes(): String
    private external fun nativeGetSpicetifyConfig(): String
    private external fun nativeSaveSpicetifyConfig(configJson: String): String
    private external fun nativeInstallSpicetifyExtension(name: String, url: String): String
    private external fun nativeInstallSpicetifyTheme(name: String, colorIniUrl: String, userCssUrl: String): String
    private external fun nativeMarketplaceBrowse(kind: String, query: String, page: Int): String
    private external fun nativeBuildSpicetifyJs(): String
    private external fun nativeCheckUpdate(repo: String, currentVersion: String, deviceAbi: String, token: String): String
    private external fun nativeDownloadApk(downloadUrl: String, destPath: String, expectedSha256: String): String

    private fun parseEnvelope(raw: String): Result<Any?> {
        return try {
            val obj = JSONObject(raw)
            if (obj.optBoolean("ok", false)) {
                Result.success(obj.opt("data"))
            } else {
                Result.failure(IllegalStateException(obj.optString("error", "Error en Rust core")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun init(dataDir: String): Result<String> =
        parseEnvelope(nativeInit(dataDir)).map { it?.toString().orEmpty() }

    fun getSpicetifyThemes(): Result<List<SpicetifyThemeItem>> =
        parseEnvelope(nativeGetSpicetifyThemes()).map { SpicetifyThemeItem.listFromJson(it as? JSONArray) }

    fun getSpicetifyConfig(): Result<SpicetifyDesktopConfig> =
        parseEnvelope(nativeGetSpicetifyConfig()).map { SpicetifyDesktopConfig.fromJson(it as JSONObject) }

    fun saveSpicetifyConfig(config: SpicetifyDesktopConfig): Result<SpicetifyDesktopConfig> =
        parseEnvelope(nativeSaveSpicetifyConfig(config.toJson())).map { SpicetifyDesktopConfig.fromJson(it as JSONObject) }

    fun installSpicetifyExtension(name: String, url: String): Result<SpicetifyDesktopConfig> =
        parseEnvelope(nativeInstallSpicetifyExtension(name, url)).map { SpicetifyDesktopConfig.fromJson(it as JSONObject) }

    fun installSpicetifyTheme(name: String, colorIniUrl: String, userCssUrl: String): Result<SpicetifyDesktopConfig> =
        parseEnvelope(nativeInstallSpicetifyTheme(name, colorIniUrl, userCssUrl)).map { SpicetifyDesktopConfig.fromJson(it as JSONObject) }

    fun browseMarketplace(kind: String, query: String, page: Int): Result<List<MarketplaceItem>> =
        parseEnvelope(nativeMarketplaceBrowse(kind, query, page)).map { MarketplaceItem.listFromJson(it as? JSONArray) }

    fun buildSpicetifyBundleJson(): Result<JSONObject> =
        parseEnvelope(nativeBuildSpicetifyJs()).map { it as JSONObject }

    fun checkUpdate(repo: String, currentVersion: String, deviceAbi: String, token: String = ""): Result<UpdateInfo> =
        parseEnvelope(nativeCheckUpdate(repo, currentVersion, deviceAbi, token)).map { UpdateInfo.fromJson(it as JSONObject) }

    fun downloadApk(downloadUrl: String, destPath: String, expectedSha256: String = ""): Result<String> =
        parseEnvelope(nativeDownloadApk(downloadUrl, destPath, expectedSha256)).map { it.toString() }
}
