import Foundation
import SwiftUI

@MainActor
final class LibraryStore: ObservableObject {
    @Published var settings: AppSettings {
        didSet { save(settings, key: "rv_settings") }
    }
    @Published var customThemes: [SpicetifyTheme] {
        didSet { save(customThemes, key: "rv_custom_themes") }
    }
    @Published var likedTracks: [Track] {
        didSet { save(likedTracks, key: "rv_liked") }
    }
    @Published var playlists: [UserPlaylist] {
        didSet { save(playlists, key: "rv_playlists") }
    }
    @Published var recentlyPlayed: [Track] {
        didSet { save(recentlyPlayed, key: "rv_recent") }
    }

    init() {
        self.settings = Self.load(AppSettings.self, key: "rv_settings") ?? AppSettings()
        self.customThemes = Self.load([SpicetifyTheme].self, key: "rv_custom_themes") ?? []
        self.likedTracks = Self.load([Track].self, key: "rv_liked") ?? []
        self.playlists = Self.load([UserPlaylist].self, key: "rv_playlists") ?? []
        self.recentlyPlayed = Self.load([Track].self, key: "rv_recent") ?? []
    }

    var allThemes: [SpicetifyTheme] {
        SpicetifyTheme.builtins + customThemes
    }

    var activeTheme: SpicetifyTheme {
        var theme = allThemes.first(where: { $0.id == settings.themeId }) ?? SpicetifyTheme.builtins[0]
        if let customAccent = Color.normalizeHex(settings.customAccentHex) {
            theme.accentHex = customAccent
        }
        return theme
    }

    func installCustomTheme(_ theme: SpicetifyTheme) {
        customThemes.removeAll { $0.name.lowercased() == theme.name.lowercased() }
        customThemes.append(theme)
        settings.themeId = theme.id
        settings.customAccentHex = ""
    }

    func removeCustomTheme(_ theme: SpicetifyTheme) {
        customThemes.removeAll { $0.id == theme.id }
        if settings.themeId == theme.id {
            settings.themeId = SpicetifyTheme.builtins[0].id
        }
    }

    func selectScheme(themeId: String, schemeName: String) {
        guard let idx = customThemes.firstIndex(where: { $0.id == themeId }) else { return }
        customThemes[idx].applyScheme(named: schemeName)
    }

    func isLiked(_ track: Track) -> Bool {
        likedTracks.contains(where: { $0.id == track.id })
    }

    func toggleLike(_ track: Track) {
        if let idx = likedTracks.firstIndex(where: { $0.id == track.id }) {
            likedTracks.remove(at: idx)
        } else {
            likedTracks.insert(track, at: 0)
        }
    }

    func recordRecent(_ track: Track) {
        recentlyPlayed.removeAll { $0.id == track.id }
        recentlyPlayed.insert(track, at: 0)
        if recentlyPlayed.count > 40 {
            recentlyPlayed = Array(recentlyPlayed.prefix(40))
        }
    }

    func createPlaylist(name: String, subtitle: String = "Playlist personalizada", tracks: [Track] = []) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        let pl = UserPlaylist(id: UUID().uuidString, name: trimmed, subtitle: subtitle, tracks: tracks)
        playlists.insert(pl, at: 0)
    }

    func deletePlaylist(id: String) {
        playlists.removeAll { $0.id == id }
    }

    func addTrack(_ track: Track, toPlaylist playlistId: String) {
        guard let idx = playlists.firstIndex(where: { $0.id == playlistId }) else { return }
        if !playlists[idx].tracks.contains(where: { $0.id == track.id }) {
            playlists[idx].tracks.append(track)
        }
    }

    func importLocalAudioFile(from url: URL) throws -> Track {
        let accessed = url.startAccessingSecurityScopedResource()
        defer { if accessed { url.stopAccessingSecurityScopedResource() } }

        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let audioDir = docs.appendingPathComponent("LocalAudio", isDirectory: true)
        try FileManager.default.createDirectory(at: audioDir, withIntermediateDirectories: true)

        let safeName = "\(Int(Date().timeIntervalSince1970))_\(url.lastPathComponent)"
        let dest = audioDir.appendingPathComponent(safeName)
        if FileManager.default.fileExists(atPath: dest.path) {
            try FileManager.default.removeItem(at: dest)
        }
        try FileManager.default.copyItem(at: url, to: dest)

        let title = url.deletingPathExtension().lastPathComponent
        let track = Track(
            id: "local:\(safeName)",
            title: title,
            artist: "Archivo local",
            album: "Biblioteca iPhone",
            duration: 0,
            artworkURL: "",
            streamURL: dest.absoluteString,
            youtubeVideoID: nil,
            source: .localFile
        )
        likedTracks.insert(track, at: 0)
        return track
    }

    private func save<T: Encodable>(_ value: T, key: String) {
        if let data = try? JSONEncoder().encode(value) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }

    private static func load<T: Decodable>(_ type: T.Type, key: String) -> T? {
        guard let data = UserDefaults.standard.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
}
