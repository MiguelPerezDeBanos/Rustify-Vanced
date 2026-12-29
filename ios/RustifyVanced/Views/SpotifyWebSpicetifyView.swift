import SwiftUI
import WebKit

struct SpotifyWebSpicetifyView: View {
    @EnvironmentObject var library: LibraryStore
    @Environment(\.dismiss) var dismiss
    @State private var currentURL = "https://open.spotify.com/"

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                HStack(spacing: 8) {
                    Image(systemName: "info.circle.fill")
                        .foregroundColor(library.activeTheme.accentColor)
                    Text("Modo Spotify Web + tema Spicetify (gestión de playlists y Spotify Connect; iOS WebKit no incluye Widevine DRM para audio directo).")
                        .font(.caption2)
                        .foregroundColor(library.activeTheme.subtextColor)
                        .lineLimit(2)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(library.activeTheme.cardColor)

                SpicetifyWKWebView(theme: library.activeTheme, targetURL: currentURL)
                    .ignoresSafeArea(edges: .bottom)
            }
            .background(library.activeTheme.mainColor)
            .navigationTitle("Spotify Web + Spicetify")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cerrar") { dismiss() }
                        .foregroundColor(library.activeTheme.accentColor)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Login") {
                        currentURL = "https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F"
                    }
                    .foregroundColor(library.activeTheme.accentColor)
                }
            }
        }
    }
}

private struct SpicetifyWKWebView: UIViewRepresentable {
    let theme: SpicetifyTheme
    let targetURL: String

    final class Coordinator {
        var requested = ""
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let controller = WKUserContentController()
        controller.addUserScript(WKUserScript(
            source: buildThemeScript(theme),
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        ))
        let cfg = WKWebViewConfiguration()
        cfg.userContentController = controller
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = UIColor(theme.mainColor)
        return wv
    }

    func updateUIView(_ wv: WKWebView, context: Context) {
        wv.evaluateJavaScript(buildThemeScript(theme), completionHandler: nil)
        // Only when the button asks for another page: re-rendering must not undo the user's navigation.
        if context.coordinator.requested != targetURL, let url = URL(string: targetURL) {
            context.coordinator.requested = targetURL
            wv.load(URLRequest(url: url))
        }
    }

    private func buildThemeScript(_ t: SpicetifyTheme) -> String {
        let css = """
        :root {
          --spice-main: \(t.mainHex);
          --spice-sidebar: \(t.sidebarHex);
          --spice-card: \(t.cardHex);
          --spice-accent: \(t.accentHex);
          --spice-text: \(t.textHex);
          --spice-subtext: \(t.subtextHex);
          --background-base: \(t.mainHex) !important;
          --background-highlight: \(t.cardHex) !important;
          --essential-bright-accent: \(t.accentHex) !important;
          --text-bright-accent: \(t.accentHex) !important;
          --text-base: \(t.textHex) !important;
        }
        html, body, #main-view { background-color: \(t.mainHex) !important; color: \(t.textHex) !important; }
        """
        let escaped = css
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "`", with: "\\`")
        return """
        (function(){
          if (location.hostname !== 'open.spotify.com') return;
          var st = document.getElementById('rustify-ios-spice');
          if (!st) { st = document.createElement('style'); st.id = 'rustify-ios-spice'; document.head.appendChild(st); }
          st.textContent = `\(escaped)`;
        })();
        """
    }
}
