import SwiftUI

enum TrackSource: String, Codable, Hashable {
    case audius
    case localFile
    case youtubeEmbed
    case spotifyImported
}

struct Track: Identifiable, Codable, Hashable {
    let id: String
    let title: String
    let artist: String
    let album: String
    let duration: Double
    let artworkURL: String
    let streamURL: String
    let youtubeVideoID: String?
    let source: TrackSource

    var formattedDuration: String {
        Self.formatTime(duration)
    }

    static func formatTime(_ seconds: Double) -> String {
        let total = max(0, Int(seconds.isFinite ? seconds : 0))
        return String(format: "%d:%02d", total / 60, total % 60)
    }
}

struct UserPlaylist: Identifiable, Codable, Hashable {
    let id: String
    var name: String
    var subtitle: String
    var tracks: [Track]

    var coverURL: String {
        tracks.first(where: { !$0.artworkURL.isEmpty })?.artworkURL ?? ""
    }
}

struct LyricLine: Identifiable, Hashable {
    let id = UUID()
    let timeSeconds: Double
    let text: String
}

struct SyncedLyrics: Hashable {
    let lines: [LyricLine]
    let isSynced: Bool
}

struct SpicetifyScheme: Codable, Hashable {
    let name: String
    let colors: [String: String]
}

struct SpicetifyTheme: Identifiable, Codable, Hashable {
    let id: String
    let name: String
    let author: String
    let tagline: String
    var mainHex: String
    var sidebarHex: String
    var cardHex: String
    var accentHex: String
    var textHex: String
    var subtextHex: String
    var schemes: [SpicetifyScheme] = []
    var activeScheme: String = ""
    var isCustom: Bool = false

    var mainColor: Color { Color(hex: mainHex) }
    var sidebarColor: Color { Color(hex: sidebarHex) }
    var cardColor: Color { Color(hex: cardHex) }
    var accentColor: Color { Color(hex: accentHex) }
    var textColor: Color { Color(hex: textHex) }
    var subtextColor: Color { Color(hex: subtextHex) }

