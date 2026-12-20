import Foundation

/// 按月聚合的「最近」流。
struct MonthGroup: Identifiable, Hashable {
    let key: String
    let title: String
    let posts: [Post]

    var id: String { key }
}

/// 知识库按顶层领域聚合，下层再分子领域。
struct DomainGroup: Identifiable, Hashable {
    let name: String
    let posts: [Post]
    let subdomains: [Subdomain]

    var id: String { name }
    var count: Int { posts.count }

    struct Subdomain: Identifiable, Hashable {
        let path: String
        let name: String
        let posts: [Post]

        var id: String { path }
        var count: Int { posts.count }
    }
}

/// 拉取站点在构建时生成的 /posts.json，并把全量数据缓存到本地供离线阅读。
@MainActor
final class FeedStore: ObservableObject {
    enum Phase: Equatable {
        case idle
        case loading
        case ready
        case failed(String)
    }

    @Published private(set) var feed: Feed?
    @Published private(set) var phase: Phase = .idle
    @Published private(set) var lastSyncedAt: Date?
    @Published private(set) var isRefreshing = false

    static let feedURL = URL(string: "https://freepotato.github.io/posts.json")!
    static let siteURL = URL(string: "https://freepotato.github.io/")!

    private let cacheURL: URL

    init() {
        let manager = FileManager.default
        let base = manager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? manager.temporaryDirectory
        let directory = base.appendingPathComponent("FreePotato", isDirectory: true)
        try? manager.createDirectory(at: directory, withIntermediateDirectories: true)
        cacheURL = directory.appendingPathComponent("posts.json")

        if let data = try? Data(contentsOf: cacheURL),
           let cached = try? JSONDecoder().decode(Feed.self, from: data) {
            feed = cached
            phase = .ready
            lastSyncedAt = (try? cacheURL.resourceValues(forKeys: [.contentModificationDateKey]))?
                .contentModificationDate
        }
    }

    func refresh() async {
        guard !isRefreshing else { return }
        isRefreshing = true
        defer { isRefreshing = false }

        if feed == nil { phase = .loading }

        do {
            var request = URLRequest(url: Self.feedURL)
            request.timeoutInterval = 25
            request.cachePolicy = .reloadRevalidatingCacheData

            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
                throw URLError(.badServerResponse)
            }

            let decoded = try JSONDecoder().decode(Feed.self, from: data)
            feed = decoded
            lastSyncedAt = Date()
            phase = .ready
            try? data.write(to: cacheURL, options: .atomic)
        } catch {
            if feed == nil {
                phase = .failed(error.localizedDescription)
            }
        }
    }

    // MARK: - 派生数据

    var siteTitle: String { feed?.site.title ?? "自由土豆" }
    var siteDescription: String { feed?.site.description ?? "把零散的知识，连成一片。" }

    var allPosts: [Post] {
        (feed?.posts ?? []).sorted { $0.publishedAt > $1.publishedAt }
    }

    var essays: [Post] { allPosts.filter(\.isEssay) }

    var knowledge: [Post] { allPosts.filter { !$0.isEssay } }

    var monthGroups: [MonthGroup] {
        var order: [String] = []
        var buckets: [String: [Post]] = [:]

        for post in allPosts {
            let key = String(post.date.prefix(7))
            if buckets[key] == nil { order.append(key) }
            buckets[key, default: []].append(post)
        }

        return order.map { key in
            MonthGroup(
                key: key,
                title: FeedDate.monthTitle(for: buckets[key]?.first?.publishedAt ?? Date()),
                posts: buckets[key] ?? []
            )
        }
    }

    var domains: [DomainGroup] {
        var order: [String] = []
        var buckets: [String: [Post]] = [:]

        for post in knowledge {
            let top = post.domain.split(separator: "/").first.map(String.init) ?? post.domain
            if buckets[top] == nil { order.append(top) }
            buckets[top, default: []].append(post)
        }

        return order.map { name in
            let posts = buckets[name] ?? []
            var subOrder: [String] = []
            var subBuckets: [String: [Post]] = [:]

            for post in posts {
                if subBuckets[post.domain] == nil { subOrder.append(post.domain) }
                subBuckets[post.domain, default: []].append(post)
            }

            let subdomains = subOrder.map { path in
                DomainGroup.Subdomain(
                    path: path,
                    name: path.split(separator: "/").last.map(String.init) ?? path,
                    posts: subBuckets[path] ?? []
                )
            }

            return DomainGroup(name: name, posts: posts, subdomains: subdomains)
        }
    }

    func searchResults(for query: String) -> [Post] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !trimmed.isEmpty else { return [] }

        let terms = trimmed.split(whereSeparator: \.isWhitespace).map(String.init)

        return allPosts.filter { post in
            let haystack = [
                post.title,
                post.summary,
                post.text,
                post.domain,
                post.sectionTitle,
                post.tags.joined(separator: " ")
            ].joined(separator: "\n").lowercased()

            return terms.allSatisfy { haystack.contains($0) }
        }
    }
}
