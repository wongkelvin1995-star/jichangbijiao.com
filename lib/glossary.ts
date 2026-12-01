import { slug } from "github-slugger";

/**
 * 机场知识库词条。词条页为 /guides/glossary/，分组是二级标题、每个词条一个三级标题；
 * 锚点 id 用 github-slugger 按词条名算出（与 rehype-slug 生成标题 id 的算法相同），
 * term 必须与 glossary.mdx 的三级标题一字不差，tests/glossary-anchors.test.ts 检查（审计 TS-08）。
 * 首页“机场知识库”模块只展示摘要并链接到锚点。
 */
export type GlossaryGroup = "基本概念" | "线路" | "客户端" | "分流与模式" | "网络基础" | "套餐";

export interface GlossaryTerm {
  /** 锚点 id：slug(term)，例如「BGP 中转」→ bgp-中转 */
  id: string;
  term: string;
  short: string;
  group: GlossaryGroup;
}

/** 按页面上的顺序排列；首页按第一次出现的顺序分组 */
const TERMS: Omit<GlossaryTerm, "id">[] = [
  // 审计 KW-06：先说明“机场”指什么
  { term: "机场", short: "订阅制代理服务的俗称：服务商提供一组海外节点，用户导入订阅链接或用官方客户端登录后使用，和航空机场无关。", group: "基本概念" },
  { term: "IEPL", short: "国际以太网专线，跨境段不经公网，延迟与晚高峰波动通常更小；带宽由服务商的全部用户共享，成本更高。", group: "线路" },
  { term: "IPLC", short: "国际私有租用线路，与 IEPL 同属专线家族，不经公网转发。", group: "线路" },
  { term: "BGP 中转", short: "通过国内多线 BGP 机房中转到海外节点，兼顾各运营商接入，但晚高峰可能受公网拥塞影响。", group: "线路" },
  { term: "直连线路", short: "客户端直接连接海外服务器，成本最低，质量取决于运营商国际出口的拥塞情况。", group: "线路" },
  { term: "Clash", short: "基于规则的代理内核与一系列客户端的统称，支持订阅、分流规则与策略组。", group: "客户端" },
  { term: "订阅链接", short: "机场提供的节点列表地址，客户端定期拉取更新；不同客户端需要不同格式。", group: "客户端" },
  { term: "智能分流", short: "按域名、IP 或地理位置规则决定直连或代理，兼顾国内访问速度与海外访问。", group: "分流与模式" },
  { term: "全局模式", short: "所有流量都走代理，适合排查问题或特殊场景，但会消耗更多流量并拖慢国内访问。", group: "分流与模式" },
  { term: "TUN 模式", short: "在系统层创建虚拟网卡接管全部流量，可代理不走系统代理的应用，需要更高权限。", group: "分流与模式" },
  { term: "DNS 与泄漏", short: "DNS 解析若走国内解析器可能导致分流错误或隐私泄漏，需关注客户端 DNS 设置。", group: "网络基础" },
  { term: "线路选择", short: "根据场景（延迟、带宽、解锁）挑选节点地区与线路类型，而不是只看“速度最快”。", group: "网络基础" },
  { term: "晚高峰", short: "通常指 20:00–23:00，国际出口与中转带宽最拥挤的时段，是稳定性的真正考验。", group: "网络基础" },
  { term: "流量额度", short: "套餐包含的可用流量，注意是每月重置、整个周期总量还是一次性不重置。", group: "套餐" },
  { term: "每 GB 成本", short: "周期总价 ÷ 周期总流量，是同一计费类别内比较性价比最直接的指标。", group: "套餐" },
  { term: "设备限制", short: "同时在线的设备或 IP 数量上限，多设备家庭要特别核对。", group: "套餐" },
  { term: "限速与倍率", short: "部分套餐限制峰值带宽，部分节点按倍率扣除流量（如 1 GB 计 2 GB）。", group: "套餐" },
];

export const GLOSSARY: GlossaryTerm[] = TERMS.map((t) => ({ ...t, id: slug(t.term) }));
