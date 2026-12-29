import SwiftUI

struct ContentView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager

    @State private var selectedTab: Int = 0
    @State private var showNowPlaying: Bool = false
    @State private var showSpotifyWeb: Bool = false

    private var theme: SpicetifyTheme { library.activeTheme }

    var body: some View {
        ZStack(alignment: .bottom) {
            theme.mainColor.ignoresSafeArea()

            VStack(spacing: 0) {
                Group {
                    switch selectedTab {
                    case 0: HomeView(onOpenSpotifyWeb: { showSpotifyWeb = true })
                    case 1: SearchView()
                    case 2: LibraryView()
                    default: SpicetifyStudioView(onOpenSpotifyWeb: { showSpotifyWeb = true })
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)

                // Reserve space for floating mini-player + custom bottom bar
                Spacer()
                    .frame(height: (player.currentTrack != nil ? 66 : 0) + 60)
            }

            VStack(spacing: 6) {
                if let msg = player.statusMessage {
                    Text(msg)
                        .font(.caption.bold())
                        .foregroundColor(.black)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(theme.accentColor)
                        .clipShape(Capsule())
                        .shadow(radius: 8)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                        .onAppear {
                            DispatchQueue.main.asyncAfter(deadline: .now() + 2.8) {
                                if player.statusMessage == msg {
                                    withAnimation { player.statusMessage = nil }
                                }
                            }
                        }
                }

                if let track = player.currentTrack {
                    MiniPlayerBar(track: track, onTap: { showNowPlaying = true })
                        .padding(.horizontal, 8)
                }

                CustomTabBar(selectedTab: $selectedTab, theme: theme)
            }
        }
        .sheet(isPresented: $showNowPlaying) {
            NowPlayingView()
                .environmentObject(library)
                .environmentObject(player)
        }
        .fullScreenCover(isPresented: $showSpotifyWeb) {
            SpotifyWebSpicetifyView()
                .environmentObject(library)
        }
    }
}

private struct MiniPlayerBar: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager
    let track: Track
    let onTap: () -> Void

    private var theme: SpicetifyTheme { library.activeTheme }
    private var progress: Double {
        guard player.duration > 0 else { return 0 }
        return max(0, min(1, player.currentTime / player.duration))
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                ArtworkView(url: track.artworkURL, size: 42, radius: 6, fallbackColor: theme.accentColor)

                VStack(alignment: .leading, spacing: 2) {
                    Text(track.title)
                        .font(.subheadline.weight(.semibold))
                        .foregroundColor(theme.textColor)
                        .lineLimit(1)
                    Text(track.artist)
                        .font(.caption)
                        .foregroundColor(theme.subtextColor)
                        .lineLimit(1)
                }

                Spacer(minLength: 4)

                Button {
                    library.toggleLike(track)
                } label: {
                    Image(systemName: library.isLiked(track) ? "heart.fill" : "heart")
                        .font(.system(size: 18))
                        .foregroundColor(library.isLiked(track) ? theme.accentColor : theme.textColor)
                        .frame(width: 36, height: 36)
                }

                Button {
                    player.togglePlayPause()
                } label: {
                    Image(systemName: player.isPlaying ? "pause.fill" : "play.fill")
                        .font(.system(size: 20))
                        .foregroundColor(theme.textColor)
                        .frame(width: 38, height: 38)
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 7)

            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Rectangle().fill(Color.white.opacity(0.14))
                    Rectangle()
                        .fill(theme.accentColor)
                        .frame(width: geo.size.width * progress)
                }
            }
            .frame(height: 2.5)
        }
        .background(theme.cardColor)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke(player.isPlaying ? theme.accentColor.opacity(0.45) : Color.white.opacity(0.08), lineWidth: 1)
        )
        .shadow(color: .black.opacity(0.35), radius: 10, y: 4)
        .contentShape(Rectangle())
        .onTapGesture(perform: onTap)
        .gesture(
            DragGesture(minimumDistance: 24)
                .onEnded { val in
                    if val.translation.height < -35 {
                        onTap()
                    } else if val.translation.width < -55 {
                        player.next()
                    } else if val.translation.width > 55 {
                        player.previous()
                    }
                }
        )
    }
}

