import AVFoundation
import Combine
import MediaPlayer
import UIKit

enum RepeatMode: Int {
    case off = 0
    case all = 1
    case one = 2
}

@MainActor
final class AudioPlayerManager: ObservableObject {
    @Published var currentTrack: Track?
    @Published var queue: [Track] = []
    @Published var currentIndex: Int = 0
    @Published var isPlaying: Bool = false
    @Published var isBuffering: Bool = false
    @Published var currentTime: Double = 0
    @Published var duration: Double = 0
    @Published var shuffleEnabled: Bool = false
    @Published var repeatMode: RepeatMode = .off
    @Published var playbackSpeed: Float = 1.0
    @Published var lyrics: SyncedLyrics?
    @Published var activeYouTubeTrack: Track?

    // A-B Loop
    @Published var loopA: Double?
    @Published var loopB: Double?

    // Sleep Timer
    @Published var sleepEndAt: Date?
    @Published var sleepEndOfTrack: Bool = false
    @Published var sleepRemainingSeconds: Int = 0

    @Published var statusMessage: String?

    private var player: AVPlayer?
    private var timeObserver: Any?
    private var endObserver: NSObjectProtocol?
    private var sleepTimer: Timer?
    private weak var library: LibraryStore?

    init() {
        configureAudioSession()
        setupRemoteCommands()
    }

    func attachLibrary(_ store: LibraryStore) {
        self.library = store
        self.playbackSpeed = store.settings.playbackSpeed
    }

