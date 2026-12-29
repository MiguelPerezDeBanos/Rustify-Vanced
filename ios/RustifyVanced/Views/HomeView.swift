import SwiftUI

struct HomeView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager
    let onOpenSpotifyWeb: () -> Void

    @State private var selectedGenre = "Todo"
    @State private var trending: [Track] = []
    @State private var loading = false

    private let genres = ["Todo", "Electronic", "Hip-Hop/Rap", "Pop", "Rock", "Latin", "R&B/Soul", "Ambient"]
    private var theme: SpicetifyTheme { library.activeTheme }

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: Date())
        if h < 6 || h >= 20 { return "Buenas noches" }
        if h < 13 { return "Buenos días" }
        return "Buenas tardes"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    // Header
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(greeting)
                                .font(.title2.bold())
                                .foregroundColor(theme.textColor)
                            Text("Rustify Vanced · \(theme.name)")
                                .font(.caption)
                                .foregroundColor(theme.accentColor)
                        }
                        Spacer()
                        Button(action: onOpenSpotifyWeb) {
                            HStack(spacing: 6) {
                                Image(systemName: "globe")
                                Text("Spotify Web")
                                    .font(.caption.bold())
                            }
                            .foregroundColor(.black)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .background(theme.accentColor)
                            .clipShape(Capsule())
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)

                    // Recent 2-column grid (Spotify mobile style)
                    if !library.recentlyPlayed.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Vuelve a escuchar")
                                .font(.headline)
                                .foregroundColor(theme.textColor)
                                .padding(.horizontal, 16)

                            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                                ForEach(library.recentlyPlayed.prefix(6)) { track in
                                    Button {
                                        player.play(track: track, inList: library.recentlyPlayed)
                                    } label: {
                                        HStack(spacing: 8) {
                                            ArtworkView(url: track.artworkURL, size: 52, radius: 6, fallbackColor: theme.accentColor)
                                            Text(track.title)
                                                .font(.caption.bold())
                                                .foregroundColor(theme.textColor)
                                                .lineLimit(2)
                                                .multilineTextAlignment(.leading)
                                            Spacer(minLength: 4)
                                        }
                                        .frame(height: 52)
                                        .background(theme.cardColor)
                                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            .padding(.horizontal, 16)
                        }
                    }

                    // Genre pills
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(genres, id: \.self) { g in
                                let on = g == selectedGenre
                                Button {
                                    selectedGenre = g
                                    Task { await loadTrending() }
                                } label: {
                                    Text(g)
                                        .font(.caption.bold())
                                        .foregroundColor(on ? .black : theme.textColor)
                                        .padding(.horizontal, 14)
                                        .padding(.vertical, 8)
                                        .background(on ? theme.accentColor : theme.cardColor)
                                        .clipShape(Capsule())
                                }
                            }
                        }
                        .padding(.horizontal, 16)
                    }

                    // Trending open catalog (Audius)
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("Tendencias · Catálogo abierto")
                                .font(.headline)
                                .foregroundColor(theme.textColor)
                            Spacer()
                            if loading {
                                ProgressView().tint(theme.accentColor)
                            }
                        }
                        .padding(.horizontal, 16)

                        if trending.isEmpty && !loading {
                            Text("Pulsa actualizar para cargar música en streaming abierto.")
                                .font(.subheadline)
                                .foregroundColor(theme.subtextColor)
                                .padding(.horizontal, 16)
                        } else {
                            LazyVStack(spacing: 6) {
                                ForEach(trending) { track in
                                    TrackRowView(track: track, queue: trending)
                                        .padding(.horizontal, 16)
                                }
                            }
                        }
                    }
                }
                .padding(.bottom, 24)
            }
            .background(theme.mainColor)
            .refreshable { await loadTrending() }
            .task {
                if trending.isEmpty { await loadTrending() }
            }
        }
    }

    private func loadTrending() async {
        loading = true
        trending = await MusicServices.fetchAudiusTrending(genre: selectedGenre)
        loading = false
    }
}
