import SwiftUI

struct EssaysView: View {
    @EnvironmentObject private var store: FeedStore

    private struct YearGroup: Identifiable {
        let year: String
        let posts: [Post]
        var id: String { year }
    }

    private var yearGroups: [YearGroup] {
        var order: [String] = []
        var buckets: [String: [Post]] = [:]

        for post in store.essays {
            let year = String(post.date.prefix(4))
            if buckets[year] == nil { order.append(year) }
            buckets[year, default: []].append(post)
        }

        return order.map { YearGroup(year: $0, posts: buckets[$0] ?? []) }
    }

    var body: some View {
        NavigationStack {
            Group {
                if store.feed == nil {
                    ProgressView("正在同步…")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    List {
                        Section {
                            Text("随笔收留那些还没有长成体系的想法。")
                                .font(.system(size: 12))
                                .foregroundStyle(.secondary)
                        }

                        ForEach(yearGroups) { group in
                            Section(group.year) {
                                ForEach(group.posts) { post in
                                    NavigationLink(value: post) {
                                        EssayRow(post: post)
                                    }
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
            .navigationTitle("随笔")
            .navigationDestination(for: Post.self) { post in
                PostDetailView(post: post)
            }
        }
    }
}

private struct EssayRow: View {
    let post: Post

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(post.longDateLabel)
                .font(.system(size: 10.5))
                .foregroundStyle(.tertiary)

            Text(post.title)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(.primary)

            if !post.summary.isEmpty {
                Text(post.summary)
                    .font(.system(size: 12.5))
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
        }
        .padding(.vertical, 6)
    }
}
