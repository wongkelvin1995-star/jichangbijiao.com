/**
 * 地址命名规则（审计 TS-14）：
 *  - 对比文章的 slug 写成「品牌A 的 slug-vs-品牌B 的 slug」（先后不限），不用别名；
 *    已经公开或换过 slug 的 5 篇保持原地址（白名单），改地址的代价比别名大；
 *  - 指南与对比文章的 slug 不放年份（年份只写在标题里、按年更新），已有的 complete-guide-2026、node-speedtest-guide-2026 保持不变。
 * 新文章不符合规则时这里会报错；要破例就把 slug 加进对应的白名单并写明原因。
 * 运行：npx tsx --test tests/url-naming.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import brandsJson from "../data/brands.json";
import comparisonsJson from "../data/comparisons.json";

/** 用别名或旧写法的对比文章 slug：已发布的 3 篇不改地址，2 篇草稿保持站长定下的 slug */
const GRANDFATHERED_COMPARISON_SLUGS = ["v2yun-vs-lingmao", "flashleap-vs-guangsu", "muguang-vs-breezenet", "lingdongyun-vs-muguang", "breezenet-vs-flycat"];
/** 地址里带年份、但已经公开的指南 */
const GRANDFATHERED_YEAR_SLUGS = ["complete-guide-2026", "node-speedtest-guide-2026"];
const YEAR_IN_SLUG = /(^|-)20\d{2}(-|$)/;

const brandSlug = new Map((brandsJson as { id: string; slug: string }[]).map((b) => [b.id, b.slug]));
const comparisons = comparisonsJson as { slug: string; brandIds: string[] }[];

function contentSlugs(dir: string): string[] {
  return fs
    .readdirSync(path.join(process.cwd(), "content", dir))
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => f.replace(/\.mdx?$/, ""));
}

describe("对比文章的 slug", () => {
  it("白名单以外的都由两个品牌的 slug 组成（先后不限）", () => {
    for (const c of comparisons) {
      if (GRANDFATHERED_COMPARISON_SLUGS.includes(c.slug)) continue;
      const [a, b] = c.brandIds.map((id) => brandSlug.get(id));
      assert.ok(a && b, `${c.slug} 的品牌没有登记：${c.brandIds.join("、")}`);
      assert.ok([`${a}-vs-${b}`, `${b}-vs-${a}`].includes(c.slug), `${c.slug} 应写成 ${a}-vs-${b}（或 ${b}-vs-${a}）`);
    }
  });

  it("白名单里的 slug 都还在（下线或改名后要同步删掉白名单）", () => {
    const slugs = new Set([...comparisons.map((c) => c.slug), ...contentSlugs("comparisons")]);
    for (const s of GRANDFATHERED_COMPARISON_SLUGS) assert.ok(slugs.has(s), `白名单里的 ${s} 已经不存在`);
  });
});

describe("指南与对比文章的 slug 不放年份", () => {
  it("除了已公开的两篇，slug 里没有 20xx 这样的年份", () => {
    const all = [...contentSlugs("guides"), ...contentSlugs("comparisons"), ...comparisons.map((c) => c.slug)];
    const offenders = [...new Set(all)].filter((s) => YEAR_IN_SLUG.test(s) && !GRANDFATHERED_YEAR_SLUGS.includes(s));
    assert.deepEqual(offenders, []);
  });

  it("带年份的白名单 slug 都还在", () => {
    const guides = new Set(contentSlugs("guides"));
    for (const s of GRANDFATHERED_YEAR_SLUGS) assert.ok(guides.has(s), `白名单里的 ${s} 已经不存在`);
  });
});
