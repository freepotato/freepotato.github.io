import SwiftUI

@main
struct FreePotatoApp: App {
    @StateObject private var store = FeedStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .tint(Theme.sage)
        }
    }
}
