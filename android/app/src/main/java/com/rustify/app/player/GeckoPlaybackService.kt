package com.rustify.app.player

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import com.rustify.app.MainActivity
import com.rustify.app.R

class GeckoPlaybackService : Service() {
    companion object {
        private const val CH = "rustify_playback"
        private const val NOTIF_ID = 3001
        private const val A_PREV = "rustify.prev"
        private const val A_TOGGLE = "rustify.toggle"
        private const val A_NEXT = "rustify.next"
        private const val IDLE_STOP_MS = 10 * 60 * 1000L

        @JvmField var gecko: org.mozilla.geckoview.MediaSession? = null
        @JvmField var title: String = ""
        @JvmField var artist: String = ""
        @JvmField var album: String = ""
        @JvmField var art: Bitmap? = null
        @JvmField var playing: Boolean = false
        @JvmField var features: Long = 0L
        @JvmField var pos: Double = 0.0
        @JvmField var dur: Double = 0.0
        @JvmField var rate: Double = 1.0

        private var instance: GeckoPlaybackService? = null

        fun poke(context: Context) {
            val inst = instance
            if (inst != null) {
                inst.render()
            } else if (gecko != null) {
                try {
                    context.startForegroundService(Intent(context, GeckoPlaybackService::class.java))
                } catch (_: Exception) {
                }
            }
        }
    }

    private lateinit var session: MediaSession
    private var cpuLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var foreground = false
    private var shownMeta: List<Any?>? = null
    private var shownNotif: List<Any?>? = null

