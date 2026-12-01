# content-import：编辑对比文章原稿放这里

这个文件夹用来接收**您提供的 Markdown 原稿**。截至 2026-11-15，这里还没有任何原稿文件，所以站内没有据此生成任何文章正文。

## 需要的文件

把原稿按下面的文件名放进这个文件夹（文件名对应 `manifest.json` 里的 `file`）：

| 文件名 | 文章 | 发布后的网址 |
|---|---|---|
| `lingdongyun-vs-muguang.md` | 灵动云与暮光加速的套餐及使用差异 | `/articles/lingdongyun-vs-muguang/` |
| `breezenet-vs-flycat.md` | 微风网络与飞猫云的功能比较 | `/articles/breezenet-vs-flycat/` |
| `lingdongyun-vs-flycat.md` | 2026 灵动云 VS 飞猫云｜套餐价格、流量与客户端使用差异对比 | `/articles/lingdongyun-vs-flycat/` |
| `muguang-vs-breezenet.md` | 2026 暮光加速 VS 微风网络｜机场价格、流量配置与线路对比 | `/articles/muguang-vs-breezenet/` |
| `flyv-vs-invisible.md` | 2026 FLYV 飞V VS 隐形人｜客户端兼容、套餐与设备使用对比 | `/articles/flyv-vs-invisible/` |
| `v2yun-vs-lingmao.md` | 2026 唯兔云 VS 灵猫｜便宜机场、年付套餐与流量成本分析 | `/articles/v2yun-vs-lingmao/` |
| `flashleap-vs-lightspeed.md` | 2026 闪跃 VS 光速云｜机场节点地区、线路与套餐价格对比 | `/articles/flashleap-vs-lightspeed/` |

文件名不同也可以，改 `manifest.json` 里对应条目的 `file` 即可。

2026-11-16：原清单里的《2026 大佬云 VS 浪网》曾被移除，因为大佬云不在站长当时给出的机场清单里、已经下线。

2026-11-17：站长要求把大佬云恢复上线，这条移除作废。《大佬云 VS 浪网：流量成本和长期订阅预算怎么算》已由编辑部直接撰写并发布在 `/articles/dalaoyun-vs-wavenet/`，不再等站长的原稿，所以它虽然留在 `manifest.json` 里，但不需要再导入。

## 导入步骤

```bash
node scripts/imports/comparison-articles-import.mjs
```

默认只是试运行：列出找到了哪些原稿、会生成哪些文件、文中有哪些数字在品牌数据里找不到对应值，不写任何文件。

```bash
node scripts/imports/comparison-articles-import.mjs --write
```

加上 `--write` 才真正导入：

1. 正文原样转成 `content/comparisons/<slug>.mdx`，状态一律是 `draft`（草稿），不会自动发布。
2. 在 `data/comparisons.json` 里登记这篇文章，状态同样是 `draft`。
3. 生成核对记录 `docs/reviews/<slug>.md`：逐条列出文中的金额、流量、成立时间、协议与线路、速度相关的说法，以及它们和品牌数据是否对得上。有出入的地方只记录，不改品牌数据，也不改原文。

已经存在的文章不会被覆盖。确实要用新原稿替换时加 `--force`，旧文件会先备份到 `content-import/_backup/`。

## 发布流程

文章状态有三档：`draft`（草稿）→ `in_review`（审核中）→ `published`（已发布）。

- 核对记录里的每一条都处理完之后，把 `content/comparisons/<slug>.mdx` 的 `status` 和 `data/comparisons.json` 里对应条目的 `status` 一起改成 `published`，并填上 `reviewedAt`。
- 只有两边都是 `published` 的文章才会出现在 `/articles/` 列表、内部链接和 sitemap 里。草稿与审核中的文章在正式环境打不开，只能在开发环境预览。
- 发布后在 `data/changelog.json` 记一条更新，再按 `docs/BING-WEBMASTER.md` 的说明提交 IndexNow。IndexNow 提交成功只代表通知已送达，不代表已被收录。
