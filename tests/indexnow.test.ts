import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  collectChangelogSince,
  filterSitemapSince,
  INDEXNOW_MAX_RETRIES,
  isIsoDate,
  isValidIndexNowKey,
  parseSitemapXml,
  retryDelayMs,
  sitePathsFromUrls,
  submitIndexNow,
  verifyKeyFile,
} from "../lib/indexnow";

describe("isValidIndexNowKey", () => {
  it("接受 8–128 位字母数字连字符", () => {
    assert.ok(isValidIndexNowKey("abcdefgh"));
    assert.ok(isValidIndexNowKey("a1b2-c3d4-e5f6"));
  });
  it("拒绝过短、含非法字符或为空", () => {
    assert.ok(!isValidIndexNowKey("short"));
    assert.ok(!isValidIndexNowKey("has space key"));
    assert.ok(!isValidIndexNowKey(""));
    assert.ok(!isValidIndexNowKey(undefined));
  });
});

describe("submitIndexNow", () => {
  it("按官方协议组装请求：host、key、keyLocation、urlList", async () => {
    let captured: { url: string; init: RequestInit } | null = null;
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      captured = { url: String(url), init: init ?? {} };
      return new Response("", { status: 200 });
    }) as typeof fetch;
    const r = await submitIndexNow({
      siteUrl: "https://jichangbijiao.com",
      key: "abcdefgh12345678",
      paths: ["/", "/guides/foo/", "https://jichangbijiao.com/pricing/", "/"],
      fetchImpl,
    });
    assert.ok(captured);
    const c = captured as unknown as { url: string; init: RequestInit };
    assert.equal(c.url, "https://api.indexnow.org/indexnow");
    assert.equal(c.init.method, "POST");
    const body = JSON.parse(String(c.init.body));
    assert.equal(body.host, "jichangbijiao.com");
    assert.equal(body.key, "abcdefgh12345678");
    assert.equal(body.keyLocation, "https://jichangbijiao.com/abcdefgh12345678.txt");
    assert.deepEqual(body.urlList, ["https://jichangbijiao.com/", "https://jichangbijiao.com/guides/foo/", "https://jichangbijiao.com/pricing/"]);
    assert.equal(r.ok, true);
    assert.equal(r.status, 200);
    assert.match(r.meaning, /不代表已收录/);
  });

  it("拒绝不属于站点的 URL", async () => {
    await assert.rejects(
      submitIndexNow({
        siteUrl: "https://jichangbijiao.com",
        key: "abcdefgh12345678",
        paths: ["https://other.example/"],
        fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      }),
      /不属于站点/,
    );
  });

  it("拒绝非法密钥", async () => {
    await assert.rejects(submitIndexNow({ siteUrl: "https://jichangbijiao.com", key: "bad", paths: ["/"] }), /INDEXNOW_KEY 不合法/);
  });

  it("403 视为失败并给出解释", async () => {
    const r = await submitIndexNow({
      siteUrl: "https://jichangbijiao.com",
      key: "abcdefgh12345678",
      paths: ["/"],
      fetchImpl: (async () => new Response("", { status: 403 })) as typeof fetch,
    });
    assert.equal(r.ok, false);
    assert.match(r.meaning, /密钥无效/);
  });
});

