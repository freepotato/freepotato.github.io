import SwiftUI

struct RootView: View {
    @EnvironmentObject private var store: FeedStore

    var body: some View {
        TabView {
            HomeView()
                .tabItem { Label("最近", systemImage: "clock") }

            LibraryView()
                .tabItem { Label("知识", systemImage: "books.vertical") }

            EssaysView()
                .tabItem { Label("随笔", systemImage: "text.alignleft") }

            SearchView()
                .tabItem { Label("搜索", systemImage: "magnifyingglass") }
        }
        .task {
            if store.feed == nil { await store.refresh() }
        }
    }
}
