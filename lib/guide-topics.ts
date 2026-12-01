/**
 * 选购指南的主题分组（审计 KW-10，站长 2026-11-26 决定 5）。
 * /guides/ 按这里的顺序分组展示；页脚「精选指南」取每组的代表文章（pillar），不随更新日期轮换。
 *
 * 归组只看文章自己的 frontmatter，不逐篇登记：
 *  1. category 为 scenario 的归「使用场景」，为 knowledge 的归「入门与知识库」；
 *  2. 其余（category: guide）按标签归组，按本数组的顺序取第一个命中的分组；
 *  3. 都不命中的归入 fallback 组「入门与知识库」（例如支柱指南 complete-guide-2026，它的标签是「机场怎么选」「选购指南」）。
 * 每组多少篇由归组结果现算，页面上不写篇数。tests/site-structure.test.ts 检查：每篇已发布的指南恰好落在一组、
 * 标签不会同时命中两组、各组的代表文章属于本组。新写的指南只要标签写对，就会自动出现在对应分组里。
 * 本文件不加载 server-only 模块：页面、页脚与测试都可以直接引用。
 */
import { FOOTER_NAV } from "./site";
import type { Article, ArticleFrontmatter } from "./types";

export type GuideTopicKey = "basics" | "pricing" | "speed" | "lines" | "scenario";

export interface GuideTopic {
  key: GuideTopicKey;
  /** 短名：页内目录、页面导语与 meta description 用 */
  name: string;
  /** 本组的 H2：本页语境的说法，不与任何页面的 H1 / Title 同名（审计 KW-02） */
  heading: string;
  /** 导语：本组回答哪些问题。不写篇数，不写没有核实的结论 */
  lead: string;
  /** 导语末尾指向本组主页面的链接：before + 链接文字 + 「。」 */
  hub: { before: string; href: string; label: string };
  /** 按 category 归组 */
  categories?: readonly ArticleFrontmatter["category"][];
  /** 按标签归组（只用于 category 为 guide 的文章），与 frontmatter tags 原样比对 */
  tags?: readonly string[];
  /** 都不命中时归入这一组 */
  fallback?: boolean;
  /** 本组的代表文章 slug：排在本组第一个，也是页脚「精选指南」列出的那一篇；未发布时跳过 */
  pillar: string | null;
}

/** 一个主题分组与归入它的文章（代表文章排第一） */
export interface GuideTopicGroup {
  topic: GuideTopic;
  guides: Article[];
}

/** 页脚「精选指南」的一条链接，与 components/layout/Footer.tsx 的 articleLinks 同一形状 */
export interface FeaturedGuideLink {
  title: string;
  href: string;
}

