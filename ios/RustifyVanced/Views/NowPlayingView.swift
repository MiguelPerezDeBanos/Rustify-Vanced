import SwiftUI
import UIKit

struct NowPlayingView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager
    @Environment(\.dismiss) var dismiss

    @State private var showLyrics = false
    @State private var showQueue = false
    @State private var showSpeedSheet = false
    @State private var showSleepSheet = false
    @State private var vinylAngle: Double = 0
    @State private var seekHudText: String?

    private var theme: SpicetifyTheme { library.activeTheme }

    var body: some View {
        ZStack {
            // Dynamic blurred cover art ambient backdrop (Demus / Rustify Vanced style)
            theme.mainColor.ignoresSafeArea()
            if library.settings.ambientPlayerBg, let url = player.currentTrack?.artworkURL, !url.isEmpty {
                ArtworkView(url: url, size: 600, radius: 0, fallbackColor: theme.cardColor)
                    .blur(radius: 56)
                    .saturation(1.6)
                    .opacity(0.45)
                    .ignoresSafeArea()
                LinearGradient(
                    colors: [.black.opacity(0.25), theme.mainColor.opacity(0.85), theme.mainColor],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .ignoresSafeArea()
            }

            if let track = player.currentTrack {
                VStack(spacing: 14) {
                    // Header
                    HStack {
                        Button { dismiss() } label: {
                            Image(systemName: "chevron.down")
                                .font(.title3.bold())
                                .foregroundColor(theme.textColor)
                                .frame(width: 44, height: 44)
                        }
                        Spacer()
                        HStack(spacing: 6) {
                            Image(systemName: player.isPlaying ? "waveform" : "pause.circle")
                                .foregroundColor(player.isPlaying ? theme.accentColor : theme.subtextColor)
                            Text(player.isBuffering ? "Cargando..." : (player.isPlaying ? "Reproduciendo" : "En pausa"))
                                .font(.caption.bold())
                                .foregroundColor(theme.textColor)
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(.white.opacity(0.1))
                        .clipShape(Capsule())
                        Spacer()
                        Button { showLyrics.toggle() } label: {
                            Image(systemName: showLyrics ? "quote.bubble.fill" : "quote.bubble")
                                .font(.title3)
                                .foregroundColor(showLyrics ? theme.accentColor : theme.textColor)
                                .frame(width: 44, height: 44)
                        }
                    }

                    if showLyrics {
                        SpicyLyricsView(track: track)
                            .frame(maxHeight: .infinity)
                    } else if let yt = player.activeYouTubeTrack, let vid = yt.youtubeVideoID {
                        YouTubeEmbedView(videoID: vid)
                            .aspectRatio(16.0 / 9.0, contentMode: .fit)
                            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                            .shadow(radius: 16)
                            .frame(maxHeight: .infinity)
                    } else {
                        // Cover Art with zoom-on-pause, spinning vinyl, swipe next/prev & double-tap ±10s
                        ZStack {
                            ArtworkView(
                                url: track.artworkURL,
                                size: min(UIScreen.main.bounds.width - 56, 330),
                                radius: library.settings.vinylCover ? 200 : CGFloat(library.settings.borderRadius),
                                fallbackColor: theme.accentColor
                            )
                            .scaleEffect(library.settings.zoomOnPause && !player.isPlaying ? 0.90 : 1.0)
                            .rotationEffect(.degrees(library.settings.vinylCover ? vinylAngle : 0))
                            .animation(.spring(response: 0.38, dampingFraction: 0.78), value: player.isPlaying)
                            .shadow(color: .black.opacity(0.55), radius: 24, y: 12)
                            .onAppear {
                                if library.settings.vinylCover && player.isPlaying {
                                    withAnimation(.linear(duration: 18).repeatForever(autoreverses: false)) {
                                        vinylAngle = 360
                                    }
                                }
                            }
                            .gesture(
                                DragGesture(minimumDistance: 30)
                                    .onEnded { val in
                                        if val.translation.height > 90 { dismiss() }
                                        else if val.translation.width < -60 { player.next() }
                                        else if val.translation.width > 60 { player.previous() }
                                    }
                            )

                            HStack(spacing: 0) {
                                Color.clear.contentShape(Rectangle()).onTapGesture(count: 2) {
                                    player.skip(by: -10)
                                    flashHud("-10s")
                                }
                                Color.clear.contentShape(Rectangle()).onTapGesture(count: 2) {
                                    player.skip(by: 10)
                                    flashHud("+10s")
                                }
                            }

                            if let hud = seekHudText {
                                Text(hud)
                                    .font(.headline.bold())
                                    .foregroundColor(.white)
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 8)
                                    .background(.black.opacity(0.72))
                                    .clipShape(Capsule())
                            }
                        }
                        .frame(maxHeight: .infinity)
                    }

                    // Track title & Like
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(track.title)
                                .font(.title3.bold())
                                .foregroundColor(theme.textColor)
                                .lineLimit(1)
                            Text(track.artist)
                                .font(.subheadline)
                                .foregroundColor(theme.subtextColor)
                                .lineLimit(1)
                        }
                        Spacer()
                        Button { library.toggleLike(track) } label: {
                            Image(systemName: library.isLiked(track) ? "heart.fill" : "heart")
                                .font(.title2)
                                .foregroundColor(library.isLiked(track) ? theme.accentColor : theme.textColor)
                        }
                    }

                    // Scrubber
                    VStack(spacing: 4) {
                        Slider(
                            value: Binding(
                                get: { player.currentTime },
                                set: { player.seek(to: $0) }
                            ),
                            in: 0...max(1, player.duration)
                        )
                        .tint(theme.accentColor)

                        HStack {
                            Text(Track.formatTime(player.currentTime))
                            Spacer()
                            Text(Track.formatTime(player.duration))
                        }
                        .font(.caption.monospacedDigit())
                        .foregroundColor(theme.subtextColor)
                    }

                    // Transport Controls
                    HStack {
                        Button { player.shuffleEnabled.toggle() } label: {
                            Image(systemName: "shuffle")
                                .font(.title3)
                                .foregroundColor(player.shuffleEnabled ? theme.accentColor : theme.subtextColor)
                        }
                        Spacer()
                        Button { player.previous() } label: {
                            Image(systemName: "backward.fill")
                                .font(.title)
                                .foregroundColor(theme.textColor)
                        }
                        Spacer()
                        Button { player.togglePlayPause() } label: {
                            Image(systemName: player.isPlaying ? "pause.fill" : "play.fill")
                                .font(.title.bold())
                                .foregroundColor(.black)
                                .frame(width: 68, height: 68)
                                .background(theme.accentColor)
                                .clipShape(Circle())
                                .shadow(color: theme.accentColor.opacity(0.4), radius: 14)
                        }
                        Spacer()
                        Button { player.next() } label: {
                            Image(systemName: "forward.fill")
                                .font(.title)
                                .foregroundColor(theme.textColor)
                        }
                        Spacer()
                        Button { player.cycleRepeat() } label: {
                            Image(systemName: player.repeatMode == .one ? "repeat.1" : "repeat")
                                .font(.title3)
                                .foregroundColor(player.repeatMode == .off ? theme.subtextColor : theme.accentColor)
                        }
                    }

                    // Quick Pro Pills (Speed, Sleep Timer, A-B Loop, Queue)
                    HStack(spacing: 8) {
                        Button { showSpeedSheet = true } label: {
                            Text(String(format: "%.2fx", player.playbackSpeed))
                                .font(.caption.bold())
                                .foregroundColor(abs(player.playbackSpeed - 1.0) > 0.02 ? theme.accentColor : theme.textColor)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(.white.opacity(0.1))
                                .clipShape(Capsule())
                        }

                        Button { showSleepSheet = true } label: {
                            let label: String = {
                                if player.sleepEndOfTrack { return "Fin canción" }
                                if player.sleepRemainingSeconds > 0 { return "⏱ \(Track.formatTime(Double(player.sleepRemainingSeconds)))" }
                                return "Temporizador"
                            }()
                            Text(label)
                                .font(.caption.bold())
                                .foregroundColor((player.sleepEndOfTrack || player.sleepRemainingSeconds > 0) ? theme.accentColor : theme.textColor)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(.white.opacity(0.1))
                                .clipShape(Capsule())
                        }

                        Button { player.cycleABLoop() } label: {
                            let abLabel: String = {
                                if let a = player.loopA, let b = player.loopB { return "A-B \(Track.formatTime(a))-\(Track.formatTime(b))" }
                                if let a = player.loopA { return "A \(Track.formatTime(a)) → ?" }
                                return "A-B"
                            }()
                            Text(abLabel)
                                .font(.caption.bold())
                                .foregroundColor(player.loopA != nil ? theme.accentColor : theme.textColor)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(.white.opacity(0.1))
                                .clipShape(Capsule())
                        }

                        Spacer()

                        Button { showQueue = true } label: {
                            Image(systemName: "list.bullet")
                                .font(.body.bold())
                                .foregroundColor(theme.textColor)
                                .padding(8)
                                .background(.white.opacity(0.1))
                                .clipShape(Circle())
                        }
                    }
                }
                .padding(.horizontal, 22)
                .padding(.vertical, 12)
            }
        }
        .onChange(of: showLyrics) { open in
            UIApplication.shared.isIdleTimerDisabled = open && library.settings.keepScreenOnLyrics
        }
        .onDisappear {
            UIApplication.shared.isIdleTimerDisabled = false
        }
        .confirmationDialog("Velocidad de reproducción", isPresented: $showSpeedSheet) {
            ForEach([Float(0.75), 0.85, 1.0, 1.15, 1.25, 1.5], id: \.self) { spd in
                Button(String(format: "%.2fx", spd)) { player.setSpeed(spd) }
            }
        }
        .confirmationDialog("Temporizador de apagado", isPresented: $showSleepSheet) {
            Button("5 minutos") { player.setSleepTimer(minutes: 5, endOfTrack: false) }
            Button("15 minutos") { player.setSleepTimer(minutes: 15, endOfTrack: false) }
            Button("30 minutos") { player.setSleepTimer(minutes: 30, endOfTrack: false) }
            Button("60 minutos") { player.setSleepTimer(minutes: 60, endOfTrack: false) }
            Button("Al terminar la canción") { player.setSleepTimer(minutes: 0, endOfTrack: true) }
            Button("Desactivar", role: .destructive) { player.setSleepTimer(minutes: 0, endOfTrack: false) }
        }
        .sheet(isPresented: $showQueue) {
            NavigationStack {
                ScrollView {
                    LazyVStack(spacing: 6) {
                        ForEach(player.queue) { t in
                            TrackRowView(track: t, queue: player.queue)
                                .padding(.horizontal, 16)
                        }
                    }
                    .padding(.vertical, 12)
                }
                .background(theme.mainColor.ignoresSafeArea())
                .navigationTitle("Cola (\(player.queue.count))")
                .navigationBarTitleDisplayMode(.inline)
            }
        }
    }

    private func flashHud(_ text: String) {
        withAnimation { seekHudText = text }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) {
            withAnimation { seekHudText = nil }
        }
    }
}

