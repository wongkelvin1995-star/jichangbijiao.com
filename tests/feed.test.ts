/**
 * Atom 订阅源（lib/feed.ts 与 app/feed.xml/route.ts，审计 BG-10）。
 *  - escapeXml 转义五个特殊字符并去掉 XML 不允许的控制字符；日期写成北京时间当天 00:00；
 *  - 条目按首发日期从新到旧排列，整份的 updated 是条目里最新的页面更新日期，不写构建时间，同样的输入得到同样的输出；
 *  - /feed.xml 的条目正好是已发布、可索引的指南与对比文章；每条 id 是以 / 结尾的绝对地址；
 *    published 是 frontmatter 的首发日期，updated 是正文 updatedAt 与更新记录点名日期中较晚的那个（与 sitemap lastmod 同一规则）。
 * 期望值按 content/ 与 data/ 的原始文件现算，不调用被测的日期函数。
 * 运行：npx tsx --test tests/feed.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import matter from "gray-matter";

import type * as FeedRouteModule from "../app/feed.xml/route";
import changelogJson from "../data/changelog.json";
import comparisonsJson from "../data/comparisons.json";
import { buildAtomFeed, escapeXml, feedTimestamp, type FeedEntry } from "../lib/feed";
import { normalizeFrontmatterDates } from "../lib/schemas";
import { FEED_TITLE } from "../lib/seo";
import { SITE_URL } from "../lib/site";

// 路由经由 lib/data.ts 等读数据，它们第一行是 import "server-only"：先换成空模块再加载（每个测试文件在单独的进程里运行）
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const route = localRequire("../app/feed.xml/route") as typeof FeedRouteModule;

const entry = (over: Partial<FeedEntry> & Pick<FeedEntry, "path">): FeedEntry => ({
  title: "标题",
  summary: "摘要",
  author: "机场比较编辑部",
  published: "2026-11-12",
  updated: "2026-11-12",
  categories: [],
  ...over,
});
const feedOf = (entries: FeedEntry[]) =>
  buildAtomFeed({ siteUrl: "https://example.com", feedPath: "/feed.xml", title: "t", subtitle: "s", authorName: "a", entries });

describe("escapeXml 与 feedTimestamp", () => {
  it("转义 & < > \" '", () => {
    assert.equal(escapeXml(`a&b<c>d"e'f`), "a&amp;b&lt;c&gt;d&quot;e&apos;f");
    assert.equal(escapeXml("中文与 Clash"), "中文与 Clash");
  });

  it("去掉 XML 不允许的控制字符与孤立的代理项，保留换行、制表符与成对的代理项", () => {
    assert.equal(escapeXml(`a${String.fromCharCode(0)}b${String.fromCharCode(0x1b)}c\td\ne`), "abc\td\ne");
    assert.equal(escapeXml(`x${String.fromCharCode(0xd800)}y`), "xy");
    assert.equal(escapeXml("𠀋"), "𠀋");
  });

  it("日期写成北京时间当天 00:00；格式不对时报错", () => {
    assert.equal(feedTimestamp("2026-11-26"), "2026-11-26T00:00:00+08:00");
    assert.throws(() => feedTimestamp("2026-11-26T10:00:00Z"));
  });
});

describe("buildAtomFeed", () => {
  it("条目按首发日期从新到旧、同一天按路径排序；整份 updated 取条目里最新的页面更新日期", () => {
    const xml = feedOf([
      entry({ path: "/guides/b/", published: "2026-11-12", updated: "2026-11-25" }),
      entry({ path: "/guides/a/", published: "2026-11-12", updated: "2026-11-12" }),
      entry({ path: "/articles/c/", published: "2026-11-17", updated: "2026-11-24" }),
    ]);
    const ids = [...xml.matchAll(/<entry>[\s\S]*?<id>([^<]+)<\/id>/g)].map((m) => m[1]);
    assert.deepEqual(ids, ["https://example.com/articles/c/", "https://example.com/guides/a/", "https://example.com/guides/b/"]);
    const feedHead = xml.slice(0, xml.indexOf("<entry>"));
    assert.match(feedHead, /<updated>2026-11-25T00:00:00\+08:00<\/updated>/);
    assert.match(feedHead, /<id>https:\/\/example\.com\/feed\.xml<\/id>/);
    assert.match(feedHead, /<link rel="self" type="application\/atom\+xml" href="https:\/\/example\.com\/feed\.xml"\/>/);
    assert.match(feedHead, /<icon>https:\/\/example\.com\/favicon\.ico<\/icon>/);
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="zh-CN">'));
  });

  it("文字一律转义，标签逐个写成 category", () => {
    const xml = feedOf([entry({ path: "/guides/x/", title: "A & B <C>", summary: `"引号" 与 'x'`, categories: ["IEPL", "流量&设备"] })]);
    assert.match(xml, /<title>A &amp; B &lt;C&gt;<\/title>/);
    assert.match(xml, /<summary>&quot;引号&quot; 与 &apos;x&apos;<\/summary>/);
    assert.match(xml, /<category term="IEPL"\/>\n {4}<category term="流量&amp;设备"\/>/);
  });

  it("同样的输入得到逐字节相同的输出（不写构建时间）；没有条目也没有 updatedFallback 时报错", () => {
    const list = [entry({ path: "/guides/a/" }), entry({ path: "/guides/b/", published: "2026-11-13" })];
    assert.equal(feedOf(list), feedOf([...list].reverse()));
    assert.throws(() => feedOf([]));
    const empty = buildAtomFeed({ siteUrl: "https://example.com", feedPath: "/feed.xml", title: "t", subtitle: "s", authorName: "a", entries: [], updatedFallback: "2026-11-12" });
    assert.match(empty, /<updated>2026-11-12T00:00:00\+08:00<\/updated>/);
  });
});

/** 按原始文件现算的期望值 */
function readFrontmatter(dir: string, slug: string): Record<string, unknown> | null {
  for (const ext of [".mdx", ".md"]) {
    const file = path.join(process.cwd(), "content", dir, `${slug}${ext}`);
    if (fs.existsSync(file)) return normalizeFrontmatterDates(matter(fs.readFileSync(file, "utf8")).data) as Record<string, unknown>;
  }
  return null;
}
function namedDate(p: string): string | null {
  return (
    (changelogJson as { date: string; affectedPaths: string[] }[])
      .filter((e) => e.affectedPaths.includes(p))
      .map((e) => e.date)
      .sort()
      .at(-1) ?? null
  );
}
const later = (a: string, b: string | null) => (b && b > a ? b : a);

