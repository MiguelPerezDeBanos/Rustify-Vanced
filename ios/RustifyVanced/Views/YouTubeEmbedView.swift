import SwiftUI
import WebKit

struct YouTubeEmbedView: UIViewRepresentable {
    let videoID: String

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.allowsPictureInPictureMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.isScrollEnabled = false
        return wv
    }

    func updateUIView(_ wv: WKWebView, context: Context) {
        let safeID = videoID.filter { $0.isLetter || $0.isNumber || $0 == "_" || $0 == "-" }
        guard !safeID.isEmpty else { return }
        let target = "https://www.youtube-nocookie.com/embed/\(safeID)?playsinline=1&autoplay=1&rel=0"
        if wv.url?.absoluteString != target, let url = URL(string: target) {
            var req = URLRequest(url: url)
            req.setValue("https://www.youtube-nocookie.com", forHTTPHeaderField: "Referer")
            wv.load(req)
        }
    }
}
