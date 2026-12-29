import SwiftUI
import WebKit

/// Official YouTube embedded player. The page origin is the app's bundle identifier, which is how
/// YouTube asks native apps to identify themselves. The player keeps its own controls, ads and branding.
struct YouTubeEmbedView: UIViewRepresentable {
    let videoID: String

    final class Coordinator {
        var loadedID = ""
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.isScrollEnabled = false
        return wv
    }

    func updateUIView(_ wv: WKWebView, context: Context) {
        let safeID = videoID.filter { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "_" || $0 == "-") }
        guard !safeID.isEmpty, context.coordinator.loadedID != safeID else { return }
        context.coordinator.loadedID = safeID
        let appID = (Bundle.main.bundleIdentifier ?? "com.rustify.vanced.ios").lowercased()
        let html = """
        <!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style>
        <iframe src="https://www.youtube-nocookie.com/embed/\(safeID)?playsinline=1&autoplay=1&rel=0"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>
        """
        wv.loadHTMLString(html, baseURL: URL(string: "https://\(appID)"))
    }
}
