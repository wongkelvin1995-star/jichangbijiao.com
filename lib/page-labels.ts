import "server-only";

import { articleUrl, getGuides } from "./articles";
import { getVisibleComparisonEntries } from "./comparisons";
import { getBrandById, getBrandBySlug, getFieldTestBySlug, getFieldTestsByBrand, getSpeedTestBySlug } from "./data";
import { fieldTestPageTitle } from "./field-tests";
import { TIME_OF_DAY_LABEL } from "./format";
import { regionLabel } from "./regions";
import { FOOTER_NAV, MAIN_NAV } from "./site";

/**
 * 站内页面的可读名称（审计 KW-09、KW-10）：/updates/ 的「受影响页面」用它代替裸路径作链接文字。
 * 名称都取自页面已有的叫法，不另起名字：
 *  - 品牌页用品牌名；指南与对比文章用文章标题；
 *  - 测速与检测记录用记录页 Title 的写法（不含站名后缀）：检测记录用 lib/field-tests.ts 的 fieldTestPageTitle，
 *    同品牌的记录一起传入，同一天的同名记录会带上时刻；速度测试与记录页 generateMetadata 的拼法相同；
 *  - 栏目页与其他固定页用主导航（MAIN_NAV）里的名称，主导航没有的用页脚导航（FOOTER_NAV）里的名称。
 * 能不能打开，按各页面自己的查找函数判断（lib/static-params.ts 也按同一套规则生成合法地址）：
 * 正式环境只有已发布的；开发或预览环境还包括草稿；下线的品牌、文章与记录一律找不到。
 * 返回 null 表示这个路径现在没有公开页面（已下线的品牌、未发布或已删除的文章与记录）：调用方只显示路径、不做链接，不链到 404。
 * 不属于以上几类的路径原样返回路径本身，仍然做成链接（与改动前一致）。
 */
export type PageLabeler = (path: string) => string | null;

/** 建一个查名称的函数：导航名称、指南与对比文章的标题先各取一次，同一页里查很多条路径时不重复加载 */
export function createPageLabeler(): PageLabeler {
  const nav = new Map<string, string>();
  for (const item of [...MAIN_NAV, ...FOOTER_NAV.flatMap((g) => g.items)]) {
    if (!nav.has(item.href)) nav.set(item.href, item.label);
  }
  // getGuides 与 getVisibleComparisonEntries 和 getGuideBySlug、getComparisonEntryBySlug 是同一套可见性
  const guides = new Map(getGuides().map((a) => [articleUrl(a), a.frontmatter.title] as const));
  const articles = new Map(getVisibleComparisonEntries().map((e) => [e.path, e.title] as const));

  return (path) => {
    const brand = /^\/brands\/([^/]+)\/$/.exec(path);
    if (brand) return getBrandBySlug(brand[1])?.name ?? null;
    if (/^\/guides\/[^/]+\/$/.test(path)) return guides.get(path) ?? null;
    if (/^\/articles\/[^/]+\/$/.test(path)) return articles.get(path) ?? null;
    const record = /^\/speedtests\/([^/]+)\/$/.exec(path);
    if (record) return recordPageTitle(record[1]);
    return nav.get(path) ?? path;
  };
}

/**
 * 记录页的 Title（不含站名后缀）。查找顺序与 app/speedtests/[slug]/page.tsx 相同：先找速度测试，再找其他实测记录；
 * 记录或它的品牌找不到时页面返回 404，这里返回 null。
 */
function recordPageTitle(slug: string): string | null {
  const test = getSpeedTestBySlug(slug);
  const testBrand = test ? getBrandById(test.brandId) : undefined;
  if (test && testBrand) {
    return `${testBrand.name} ${regionLabel(test.region)}节点测速（${test.testedAt.slice(0, 10)}，${TIME_OF_DAY_LABEL[test.timeOfDay]}）`;
  }
  const field = getFieldTestBySlug(slug);
  const fieldBrand = field ? getBrandById(field.brandId) : undefined;
  if (field && fieldBrand) return fieldTestPageTitle(field, fieldBrand.name, getFieldTestsByBrand(fieldBrand.id));
  return null;
}
