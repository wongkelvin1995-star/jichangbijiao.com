/**
 * 四个动态路由的合法 slug（lib/static-params.ts，审计 TS-04、BG-13）。
 *  - 正式环境：品牌、指南、对比文章、记录页的 slug 正好是已发布的那些（与 sitemap 用的同一批数据入口）；
 *  - 预览环境（CONTENT_PREVIEW=true）：与页面的查找函数同一套可见性，草稿也在，下线的不在；
 *  - 每个 slug 页面都找得到，大小写不同、下线或不存在的 slug 找不到；
 *  - 四个 [slug] 页面都设了 dynamicParams = false（不在列表里的地址直接走 404 页面；各页面负责人改完之后才会通过）；
 *  - 404 页面在服务端输出里有 <h1>。
 * 运行：npx tsx --test tests/static-params.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import type * as NotFoundModule from "../app/not-found";
import type * as ArticlesModule from "../lib/articles";
import type * as ComparisonsModule from "../lib/comparisons";
import type * as DataModule from "../lib/data";
import type * as FieldTestsModule from "../lib/field-tests";
import type * as StaticParamsModule from "../lib/static-params";

// 按正式环境加载：不带草稿、不带演示数据（INCLUDE_EXAMPLE_DATA 在 lib/site.ts 加载时读取，必须在加载前设好）
const savedPreview = process.env.CONTENT_PREVIEW;
delete process.env.CONTENT_PREVIEW;
process.env.INCLUDE_EXAMPLE_DATA = "false";
if (process.env.NODE_ENV === "development") (process.env as Record<string, string>).NODE_ENV = "test";

// lib/data.ts 等第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，在 Node 里直接加载会抛错。
// 先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { brandStaticParams, comparisonStaticParams, guideStaticParams, recordStaticParams } = localRequire("../lib/static-params") as typeof StaticParamsModule;
const { getBrandBySlug, getFieldTestBySlug, getRealBrands, getRealFieldTests, getRealSpeedTests, getSpeedTestBySlug } = localRequire("../lib/data") as typeof DataModule;
const { getGuideBySlug, getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;
const { getComparisonEntryBySlug, getPublishedComparisonEntries } = localRequire("../lib/comparisons") as typeof ComparisonsModule;
const { fieldTestSlug } = localRequire("../lib/field-tests") as typeof FieldTestsModule;
const NotFound = (localRequire("../app/not-found") as typeof NotFoundModule).default;

after(() => {
  if (savedPreview === undefined) delete process.env.CONTENT_PREVIEW;
  else process.env.CONTENT_PREVIEW = savedPreview;
});

/** 数据里还是草稿的真实品牌（按 data/brands.json 现算，不写死品牌名） */
const DRAFT_BRAND_SLUGS = (localRequire("../data/brands.json") as { slug: string; status: string }[]).filter((b) => b.status === "draft").map((b) => b.slug);
/** 下线（archived）的品牌：按数据现算；星岛梦 2026-12-11 恢复上线后暂时没有 */
const OFFLINE_BRAND_SLUGS = (localRequire("../data/brands.json") as { slug: string; status: string }[]).filter((b) => b.status === "archived").map((b) => b.slug);

const slugs = (params: { slug: string }[]) => params.map((p) => p.slug).sort();
const sorted = (list: string[]) => [...list].sort();

/** 在预览环境下执行（canShowDrafts 每次调用时读环境变量），执行完恢复 */
function inPreview<T>(fn: () => T): T {
  process.env.CONTENT_PREVIEW = "true";
  try {
    return fn();
  } finally {
    delete process.env.CONTENT_PREVIEW;
  }
}

