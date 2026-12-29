import SwiftUI

@main
struct RustifyVancedApp: App {
    @StateObject private var library = LibraryStore()
    @StateObject private var player = AudioPlayerManager()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(library)
                .environmentObject(player)
                .preferredColorScheme(.dark)
                .onAppear {
                    player.attachLibrary(library)
                }
        }
    }
}
