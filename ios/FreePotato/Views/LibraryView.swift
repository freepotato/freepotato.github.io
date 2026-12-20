import SwiftUI

struct LibraryView: View {
    @EnvironmentObject private var store: FeedStore

    var body: some View {
        NavigationStack {
            Group {
                if store.feed == nil {
                    ProgressView("正在同步…")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    List {
                        ForEach(store.domains) { domain in
                            Section(domain.name) {
                                ForEach(domain.subdomains) { subdomain in
                                    NavigationLink(value: subdomain) {
                                        SubdomainRow(subdomain: subdomain)
                                    }
                                }
                            }
                        }
                    }
                    .listStyle(.insetGrouped)
                    .scrollContentBackground(.hidden)
                    .background(Theme.background)
                    .refreshable { await store.refresh() }
                }
            }
            .navigationTitle("知识库")
            .navigationDestination(for: DomainGroup.Subdomain.self) { subdomain in
                PostListPage(
                    title: subdomain.name,
                    subtitle: subdomain.path,
                    posts: subdomain.posts
                )
            }
            .navigationDestination(for: Post.self) { post in
                PostDetailView(post: post)
            }
        }
    }
}

private struct SubdomainRow: View {
    let subdomain: DomainGroup.Subdomain

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 3) {
                Text(subdomain.name)
                    .font(.system(size: 16, weight: .medium))

                Text(subdomain.posts.prefix(2).map(\.title).joined(separator: " · "))
                    .font(.system(size: 11.5))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }

            Spacer(minLength: 12)

            Text("\(subdomain.count) 篇")
                .font(.system(size: 12))
                .monospacedDigit()
                .foregroundStyle(.tertiary)
        }
        .padding(.vertical, 3)
    }
}

/// 通用文章列表页：子领域、搜索结果、标签聚合都可复用。
struct PostListPage: View {
    let title: String
    var subtitle: String?
    let posts: [Post]

    var body: some View {
        List {
            if let subtitle {
                Section {
                    Text(subtitle)
                        .font(.system(size: 11.5))
                        .foregroundStyle(.secondary)
                }
            }

            Section {
                ForEach(posts) { post in
                    NavigationLink(value: post) {
                        PostRow(post: post)
                    }
                }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Theme.background)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }
}
