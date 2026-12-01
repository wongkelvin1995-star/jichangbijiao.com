/**
 * 推广（联盟）链接的 rel，全站统一写法（站长 2026-11-26 决定）：
 *  - sponsored、nofollow：标明是推广链接，不传递权重；
 *  - noopener：新窗口拿不到本页的 window.opener；
 *  - 不加 noreferrer：保留来源页信息，品牌方才能把订单记到这条推广链接上。
 * 品牌页页头的购买按钮、品牌介绍里的「官网入口（推广链接）」都用它；正文不放推广链接（站点规则，内容校验会拦）。
 */
export const AFFILIATE_REL = "sponsored nofollow noopener";

/** officialUrl 就是推广链接（录资料时官网入口直接用了推广链接）：页面上要按推广链接标注 */
export function officialIsAffiliate(b: { officialUrl?: string | null; purchaseUrl?: string | null; purchaseLinkType?: string | null }): boolean {
  return !!b.officialUrl && b.officialUrl === b.purchaseUrl && b.purchaseLinkType === "affiliate";
}

/** 购买入口与官网是两个不同的地址（例如 FLYV：购买入口是推广域名，官网是 flyv.site）：按钮要写「前往购买页」，不能写「前往官网」（审计 CD-17） */
export function purchaseDiffersFromOfficial(b: { officialUrl?: string | null; purchaseUrl?: string | null }): boolean {
  return !!b.purchaseUrl && !!b.officialUrl && b.officialUrl !== b.purchaseUrl;
}
