import Foundation

/// 把文章渲染成移动端阅读用 HTML，样式与站点保持一致。
enum PostDocument {
    static func html(for post: Post, siteRoot: URL) -> String {
        let meta = [
            post.longDateLabel,
            "\(post.reading) 分钟",
            post.domain
        ]
        .map { "<span>\(escape($0))</span>" }
        .joined(separator: "<span class=\"sep\">·</span>")

        let tags = post.tags
            .map { "<span class=\"tag\">#\(escape($0))</span>" }
            .joined(separator: " ")

        let origin = post.absoluteURL?.absoluteString ?? siteRoot.absoluteString

        return """
        <!doctype html>
        <html lang="zh-CN">
        <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
        <meta name="color-scheme" content="light dark">
        <style>
        :root {
          color-scheme: light dark;
          --bg: #faf9f6;
          --ink: #23221f;
          --ink-2: #5c5a52;
          --faint: #8b8880;
          --line: #e6e2d8;
          --sage: #4f7a66;
          --code: #f2efe8;
        }
        @media (prefers-color-scheme: dark) {
          :root {
            --bg: #111210;
            --ink: #ece9e1;
            --ink-2: #b9b6ac;
            --faint: #6f6c64;
            --line: #2a2c28;
            --sage: #93c1ab;
            --code: #1c1e1a;
          }
        }
        * { box-sizing: border-box; }
        html { -webkit-text-size-adjust: 100%; }
        body {
          margin: 0;
          padding: 18px 20px calc(44px + env(safe-area-inset-bottom));
          background: var(--bg);
          color: var(--ink);
          font-family: -apple-system, "PingFang SC", "Helvetica Neue", Arial, sans-serif;
          font-size: 17px;
          line-height: 1.85;
          overflow-wrap: break-word;
        }
        header { margin: 4px 0 26px; }
        h1.title { margin: 0 0 12px; font-size: 27px; line-height: 1.35; letter-spacing: -0.01em; }
        .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0; font-size: 12px; color: var(--faint); }
        .meta .sep { opacity: .45; }
        .tags { margin-top: 8px; font-size: 11.5px; color: var(--sage); display: flex; flex-wrap: wrap; gap: 8px; }
        main h1 { margin: 32px 0 12px; font-size: 22px; line-height: 1.4; }
        main h2 { margin: 34px 0 12px; font-size: 20px; line-height: 1.4; }
        main h3 { margin: 26px 0 10px; font-size: 17px; line-height: 1.4; }
        main p { margin: 14px 0; }
        main a { color: var(--sage); text-underline-offset: 2px; }
        main img { display: block; max-width: 100%; height: auto; margin: 18px auto; border-radius: 10px; }
        main figure { margin: 18px 0; }
        main figcaption { margin-top: 6px; font-size: 12px; color: var(--faint); text-align: center; }
        main ul, main ol { margin: 14px 0; padding-left: 22px; }
        main li { margin: 6px 0; }
        main blockquote { margin: 18px 0; padding: 2px 0 2px 14px; border-left: 3px solid var(--line); color: var(--ink-2); }
        main pre { margin: 18px 0; padding: 14px; border-radius: 10px; background: var(--code); overflow-x: auto; -webkit-overflow-scrolling: touch; font-size: 13px; line-height: 1.6; }
        main code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .92em; }
        main p code, main li code { padding: 1px 5px; border-radius: 5px; background: var(--code); }
        main table { display: block; width: 100%; margin: 18px 0; border-collapse: collapse; overflow-x: auto; -webkit-overflow-scrolling: touch; font-size: 13.5px; }
        main th, main td { padding: 7px 10px; border: 1px solid var(--line); text-align: left; }
        main th { background: var(--code); font-weight: 600; }
        main hr { margin: 30px 0; border: 0; border-top: 1px solid var(--line); }
        footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid var(--line); font-size: 11.5px; color: var(--faint); }
        footer a { color: var(--sage); text-decoration: none; }
        </style>
        </head>
        <body>
        <header>
          <h1 class="title">\(escape(post.title))</h1>
          <p class="meta">\(meta)</p>
          \(tags.isEmpty ? "" : "<div class=\"tags\">\(tags)</div>")
        </header>
        <main>
        \(post.html)
        </main>
        <footer>
          <div>自由土豆 · 原文 <a href="\(escape(origin))">\(escape(origin))</a></div>
        </footer>
        </body>
        </html>
        """
    }

    private static func escape(_ text: String) -> String {
        text
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
    }
}
