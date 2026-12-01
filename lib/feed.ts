/**
 * Atom 1.0 订阅源（/feed.xml，审计 BG-10）：published＝首发日期，updated＝页面更新日期（与 sitemap lastmod、Article dateModified 相同）；
 * 日期写成北京时间当天 00:00，不写构建时间，同样的内容每次构建得到同样的输出。
 * 这里只负责拼 XML，不读数据；条目由 app/feed.xml/route.ts 按已发布、可索引的指南与对比文章给出。
 */

export interface FeedEntry {
  title: string;
  /** 站内路径，以 / 开头、以 / 结尾 */
  path: string;
  summary: string;
  author: string;
  /** 首发日期 YYYY-MM-DD */
  published: string;
  /** 页面更新日期 YYYY-MM-DD */
  updated: string;
  categories: string[];
}

export interface AtomFeedOptions {
  /** 站点根地址，不带结尾斜杠，例如 https://jichangbijiao.com */
  siteUrl: string;
  /** 订阅源自己的路径，例如 /feed.xml */
  feedPath: string;
  title: string;
  subtitle: string;
  authorName: string;
  entries: FeedEntry[];
  /** 没有任何条目时整份订阅源的 updated（Atom 要求必须有）；有条目时不用 */
  updatedFallback?: string | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** XML 1.0 允许出现的字符（其余控制字符与孤立的代理项会让阅读器整份解析失败） */
function isXmlChar(code: number): boolean {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}

/** 去掉 XML 不允许的控制字符，再转义 & < > " '；元素内容与属性值都能直接用 */
export function escapeXml(s: string): string {
  let clean = "";
  // for…of 按码点遍历：成对的代理项是一个字符，孤立的代理项单独出现并被去掉
  for (const ch of s) if (isXmlChar(ch.codePointAt(0) as number)) clean += ch;
  return clean
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** YYYY-MM-DD → 北京时间当天 00:00 的 RFC 3339 时间（Atom 的日期格式） */
export function feedTimestamp(date: string): string {
  if (!ISO_DATE.test(date)) throw new Error(`订阅源的日期必须是 YYYY-MM-DD：${date}`);
  return `${date}T00:00:00+08:00`;
}

/** 按码元比较（与运行环境的语言设置无关，每次构建排序相同） */
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 生成完整的 Atom 文档。条目按首发日期从新到旧、同一天按路径排序 */
export function buildAtomFeed(opts: AtomFeedOptions): string {
  const site = opts.siteUrl.replace(/\/+$/, "");
  const abs = (p: string) => `${site}${p}`;
  const entries = [...opts.entries].sort((a, b) => byCodeUnit(b.published, a.published) || byCodeUnit(a.path, b.path));
  const newest = entries.map((e) => e.updated).sort().at(-1) ?? opts.updatedFallback ?? null;
  if (!newest) throw new Error("订阅源没有条目，也没有给出 updatedFallback");

  const lines: string[] = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="zh-CN">',
    `  <title>${escapeXml(opts.title)}</title>`,
    `  <subtitle>${escapeXml(opts.subtitle)}</subtitle>`,
    `  <id>${escapeXml(abs(opts.feedPath))}</id>`,
    `  <link rel="self" type="application/atom+xml" href="${escapeXml(abs(opts.feedPath))}"/>`,
    `  <link rel="alternate" type="text/html" href="${escapeXml(abs("/"))}"/>`,
    `  <updated>${feedTimestamp(newest)}</updated>`,
    `  <author><name>${escapeXml(opts.authorName)}</name><uri>${escapeXml(abs("/about/"))}</uri></author>`,
    `  <icon>${escapeXml(abs("/favicon.ico"))}</icon>`,
  ];
  for (const e of entries) {
    const url = escapeXml(abs(e.path));
    lines.push(
      "  <entry>",
      `    <title>${escapeXml(e.title)}</title>`,
      `    <id>${url}</id>`,
      `    <link rel="alternate" type="text/html" href="${url}"/>`,
      `    <published>${feedTimestamp(e.published)}</published>`,
      `    <updated>${feedTimestamp(e.updated)}</updated>`,
      `    <author><name>${escapeXml(e.author)}</name></author>`,
      `    <summary>${escapeXml(e.summary)}</summary>`,
      ...e.categories.map((c) => `    <category term="${escapeXml(c)}"/>`),
      "  </entry>",
    );
  }
  lines.push("</feed>");
  return `${lines.join("\n")}\n`;
}