    static let builtins: [SpicetifyTheme] = [
        SpicetifyTheme(id: "catppuccin_mocha", name: "Catppuccin Mocha", author: "catppuccin/spicetify", tagline: "Pastel oscuro icónico", mainHex: "#1E1E2E", sidebarHex: "#11111B", cardHex: "#26263A", accentHex: "#CBA6F7", textHex: "#CDD6F4", subtextHex: "#A6ADC8"),
        SpicetifyTheme(id: "spotify_classic", name: "Spotify Classic", author: "Spicetify", tagline: "Oscuro original + verde", mainHex: "#121212", sidebarHex: "#000000", cardHex: "#181818", accentHex: "#1DB954", textHex: "#FFFFFF", subtextHex: "#B3B3B3"),
        SpicetifyTheme(id: "bloom_fluent", name: "Bloom Glass", author: "nimsandu/spicetify-bloom", tagline: "Cristal Fluent moderno", mainHex: "#141722", sidebarHex: "#0D0F17", cardHex: "#1F2436", accentHex: "#60CDFF", textHex: "#F4F6FA", subtextHex: "#9EA8C2"),
        SpicetifyTheme(id: "comfy", name: "Comfy Dark", author: "Comfy-Themes", tagline: "Azul marino e índigo", mainHex: "#151924", sidebarHex: "#10131C", cardHex: "#1E2434", accentHex: "#7C9CFF", textHex: "#ECEFF8", subtextHex: "#95A0BA"),
        SpicetifyTheme(id: "dribbblish", name: "Dribbblish", author: "spicetify-themes", tagline: "Tarjetas suaves coral", mainHex: "#17171D", sidebarHex: "#101015", cardHex: "#22222B", accentHex: "#F28B82", textHex: "#F1F3F4", subtextHex: "#9AA0A6"),
        SpicetifyTheme(id: "sleek_coral", name: "Sleek Crimson", author: "spicetify-themes", tagline: "Grafito y cereza vibrante", mainHex: "#141216", sidebarHex: "#0C0A0E", cardHex: "#211B24", accentHex: "#FF4D6D", textHex: "#FFF5F7", subtextHex: "#B9A7B0"),
        SpicetifyTheme(id: "starry_night", name: "StarryNight", author: "spicetify-themes", tagline: "Galáctico y dorado", mainHex: "#0E1324", sidebarHex: "#080B16", cardHex: "#17203A", accentHex: "#FACC15", textHex: "#F8FAFC", subtextHex: "#94A3B8"),
        SpicetifyTheme(id: "amoled_pitch", name: "AMOLED Pitch", author: "Rustify Vanced", tagline: "Negro puro OLED + neón", mainHex: "#000000", sidebarHex: "#000000", cardHex: "#0E0E0E", accentHex: "#00E676", textHex: "#FFFFFF", subtextHex: "#9E9E9E"),
        SpicetifyTheme(id: "dracula", name: "Dracula", author: "dracula/spicetify", tagline: "Púrpura clásico", mainHex: "#282A36", sidebarHex: "#1E1F29", cardHex: "#343746", accentHex: "#BD93F9", textHex: "#F8F8F2", subtextHex: "#9FA8DA"),
        SpicetifyTheme(id: "nord", name: "Nord Frost", author: "spicetify-themes", tagline: "Ártico minimalista", mainHex: "#2E3440", sidebarHex: "#242933", cardHex: "#3B4252", accentHex: "#88C0D0", textHex: "#ECEFF4", subtextHex: "#D8DEE9"),
        SpicetifyTheme(id: "rose_pine", name: "Rosé Pine", author: "rose-pine/spicetify", tagline: "Nocturno rosa y pino", mainHex: "#191724", sidebarHex: "#12101B", cardHex: "#26233A", accentHex: "#EBBCBA", textHex: "#E0DEF4", subtextHex: "#908CAA"),
        SpicetifyTheme(id: "tokyo_night", name: "Tokyo Night", author: "spicetify-themes", tagline: "Azul eléctrico nocturno", mainHex: "#1A1B26", sidebarHex: "#13141C", cardHex: "#24283B", accentHex: "#7AA2F7", textHex: "#C0CAF5", subtextHex: "#787C99"),
        SpicetifyTheme(id: "everforest", name: "Everforest", author: "spicetify-themes", tagline: "Bosque orgánico", mainHex: "#272E33", sidebarHex: "#1E2326", cardHex: "#323C41", accentHex: "#A7C080", textHex: "#D3C6AA", subtextHex: "#9DA9A0"),
        SpicetifyTheme(id: "gruvbox", name: "Gruvbox Warm", author: "spicetify-themes", tagline: "Retro cálido ámbar", mainHex: "#1D2021", sidebarHex: "#141617", cardHex: "#282828", accentHex: "#FABD2F", textHex: "#FBF1C7", subtextHex: "#BDAE93"),
        SpicetifyTheme(id: "cyberpunk_neon", name: "Cyberpunk 2077", author: "Spicetify Community", tagline: "Cian neón futurista", mainHex: "#0B0D17", sidebarHex: "#06070D", cardHex: "#15192B", accentHex: "#00F5D4", textHex: "#F1FAFF", subtextHex: "#93A3C2"),
        SpicetifyTheme(id: "text_terminal", name: "Text Terminal", author: "spicetify-themes", tagline: "CLI minimalista", mainHex: "#0A0A0A", sidebarHex: "#050505", cardHex: "#141414", accentHex: "#22C55E", textHex: "#E5E7EB", subtextHex: "#9CA3AF")
    ]

