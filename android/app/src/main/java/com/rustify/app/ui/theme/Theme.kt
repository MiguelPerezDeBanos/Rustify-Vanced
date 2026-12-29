package com.rustify.app.ui.theme

import androidx.compose.ui.graphics.Color

fun parseHexColor(hex: String): Color? {
    val clean = hex.trim().removePrefix("#")
    return try {
        when (clean.length) {
            6 -> Color(("FF$clean").toLong(16))
            8 -> Color(clean.toLong(16))
            else -> null
        }
    } catch (_: Exception) {
        null
    }
}
