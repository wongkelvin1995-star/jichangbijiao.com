/**
 * 相关内容的挑选（lib/related-scoring.ts、lib/related-content.ts；审计 KW-08、CC-04）。
 *  - 对比文章的相关对比：写明的在前；其余按同品牌 +100、同引一篇已发布指南 +2、共有少见标签 +1 排序，
 *    同分按 slug 排序后从这一篇往后数的循环距离；最多 k 篇；
 *  - 指南的相关内容：写明的指南与对比文章不截断；写明的对比文章不到两篇时补上点名了这篇指南的对比文章；
 *    再按共有标签补指南到 limit；
 *  - 真实数据：每篇已发布对比文章至少出现在另外两篇的相关对比里；不出现自己、草稿或未发布的文章。
 * 运行：npx tsx --test tests/related-content.test.ts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

import type * as ArticlesModule from "../lib/articles";
import type * as ComparisonsModule from "../lib/comparisons";
import type * as RelatedContentModule from "../lib/related-content";
import { normTag, pickGuideRelated, pickRelatedComparisons, type RelatedItem } from "../lib/related-scoring";

// lib/related-content.ts、lib/articles.ts 与 lib/comparisons.ts 第一行是 import "server-only"：先换成空模块再加载
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { getRelatedComparisonsFor, getRelatedForGuide, getRelatedGuidesForComparison } = localRequire("../lib/related-content") as typeof RelatedContentModule;
const { getComparisonArticles, getGuides, getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;
const { getAllComparisonEntries, getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;

function item(slug: string, kind: RelatedItem["kind"], over: Partial<RelatedItem> = {}): RelatedItem {
  return { slug, kind, related: [], tags: [], brandIds: [], ...over };
}
const slugs = (list: readonly RelatedItem[]) => list.map((x) => x.slug);

describe("normTag", () => {
  it("去掉空白、转小写：「每 GB 成本」与「每GB成本」是同一个标签", () => {
    assert.equal(normTag("每 GB 成本"), normTag("每GB成本"));
    assert.equal(normTag(" IPLC 线路 "), "iplc线路");
  });
});

describe("pickRelatedComparisons（夹具）", () => {
  const guides = new Set(["g1", "g2", "g3"]);

  it("related 里写明的对比文章排在最前、按书写顺序；不认识的 slug 与自己都跳过；最多 k 篇", () => {
    const self = item("c3", "comparison", { related: ["g1", "c5", "nope", "c3", "c1"] });
    const pool = ["c1", "c2", "c3", "c4", "c5"].map((s) => item(s, "comparison"));
    assert.deepEqual(slugs(pickRelatedComparisons(self, pool, guides, 3)), ["c5", "c1", "c4"]);
    assert.deepEqual(slugs(pickRelatedComparisons(self, pool, guides, 1)), ["c5"]);
  });

  it("相关度：同品牌 +100 > 同引已发布指南每篇 +2 > 共有少见标签每个 +1", () => {
    const self = item("m", "comparison", { brandIds: ["x", "y"], related: ["g1", "g2", "draft-guide"], tags: ["价格", "IPLC 线路"] });
    const pool = [
      item("a", "comparison", { tags: ["价格", "iplc线路"] }), // 2 个少见标签：+2
      item("b", "comparison", { related: ["g1", "g2"] }), // 同引两篇指南：+4
      item("c", "comparison", { brandIds: ["y"] }), // 同品牌：+100
      item("d", "comparison", { related: ["draft-guide"] }), // 不是已发布指南，不加分
      item("m", "comparison", { brandIds: ["x", "y"], related: ["g1", "g2", "draft-guide"], tags: ["价格", "IPLC 线路"] }),
    ];
    assert.deepEqual(slugs(pickRelatedComparisons(self, pool, guides, 4)), ["c", "b", "a", "d"]);
  });

  it("超过一半对比文章都带的标签不加分；同分时按 slug 排序后从这一篇往后数的循环距离", () => {
    const tags = ["机场对比"];
    const self = item("c", "comparison", { tags });
    const pool = ["a", "b", "c", "d", "e"].map((s) => item(s, "comparison", { tags }));
    // 全部同分：c 之后是 d、e，然后回到 a、b
    assert.deepEqual(slugs(pickRelatedComparisons(self, pool, guides, 4)), ["d", "e", "a", "b"]);
    // 只有两篇（不到一半）带的标签才加分
    const rare = ["a", "b", "c", "d", "e"].map((s) => item(s, "comparison", { tags: s === "a" || s === "c" ? ["机场对比", "低预算"] : tags }));
    assert.deepEqual(slugs(pickRelatedComparisons(rare[2], rare, guides, 2)), ["a", "d"]);
  });
});

describe("pickGuideRelated（夹具）", () => {
  const guides = [
    item("g1", "guide", { tags: ["价格"] }),
    item("g2", "guide", { tags: ["测速"] }),
    item("g3", "guide", { tags: ["价格", "流量"] }),
    item("g4", "guide", { tags: ["流量"] }),
    item("g5", "guide", { tags: ["线路"] }),
    item("self", "guide", { tags: ["价格"] }),
  ];

  it("写明的指南与对比文章按书写顺序全部保留，不截断；自己与找不到的跳过", () => {
    const self = item("self", "guide", { related: ["g5", "c1", "missing", "self", "g4", "g2", "c2", "g1"], tags: ["价格"] });
    const comparisons = [item("c1", "comparison"), item("c2", "comparison")];
    assert.deepEqual(slugs(pickGuideRelated(self, guides, comparisons, 4)), ["g5", "c1", "g4", "g2", "c2", "g1"]);
  });

  it("写明的对比文章不到两篇：补上点名了这篇指南的对比文章，共有标签多的在前，再按 slug", () => {
    const self = item("self", "guide", { related: ["g2"], tags: ["价格", "流量"] });
    const comparisons = [
      item("c-z", "comparison", { related: ["self"], tags: ["价格"] }),
      item("c-b", "comparison", { related: ["self"], tags: ["价格", "流量"] }),
      item("c-a", "comparison", { related: ["self"], tags: ["价格"] }),
      item("c-none", "comparison", { related: ["g1"], tags: ["价格", "流量"] }),
    ];
    assert.deepEqual(slugs(pickGuideRelated(self, guides, comparisons, 4)), ["g2", "c-b", "c-a", "g1"]);
  });

  it("已经写明一篇对比文章时只补一篇；写明两篇时不补", () => {
    const comparisons = [item("c1", "comparison"), item("c2", "comparison", { related: ["self"] }), item("c3", "comparison", { related: ["self"] })];
    const one = item("self", "guide", { related: ["c1"], tags: ["线路"] });
    assert.deepEqual(slugs(pickGuideRelated(one, guides, comparisons, 2)), ["c1", "c2"]);
    const two = item("self", "guide", { related: ["c1", "c3"], tags: [] });
    assert.deepEqual(slugs(pickGuideRelated(two, guides, comparisons, 2)), ["c1", "c3"]);
  });

  it("按标签补指南：按 guides 的顺序，只补共有至少一个标签的，补到 limit 为止", () => {
    const self = item("self", "guide", { tags: ["流量 "] });
    assert.deepEqual(slugs(pickGuideRelated(self, guides, [], 4)), ["g3", "g4"]);
    assert.deepEqual(slugs(pickGuideRelated(self, guides, [], 1)), ["g3"]);
  });
});

/* ---------- 真实数据 ---------- */