const expected = new Map<string, { published: string; updated: string }>();
for (const f of fs.readdirSync(path.join(process.cwd(), "content", "guides"))) {
  const slug = f.replace(/\.mdx?$/, "");
  const fm = readFrontmatter("guides", slug);
  if (!fm || fm.status !== "published" || fm.noindex) continue;
  const p = `/guides/${slug}/`;
  expected.set(p, { published: fm.publishedAt as string, updated: later(fm.updatedAt as string, namedDate(p)) });
}
for (const c of comparisonsJson as { slug: string; status: string }[]) {
  const fm = readFrontmatter("comparisons", c.slug);
  if (c.status !== "published" || !fm || fm.status !== "published" || fm.noindex) continue;
  const p = `/articles/${c.slug}/`;
  expected.set(p, { published: fm.publishedAt as string, updated: later(fm.updatedAt as string, namedDate(p)) });
}

describe("/feed.xml（app/feed.xml/route.ts）", () => {
  const res = route.GET();

  it("Content-Type 是 Atom，并声明 UTF-8", () => {
    assert.equal(res.headers.get("content-type"), "application/atom+xml; charset=utf-8");
    assert.equal(route.dynamic, "force-static");
  });

  it("条目正好是已发布、可索引的指南与对比文章；id 是以 / 结尾的绝对地址；日期与 frontmatter、更新记录一致", async () => {
    const xml = await res.text();
    assert.match(xml, new RegExp(`<title>${escapeXml(FEED_TITLE)}</title>`));
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
    assert.equal(entries.length, expected.size);
    assert.ok(expected.size > 20, "指南与对比文章应有二十多篇");
    const seen = new Set<string>();
    for (const e of entries) {
      const id = /<id>([^<]+)<\/id>/.exec(e)?.[1] ?? "";
      assert.ok(id.startsWith(`${SITE_URL}/`) && id.endsWith("/"), id);
      const p = id.slice(SITE_URL.length);
      const want = expected.get(p);
      assert.ok(want, `${p} 不应出现在订阅源里`);
      seen.add(p);
      assert.match(e, new RegExp(`<link rel="alternate" type="text/html" href="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"/>`));
      assert.equal(/<published>([^<]+)<\/published>/.exec(e)?.[1], feedTimestamp(want.published), `${p} published`);
      assert.equal(/<updated>([^<]+)<\/updated>/.exec(e)?.[1], feedTimestamp(want.updated), `${p} updated`);
    }
    assert.equal(seen.size, expected.size);
    const newest = [...expected.values()].map((v) => v.updated).sort().at(-1) as string;
    assert.match(xml.slice(0, xml.indexOf("<entry>")), new RegExp(`<updated>${feedTimestamp(newest).replace(/\+/g, "\\+")}</updated>`));
  });
});