    private func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default)
            try session.setActive(true)
        } catch {}
    }

    private func setupRemoteCommands() {
        let cc = MPRemoteCommandCenter.shared()
        cc.playCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.resume() }
            return .success
        }
        cc.pauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.pause() }
            return .success
        }
        cc.togglePlayPauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.togglePlayPause() }
            return .success
        }
        cc.nextTrackCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.next() }
            return .success
        }
        cc.previousTrackCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.previous() }
            return .success
        }
        cc.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let posEvent = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            Task { @MainActor in self?.seek(to: posEvent.positionTime) }
            return .success
        }
    }

    func play(track: Track, inList list: [Track]? = nil) {
        if let list, !list.isEmpty {
            queue = list
            currentIndex = list.firstIndex(where: { $0.id == track.id }) ?? 0
        } else if !queue.contains(where: { $0.id == track.id }) {
            queue = [track]
            currentIndex = 0
        } else {
            currentIndex = queue.firstIndex(where: { $0.id == track.id }) ?? 0
        }
        startCurrentTrack(track)
    }

    private func startCurrentTrack(_ track: Track) {
        loopA = nil
        loopB = nil
        lyrics = nil
        currentTrack = track
        library?.recordRecent(track)

        if track.source == .youtubeEmbed, track.youtubeVideoID != nil {
            pauseAVPlayerOnly()
            activeYouTubeTrack = track
            isPlaying = true
            isBuffering = false
            updateNowPlaying()
            loadLyrics(for: track)
            return
        }

        activeYouTubeTrack = nil

        if track.source == .spotifyImported && track.streamURL.isEmpty {
            // Try matching on Audius open catalog automatically
            isBuffering = true
            Task {
                let matches = await MusicServices.searchAudius(query: "\(track.title) \(track.artist)")
                if let hit = matches.first, let url = URL(string: hit.streamURL) {
                    loadAVPlayer(url: url, track: track)
                } else {
                    isBuffering = false
                    statusMessage = "Sin audio abierto para '\(track.title)'. Prueba a buscar en YouTube Embed o Audius."
                }
            }
            loadLyrics(for: track)
            return
        }

        guard let url = URL(string: track.streamURL) else {
            statusMessage = "URL de audio no válida"
            return
        }
        loadAVPlayer(url: url, track: track)
        loadLyrics(for: track)
    }

    private func loadAVPlayer(url: URL, track: Track) {
        teardownObservers()
        isBuffering = true
        let item = AVPlayerItem(url: url)
        if player == nil {
            player = AVPlayer(playerItem: item)
        } else {
            player?.replaceCurrentItem(with: item)
        }
        player?.automaticallyWaitsToMinimizeStalling = true
        player?.play()
        player?.rate = playbackSpeed
        isPlaying = true
        currentTime = 0
        duration = track.duration

        let interval = CMTime(seconds: 0.25, preferredTimescale: 600)
        timeObserver = player?.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
            Task { @MainActor in
                guard let self else { return }
                let sec = time.seconds
                if sec.isFinite && sec >= 0 {
                    self.currentTime = sec
                    self.isBuffering = false
                }
                if let itemDur = self.player?.currentItem?.duration.seconds, itemDur.isFinite && itemDur > 0 {
                    self.duration = itemDur
                }
                if let a = self.loopA, let b = self.loopB, self.isPlaying, self.currentTime >= b {
                    self.seek(to: a)
                }
                self.updateNowPlaying()
            }
        }

        endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.handleTrackEnded()
            }
        }

        updateNowPlaying(fetchArt: true)
    }

    private func handleTrackEnded() {
        if sleepEndOfTrack {
            sleepEndOfTrack = false
            pause()
            statusMessage = "Pausado al terminar la canción"
            return
        }
        if repeatMode == .one {
            seek(to: 0)
            resume()
            return
        }
        next(auto: true)
    }

    private func loadLyrics(for track: Track) {
        Task {
            let fetched = await MusicServices.fetchLyrics(title: track.title, artist: track.artist, duration: track.duration)
            if currentTrack?.id == track.id {
                lyrics = fetched
            }
        }
    }

    func togglePlayPause() {
        if isPlaying { pause() } else { resume() }
    }

    func resume() {
        guard currentTrack != nil else { return }
        player?.play()
        player?.rate = playbackSpeed
        isPlaying = true
        updateNowPlaying()
    }

    func pause() {
        player?.pause()
        isPlaying = false
        updateNowPlaying()
    }

    private func pauseAVPlayerOnly() {
        player?.pause()
    }

    func seek(to seconds: Double) {
        let clamped = max(0, min(duration > 0 ? duration : seconds, seconds))
        currentTime = clamped
        player?.seek(to: CMTime(seconds: clamped, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
        updateNowPlaying()
    }

    func skip(by delta: Double) {
        seek(to: currentTime + delta)
    }

    func next(auto: Bool = false) {
        guard !queue.isEmpty else { return }
        if shuffleEnabled && queue.count > 1 {
            var nextIdx = Int.random(in: 0..<queue.count)
            if nextIdx == currentIndex { nextIdx = (currentIndex + 1) % queue.count }
            currentIndex = nextIdx
            startCurrentTrack(queue[currentIndex])
            return
        }
        if currentIndex + 1 < queue.count {
            currentIndex += 1
            startCurrentTrack(queue[currentIndex])
        } else if repeatMode == .all || !auto {
            currentIndex = 0
            startCurrentTrack(queue[0])
        } else {
            pause()
        }
    }

    func previous() {
        if currentTime > 3 {
            seek(to: 0)
            return
        }
        guard !queue.isEmpty else { return }
        currentIndex = (currentIndex - 1 + queue.count) % queue.count
        startCurrentTrack(queue[currentIndex])
    }

    func cycleRepeat() {
        repeatMode = RepeatMode(rawValue: (repeatMode.rawValue + 1) % 3) ?? .off
    }

    func setSpeed(_ speed: Float) {
        playbackSpeed = max(0.5, min(2.0, speed))
        library?.settings.playbackSpeed = playbackSpeed
        if isPlaying {
            player?.rate = playbackSpeed
        }
        updateNowPlaying()
    }

    func cycleABLoop() {
        if loopA == nil {
            loopA = currentTime
            loopB = nil
            statusMessage = "Punto A fijado en \(Track.formatTime(currentTime))"
        } else if loopB == nil {
            if let a = loopA, currentTime > a + 1.0 {
                loopB = currentTime
                statusMessage = "Bucle A-B: \(Track.formatTime(a)) → \(Track.formatTime(currentTime))"
            } else {
                loopA = nil
                loopB = nil
                statusMessage = "Bucle A-B cancelado"
            }
        } else {
            loopA = nil
            loopB = nil
            statusMessage = "Bucle A-B desactivado"
        }
    }

    func setSleepTimer(minutes: Int, endOfTrack: Bool) {
        sleepTimer?.invalidate()
        sleepTimer = nil
        sleepEndOfTrack = endOfTrack
        if endOfTrack {
            sleepEndAt = nil
            sleepRemainingSeconds = 0
            statusMessage = "Se pausará al terminar la canción"
            return
        }
        if minutes <= 0 {
            sleepEndAt = nil
            sleepRemainingSeconds = 0
            statusMessage = "Temporizador desactivado"
            return
        }
        let target = Date().addingTimeInterval(Double(minutes * 60))
        sleepEndAt = target
        sleepRemainingSeconds = minutes * 60
        statusMessage = "Temporizador: \(minutes) min"
        sleepTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self, let end = self.sleepEndAt else { return }
                let rem = Int(end.timeIntervalSinceNow.rounded())
                if rem <= 0 {
                    self.sleepEndAt = nil
                    self.sleepRemainingSeconds = 0
                    self.sleepTimer?.invalidate()
                    self.pause()
                    self.statusMessage = "Temporizador finalizado"
                } else {
                    self.sleepRemainingSeconds = rem
                }
            }
        }
    }

    private func teardownObservers() {
        if let obs = timeObserver {
            player?.removeTimeObserver(obs)
            timeObserver = nil
        }
        if let end = endObserver {
            NotificationCenter.default.removeObserver(end)
            endObserver = nil
        }
    }

    private var lastArtURL: String = ""
    private var cachedArtwork: MPMediaItemArtwork?

    private func updateNowPlaying(fetchArt: Bool = false) {
        guard let track = currentTrack else { return }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.artist,
            MPMediaItemPropertyAlbumTitle: track.album,
            MPMediaItemPropertyPlaybackDuration: duration,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: currentTime,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? Double(playbackSpeed) : 0.0
        ]
        if let art = cachedArtwork, lastArtURL == track.artworkURL {
            info[MPMediaItemPropertyArtwork] = art
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info

        if fetchArt && !track.artworkURL.isEmpty && lastArtURL != track.artworkURL,
           let url = URL(string: track.artworkURL) {
            lastArtURL = track.artworkURL
            Task {
                if let (data, _) = try? await URLSession.shared.data(from: url),
                   let img = UIImage(data: data) {
                    let artwork = MPMediaItemArtwork(boundsSize: img.size) { _ in img }
                    self.cachedArtwork = artwork
                    self.updateNowPlaying()
                }
            }
        }
    }
}
