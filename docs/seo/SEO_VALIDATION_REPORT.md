# SEO_VALIDATION_REPORT — 自动验收结果

- 生成：2026-12-11，`node scripts/seo-validate.mjs`（读构建产物 out/，不联网）
- 页面：95 个 HTML，其中可收录 93 个；sitemap 93 个网址
- 结果：21 / 21 项通过

| 分组 | 检查项 | 结果 |
|---|---|---|
| 首页 | Title 以「机场推荐」开头 | ✅ |
| 首页 | 只有一个 H1 | ✅ |
| 首页 | 描述完整（50–200 字） | ✅ |
| 首页 | 包含「按需求选择机场」模块 | ✅ |
| 首页 | 可以收录 | ✅ |
| 页面 | 每个可收录页面都有 Title | ✅ |
| 页面 | 每个可收录页面只有一个 H1 | ✅ |
| 页面 | Title 不重复 | ✅ |
| 页面 | 描述不重复 | ✅ |
| 页面 | 每个可收录页面都有描述 | ✅ |
| 页面 | Canonical 指向自己（https、带斜杠） | ✅ |
| 页面 | 没有孤岛页（每个可收录页面至少有一个站内入链） | ✅ |
| 页面 | 没有站内死链（跳转规则里的旧地址除外） | ✅ |
| Bing 技术 | robots.txt 允许抓取，没有全站 Disallow | ✅ |
| Bing 技术 | robots.txt 写了 Sitemap | ✅ |
| Bing 技术 | sitemap 与可收录页面一致 | ✅ |
| Bing 技术 | sitemap 每个网址都有 lastmod | ✅ |
| Bing 技术 | IndexNow 密钥文件在构建产物里 | ✅ |
| Bing 技术 | 结构化数据能正常解析 | ✅ |
| Bing 技术 | 结构化数据里没有评分、评论或报价类型 | ✅ |
| Bing 技术 | 可收录页面没有 noindex | ✅ |

## 这个脚本不检查的内容

- 线上环境：脚本只读本地构建产物。线上的 robots.txt、响应头与 IndexNow 提交结果要另外检查（见 BING_SEO_GUIDE.md）。
- 数据真实性：品牌与套餐资料是否和品牌官网一致，需要人工核对（见 DATABASE_AUDIT_REPORT.md 第 6 节）。
- 移动端显示、性能（LCP、INP、CLS）与 Bing 的收录和排名。