describe("正式环境：slug 正好是已发布的那些", () => {
  it("品牌页＝已发布的真实品牌", () => {
    assert.deepEqual(slugs(brandStaticParams()), sorted(getRealBrands().map((b) => b.slug)));
  });

  it("指南页＝已发布的指南", () => {
    assert.deepEqual(slugs(guideStaticParams()), sorted(getPublishedGuides().map((a) => a.frontmatter.slug)));
  });

  it("对比文章页＝已发布且有正文的对比文章", () => {
    assert.deepEqual(slugs(comparisonStaticParams()), sorted(getPublishedComparisonEntries().map((e) => e.slug)));
  });

  it("记录页＝已公开的真实速度测试与其他实测记录", () => {
    const expected = [...getRealSpeedTests().map((t) => t.slug), ...getRealFieldTests().map((t) => fieldTestSlug(t.id))];
    assert.deepEqual(slugs(recordStaticParams()), sorted(expected));
    assert.equal(new Set(expected).size, expected.length, "记录页的 slug 有重复");
  });

  it("每个 slug 页面都找得到；大小写不同、下线或不存在的找不到", () => {
    for (const { slug } of brandStaticParams()) assert.ok(getBrandBySlug(slug), slug);
    for (const { slug } of guideStaticParams()) assert.ok(getGuideBySlug(slug), slug);
    for (const { slug } of comparisonStaticParams()) assert.ok(getComparisonEntryBySlug(slug), slug);
    for (const { slug } of recordStaticParams()) assert.ok(getSpeedTestBySlug(slug) || getFieldTestBySlug(slug), slug);
    const brands = slugs(brandStaticParams());
    for (const missing of ["LingDongYun", "not-a-brand", ...OFFLINE_BRAND_SLUGS, ...DRAFT_BRAND_SLUGS]) assert.equal(brands.includes(missing), false, missing);
    // 梯子云 2026-12-01 上线（scripts/imports/2026-12-01-tiziyun.mjs），此前是草稿
    assert.ok(brands.includes("tiziyun"), "tiziyun");
    assert.equal(getBrandBySlug("LingDongYun"), undefined);
    const comparisons = slugs(comparisonStaticParams());
    for (const draft of ["lingdongyun-vs-muguang", "breezenet-vs-flycat"]) assert.equal(comparisons.includes(draft), false, draft);
  });
});

describe("预览环境：与页面查找函数同一套可见性", () => {
  it("草稿品牌与草稿对比文章可见，下线品牌仍然不可见；每个 slug 页面都找得到", () => {
    const { brands, comparisons, guides } = inPreview(() => ({
      brands: slugs(brandStaticParams()),
      comparisons: slugs(comparisonStaticParams()),
      guides: slugs(guideStaticParams()),
    }));
    // 草稿品牌按数据现算：目前没有草稿品牌时这一行没有对象，以后再有草稿品牌会自动核对
    for (const draft of DRAFT_BRAND_SLUGS) assert.ok(brands.includes(draft), `预览环境应能打开草稿品牌 ${draft}`);
    for (const slug of OFFLINE_BRAND_SLUGS) assert.equal(brands.includes(slug), false, `下线品牌 ${slug} 在预览环境也是 404`);
    for (const draft of ["lingdongyun-vs-muguang", "breezenet-vs-flycat"]) assert.ok(comparisons.includes(draft), draft);
    inPreview(() => {
      for (const slug of brands) assert.ok(getBrandBySlug(slug), slug);
      for (const slug of guides) assert.ok(getGuideBySlug(slug), slug);
      for (const slug of comparisons) assert.ok(getComparisonEntryBySlug(slug), slug);
    });
  });
});

describe("页面设置", () => {
  const PAGES = ["app/brands/[slug]/page.tsx", "app/guides/[slug]/page.tsx", "app/articles/[slug]/page.tsx", "app/speedtests/[slug]/page.tsx"];

  for (const page of PAGES) {
    it(`${page} 设了 dynamicParams = false`, () => {
      const src = fs.readFileSync(path.join(process.cwd(), page), "utf8");
      assert.match(src, /export const dynamicParams = false;/);
    });
  }

  it("404 页面的服务端输出有 <h1>，并给出首页、品牌百科、机场对比、对比文章与选购指南的入口", () => {
    const html = renderToStaticMarkup(NotFound());
    assert.match(html, /<h1[\s>]/);
    // 测试里直接加载的 next/link 不知道构建时的 trailingSlash 配置，会去掉结尾斜杠，所以只比较路径
    for (const [href, label] of [
      ["/", "返回首页"],
      ["/brands", "品牌百科"],
      ["/compare", "机场对比"],
      ["/articles", "对比文章"],
      ["/guides", "选购指南"],
    ]) {
      assert.match(html, new RegExp(`<a [^>]*href="${href}/?"[^>]*>${label}</a>`), label);
    }
  });
});
