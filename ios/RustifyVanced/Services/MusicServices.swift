import Foundation

enum MusicServices {
    private static let session: URLSession = {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 15
        cfg.httpAdditionalHeaders = ["User-Agent": "RustifyVanced-iOS/3.3"]
        return URLSession(configuration: cfg)
    }()

    // MARK: - Audius Open Streaming API

    private static var cachedAudiusHost: String?

    static func resolveAudiusHost() async -> String {
        if let host = cachedAudiusHost { return host }
        guard let url = URL(string: "https://api.audius.co") else {
            return "https://discoveryprovider.audius.co"
        }
        do {
            let (data, _) = try await session.data(from: url)
            if let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
               let hosts = json["data"] as? [String],
               let first = hosts.first(where: { $0.hasPrefix("https://") }) {
                cachedAudiusHost = first
                return first
            }
        } catch {}
        return "https://discoveryprovider.audius.co"
    }

    static func fetchAudiusTrending(genre: String? = nil) async -> [Track] {
        let host = await resolveAudiusHost()
        var comps = URLComponents(string: "\(host)/v1/tracks/trending")
        var items = [URLQueryItem(name: "app_name", value: "RustifyVanced"), URLQueryItem(name: "limit", value: "30")]
        if let g = genre, !g.isEmpty, g != "Todo" {
            items.append(URLQueryItem(name: "genre", value: g))
        }
        comps?.queryItems = items
        guard let url = comps?.url else { return [] }
        return await parseAudiusTracks(from: url, host: host)
    }