describe("对比文章的相关对比（真实数据）", () => {
  const published = getPublishedComparisonEntries();
  const publishedSlugs = new Set(published.map((e) => e.slug));

  it("至少有 3 篇已发布的对比文章（否则这组检查没有意义）", () => {
    assert.ok(published.length >= 3);
  });

  it("最多 3 篇，不含自己，只含已发布的", () => {
    for (const e of published) {
      const related = getRelatedComparisonsFor(e);
      assert.ok(related.length <= 3, e.slug);
      assert.equal(related.length, Math.min(3, published.length - 1), e.slug);
      assert.ok(!related.some((r) => r.slug === e.slug), `${e.slug} 出现在自己的相关对比里`);
      for (const r of related) assert.ok(publishedSlugs.has(r.slug), `${e.slug} → ${r.slug} 不是已发布的对比文章`);
      assert.equal(new Set(related.map((r) => r.slug)).size, related.length, `${e.slug} 的相关对比有重复`);
    }
  });

  it("每篇已发布对比文章至少出现在另外两篇的相关对比里", () => {
    const inbound = new Map(published.map((e) => [e.slug, 0]));
    for (const e of published) for (const r of getRelatedComparisonsFor(e)) inbound.set(r.slug, (inbound.get(r.slug) ?? 0) + 1);
    for (const [slug, n] of inbound) assert.ok(n >= 2, `${slug} 只被 ${n} 篇对比文章链接`);
  });

  it("related 里写明的对比文章排在最前，按书写顺序", () => {
    for (const e of published) {
      const explicit = (e.article?.frontmatter.related ?? []).filter((s) => publishedSlugs.has(s) && s !== e.slug);
      const related = getRelatedComparisonsFor(e).map((r) => r.slug);
      assert.deepEqual(related.slice(0, explicit.length), explicit.slice(0, 3), e.slug);
    }
  });

  it("相关指南：按 frontmatter.related 的顺序，只取已发布指南，不截断", () => {
    const guideSlugs = new Set(getPublishedGuides().map((g) => g.frontmatter.slug));
    for (const e of published) {
      const expected = (e.article?.frontmatter.related ?? []).filter((s) => guideSlugs.has(s));
      const got = getRelatedGuidesForComparison(e);
      assert.deepEqual(
        got.map((g) => g.href),
        expected.map((s) => `/guides/${s}/`),
        e.slug,
      );
      for (const g of got) assert.ok(g.title.length > 0, `${e.slug}：${g.href} 没有标题`);
    }
  });
});

