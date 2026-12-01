import "server-only";

import { getRealBrands } from "./data";
import { BOARD_BRAND_SLUGS } from "./home-brand-board";
import { HOME_H1, homeSeoText } from "./site";

/**
 * 首页的 Title、Meta Description 与 h1（2026-11-25 站长决定，文案规则见 lib/site.ts 的 homeSeoText）。
 * 两个品牌数都现算，不写死：
 *  - 已发布的真实品牌数（getRealBrands），与首屏「已收录品牌」是同一个数；
 *  - 首页价格对照表（BOARD_BRAND_SLUGS）里已发布的品牌数：对照表只收这几家，下线的品牌不再计入。
 * app/layout.tsx 的默认 Title 与 app/page.tsx 都用它。单独成一个模块，根布局就不必加载首页筛选与比较用的数据整理代码。
 */
export function getHomeSeo(): { title: string; description: string; h1: string } {
  const brands = getRealBrands();
  const published = new Set(brands.map((b) => b.slug));
  const board = BOARD_BRAND_SLUGS.filter((slug) => published.has(slug)).length;
  return { ...homeSeoText(brands.length, board), h1: HOME_H1 };
}
