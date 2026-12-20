import Foundation

/// /posts.json 的完整数据源，由站点在每次构建时生成。
struct Feed: Codable {
    let version: Int
    let generated: String
    let site: SiteInfo
    let count: Int
    let posts: [Post]
}

struct SiteInfo: Codable {
    let title: String
    let description: String
    let url: String
    let language: String
    let app: String
}

struct Post: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let url: String
    let section: String
    let sectionTitle: String
    let domain: String
    let tags: [String]
    let date: String
    let updated: String
    let reading: Int
    let wordCount: Int
    let summary: String
    let html: String
    let text: String
}

extension Post {
    var isEssay: Bool { section == "essays" }

    var publishedAt: Date { FeedDate.day(from: date) ?? .distantPast }

    /// 列表左侧的紧凑日期，如 08.06
    var dayLabel: String {
        let parts = date.split(separator: "-")
        guard parts.count == 3 else { return date }
        return "\(parts[1]).\(parts[2])"
    }

    /// 阅读页与分组使用的完整日期，如 2026年8月6日
    var longDateLabel: String {
        guard let parsed = FeedDate.day(from: date) else { return date }
        let calendar = FeedDate.calendar
        let c = calendar.dateComponents([.year, .month, .day], from: parsed)
        return "\(c.year ?? 0)年\(c.month ?? 0)月\(c.day ?? 0)日"
    }

    var absoluteURL: URL? {
        URL(string: url, relativeTo: URL(string: "https://freepotato.github.io/"))?.absoluteURL
    }
}

enum FeedDate {
    static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Asia/Shanghai") ?? .current
        return calendar
    }()

    private static let dayFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = calendar.timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    private static let monthFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = calendar.timeZone
        formatter.dateFormat = "yyyy年M月"
        return formatter
    }()

    private static let stampFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = calendar.timeZone
        formatter.dateFormat = "yyyy年M月d日 HH:mm"
        return formatter
    }()

    static func day(from string: String) -> Date? {
        dayFormatter.date(from: string)
    }

    static func monthTitle(for date: Date) -> String {
        monthFormatter.string(from: date)
    }

    static func stamp(_ date: Date) -> String {
        stampFormatter.string(from: date)
    }
}
