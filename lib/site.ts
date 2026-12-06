/**
 * 站点级常量。所有公开 URL 以 / 结尾（next.config trailingSlash: true）。
 */

export const SITE_NAME = "机场比较";
export const SITE_NAME_EN = "Airport Compare Lab";
export const SITE_THEME = "Compare Lab｜数据比较实验室 MAX";
export const SITE_TAGLINE = "比价格、比速度、比稳定，一张表看清机场差异。";
export const SITE_LOCALE = "zh-CN";
export const SITE_YEAR = 2026;

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://jichangbijiao.com").replace(/\/+$/, "");
export const SITE_ENV = process.env.NEXT_PUBLIC_SITE_ENV ?? "development";
/** 只有 production 才允许被索引；开发/预览环境全站 noindex */
export const IS_PRODUCTION_SITE = SITE_ENV === "production";
export const INCLUDE_EXAMPLE_DATA = process.env.INCLUDE_EXAMPLE_DATA === "true";

/**
 * 草稿可见性（文章的 draft 草稿、in_review 审核中，以及品牌的 draft 都按未发布处理）：
 *  - 开发环境或 CONTENT_PREVIEW=true：未发布的内容可访问（带 noindex 与状态横幅）
 *  - 生产环境：未发布的内容返回 404，也不进入 sitemap
 */
export function canShowDrafts(): boolean {
  return process.env.NODE_ENV === "development" || process.env.CONTENT_PREVIEW === "true";
}

export const CONTACT_EMAIL = "wongkelvin1995@gmail.com";

/**
 * 关联博客（2026-12-06 站长要求）：同一站长运营的机场实测博客。
 * 只在首页正文结束后放一个链接（components/home/RelatedBlog.tsx），不做全站互链；rel 带 nofollow。
 */
export const RELATED_BLOG = {
  name: "机场实测",
  nameEn: "Airport Benchmark",
  url: "https://jichangshice.com.cn/",
  rel: "nofollow noopener",
} as const;
export const PUBLISHER = {
  name: SITE_NAME,
  alternateName: SITE_NAME_EN,
  url: SITE_URL,
};

/**
 * 首页的 h1：原始建站说明指定的「2026 机场比较与机场推荐指南」（components/home/Hero.tsx 使用）。
 * 首页的 Title 与 Meta Description 不再写在这里，由 lib/home-seo.ts 用现算的品牌数调用 homeSeoText() 生成。
 */
export const HOME_H1 = "2026 机场比较与机场推荐指南";
export const HOME_SEO = { h1: HOME_H1 } as const;

/**
 * 首页的 Title 与 Meta Description（2026-11-25 站长决定）。
 *  - Title 写成「机场比较：{N} 家机场套餐价格、每 GB 成本与线路对比」：以站名开头，所以不再加「｜机场比较」后缀；
 *    「机场怎么选」这个问法交给支柱指南 complete-guide-2026，首页不再争。
 *  - 两个数都由调用方现算后传入，这里不写死：published 是已发布的真实品牌数；
 *    board 是首页价格对照表里已发布的品牌数——描述里「并排列出最低月付、年付实付金额与一次性流量包」只对这几家成立，
 *    所以分开写成「汇总 N 家，其中 B 家并排列出…」，不把 N 家都说成有这张对照表。
 *  - 数不是正整数时把这个数连同「家」字去掉，不写成 0 家；board 为 0 时整句「，其中…一次性流量包」都不写。
 * 本文件也被客户端组件引用，不能导入 lib/data.ts：data.ts 只能在服务端加载，而且它本身就导入了本文件，会形成循环依赖。
 */
export function homeSeoText(published: number, board: number): { title: string; description: string } {
  const count = (n: number) => (Number.isInteger(n) && n > 0 ? n : null);
  const n = count(published);
  const b = count(board);
  const brands = n === null ? "机场" : `${n} 家机场`;
  const boardClause = b === null ? "" : `，其中 ${b} 家并排列出最低月付、年付实付金额与一次性流量包`;
  return {
    title: `机场比较：${brands}套餐价格、每 GB 成本与线路对比`,
    description: `机场套餐怎么挑：先算每 GB 成本，再看节点地区、线路类型与客户端限制。本页汇总${n === null ? "" : " "}${brands}的套餐价格与每 GB 成本${boardClause}，并提供按预算、流量、地区和客户端筛选的工具。所有数据标注来源与核验日期，缺失项明确标示，不提供未经实测的速度结论。`,
  };
}

export interface NavItem {
  label: string;
  href: string;
  description?: string;
}

/**
 * 主导航（页头桌面导航、移动端菜单与右下角快捷导航共用）。
 * 2026-11-26 审计 KW-10（站长决定 5）：加入「对比文章」，放在「品牌百科」之后；「资料统计」保留（2026-11-16 起在主导航），共十项。
 * 十项在 1024–1279px 宽的桌面导航里怎么排开，由 components/layout/Header.tsx 负责。
 * /updates/ 的受影响页面也用这里的名称作栏目页的链接文字（lib/page-labels.ts），改名时那边跟着变。
 */
export const MAIN_NAV: NavItem[] = [
  { label: "首页", href: "/" },
  { label: "机场对比", href: "/compare/", description: "两个品牌并排比较套餐与线路" },
  { label: "价格比较", href: "/pricing/", description: "套餐价格总表与每 GB 成本" },
  { label: "机场排行榜", href: "/ranking/", description: "排名、价格榜与品牌速览" },
  { label: "品牌百科", href: "/brands/", description: "品牌档案、套餐与深度评测" },
  { label: "对比文章", href: "/articles/", description: "编辑撰写的两家品牌逐项对比" },
  { label: "资料统计", href: "/statistics/", description: "资料完整度与运营信息统计" },
  { label: "节点测速", href: "/speedtests/", description: "节点性能指南与测速记录" },
  { label: "选购指南", href: "/guides/", description: "原创分析、教程与知识库" },
  { label: "关于我们", href: "/about/" },
];

/**
 * 站点的外部社群入口。
 * url 为 null 表示还没拿到地址——这一项不会被渲染，避免页面上出现点不开的死链。
 * 以后补上地址只需要把 null 换成字符串，页头与移动端菜单会自动出现对应图标。
 */
export const SOCIAL_LINKS: { id: "telegram" | "github"; label: string; url: string | null }[] = [
  { id: "telegram", label: "Telegram 交流群", url: "https://t.me/+eVuOTHs9CFo1ZWY1" },
  { id: "github", label: "GitHub", url: null },
];

export const FOOTER_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "比较工具",
    items: [
      { label: "机场对比", href: "/compare/" },
      { label: "价格比较", href: "/pricing/" },
      { label: "机场排行榜", href: "/ranking/" },
      { label: "品牌百科", href: "/brands/" },
      { label: "节点测速", href: "/speedtests/" },
    ],
  },
  {
    title: "内容导航",
    items: [
      { label: "选购指南", href: "/guides/" },
      { label: "资料统计中心", href: "/statistics/" },
      { label: "品牌深度对比", href: "/articles/" },
      { label: "机场知识库", href: "/guides/glossary/" },
      { label: "评分方法与数据透明度", href: "/methodology/" },
      { label: "更新记录", href: "/updates/" },
    ],
  },
  {
    title: "关于平台",
    items: [
      { label: "关于我们", href: "/about/" },
      { label: "联系方式", href: "/contact/" },
      { label: "商业推广声明", href: "/disclosure/" },
      { label: "隐私政策", href: "/privacy/" },
    ],
  },
];

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}