describe("指南的相关内容（真实数据）", () => {
  const guides = getPublishedGuides();
  const guideSlugs = new Set(guides.map((g) => g.frontmatter.slug));
  const comparisonSlugs = new Set(getPublishedComparisonEntries().map((e) => e.slug));
  const unpublished = new Set([
    ...getGuides({ includeDrafts: true }).filter((g) => g.frontmatter.status !== "published").map((g) => g.frontmatter.slug),
    ...getComparisonArticles({ includeDrafts: true }).map((a) => a.frontmatter.slug).filter((s) => !comparisonSlugs.has(s)),
    ...getAllComparisonEntries().filter((e) => e.status !== "published").map((e) => e.slug),
  ]);

  it("complete-guide-2026 返回它在 frontmatter 里写明的全部条目，按书写顺序", () => {
    const guide = guides.find((g) => g.frontmatter.slug === "complete-guide-2026");
    assert.ok(guide);
    const expected = guide.frontmatter.related.filter((s) => guideSlugs.has(s) || comparisonSlugs.has(s));
    assert.ok(expected.length >= 5, "complete-guide-2026 写明的相关文章少于 5 篇，这条检查需要更新");
    assert.deepEqual(
      getRelatedForGuide(guide)
        .map((a) => a.frontmatter.slug)
        .slice(0, expected.length),
      expected,
    );
  });

  it("cost-per-gb-analysis 至少带一篇对比文章（反向链接）", () => {
    const guide = guides.find((g) => g.frontmatter.slug === "cost-per-gb-analysis");
    assert.ok(guide);
    const related = getRelatedForGuide(guide);
    assert.ok(
      related.some((a) => a.basePath === "/articles/"),
      related.map((a) => a.frontmatter.slug).join("、"),
    );
  });

  it("每篇指南：不含自己，不含草稿或未发布的文章；对比文章用 /articles/ 路径", () => {
    for (const g of guides) {
      const related = getRelatedForGuide(g);
      for (const a of related) {
        const slug = a.frontmatter.slug;
        assert.notEqual(slug, g.frontmatter.slug, `${g.frontmatter.slug} 出现在自己的相关内容里`);
        assert.ok(!unpublished.has(slug), `${g.frontmatter.slug} → ${slug} 未发布`);
        assert.ok(a.basePath === "/articles/" ? comparisonSlugs.has(slug) : guideSlugs.has(slug), `${g.frontmatter.slug} → ${slug}`);
      }
      assert.equal(new Set(related.map((a) => `${a.basePath}${a.frontmatter.slug}`)).size, related.length, `${g.frontmatter.slug} 的相关内容有重复`);
    }
  });
});