    // Gecko leaves audio focus to the app: without this, Rustify plays over calls and other players.
    private var hasFocus = false
    private var resumeOnGain = false
    private val focusRequest by lazy {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            .setOnAudioFocusChangeListener { change ->
                when (change) {
                    AudioManager.AUDIOFOCUS_GAIN -> {
                        hasFocus = true
                        if (resumeOnGain) gecko?.play()
                        resumeOnGain = false
                    }
                    AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                        resumeOnGain = playing
                        gecko?.pause()
                    }
                    AudioManager.AUDIOFOCUS_LOSS -> {
                        hasFocus = false
                        resumeOnGain = false
                        gecko?.pause()
                    }
                }
            }
            .build()
    }

    // Headphones unplugged or Bluetooth dropped: never blast the phone speaker.
    private val noisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY && playing) gecko?.pause()
        }
    }
    private val idleHandler = Handler(Looper.getMainLooper())
    private val stopIfIdle = Runnable {
        if (!playing) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    @Suppress("DEPRECATION")
    override fun onCreate() {
        super.onCreate()
        instance = this
        val nm = getSystemService(NotificationManager::class.java)
        nm?.createNotificationChannel(
            NotificationChannel(CH, "Reproducción de Rustify", NotificationManager.IMPORTANCE_LOW)
        )

        session = MediaSession(this, "RustifySpicetify").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { gecko?.play() }
                override fun onPause() { gecko?.pause() }
                override fun onSkipToNext() { gecko?.nextTrack() }
                override fun onSkipToPrevious() { gecko?.previousTrack() }
                override fun onSeekTo(ms: Long) { gecko?.seekTo(ms / 1000.0, false) }
            })
        }

        registerReceiver(noisyReceiver, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))

        cpuLock = getSystemService(PowerManager::class.java)
            ?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rustify:playback")
        wifiLock = applicationContext.getSystemService(WifiManager::class.java)
            ?.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "rustify:playback")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action
        val g = gecko
        if (g != null && action != null) {
            when (action) {
                A_TOGGLE -> if (playing) g.pause() else g.play()
                A_PREV -> g.previousTrack()
                A_NEXT -> g.nextTrack()
            }
        }
        render()
        return START_NOT_STICKY
    }

    private fun actionIntent(action: String, reqCode: Int): PendingIntent =
        PendingIntent.getService(
            this,
            reqCode,
            Intent(this, GeckoPlaybackService::class.java).setAction(action),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

    @Suppress("DEPRECATION")
    private fun render() {
        if (gecko == null) {
            // startForegroundService() demands a startForeground() call even if there is nothing left to play.
            if (!foreground) enterForeground(Notification.Builder(this, CH).setSmallIcon(R.drawable.ic_launcher_foreground).build())
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return
        }

        if (playing && !hasFocus) {
            hasFocus = getSystemService(AudioManager::class.java)
                ?.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        }

        var actions = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE
        if ((features and org.mozilla.geckoview.MediaSession.Feature.NEXT_TRACK) != 0L) {
            actions = actions or PlaybackState.ACTION_SKIP_TO_NEXT
        }
        if ((features and org.mozilla.geckoview.MediaSession.Feature.PREVIOUS_TRACK) != 0L) {
            actions = actions or PlaybackState.ACTION_SKIP_TO_PREVIOUS
        }
        if ((features and org.mozilla.geckoview.MediaSession.Feature.SEEK_TO) != 0L) {
            actions = actions or PlaybackState.ACTION_SEEK_TO
        }

        val durMs = if (dur.isFinite() && dur > 0) (dur * 1000.0).toLong() else -1L
        val posMs = if (pos.isFinite() && pos >= 0) (pos * 1000.0).toLong() else 0L

        // Position updates arrive constantly; only resend the artwork bitmap when something changed.
        val meta = listOf(title, artist, album, art, durMs)
        if (meta != shownMeta) {
            shownMeta = meta
            session.setMetadata(
                MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                    .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
                    .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art)
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, durMs)
                    .build()
            )
        }
        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(actions)
                .setState(
                    if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                    posMs,
                    if (playing) rate.toFloat() else 0f
                )
                .build()
        )
        session.isActive = true

        val shown = listOf(title, artist, art, playing)
        if (!foreground || shown != shownNotif) {
            shownNotif = shown
            showNotification()
        }

        if (playing) {
            if (cpuLock?.isHeld == false) cpuLock?.acquire(4 * 60 * 60 * 1000L)
            if (wifiLock?.isHeld == false) wifiLock?.acquire()
        } else {
            if (cpuLock?.isHeld == true) cpuLock?.release()
            if (wifiLock?.isHeld == true) wifiLock?.release()
        }

        idleHandler.removeCallbacks(stopIfIdle)
        if (!playing) {
            idleHandler.postDelayed(stopIfIdle, IDLE_STOP_MS)
        }
    }

    private fun enterForeground(notif: Notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(NOTIF_ID, notif)
        }
        foreground = true
    }

    private fun showNotification() {
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE
        )

        val notif = Notification.Builder(this, CH)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title.ifBlank { "Rustify · Spicetify" })
            .setContentText(artist)
            .setLargeIcon(art)
            .setContentIntent(openApp)
            .setOngoing(playing)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, android.R.drawable.ic_media_previous),
                    "Anterior",
                    actionIntent(A_PREV, 1)
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(
                        this,
                        if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
                    ),
                    if (playing) "Pausar" else "Reproducir",
                    actionIntent(A_TOGGLE, 2)
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, android.R.drawable.ic_media_next),
                    "Siguiente",
                    actionIntent(A_NEXT, 3)
                ).build()
            )
            .setStyle(
                Notification.MediaStyle()
                    .setMediaSession(session.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2)
            )
            .build()

        if (!foreground) {
            enterForeground(notif)
        } else {
            getSystemService(NotificationManager::class.java)?.notify(NOTIF_ID, notif)
        }
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        gecko?.pause()
        stopSelf()
    }

    override fun onDestroy() {
        idleHandler.removeCallbacks(stopIfIdle)
        if (cpuLock?.isHeld == true) cpuLock?.release()
        if (wifiLock?.isHeld == true) wifiLock?.release()
        if (hasFocus) getSystemService(AudioManager::class.java)?.abandonAudioFocusRequest(focusRequest)
        unregisterReceiver(noisyReceiver)
        session.release()
        instance = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
