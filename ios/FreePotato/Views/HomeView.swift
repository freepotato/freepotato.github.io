import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var store: FeedStore
    @State private var showAbout = false

    var body: some View {
        NavigationStack {
            Group {
                if store.feed == nil {
                    switch store.phase {
                    case .failed(let message):
                        LoadErrorView(message: message) { await store.refresh() }
                    default:
                        ProgressView("正在同步…")
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                } else {
                    list
                }
            }
            .background(Theme.background)
            .navigationTitle(store.siteTitle)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showAbout = true
                    } label: {
                        Image(systemName: "info.circle")
                    }
                    .accessibilityLabel("关于")
                }
            }
            .sheet(isPresented: $showAbout) {
                AboutView()
                    .environmentObject(store)
            }
            .navigationDestination(for: Post.self) { post in
                PostDetailView(post: post)
            }
        }
    }

    private var list: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    Text(store.siteDescription)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)

                    SyncBadge()
                }
                .padding(.vertical, 2)
            }

            ForEach(store.monthGroups) { group in
                Section {
                    ForEach(group.posts) { post in
                        NavigationLink(value: post) {
                            PostRow(post: post)
                        }
                    }
                } header: {
                    HStack {
                        Text(group.title)
                        Spacer()
                        Text("\(group.posts.count) 篇")
                            .foregroundStyle(.tertiary)
                    }
                }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Theme.background)
        .refreshable { await store.refresh() }
    }
}