describe("submitIndexNow：429 重试（审计 BG-11）", () => {
  /** 依次返回给定状态码的假 fetch；headers 按次序给，没有就不带 */
  function sequence(statuses: number[], headers: (Record<string, string> | undefined)[] = []) {
    let i = 0;
    const calls: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      calls.push(String(url));
      const status = statuses[Math.min(i, statuses.length - 1)];
      const init = { status, headers: headers[i] ?? {} };
      i += 1;
      return new Response(null, init);
    }) as typeof fetch;
    return { fetchImpl, calls };
  }

  it("第一次 429 带 Retry-After: 5，第二次 429 不带，第三次 200：按 5 秒、4 秒等待后成功，一共 3 次请求", async () => {
    const waits: number[] = [];
    const { fetchImpl, calls } = sequence([429, 429, 200], [{ "Retry-After": "5" }]);
    const r = await submitIndexNow({
      siteUrl: "https://jichangbijiao.com",
      key: "abcdefgh12345678",
      paths: ["/"],
      fetchImpl,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    assert.equal(r.ok, true);
    assert.equal(r.status, 200);
    assert.equal(r.attempts, 3);
    assert.deepEqual(waits, [5000, 4000]);
    assert.equal(calls.length, 3);
  });

  it("一直 429：重试 INDEXNOW_MAX_RETRIES 次后放弃，结果是失败的 429", async () => {
    const waits: number[] = [];
    const { fetchImpl, calls } = sequence([429]);
    const r = await submitIndexNow({
      siteUrl: "https://jichangbijiao.com",
      key: "abcdefgh12345678",
      paths: ["/"],
      fetchImpl,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    assert.equal(INDEXNOW_MAX_RETRIES, 2);
    assert.equal(r.ok, false);
    assert.equal(r.status, 429);
    assert.equal(r.attempts, 3);
    assert.equal(calls.length, 3);
    assert.deepEqual(waits, [2000, 4000]);
  });

  it("不是 429 的失败不重试", async () => {
    const { fetchImpl, calls } = sequence([403, 200]);
    const r = await submitIndexNow({ siteUrl: "https://jichangbijiao.com", key: "abcdefgh12345678", paths: ["/"], fetchImpl, sleep: async () => {} });
    assert.equal(r.status, 403);
    assert.equal(r.attempts, 1);
    assert.equal(calls.length, 1);
  });
});

describe("retryDelayMs", () => {
  it("Retry-After 是秒数时照它等，最多 60 秒", () => {
    assert.equal(retryDelayMs("5", 0), 5000);
    assert.equal(retryDelayMs("120", 0), 60000);
    assert.equal(retryDelayMs("0", 1), 0);
  });

  it("Retry-After 是 HTTP 日期时等到那个时间（已过去按 0 算）", () => {
    const now = Date.parse("2026-11-26T08:00:00Z");
    assert.equal(retryDelayMs(new Date(now + 10_000).toUTCString(), 0, now), 10000);
    assert.equal(retryDelayMs(new Date(now - 10_000).toUTCString(), 0, now), 0);
  });

  it("没有或看不懂 Retry-After 时按 2 秒、4 秒翻倍退避", () => {
    assert.equal(retryDelayMs(null, 0), 2000);
    assert.equal(retryDelayMs(null, 1), 4000);
    assert.equal(retryDelayMs("不是日期", 0), 2000);
  });
});

describe("verifyKeyFile", () => {
  it("内容一致时通过", async () => {
    const r = await verifyKeyFile("https://jichangbijiao.com", "abcdefgh12345678", (async () => new Response("abcdefgh12345678\n", { status: 200 })) as typeof fetch);
    assert.equal(r.ok, true);
  });
  it("内容不一致或 404 时失败", async () => {
    const bad = await verifyKeyFile("https://jichangbijiao.com", "abcdefgh12345678", (async () => new Response("other", { status: 200 })) as typeof fetch);
    assert.equal(bad.ok, false);
    const missing = await verifyKeyFile("https://jichangbijiao.com", "abcdefgh12345678", (async () => new Response("", { status: 404 })) as typeof fetch);
    assert.equal(missing.ok, false);
  });
});

// 以下是 scripts/indexnow.ts 的 --sitemap、--since 用到的纯函数（审计 BG-04：只按单条更新记录提交会漏掉 31/76 个 URL）
describe("isIsoDate", () => {
  it("只接受 YYYY-MM-DD 且日历上存在的日期", () => {
    assert.ok(isIsoDate("2026-11-18"));
    assert.ok(isIsoDate("2028-02-29"));
    assert.ok(!isIsoDate("2026-02-30"));
    assert.ok(!isIsoDate("2026-11-18T00:00:00Z"));
    assert.ok(!isIsoDate("2026/11/18"));
    assert.ok(!isIsoDate(""));
    assert.ok(!isIsoDate(null));
  });
});

describe("parseSitemapXml", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url>
<loc>https://jichangbijiao.com/</loc>
<lastmod>2026-11-18</lastmod>
<changefreq>weekly</changefreq>
</url>
<url><loc> https://jichangbijiao.com/search/?a=1&amp;b=2 </loc></url>
<url><loc><![CDATA[https://jichangbijiao.com/guides/glossary/]]></loc><lastmod>2026-11-12T08:00:00+08:00</lastmod></url>
</urlset>`;

  it("逐条取出 loc 与 lastmod：还原实体、去掉 CDATA，<urlset> 不会被当成 <url>", () => {
    assert.deepEqual(parseSitemapXml(xml), [
      { loc: "https://jichangbijiao.com/", lastmod: "2026-11-18" },
      { loc: "https://jichangbijiao.com/search/?a=1&b=2", lastmod: null },
      { loc: "https://jichangbijiao.com/guides/glossary/", lastmod: "2026-11-12T08:00:00+08:00" },
    ]);
  });

  it("sitemap 索引文件直接报错，提示换成具体的 sitemap", () => {
    const index = `<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://jichangbijiao.com/a.xml</loc></sitemap></sitemapindex>`;
    assert.throws(() => parseSitemapXml(index), /sitemap 索引/);
  });

  it("没有 <url> 时返回空数组", () => {
    assert.deepEqual(parseSitemapXml("<urlset></urlset>"), []);
  });
});

describe("filterSitemapSince", () => {
  it("保留 lastmod 不早于该日期的 URL（含当天，带时间的按日期部分），没有可用 lastmod 的只计数", () => {
    const entries = [
      { loc: "https://jichangbijiao.com/a/", lastmod: "2026-11-19" },
      { loc: "https://jichangbijiao.com/b/", lastmod: "2026-11-18T23:59:00+08:00" },
      { loc: "https://jichangbijiao.com/c/", lastmod: "2026-11-17" },
      { loc: "https://jichangbijiao.com/d/", lastmod: null },
      { loc: "https://jichangbijiao.com/e/", lastmod: "昨天" },
    ];
    const { kept, undated } = filterSitemapSince(entries, "2026-11-18");
    assert.deepEqual(kept.map((e) => e.loc), ["https://jichangbijiao.com/a/", "https://jichangbijiao.com/b/"]);
    assert.equal(undated, 2);
  });
});

describe("sitePathsFromUrls", () => {
  it("同源 URL 换成站内路径（保留查询串），协议或主机不同的列入 foreign", () => {
    const r = sitePathsFromUrls(
      [
        "https://jichangbijiao.com/",
        "https://jichangbijiao.com/search/?a=1&b=2",
        "http://jichangbijiao.com/pricing/",
        "http://localhost:3000/guides/",
        "https://www.jichangbijiao.com/",
        "不是网址",
      ],
      "https://jichangbijiao.com",
    );
    assert.deepEqual(r.paths, ["/", "/search/?a=1&b=2"]);
    assert.deepEqual(r.foreign, ["http://jichangbijiao.com/pricing/", "http://localhost:3000/guides/", "https://www.jichangbijiao.com/", "不是网址"]);
  });
});

describe("collectChangelogSince", () => {
  const log = [
    { id: "2026-11-19-b", date: "2026-11-19", affectedPaths: ["/", "/guides/new/"] },
    { id: "2026-11-18-a", date: "2026-11-18", affectedPaths: ["/", "/brands/x/"] },
    { id: "2026-11-18-empty", date: "2026-11-18", affectedPaths: [] },
    { id: "2026-11-12-old", date: "2026-11-12", affectedPaths: ["/guides/old/"] },
  ];

  it("收集该日期及之后全部记录的路径：含当天、去重、按出现顺序", () => {
    const r = collectChangelogSince(log, "2026-11-18");
    assert.deepEqual(r.paths, ["/", "/guides/new/", "/brands/x/"]);
    assert.deepEqual(r.ids, ["2026-11-19-b", "2026-11-18-a"]);
  });

  it("日期之后没有记录时为空", () => {
    assert.deepEqual(collectChangelogSince(log, "2026-11-20"), { ids: [], paths: [] });
  });
});
