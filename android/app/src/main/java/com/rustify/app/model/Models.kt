package com.rustify.app.model

import org.json.JSONObject

data class UpdateInfo(
    val updateAvailable: Boolean,
    val currentVersion: String,
    val latestVersion: String,
    val releaseName: String,
    val releaseNotes: String,
    val downloadUrl: String,
    val assetName: String,
    val assetSize: Long,
    val htmlUrl: String,
    val sha256: String = ""
) {
    companion object {
        fun fromJson(obj: JSONObject): UpdateInfo = UpdateInfo(
            updateAvailable = obj.optBoolean("update_available", false),
            currentVersion = obj.optString("current_version", ""),
            latestVersion = obj.optString("latest_version", ""),
            releaseName = obj.optString("release_name", ""),
            releaseNotes = obj.optString("release_notes", ""),
            downloadUrl = obj.optString("download_url", ""),
            assetName = obj.optString("asset_name", ""),
            assetSize = obj.optLong("asset_size", 0L),
            htmlUrl = obj.optString("html_url", ""),
            sha256 = obj.optString("sha256", "")
        )
    }
}