private struct SpicyLyricsView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager
    let track: Track

    private var theme: SpicetifyTheme { library.activeTheme }

    private var activeIndex: Int {
        guard let lyr = player.lyrics, lyr.isSynced else { return -1 }
        var idx = -1
        for (i, line) in lyr.lines.enumerated() {
            if line.timeSeconds <= player.currentTime + 0.15 { idx = i }
        }
        return idx
    }

    var body: some View {
        Group {
            if let lyr = player.lyrics, !lyr.lines.isEmpty {
                ScrollViewReader { proxy in
                    ScrollView(showsIndicators: false) {
                        LazyVStack(alignment: .leading, spacing: 14) {
                            ForEach(Array(lyr.lines.enumerated()), id: \.element.id) { idx, line in
                                let active = !lyr.isSynced || idx == activeIndex
                                Text(line.text)
                                    .font(.system(size: active ? 25 : 20, weight: .heavy))
                                    .foregroundColor(active ? .white : .white.opacity(0.42))
                                    .scaleEffect(active ? 1.0 : 0.94, anchor: .leading)
                                    .animation(.easeOut(duration: 0.25), value: activeIndex)
                                    .id(idx)
                                    .onTapGesture {
                                        if lyr.isSynced { player.seek(to: line.timeSeconds) }
                                    }
                            }
                        }
                        .padding(.vertical, 24)
                    }
                    .onChange(of: activeIndex) { newIdx in
                        if newIdx >= 0 {
                            withAnimation(.easeInOut(duration: 0.35)) {
                                proxy.scrollTo(newIdx, anchor: .center)
                            }
                        }
                    }
                }
            } else {
                VStack(spacing: 10) {
                    Image(systemName: "music.note.list")
                        .font(.largeTitle)
                        .foregroundColor(theme.subtextColor)
                    Text("Sin letras sincronizadas para \(track.title)")
                        .font(.subheadline)
                        .foregroundColor(theme.subtextColor)
                        .multilineTextAlignment(.center)
                }
            }
        }
    }
}
