import SwiftUI

struct PostRow: View {
    let post: Post

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .trailing, spacing: 3) {
                Text(post.dayLabel)
                    .font(.system(size: 10.5, weight: .medium))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)

                if post.isEssay {
                    Text("随笔")
                        .font(.system(size: 9))
                        .foregroundStyle(Theme.sage)
                }
            }
            .frame(width: 40, alignment: .trailing)

            VStack(alignment: .leading, spacing: 5) {
                Text(post.title)
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(.primary)
                    .multilineTextAlignment(.leading)

                if !post.summary.isEmpty {
                    Text(post.summary)
                        .font(.system(size: 12.5))
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                }

                HStack(spacing: 5) {
                    Text(post.domain)
                        .foregroundStyle(Theme.sage)
                    Text("·")
                        .foregroundStyle(.quaternary)
                    Text("\(post.reading) 分钟")
                        .foregroundStyle(.tertiary)
                }
                .font(.system(size: 10.5))
            }
        }
        .padding(.vertical, 7)
    }
}

struct LoadErrorView: View {
    let message: String
    let retry: () async -> Void

    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "wifi.slash")
                .font(.system(size: 28))
                .foregroundStyle(.secondary)

            Text("暂时连不上站点")
                .font(.headline)

            Text(message)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 24)

            Button("重试") {
                Task { await retry() }
            }
            .buttonStyle(.borderedProminent)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct SyncBadge: View {
    @EnvironmentObject private var store: FeedStore

    var body: some View {
        HStack(spacing: 5) {
            if store.isRefreshing {
                ProgressView()
                    .controlSize(.mini)
            } else {
                Circle()
                    .fill(syncFailed ? Color.orange : Theme.sage)
                    .frame(width: 5, height: 5)
            }

            Text(store.lastSyncedAt.map { "同步于 \(FeedDate.stamp($0))" } ?? "尚未同步")
                .font(.system(size: 10))
                .foregroundStyle(.tertiary)
        }
        .animation(.easeInOut(duration: 0.2), value: store.isRefreshing)
    }

    private var syncFailed: Bool {
        if case .failed = store.phase { return true }
        return false
    }
}

struct AboutView: View {
    @EnvironmentObject private var store: FeedStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("一个安静的个人知识库。")
                            .font(.headline)

                        Text("知识按认知、兴趣与事业生长，随笔收留那些还没有长成体系的想法。这里不追更新频率，只留下值得反复回看的东西。")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)

                        Text("写作即思考。")
                            .font(.subheadline.italic())
                            .foregroundStyle(Theme.sage)
                    }
                    .padding(.vertical, 4)
                }

                Section("数据") {
                    LabeledContent("知识", value: "\(store.knowledge.count) 篇")
                    LabeledContent("随笔", value: "\(store.essays.count) 篇")
                    LabeledContent("最近同步", value: store.lastSyncedAt.map(FeedDate.stamp) ?? "尚未同步")
                }

                Section {
                    Link(destination: FeedStore.siteURL) {
                        Label("在浏览器打开站点", systemImage: "safari")
                    }
                }
            }
            .navigationTitle("关于自由土豆")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("完成") { dismiss() }
                }
            }
        }
    }
}