private struct CustomTabBar: View {
    @Binding var selectedTab: Int
    let theme: SpicetifyTheme

    private let items: [(Int, String, String)] = [
        (0, "Inicio", "house.fill"),
        (1, "Buscar", "magnifyingglass"),
        (2, "Biblioteca", "music.note.list"),
        (3, "Spicetify", "paintpalette.fill")
    ]

    var body: some View {
        HStack(spacing: 0) {
            ForEach(items, id: \.0) { idx, title, icon in
                let isSelected = selectedTab == idx
                Button {
                    selectedTab = idx
                } label: {
                    VStack(spacing: 3) {
                        Image(systemName: icon)
                            .font(.system(size: 19, weight: .semibold))
                            .frame(width: 48, height: 26)
                            .background(isSelected ? theme.accentColor.opacity(0.22) : Color.clear)
                            .clipShape(Capsule())
                        Text(title)
                            .font(.caption2.weight(isSelected ? .bold : .medium))
                    }
                    .foregroundColor(isSelected ? theme.accentColor : theme.subtextColor)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
                }
            }
        }
        .background(theme.sidebarColor.opacity(0.96))
        .overlay(alignment: .top) {
            Divider().background(Color.white.opacity(0.08))
        }
    }
}

struct ArtworkView: View {
    let url: String
    let size: CGFloat
    let radius: CGFloat
    let fallbackColor: Color

    var body: some View {
        Group {
            if let u = URL(string: url), !url.isEmpty {
                AsyncImage(url: u) { phase in
                    switch phase {
                    case .success(let image):
                        image.resizable().scaledToFill()
                    default:
                        placeholder
                    }
                }
            } else {
                placeholder
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
    }

    private var placeholder: some View {
        ZStack {
            fallbackColor.opacity(0.25)
            Image(systemName: "music.note")
                .font(.system(size: size * 0.36))
                .foregroundColor(fallbackColor)
        }
    }
}

struct TrackRowView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager
    let track: Track
    let queue: [Track]

    private var theme: SpicetifyTheme { library.activeTheme }
    private var isCurrent: Bool { player.currentTrack?.id == track.id }

    var body: some View {
        Button {
            player.play(track: track, inList: queue)
        } label: {
            HStack(spacing: 12) {
                ArtworkView(
                    url: track.artworkURL,
                    size: 50,
                    radius: min(CGFloat(library.settings.borderRadius), 12),
                    fallbackColor: theme.accentColor
                )

                VStack(alignment: .leading, spacing: 3) {
                    Text(track.title)
                        .font(.body.weight(isCurrent ? .bold : .semibold))
                        .foregroundColor(isCurrent ? theme.accentColor : theme.textColor)
                        .lineLimit(1)
                    HStack(spacing: 6) {
                        Text(track.artist)
                            .font(.caption)
                            .foregroundColor(theme.subtextColor)
                            .lineLimit(1)
                        if track.duration > 0 {
                            Text("· \(track.formattedDuration)")
                                .font(.caption2)
                                .foregroundColor(theme.subtextColor.opacity(0.8))
                        }
                    }
                }

                Spacer()

                if isCurrent && player.isPlaying {
                    Image(systemName: "waveform")
                        .foregroundColor(theme.accentColor)
                }

                Button {
                    library.toggleLike(track)
                } label: {
                    Image(systemName: library.isLiked(track) ? "heart.fill" : "heart")
                        .foregroundColor(library.isLiked(track) ? theme.accentColor : theme.subtextColor)
                        .frame(width: 36, height: 36)
                }
                .buttonStyle(.plain)
            }
            .padding(.vertical, 4)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
