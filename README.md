<div align="center">

<img src=".github/assets/banner.svg" alt="free potato · 自由土豆" width="100%">

<p>
  <a href="https://freepotato.github.io/"><img src="https://img.shields.io/badge/site-freepotato.github.io-4f7a66?style=flat-square" alt="站点"></a>
  <img src="https://img.shields.io/badge/hugo-0.172.4%20extended-a8792f?style=flat-square" alt="Hugo">
  <img src="https://img.shields.io/badge/deploy-github%20pages-4f7a66?style=flat-square" alt="部署">
  <img src="https://img.shields.io/badge/client-ios%2017%2B-23221f?style=flat-square" alt="iOS">
  <img src="https://img.shields.io/badge/feed-rss%20%2F%20json-a8792f?style=flat-square" alt="订阅">
</p>

<p><strong>把零散的知识，连成一片。</strong></p>

</div>

## 这是什么

**自由土豆（free potato）** 是一个中文的个人知识库。知识按 **认知、兴趣、事业** 三个领域生长，随笔收留那些还没有长成体系的想法。

一条笔记只讲一件事 —— 原子化写作，再靠领域与标签连成网络。

- 站点：<https://freepotato.github.io/>
- 星图：<https://freepotato.github.io/map/>
- 给 AI 的说明：<https://freepotato.github.io/ai/>

## 站点内容

| 板块 | 路径 | 说明 |
| --- | --- | --- |
| 知识库 | `/knowledge/<领域>/<子领域>/` | 领域只有三个：认知 → 学习、兴趣 → 生活、事业 → 工作 |
| 随笔 | `/essays/` | 短篇，还没长成体系的想法 |
| 星图 | `/map/` | 脉络与星图两种视图，可深链到某个领域或某篇笔记 |
| 给 AI 的说明 | `/ai/` | 内容结构、数据入口与抓取建议 |

领域即目录，只有两层；跨领域的关联由文章的 `tags` 表达，不额外建分类。

## 特性

- 纯静态，零第三方请求：没有统计脚本、没有外部字体、没有追踪。
- 亮 / 暗双主题，主题与「冬季特效」偏好保存在本地。
- 站内即时搜索：`/` 聚焦输入框，本地索引、命中高亮、保留搜索历史。
- 发布密度：近 12 个月柱状图与每日热力图。
- 星图：用同一份索引画出的领域脉络与知识关系图。
- 一份数据多个出口：网页、RSS、JSON、iOS App 共用 `/posts.json`。
- 移动端适配：安全区、PWA manifest、可直接添加到主屏幕。

## 目录结构

```
content/        文章与页面（knowledge、essays、map、ai）
layouts/        Hugo 模板：home、list、single、map、index.json、posts.json
assets/         样式与脚本：main.css、site.js、map.js、app.js
static/         图标、manifest、文章配图
archetypes/     新建文章的模板
ios/            SwiftUI 客户端（XcodeGen 描述工程）
.github/        Pages 部署工作流、README 横幅
hugo.toml       站点配置
```

## 本地预览

需要 Hugo extended，与线上保持一致：`0.172.4`。

```bash
hugo server -D            # http://localhost:1313
hugo --minify             # 生成 public/
```

## 写一篇新笔记

```bash
hugo new content knowledge/认知/学习/记忆方法.md
hugo new content essays/某个想法.md
```

Front matter 只有几项：

```yaml
---
title: "标题"
date: 2026-12-21T10:00:00+08:00
tags: ["标签"]
summary: ""      # 随笔可选，用于列表摘要
---
```

## 数据接口

| 入口 | 内容 |
| --- | --- |
| `/index.json` | 全站索引：每篇的元数据与摘要，一次请求拿到全部，适合检索与摘要 |
| `/posts.json` | 全量数据：含每篇正文 HTML，供 iOS App 离线缓存 |
| `/index.xml` | RSS；`/essays/index.xml`、`/knowledge/index.xml` 为分栏订阅 |
| `/sitemap.xml` | 所有页面地址 |

两个 JSON 都带全站的 `generated` 与每篇的 `updated`，增量刷新时比对这两项即可。

## iOS 客户端

`ios/` 是一个 SwiftUI 客户端（iOS 17+），只用 `/posts.json` 一个接口：启动读缓存立刻出内容，再比对 `generated` 拉增量。

```bash
cd ios
xcodegen generate          # 改过 project.yml 后重新生成工程
open FreePotato.xcodeproj  # Xcode 15+
```

## 部署

推送 `main` 即由 GitHub Actions 构建并发布到 GitHub Pages（Hugo `0.172.4` extended，`--minify`），也可在 Actions 页面手动触发。

## 约定

- 中文写作，术语保留英文原词。
- 每篇笔记有唯一的领域路径，标签可跨领域复用。
- 日期以 front matter 的 `date` 为准。