export const GUIDE_TOPICS: readonly GuideTopic[] = [
  {
    key: "basics",
    name: "入门与知识库",
    heading: "入门与知识库：选购框架与术语解释",
    lead: "第一次比较机场，先读完整的选购框架，再用术语表查不认识的名词。",
    hub: { before: "本站的数字从哪来、缺数据时怎么处理，写在", href: "/methodology/", label: "评分方法与数据透明度" },
    categories: ["knowledge"],
    fallback: true,
    pillar: "complete-guide-2026",
  },
  {
    key: "pricing",
    name: "价格与套餐",
    heading: "价格与套餐：比价口径、每 GB 成本与流量估算",
    lead: "先统一计费口径再比价：分清实际月付价格和折算月均价格，按流量规则算出每 GB 成本，再估算自己每月要用多少流量、同时连几台设备。",
    hub: { before: "各品牌套餐的实际价格见", href: "/pricing/", label: "套餐价格总表" },
    tags: ["价格", "价格比较", "套餐", "每GB成本", "流量", "月付", "年付"],
    pillar: "plan-price-comparison-method",
  },
  {
    key: "speed",
    name: "测速与稳定性",
    heading: "测速与稳定性：指标、测速报告与晚高峰",
    lead: "延迟、速度、抖动和丢包率各测什么，怎样核对一份测速报告或批量测速截图的测试条件，晚高峰的稳定性又该怎么自己测。",
    // 只说「本站收录」：现有记录都是品牌方提供、本站未复测，也不是每个品牌都有记录（FIELD_TEST_POLICY 暂停期间）
    hub: { before: "本站收录的测速与检测记录见", href: "/speedtests/", label: "节点测速记录" },
    tags: ["测速", "测速报告", "批量测速图", "晚高峰", "稳定性"],
    pillar: "node-speedtest-guide-2026",
  },
  {
    key: "lines",
    name: "线路与客户端",
    heading: "线路与客户端：专线、中转与 Clash 订阅",
    lead: "IEPL、IPLC 专线和 BGP 中转、直连线路有什么区别；机场的订阅能不能导入 Clash 系客户端，导入之后怎样配置分流。",
    hub: { before: "各品牌写明的线路类型与客户端支持见", href: "/brands/", label: "品牌百科" },
    tags: ["线路", "IEPL", "IPLC", "BGP", "Clash", "客户端"],
    pillar: "iepl-iplc-bgp-direct-lines",
  },
  {
    key: "scenario",
    name: "使用场景",
    heading: "使用场景：按用途选套餐",
    // 每篇场景指南都写了该看的指标和选购前要核对的条件（核对清单、指标优先级等）；「常见误区」只有部分文章有，导语不说
    lead: "按用途分开看：每篇只讲一类用法最该看的指标，以及选套餐前要核对的条件。",
    hub: { before: "想按预算、流量、节点地区和客户端直接缩小范围，可以用", href: "/#filter", label: "首页的智能筛选" },
    categories: ["scenario"],
    pillar: "scenario-low-budget",
  },
];

/** 标签命中的分组（不看 category）。一篇 category 为 guide 的文章命中两组以上时，测试会报出来 */
export function tagTopicsOf(fm: Pick<ArticleFrontmatter, "tags">): GuideTopicKey[] {
  return GUIDE_TOPICS.filter((t) => t.tags?.some((tag) => fm.tags.includes(tag))).map((t) => t.key);
}

/** 一篇指南归入哪一组：category 优先，其次标签，都不命中归入 fallback 组 */
export function guideTopicOf(fm: Pick<ArticleFrontmatter, "category" | "tags">): GuideTopicKey {
  const byCategory = GUIDE_TOPICS.find((t) => t.categories?.includes(fm.category));
  if (byCategory) return byCategory.key;
  const byTag = tagTopicsOf(fm)[0];
  if (byTag) return byTag;
  return (GUIDE_TOPICS.find((t) => t.fallback) ?? GUIDE_TOPICS[0]).key;
}

/** 按主题分组：代表文章排第一，其余保持传入的顺序（getGuides 按更新日期从新到旧）；没有文章的组不返回 */
export function groupGuidesByTopic(guides: readonly Article[]): GuideTopicGroup[] {
  return GUIDE_TOPICS.map((topic) => {
    const members = guides.filter((a) => guideTopicOf(a.frontmatter) === topic.key);
    const pillar = members.filter((a) => a.frontmatter.slug === topic.pillar);
    return { topic, guides: [...pillar, ...members.filter((a) => a.frontmatter.slug !== topic.pillar)] };
  }).filter((g) => g.guides.length > 0);
}

/**
 * 页脚「精选指南」：每组的代表文章各一篇，按分组顺序。只列已发布的；
 * 页脚其他分组（FOOTER_NAV）已经链接的地址不再重复。结果不随文章的更新日期变化。
 * 地址的写法与 lib/articles.ts 的 articleUrl 相同（basePath + slug + /），这里不引用它，因为那个文件只能在服务端加载。
 */
export function featuredGuideLinks(published: readonly Article[]): FeaturedGuideLink[] {
  const inFooter = new Set(FOOTER_NAV.flatMap((g) => g.items.map((i) => i.href)));
  return GUIDE_TOPICS.flatMap((t) => {
    const a = t.pillar
      ? published.find((x) => x.basePath === "/guides/" && x.frontmatter.slug === t.pillar && x.frontmatter.status === "published")
      : undefined;
    if (!a) return [];
    const href = `${a.basePath}${a.frontmatter.slug}/`;
    return inFooter.has(href) ? [] : [{ title: a.frontmatter.title, href }];
  });
}
