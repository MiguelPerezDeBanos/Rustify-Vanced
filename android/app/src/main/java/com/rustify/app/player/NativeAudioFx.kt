package com.rustify.app.player

import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer

/**
 * Native Android Equalizer + BassBoost attached to the global output mix (session 0).
 * Wrapped defensively because some OEMs restrict audio effects on session 0.
 */
object NativeAudioFx {
    val PRESETS: List<Pair<String, ShortArray>> = listOf(
        "Flat" to shortArrayOf(0, 0, 0, 0, 0),
        "Bass Boost" to shortArrayOf(500, 350, 0, 50, 150),
        "Vocal" to shortArrayOf(-150, 100, 420, 320, 100),
        "Electrónica" to shortArrayOf(450, 220, -100, 250, 480),
        "Rock" to shortArrayOf(350, 150, -120, 220, 380),
        "Pop" to shortArrayOf(-100, 200, 350, 200, -100),
        "Clásica" to shortArrayOf(250, 100, -150, 180, 300)
    )

    private var eq: Equalizer? = null
    private var bass: BassBoost? = null

    fun apply(enabled: Boolean, preset: String, bassStrength: Int) {
        if (!enabled) {
            release()
            return
        }
        try {
            if (eq == null) {
                eq = Equalizer(0, 0)
            }
            eq?.let { e ->
                e.enabled = true
                val bands = e.numberOfBands.toInt()
                val range = e.bandLevelRange
                val minLvl = range[0].toInt()
                val maxLvl = range[1].toInt()
                val curve = PRESETS.find { it.first.equals(preset, ignoreCase = true) }?.second
                    ?: PRESETS.first().second
                for (i in 0 until bands) {
                    val target = curve[(i * curve.size / bands).coerceIn(0, curve.lastIndex)].toInt()
                    e.setBandLevel(i.toShort(), target.coerceIn(minLvl, maxLvl).toShort())
                }
            }
        } catch (_: Throwable) {
            releaseEq()
        }

        try {
            val clamped = bassStrength.coerceIn(0, 1000).toShort()
            if (clamped > 0) {
                if (bass == null) bass = BassBoost(0, 0)
                bass?.let { b ->
                    b.enabled = true
                    if (b.strengthSupported) b.setStrength(clamped)
                }
            } else {
                releaseBass()
            }
        } catch (_: Throwable) {
            releaseBass()
        }
    }

    private fun releaseEq() {
        try { eq?.enabled = false } catch (_: Throwable) {}
        try { eq?.release() } catch (_: Throwable) {}
        eq = null
    }

    private fun releaseBass() {
        try { bass?.enabled = false } catch (_: Throwable) {}
        try { bass?.release() } catch (_: Throwable) {}
        bass = null
    }

    fun release() {
        releaseEq()
        releaseBass()
    }
}
