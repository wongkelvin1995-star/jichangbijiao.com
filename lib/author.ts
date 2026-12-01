import { SITE_NAME_EN } from "./site";

/**
 * 作者的公开资料，全站只在这里写一次（站长 2026-12-01 提供）。
 * 关于页的作者档案、文章署名、文章页脚的作者介绍和结构化数据里的 Person 都从这里读。
 * 只写站长给出的事实：没有学历、认证、获奖、测试经历、联系方式和社交账号，以后也不要在这里凭空补。
 * 本文件不读数据文件，客户端组件也可以引用。
 */
export const AUTHOR = {
  /** 中文名 */
  name: "凯文",
  /** 英文名 */
  nameEn: "Kevin",
  /** 页面上显示的署名 */
  displayName: "凯文 Kevin",
  /** 身份 */
  role: "机场比较作者与内容编辑",
  /** 地区（页面显示用） */
  region: "中国广东广州",
  /** 结构化数据用的地区拆分，与 region 是同一件事 */
  country: "CN",
  province: "广东",
  locality: "广州",
  /** 开始接触机场领域的年份 */
  since: "2025年",
  /** 所属网站（页面显示用的域名） */
  site: "jichangbijiao.com",
  /** 所属平台（署名里显示） */
  platform: SITE_NAME_EN,
  /** 作者简介：站长提供的原文，一字不改 */
  bio: [
    "凯文来自中国广东广州，于2025年开始接触机场、VPN及网络代理服务，热爱网络技术、机场品牌研究与优质网络资源分享。",
    "主要关注机场价格结构、流量容量、线路特点、节点性能、客户端技术及消费者选购需求，致力于将复杂的网络连接知识转化为新手也能够理解和操作的实用教程。",
  ],
} as const;

/** 作者档案卡片的锚点 id（关于页） */
export const AUTHOR_ANCHOR_ID = "author";
/** 作者署名链接的目标：关于页的作者档案 */
export const AUTHOR_PATH = `/about/#${AUTHOR_ANCHOR_ID}`;

/** 品牌档案页的署名：品牌资料由编辑部整理，不以个人名义署名（站长 2026-12-01 决定） */
export const EDITORIAL_TEAM_NAME = "机场比较编辑部";

/** 按内容类型决定署名：指南与对比文章署作者本人，品牌档案页署编辑部 */
export type BylineContentType = "guide" | "comparison" | "brand";

export function bylineNameFor(type: BylineContentType): string {
  return type === "brand" ? EDITORIAL_TEAM_NAME : AUTHOR.displayName;
}

export interface ResearchDirection {
  /** 研究方向的名称（站长给出的八项） */
  title: string;
  /** 一两句介绍：只写站内已经有的内容，不承诺站内没有的服务 */
  intro: string;
  /** 对应的站内栏目或文章，必须是真实存在的地址（tests/about-page.test.ts 逐个检查） */
  href: string;
  /** 链接文字 */
  linkLabel: string;
}

/**
 * 八个研究方向（关于页「核心数据与研究方向」）。
 * 第 3 项只说站内有的指南与记录：本站暂不提供实测截图（lib/scoring.ts 的 FIELD_TEST_POLICY）。
 * 第 7 项本站没有在线检测工具，只链接到知识库里已有的「DNS 与泄漏」词条，介绍里写明不提供检测服务。
 */
export const RESEARCH_DIRECTIONS: readonly ResearchDirection[] = [
  {
    title: "机场品牌横向比较",
    intro: "把两家品牌的套餐、线路、客户端和服务条件并排放在一张表里，逐项看差异。",
    href: "/compare/",
    linkLabel: "打开机场对比工具",
  },
  {
    title: "套餐价格与预算分析",
    intro: "按付款周期列出每档套餐实际要付的金额，年付另外写明折合月均，方便按预算筛选。",
    href: "/pricing/",
    linkLabel: "查看套餐价格总表",
  },
  {
    title: "节点延迟与网络性能",
    intro: "解释延迟、下载速度、抖动和丢包各自说明什么，以及怎样核对一份测速记录的测试条件。",
    href: "/speedtests/",
    linkLabel: "进入节点测速栏目",
  },
  {
    title: "流量容量与性价比研究",
    intro: "用每 GB 成本把流量不同、周期不同的套餐换算到同一个口径，再比较贵还是便宜。",
    href: "/guides/cost-per-gb-analysis/",
    linkLabel: "阅读每 GB 成本分析",
  },
  {
    title: "网络线路及协议知识",
    intro: "IEPL、IPLC 专线和 BGP 中转、直连线路有什么区别，对日常使用有什么影响。",
    href: "/guides/iepl-iplc-bgp-direct-lines/",
    linkLabel: "阅读线路类型说明",
  },
  {
    title: "客户端使用教程",
    intro: "订阅怎样导入 Clash 系客户端，导入之后怎样配置分流规则。",
    href: "/guides/clash-subscription-and-rules/",
    linkLabel: "阅读 Clash 订阅与分流教程",
  },
  {
    title: "网络安全检测",
    intro: "目前是知识说明：DNS 泄漏是什么、客户端的 DNS 设置该怎么看。本站不提供在线检测服务。",
    href: "/guides/glossary/#dns-与泄漏",
    linkLabel: "查看知识库「DNS 与泄漏」",
  },
  {
    title: "消费者智能选购",
    intro: "从预算、每月流量、设备数量和使用场景出发，一步步缩小候选范围，并列出购买前要核对的事项。",
    href: "/guides/complete-guide-2026/",
    linkLabel: "阅读完整选购指南",
  },
];
