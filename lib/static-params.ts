import "server-only";

import brandsJson from "@/data/brands.json";
import exampleBrandsJson from "@/data/examples/brands.json";

import { getGuides } from "./articles";
import { getVisibleComparisonEntries } from "./comparisons";
import { getBrandBySlug, getFieldTests, getSpeedTests } from "./data";
import { fieldTestSlug } from "./field-tests";

/**
 * 四个动态路由（/brands/、/guides/、/articles/、/speedtests/ 下的 [slug]）的合法 slug（审计 TS-04、BG-13）。
 * 这几页都设了 dynamicParams = false：不在这里的地址直接走 app/not-found.tsx，返回带页头、H1 与页脚的完整 404 页面，
 * 响应头不是一年的 s-maxage；大小写不同的地址（/brands/LingDongYun/）也一律 404。
 * 与各页面的查找函数用同一套可见性规则：正式环境只有已发布的；开发或预览环境还包括草稿；INCLUDE_EXAMPLE_DATA=true 时包括演示数据。
 * 改了页面的查找规则要同步改这里，tests/static-params.test.ts 会核对。
 */

/** 品牌页：所有登记过的 slug 里，getBrandBySlug 找得到的（下线品牌找不到；草稿只在开发或预览环境找得到） */
export function brandStaticParams(): { slug: string }[] {
  const slugs = [...(brandsJson as { slug: string }[]), ...(exampleBrandsJson as { slug: string }[])].map((b) => b.slug);
  return [...new Set(slugs)].filter((slug) => !!getBrandBySlug(slug)).map((slug) => ({ slug }));
}

/** 指南页：与 getGuideBySlug 同一套可见性（getGuides 不含草稿时就是 visible 的结果） */
export function guideStaticParams(): { slug: string }[] {
  return getGuides().map((a) => ({ slug: a.frontmatter.slug }));
}

/** 对比文章页：与 getComparisonEntryBySlug 同一个列表 */
export function comparisonStaticParams(): { slug: string }[] {
  return getVisibleComparisonEntries().map((e) => ({ slug: e.slug }));
}

/** 测速与检测记录页：与 getSpeedTestBySlug、getFieldTestBySlug 同一套记录（已公开；演示数据随 INCLUDE_EXAMPLE_DATA） */
export function recordStaticParams(): { slug: string }[] {
  return [...getSpeedTests().map((t) => ({ slug: t.slug })), ...getFieldTests().map((t) => ({ slug: fieldTestSlug(t.id) }))];
}
