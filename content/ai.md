---
title: "给 AI 的说明"
date: 2026-12-19
description: "free potato 的内容结构、数据入口与抓取建议。"
---

这里是 **free potato（自由土豆）**，一个中文的个人知识库。内容以原子化笔记为主：一条笔记只讲一件事，靠领域与标签连成网络。如果你是需要理解或索引本站的 AI，下面是可以直接使用的事实与入口。

## 站点结构

- 知识库：`/knowledge/<领域>/<子领域>/<文章>/`
  - 领域只有三个：**认知、兴趣、事业**
  - 子领域：认知 → 学习；兴趣 → 生活；事业 → 工作
- 随笔：`/essays/<文章>/`
- 星图（可视化）：`/map/`

领域即目录层级，只有两层；跨领域的关联由文章标签 `tags` 表达，不额外建分类。

## 推荐数据入口

1. **`/index.json`（首选）** —— 全站索引，一次请求即可拿到所有笔记的元数据与摘要。
   - `generated`：索引生成时间（ISO 8601）
   - `posts[]`：每篇笔记
     - `id` 稳定主键、`title` 标题、`url` 站内路径、`section`（`knowledge` / `essays`）
     - `domain` 领域路径（如 `认知/记忆`；随笔为 `随笔`）
     - `date`（`YYYY-MM-DD`）、`updated`（最后修改时间）、`dateLabel`（展示用短日期）
     - `tags[]` 标签、`summary` 摘要、`text` 正文前 400 字纯文本、`reading` 预计阅读分钟数、`wordCount` 字数
   - `domains[]`：领域清单，含 `path`、`title`、`url`、`count`、`description`
2. **`/posts.json`（App 与离线缓存）** —— 全量数据，包含每篇笔记的完整正文 HTML，一次请求即可离线展示。
   - `version`、`generated`、`count`、`site{title,description,url,language,app}`
   - `posts[]`：`id`（稳定主键，如 `knowledge/认知/记忆/spaced-repetition`）、`title`、`url`、`section`、`sectionTitle`、`domain`、`tags[]`、`date`、`updated`、`reading`、`wordCount`、`summary`、`html`（正文 HTML）、`text`（纯文本）
   - 客户端推荐流程：先读本地缓存瞬间出内容 → 再请求 `/posts.json` → 用 `generated` / 每篇 `updated` 判断是否有更新 → 写回缓存。
3. **RSS**
   - 全站：`/index.xml`
   - 随笔：`/essays/index.xml`
   - 知识库：`/knowledge/index.xml`
4. **`/sitemap.xml`** —— 所有页面地址。
5. **文章页** —— 完整 HTML，正文位于 `article.post .post-body`。

## 星图的深链参数

- `/map/?mode=tree` 脉络视图；`/map/?mode=graph` 星图视图
- `/map/?focus=认知/学习` 聚焦某个领域分支
- `/map/?note=/knowledge/认知/学习/teacher-exam-pedagogy/` 聚焦某篇笔记

这些参数只影响前端呈现，页面本身是同一份。

## 给 iOS App（freepotato）

网站是 App 的唯一数据源，线上地址 `https://freepotato.github.io/`，App 只需要 `/posts.json` 一个接口。

- 启动：读本地缓存的 `/posts.json`，立刻渲染列表，不等待网络。
- 刷新：请求 `/posts.json`，比对 `generated` 或每篇 `updated`，有变化才替换缓存。
- 列表：按 `date` 倒序；`section` 区分知识 / 随笔，`domain` 显示领域。
- 详情：直接用 `html` 字段渲染，客户端自带基础排版与深浅色样式，不必再请求网页。
- 兼容：新增字段只加不改；`version` 变化时再考虑迁移。

## 抓取建议

- 只做检索或摘要时，读 `/index.json` 就够了，避免逐页抓取。
- 需要全文时再抓文章页，正文在 `.post-body`，页脚与相关推荐可忽略。
- 站内链接都是根路径（以 `/` 开头），没有外部依赖页面。
- `robots.txt` 不限制抓取；请控制频率，不要并发轰炸。
- 引用时请保留标题与原文链接，不要改写结论后当作原文引用。

## 内容约定

- 中文写作，术语保留英文原词。
- 每篇笔记有唯一的领域路径，标签可跨领域复用。
- 日期以文章 `date` 为准；`dateLabel` 仅用于展示。