    static func parseColorIni(name: String, author: String, ini: String) -> SpicetifyTheme? {
        var schemes: [SpicetifyScheme] = []
        var curName = "Base"
        var curColors: [String: String] = [:]

        func flush() {
            if !curColors.isEmpty {
                schemes.append(SpicetifyScheme(name: curName, colors: curColors))
            }
        }

        for rawLine in ini.components(separatedBy: .newlines) {
            let line = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
            if line.isEmpty || line.hasPrefix(";") || line.hasPrefix("#") { continue }
            if line.hasPrefix("["), let close = line.firstIndex(of: "]") {
                flush()
                curName = String(line[line.index(after: line.startIndex)..<close]).trimmingCharacters(in: .whitespaces)
                curColors = [:]
                continue
            }
            let parts = line.split(separator: "=", maxSplits: 1)
            guard parts.count == 2 else { continue }
            let key = parts[0].trimmingCharacters(in: .whitespaces).lowercased()
            let valPart = parts[1].split(separator: ";", maxSplits: 1).first.map(String.init) ?? ""
            if let hex = Color.normalizeHex(valPart) {
                curColors[key] = hex
            }
        }
        flush()
        guard let first = schemes.first else { return nil }
        var theme = SpicetifyTheme(
            id: "custom_\(Int(Date().timeIntervalSince1970))",
            name: name.isEmpty ? "Tema Spicetify" : name,
            author: author.isEmpty ? "Marketplace" : author,
            tagline: schemes.count > 1 ? "\(schemes.count) variantes" : "Tema importado (color.ini)",
            mainHex: "#121212",
            sidebarHex: "#000000",
            cardHex: "#181818",
            accentHex: "#1DB954",
            textHex: "#FFFFFF",
            subtextHex: "#B3B3B3",
            schemes: schemes,
            activeScheme: first.name,
            isCustom: true
        )
        theme.applyScheme(named: first.name)
        return theme
    }

    mutating func applyScheme(named schemeName: String) {
        guard let s = schemes.first(where: { $0.name == schemeName }) ?? schemes.first else { return }
        activeScheme = s.name
        if let v = s.colors["main"] { mainHex = v }
        if let v = s.colors["sidebar"] ?? s.colors["player"] { sidebarHex = v }
        if let v = s.colors["card"] ?? s.colors["main-elevated"] { cardHex = v }
        if let v = s.colors["accent"] ?? s.colors["button"] ?? s.colors["button-active"] { accentHex = v }
        if let v = s.colors["text"] { textHex = v }
        if let v = s.colors["subtext"] { subtextHex = v }
    }
}

struct MarketplaceThemeItem: Identifiable, Hashable {
    var id: String { "\(repo)::\(name)" }
    let name: String
    let description: String
    let author: String
    let repo: String
    let stars: Int
    let previewURL: String
    let schemesURL: String
}

struct AppSettings: Codable {
    var themeId: String = "catppuccin_mocha"
    var customAccentHex: String = ""
    var borderRadius: Double = 14
    var ambientPlayerBg: Bool = true
    var vinylCover: Bool = false
    var zoomOnPause: Bool = true
    var keepScreenOnLyrics: Bool = true
    var playbackSpeed: Float = 1.0
    var githubRepo: String = "MiguelPerezDeBanos/Rustify-Vanced"
}

struct ReleaseInfo {
    let latestVersion: String
    let releaseNotes: String
    let ipaDownloadURL: String
    let htmlURL: String
    let isNewer: Bool
}

extension Color {
    static func normalizeHex(_ raw: String) -> String? {
        let clean = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let allowed = CharacterSet(charactersIn: "0123456789abcdefABCDEF")
        guard clean.unicodeScalars.allSatisfy({ allowed.contains($0) }) else { return nil }
        if clean.count == 6 {
            return "#\(clean.uppercased())"
        }
        if clean.count == 3 {
            let expanded = clean.map { "\($0)\($0)" }.joined().uppercased()
            return "#\(expanded)"
        }
        return nil
    }

    init(hex: String) {
        let norm = Self.normalizeHex(hex) ?? "#1DB954"
        let clean = String(norm.dropFirst())
        var rgb: UInt64 = 0
        Scanner(string: clean).scanHexInt64(&rgb)
        let r = Double((rgb >> 16) & 0xFF) / 255.0
        let g = Double((rgb >> 8) & 0xFF) / 255.0
        let b = Double(rgb & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}
