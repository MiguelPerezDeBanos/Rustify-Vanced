import SwiftUI
import UniformTypeIdentifiers

struct LibraryView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager

    @State private var showFileImporter = false
    @State private var showNewPlaylistAlert = false
    @State private var newPlaylistName = ""
    @State private var spotifyImportURL = ""
    @State private var importingSpotify = false
    @State private var selectedPlaylist: UserPlaylist?

    private var theme: SpicetifyTheme { library.activeTheme }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack {
                        Text("Tu Biblioteca")
                            .font(.title2.bold())
                            .foregroundColor(theme.textColor)
                        Spacer()
                        Button {
                            showFileImporter = true
                        } label: {
                            Label("Audio", systemImage: "folder.badge.plus")
                                .font(.caption.bold())
                                .foregroundColor(.black)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .background(theme.accentColor)
                                .clipShape(Capsule())
                        }
                        Button {
                            showNewPlaylistAlert = true
                        } label: {
                            Image(systemName: "plus.circle.fill")
                                .font(.title2)
                                .foregroundColor(theme.accentColor)
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)

                    // Import public Spotify playlist by URL
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Importar lista pública de Spotify")
                            .font(.subheadline.bold())
                            .foregroundColor(theme.textColor)
                        HStack(spacing: 8) {
                            TextField("https://open.spotify.com/playlist/...", text: $spotifyImportURL)
                                .font(.caption)
                                .foregroundColor(theme.textColor)
                                .padding(10)
                                .background(theme.mainColor)
                                .clipShape(RoundedRectangle(cornerRadius: 8))
                            Button {
                                Task { await importSpotifyLink() }
                            } label: {
                                if importingSpotify {
                                    ProgressView().tint(.black)
                                } else {
                                    Text("Importar").font(.caption.bold())
                                }
                            }
                            .foregroundColor(.black)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 9)
                            .background(theme.accentColor)
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                            .disabled(importingSpotify || spotifyImportURL.trimmingCharacters(in: .whitespaces).isEmpty)
                        }
                    }
                    .padding(12)
                    .background(theme.cardColor)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .padding(.horizontal, 16)

                    // Playlists
                    if !library.playlists.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Tus Playlists (\(library.playlists.count))")
                                .font(.headline)
                                .foregroundColor(theme.textColor)
                                .padding(.horizontal, 16)

                            ForEach(library.playlists) { pl in
                                Button {
                                    selectedPlaylist = pl
                                } label: {
                                    HStack(spacing: 12) {
                                        ArtworkView(url: pl.coverURL, size: 54, radius: 8, fallbackColor: theme.accentColor)
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(pl.name)
                                                .font(.body.bold())
                                                .foregroundColor(theme.textColor)
                                            Text("\(pl.tracks.count) canciones · \(pl.subtitle)")
                                                .font(.caption)
                                                .foregroundColor(theme.subtextColor)
                                        }
                                        Spacer()
                                        Button {
                                            library.deletePlaylist(id: pl.id)
                                        } label: {
                                            Image(systemName: "trash")
                                                .foregroundColor(.red.opacity(0.85))
                                        }
                                        .buttonStyle(.plain)
                                    }
                                    .padding(10)
                                    .background(theme.cardColor)
                                    .clipShape(RoundedRectangle(cornerRadius: 10))
                                    .padding(.horizontal, 16)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }

                    // Liked / Local audio tracks
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Tus Me Gusta y Audio Local (\(library.likedTracks.count))")
                            .font(.headline)
                            .foregroundColor(theme.textColor)
                            .padding(.horizontal, 16)

                        if library.likedTracks.isEmpty {
                            Text("Marca canciones con ♥ o importa archivos .mp3/.m4a/.flac desde Archivos del iPhone.")
                                .font(.subheadline)
                                .foregroundColor(theme.subtextColor)
                                .padding(.horizontal, 16)
                        } else {
                            LazyVStack(spacing: 6) {
                                ForEach(library.likedTracks) { track in
                                    TrackRowView(track: track, queue: library.likedTracks)
                                        .padding(.horizontal, 16)
                                }
                            }
                        }
                    }
                }
                .padding(.bottom, 24)
            }
            .background(theme.mainColor.ignoresSafeArea())
            .fileImporter(
                isPresented: $showFileImporter,
                allowedContentTypes: [.audio, .mp3, .mpeg4Audio, .wav],
                allowsMultipleSelection: true
            ) { result in
                if case .success(let urls) = result {
                    var count = 0
                    for u in urls {
                        if (try? library.importLocalAudioFile(from: u)) != nil {
                            count += 1
                        }
                    }
                    player.statusMessage = count > 0 ? "\(count) archivo(s) importado(s)" : "No se pudo importar"
                }
            }
            .alert("Nueva playlist", isPresented: $showNewPlaylistAlert) {
                TextField("Nombre", text: $newPlaylistName)
                Button("Crear") {
                    library.createPlaylist(name: newPlaylistName)
                    newPlaylistName = ""
                }
                Button("Cancelar", role: .cancel) { newPlaylistName = "" }
            }
            .sheet(item: $selectedPlaylist) { pl in
                NavigationStack {
                    ScrollView {
                        LazyVStack(spacing: 6) {
                            ForEach(pl.tracks) { track in
                                TrackRowView(track: track, queue: pl.tracks)
                                    .padding(.horizontal, 16)
                            }
                        }
                        .padding(.vertical, 12)
                    }
                    .background(theme.mainColor.ignoresSafeArea())
                    .navigationTitle(pl.name)
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .topBarTrailing) {
                            Button("Cerrar") { selectedPlaylist = nil }
                                .foregroundColor(theme.accentColor)
                        }
                    }
                }
            }
        }
    }

    private func importSpotifyLink() async {
        importingSpotify = true
        defer { importingSpotify = false }
        do {
            let pl = try await MusicServices.importSpotifyPublicPlaylist(rawURL: spotifyImportURL)
            library.playlists.insert(pl, at: 0)
            spotifyImportURL = ""
            player.statusMessage = "Playlist '\(pl.name)' importada (\(pl.tracks.count) temas)"
        } catch {
            player.statusMessage = error.localizedDescription
        }
    }
}