    static func searchAudius(query: String) async -> [Track] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return [] }
        let host = await resolveAudiusHost()
        var comps = URLComponents(string: "\(host)/v1/tracks/search")
        comps?.queryItems = [
            URLQueryItem(name: "query", value: q),
            URLQueryItem(name: "app_name", value: "RustifyVanced"),
            URLQueryItem(name: "limit", value: "30")
        ]
        guard let url = comps?.url else { return [] }
        return await parseAudiusTracks(from: url, host: host)
    }

    private static func parseAudiusTracks(from url: URL, host: String) async -> [Track] {
        do {
            let (data, resp) = try await session.data(from: url)
            guard (resp as? HTTPURLResponse)?.statusCode == 200,
                  let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let rows = root["data"] as? [[String: Any]] else {
                return []
            }
            return rows.compactMap { row in
                guard let id = row["id"] as? String, !id.isEmpty,
                      let title = row["title"] as? String, !title.isEmpty else { return nil }
                let user = row["user"] as? [String: Any]
                let artist = (user?["name"] as? String) ?? "Artista Audius"
                let duration = (row["duration"] as? Double) ?? Double((row["duration"] as? Int) ?? 0)
                let artwork = row["artwork"] as? [String: Any]
                let artURL = (artwork?["480x480"] as? String)
                    ?? (artwork?["1000x1000"] as? String)
                    ?? (artwork?["150x150"] as? String)
                    ?? ""
                let stream = "\(host)/v1/tracks/\(id)/stream?app_name=RustifyVanced"
                return Track(
                    id: "audius:\(id)",
                    title: title,
                    artist: artist,
                    album: (row["genre"] as? String) ?? "Audius",
                    duration: duration,
                    artworkURL: artURL,
                    streamURL: stream,
                    youtubeVideoID: nil,
                    source: .audius
                )
            }
        } catch {
            return []
        }
    }

    // MARK: - YouTube URL / ID Helper (Official Embedded Player)

    static func extractYouTubeID(from raw: String) -> String? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.count == 11,
           trimmed.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil {
            return trimmed
        }
        guard let url = URL(string: trimmed) else { return nil }
        let host = (url.host ?? "").lowercased()
        if host.contains("youtu.be") {
            let id = url.pathComponents.dropFirst().first ?? ""
            return id.count == 11 ? id : nil
        }
        if host.contains("youtube.com") {
            if let comps = URLComponents(url: url, resolvingAgainstBaseURL: false),
               let v = comps.queryItems?.first(where: { $0.name == "v" })?.value,
               v.count == 11 {
                return v
            }
            let parts = url.pathComponents
            if let idx = parts.firstIndex(where: { $0 == "embed" || $0 == "shorts" }),
               idx + 1 < parts.count {
                let id = parts[idx + 1]
                return id.count == 11 ? id : nil
            }
        }
        return nil
    }

    static func resolveYouTubeOEmbedTrack(videoID: String) async -> Track {
        let thumb = "https://i.ytimg.com/vi/\(videoID)/hqdefault.jpg"
        var title = "YouTube Video (\(videoID))"
        var author = "YouTube Embed"
        if let url = URL(string: "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=\(videoID)&format=json"),
           let (data, resp) = try? await session.data(from: url),
           (resp as? HTTPURLResponse)?.statusCode == 200,
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            if let t = obj["title"] as? String, !t.isEmpty { title = t }
            if let a = obj["author_name"] as? String, !a.isEmpty { author = a }
        }
        return Track(
            id: "yt:\(videoID)",
            title: title,
            artist: author,
            album: "YouTube Player",
            duration: 0,
            artworkURL: thumb,
            streamURL: "",
            youtubeVideoID: videoID,
            source: .youtubeEmbed
        )
    }

    // MARK: - LRCLIB Synced Lyrics (Spicy Lyrics)

    static func fetchLyrics(title: String, artist: String, duration: Double) async -> SyncedLyrics? {
        var comps = URLComponents(string: "https://lrclib.net/api/get")
        var items = [
            URLQueryItem(name: "track_name", value: title),
            URLQueryItem(name: "artist_name", value: artist)
        ]
        if duration > 5 {
            items.append(URLQueryItem(name: "duration", value: String(Int(duration.rounded()))))
        }
        comps?.queryItems = items
        guard let url = comps?.url else { return nil }
        do {
            let (data, resp) = try await session.data(from: url)
            guard (resp as? HTTPURLResponse)?.statusCode == 200,
                  let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                return nil
            }
            if let synced = obj["syncedLyrics"] as? String, !synced.isEmpty {
                let parsed = parseLRC(synced)
                if !parsed.isEmpty { return SyncedLyrics(lines: parsed, isSynced: true) }
            }
            if let plain = obj["plainLyrics"] as? String, !plain.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                let lines = plain.components(separatedBy: .newlines).map { LyricLine(timeSeconds: 0, text: $0) }
                return SyncedLyrics(lines: lines, isSynced: false)
            }
        } catch {}
        return nil
    }

    private static func parseLRC(_ raw: String) -> [LyricLine] {
        guard let regex = try? NSRegularExpression(pattern: #"^\[(\d+):(\d+(?:\.\d+)?)\]\s?(.*)$"#) else {
            return []
        }
        return raw.components(separatedBy: .newlines).compactMap { line in
            let ns = line as NSString
            guard let m = regex.firstMatch(in: line, range: NSRange(location: 0, length: ns.length)),
                  m.numberOfRanges == 4 else { return nil }
            let min = Double(ns.substring(with: m.range(at: 1))) ?? 0
            let sec = Double(ns.substring(with: m.range(at: 2))) ?? 0
            let txt = ns.substring(with: m.range(at: 3)).trimmingCharacters(in: .whitespaces)
            return LyricLine(timeSeconds: min * 60.0 + sec, text: txt.isEmpty ? "♪" : txt)
        }
    }

    // MARK: - Spicetify Public Playlist Link Importer (Open Embed Metadata)

    static func importSpotifyPublicPlaylist(rawURL: String) async throws -> UserPlaylist {
        let trimmed = rawURL.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let regex = try? NSRegularExpression(pattern: #"(playlist|album)/([A-Za-z0-9]+)"#),
              let match = regex.firstMatch(in: trimmed, range: NSRange(location: 0, length: (trimmed as NSString).length)) else {
            throw NSError(domain: "Import", code: 1, userInfo: [NSLocalizedDescriptionKey: "Pega un enlace válido de open.spotify.com/playlist/... o /album/..."])
        }
        let ns = trimmed as NSString
        let kind = ns.substring(with: match.range(at: 1))
        let id = ns.substring(with: match.range(at: 2))
        guard let embedURL = URL(string: "https://open.spotify.com/embed/\(kind)/\(id)") else {
            throw NSError(domain: "Import", code: 2, userInfo: [NSLocalizedDescriptionKey: "Enlace inválido"])
        }
        let (data, _) = try await session.data(from: embedURL)
        guard let html = String(data: data, encoding: .utf8),
              let startRange = html.range(of: "<script id=\"__NEXT_DATA__\" type=\"application/json\">"),
              let endRange = html[startRange.upperBound...].range(of: "</script>") else {
            throw NSError(domain: "Import", code: 3, userInfo: [NSLocalizedDescriptionKey: "No se pudieron leer metadatos públicos de esa lista."])
        }
        let jsonStr = String(html[startRange.upperBound..<endRange.lowerBound])
        guard let jsonData = jsonStr.data(using: .utf8),
              let root = try JSONSerialization.jsonObject(with: jsonData) as? [String: Any],
              let props = root["props"] as? [String: Any],
              let pageProps = props["pageProps"] as? [String: Any],
              let state = pageProps["state"] as? [String: Any],
              let stateData = state["data"] as? [String: Any],
              let entity = stateData["entity"] as? [String: Any] else {
            throw NSError(domain: "Import", code: 4, userInfo: [NSLocalizedDescriptionKey: "Formato de lista pública no reconocido."])
        }

        let name = (entity["name"] as? String) ?? "Lista importada"
        let trackList = (entity["trackList"] as? [[String: Any]]) ?? []
        var imported: [Track] = []
        for row in trackList.prefix(35) {
            let title = (row["title"] as? String) ?? ""
            let artist = (row["subtitle"] as? String) ?? ""
            let durMs = (row["duration"] as? Double) ?? 0
            guard !title.isEmpty else { continue }
            let preview = ((row["audioPreview"] as? [String: Any])?["url"] as? String) ?? ""
            imported.append(Track(
                id: "spimp:\(id):\(imported.count)",
                title: title,
                artist: artist,
                album: name,
                duration: durMs / 1000.0,
                artworkURL: "",
                streamURL: preview,
                youtubeVideoID: nil,
                source: .spotifyImported
            ))
        }
        guard !imported.isEmpty else {
            throw NSError(domain: "Import", code: 5, userInfo: [NSLocalizedDescriptionKey: "La lista está vacía o es privada."])
        }
        return UserPlaylist(id: UUID().uuidString, name: name, subtitle: "Importada (\(imported.count) temas)", tracks: imported)
    }

    // MARK: - Spicetify Marketplace Live Theme Browser (color.ini)

    static func browseMarketplaceThemes(query: String) async throws -> [MarketplaceThemeItem] {
        // Load official safety blacklist
        let blackURL = URL(string: "https://raw.githubusercontent.com/spicetify/marketplace/main/resources/blacklist.json")!
        let (bData, _) = try await session.data(from: blackURL)
        var blocked = Set<String>()
        if let bJson = try JSONSerialization.jsonObject(with: bData) as? [String: Any],
           let repos = bJson["repos"] as? [String] {
            for r in repos {
                let norm = r.replacingOccurrences(of: "https://github.com/", with: "")
                    .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
                    .lowercased()
                blocked.insert(norm)
            }
        }

        let q = "topic:spicetify-themes \(query.trimmingCharacters(in: .whitespacesAndNewlines))"
        var comps = URLComponents(string: "https://api.github.com/search/repositories")
        comps?.queryItems = [
            URLQueryItem(name: "q", value: q),
            URLQueryItem(name: "sort", value: "stars"),
            URLQueryItem(name: "order", value: "desc"),
            URLQueryItem(name: "per_page", value: "16")
        ]
        guard let searchURL = comps?.url else { return [] }
        let (sData, sResp) = try await session.data(from: searchURL)
        if let http = sResp as? HTTPURLResponse, http.statusCode == 403 || http.statusCode == 429 {
            throw NSError(domain: "Marketplace", code: http.statusCode, userInfo: [NSLocalizedDescriptionKey: "GitHub limitó temporalmente las búsquedas. Prueba en 1 minuto."])
        }
        guard let sJson = try JSONSerialization.jsonObject(with: sData) as? [String: Any],
              let repoItems = sJson["items"] as? [[String: Any]] else {
            return []
        }

        var results: [MarketplaceThemeItem] = []
        await withTaskGroup(of: [MarketplaceThemeItem].self) { group in
            for r in repoItems {
                if (r["archived"] as? Bool) == true { continue }
                guard let fullName = r["full_name"] as? String,
                      !blocked.contains(fullName.lowercased()),
                      let branch = r["default_branch"] as? String else { continue }
                let stars = (r["stargazers_count"] as? Int) ?? 0
                group.addTask {
                    await fetchManifestThemes(repo: fullName, branch: branch, stars: stars)
                }
            }
            for await batch in group {
                results.append(contentsOf: batch)
            }
        }
        return results.sorted { $0.stars > $1.stars }
    }

    private static func fetchManifestThemes(repo: String, branch: String, stars: Int) async -> [MarketplaceThemeItem] {
        guard let url = URL(string: "https://raw.githubusercontent.com/\(repo)/\(branch)/manifest.json") else { return [] }
        do {
            let (data, resp) = try await session.data(from: url)
            guard (resp as? HTTPURLResponse)?.statusCode == 200 else { return [] }
            let raw = try JSONSerialization.jsonObject(with: data)
            let entries: [[String: Any]]
            if let arr = raw as? [[String: Any]] { entries = arr }
            else if let obj = raw as? [String: Any] { entries = [obj] }
            else { return [] }

            return entries.compactMap { m in
                guard let name = m["name"] as? String, !name.isEmpty,
                      (m["main"] as? String)?.isEmpty ?? true,
                      let schemesPath = m["schemes"] as? String, !schemesPath.isEmpty else { return nil }
                let ownBranch = (m["branch"] as? String)?.isEmpty == false ? (m["branch"] as! String) : branch
                let base = "https://raw.githubusercontent.com/\(repo)/\(ownBranch)"
                let schemesURL = resolveRaw(base: base, path: schemesPath)
                let previewURL = resolveRaw(base: base, path: (m["preview"] as? String) ?? "")
                let desc = (m["description"] as? String) ?? ""
                let author = repo.components(separatedBy: "/").first ?? repo
                return MarketplaceThemeItem(
                    name: name,
                    description: desc,
                    author: author,
                    repo: repo,
                    stars: stars,
                    previewURL: previewURL,
                    schemesURL: schemesURL
                )
            }
        } catch {
            return []
        }
    }

    private static func resolveRaw(base: String, path: String) -> String {
        let p = path.trimmingCharacters(in: .whitespacesAndNewlines)
        if p.isEmpty { return "" }
        if p.hasPrefix("https://") { return p }
        let clean = p.replacingOccurrences(of: "./", with: "").trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let encoded = clean.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? clean
        return "\(base)/\(encoded)"
    }

    static func downloadMarketplaceTheme(_ item: MarketplaceThemeItem) async throws -> SpicetifyTheme {
        guard let url = URL(string: item.schemesURL) else {
            throw NSError(domain: "Theme", code: 1, userInfo: [NSLocalizedDescriptionKey: "URL color.ini inválida"])
        }
        let (data, _) = try await session.data(from: url)
        guard let ini = String(data: data, encoding: .utf8),
              let theme = SpicetifyTheme.parseColorIni(name: item.name, author: item.author, ini: ini) else {
            throw NSError(domain: "Theme", code: 2, userInfo: [NSLocalizedDescriptionKey: "No se pudo interpretar color.ini"])
        }
        return theme
    }

    // MARK: - GitHub Releases Update Checker

    static func checkGitHubRelease(repo: String, currentVersion: String) async throws -> ReleaseInfo {
        let clean = repo.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        guard let url = URL(string: "https://api.github.com/repos/\(clean)/releases/latest") else {
            throw NSError(domain: "Updater", code: 1, userInfo: [NSLocalizedDescriptionKey: "Repositorio inválido"])
        }
        let (data, resp) = try await session.data(from: url)
        if let http = resp as? HTTPURLResponse,
           http.statusCode == 403 || http.statusCode == 429 || (500...599).contains(http.statusCode) {
            return try await checkGitHubReleaseWebFallback(repo: clean, currentVersion: currentVersion)
        }
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw NSError(domain: "Updater", code: 2, userInfo: [NSLocalizedDescriptionKey: "Respuesta inválida de GitHub"])
        }
        let tag = ((json["tag_name"] as? String) ?? currentVersion).trimmingCharacters(in: CharacterSet(charactersIn: "vV "))
        let notes = (json["body"] as? String) ?? ""
        let html = (json["html_url"] as? String) ?? "https://github.com/\(clean)/releases"
        let assets = (json["assets"] as? [[String: Any]]) ?? []
        let ipa = assets.first(where: { (($0["name"] as? String) ?? "").lowercased().hasSuffix(".ipa") })
        let dl = (ipa?["browser_download_url"] as? String) ?? html
        return ReleaseInfo(
            latestVersion: tag,
            releaseNotes: notes,
            ipaDownloadURL: dl,
            htmlURL: html,
            isNewer: compareSemver(tag, isGreaterThan: currentVersion)
        )
    }

    private static func checkGitHubReleaseWebFallback(repo: String, currentVersion: String) async throws -> ReleaseInfo {
        guard let latestURL = URL(string: "https://github.com/\(repo)/releases/latest") else {
            throw NSError(domain: "Updater", code: 1, userInfo: [NSLocalizedDescriptionKey: "Repositorio inválido"])
        }
        var req = URLRequest(url: latestURL)
        req.httpMethod = "HEAD"
        let (_, resp) = try await session.data(for: req)
        let finalStr = resp.url?.absoluteString ?? ""
        guard let range = finalStr.range(of: "/releases/tag/") else {
            throw NSError(domain: "Updater", code: 404, userInfo: [NSLocalizedDescriptionKey: "No se encontraron releases publicadas en \(repo)"])
        }
        let rawTag = String(finalStr[range.upperBound...])
            .split(whereSeparator: { $0 == "?" || $0 == "#" || $0 == "/" })
            .first.map(String.init) ?? ""
        let latestVersion = rawTag.trimmingCharacters(in: CharacterSet(charactersIn: "vV "))
        let htmlURL = "https://github.com/\(repo)/releases/tag/\(rawTag)"
        var ipaDownloadURL = htmlURL

        if let assetsURL = URL(string: "https://github.com/\(repo)/releases/expanded_assets/\(rawTag)"),
           let (assetsData, _) = try? await session.data(from: assetsURL),
           let html = String(data: assetsData, encoding: .utf8) {
            let marker = "/releases/download/\(rawTag)/"
            var searchStart = html.startIndex
            while let r = html.range(of: marker, range: searchStart..<html.endIndex) {
                let tail = html[r.upperBound...]
                let end = tail.firstIndex(where: { $0 == "\"" || $0 == "'" || $0 == "?" || $0 == "#" || $0 == "<" }) ?? tail.endIndex
                let file = String(tail[..<end])
                if file.lowercased().hasSuffix(".ipa") && !file.contains("/") && !file.contains("..") {
                    ipaDownloadURL = "https://github.com/\(repo)/releases/download/\(rawTag)/\(file)"
                    break
                }
                searchStart = end
            }
        }

        return ReleaseInfo(
            latestVersion: latestVersion,
            releaseNotes: "",
            ipaDownloadURL: ipaDownloadURL,
            htmlURL: htmlURL,
            isNewer: compareSemver(latestVersion, isGreaterThan: currentVersion)
        )
    }

    private static func compareSemver(_ a: String, isGreaterThan b: String) -> Bool {
        let pa = a.split(separator: ".").compactMap { Int($0) }
        let pb = b.split(separator: ".").compactMap { Int($0) }
        for i in 0..<max(pa.count, pb.count) {
            let va = i < pa.count ? pa[i] : 0
            let vb = i < pb.count ? pb[i] : 0
            if va != vb { return va > vb }
        }
        return false
    }
}
