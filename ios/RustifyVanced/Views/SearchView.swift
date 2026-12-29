import SwiftUI

struct SearchView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager

    @State private var query = ""
    @State private var results: [Track] = []
    @State private var searching = false
    @State private var youtubeLinkInput = ""

    private var theme: SpicetifyTheme { library.activeTheme }

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                // Search bar
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                        .foregroundColor(theme.subtextColor)
                    TextField("Buscar canciones, artistas o enlace de YouTube...", text: $query)
                        .foregroundColor(theme.textColor)
                        .submitLabel(.search)
                        .onSubmit { Task { await runSearch() } }
                    if !query.isEmpty {
                        Button {
                            query = ""
                            results = []
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .foregroundColor(theme.subtextColor)
                        }
                    }
                }
                .padding(12)
                .background(theme.cardColor)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                .padding(.horizontal, 16)
                .padding(.top, 8)

                // Quick YouTube IFrame official embed launcher (Demus-style)
                HStack(spacing: 8) {
                    TextField("Pegar enlace o ID de YouTube (reproductor oficial)...", text: $youtubeLinkInput)
                        .font(.caption)
                        .foregroundColor(theme.textColor)
                    Button("Reproducir") {
                        Task { await openYouTubeEmbed() }
                    }
                    .font(.caption.bold())
                    .foregroundColor(.black)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(theme.accentColor)
                    .clipShape(Capsule())
                    .disabled(youtubeLinkInput.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(theme.cardColor.opacity(0.75))
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                .padding(.horizontal, 16)

                if searching {
                    Spacer()
                    ProgressView("Buscando...")
                        .tint(theme.accentColor)
                        .foregroundColor(theme.subtextColor)
                    Spacer()
                } else if results.isEmpty {
                    Spacer()
                    VStack(spacing: 10) {
                        Image(systemName: "waveform.and.magnifyingglass")
                            .font(.system(size: 42))
                            .foregroundColor(theme.accentColor.opacity(0.75))
                        Text("Busca en el catálogo abierto de Audius o pega un enlace oficial de YouTube.")
                            .font(.subheadline)
                            .foregroundColor(theme.subtextColor)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 32)
                    }
                    Spacer()
                } else {
                    ScrollView {
                        LazyVStack(spacing: 6) {
                            ForEach(results) { track in
                                TrackRowView(track: track, queue: results)
                                    .padding(.horizontal, 16)
                            }
                        }
                        .padding(.bottom, 24)
                    }
                }
            }
            .background(theme.mainColor.ignoresSafeArea())
        }
    }

    private func runSearch() async {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        if let ytID = MusicServices.extractYouTubeID(from: q) {
            searching = true
            let track = await MusicServices.resolveYouTubeOEmbedTrack(videoID: ytID)
            results = [track]
            searching = false
            player.play(track: track, inList: [track])
            return
        }
        searching = true
        results = await MusicServices.searchAudius(query: q)
        searching = false
    }

    private func openYouTubeEmbed() async {
        guard let ytID = MusicServices.extractYouTubeID(from: youtubeLinkInput) else {
            player.statusMessage = "Enlace o ID de YouTube no reconocido"
            return
        }
        let track = await MusicServices.resolveYouTubeOEmbedTrack(videoID: ytID)
        youtubeLinkInput = ""
        player.play(track: track, inList: [track])
    }
}
