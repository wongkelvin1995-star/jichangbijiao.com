/**
 * 品牌分类标签：全部由品牌档案与套餐数据按固定规则推导，不是主观评价。
 * 资料缺失（null）的字段推不出任何标签，不用猜测值补位。
 * 纯函数，不读文件、不依赖服务端，客户端组件与测试都可以直接使用。
 */
import type { BrandTagId, PlanKind, SubscriptionPolicy } from "./types";

export interface BrandTagInfo {
  id: BrandTagId;
  label: string;
  /** 一句话说明这个标签是怎么从数据得出的 */
  description: string;
}

/** “覆盖 10 个以上地区”的门槛（含 10 个） */
const WIDE_REGION_MIN = 10;
/** “多协议”的门槛：至少两种不同的协议 */
const MULTI_PROTOCOL_MIN = 2;

/** 标签的固定顺序：deriveBrandTags 的返回值与页面展示都按这个顺序 */
export const BRAND_TAGS: BrandTagInfo[] = [
  { id: "dedicated_line", label: "IEPL / IPLC 专线", description: "线路资料里写明 IEPL 或 IPLC 专线" },
  { id: "bgp", label: "BGP 线路", description: "线路资料里写明 BGP 线路" },
  { id: "non_expiring_pack", label: "有不限时流量包", description: "套餐里有官方说明流量不过期的一次性流量包" },
  { id: "third_party_client", label: "可导入第三方客户端", description: "客户端资料里列出了可导入的订阅格式或第三方客户端" },
  { id: "official_client_only", label: "仅官方客户端", description: "订阅链接政策写明官方不提供订阅链接，只能使用官方客户端" },
  { id: "wide_regions", label: "覆盖 10 个以上地区", description: "节点地区资料里列出的地区不少于 10 个" },
  { id: "router", label: "支持路由器", description: "客户端资料里写明支持路由器" },
  { id: "linux", label: "支持 Linux", description: "客户端资料里写明支持 Linux" },
  { id: "multi_protocol", label: "多协议", description: "协议资料里列出的协议不少于两种" },
];

export const BRAND_TAG_LABEL: Record<BrandTagId, string> = Object.fromEntries(
  BRAND_TAGS.map((t) => [t.id, t.label]),
) as Record<BrandTagId, string>;

/** 推导标签要用的字段，取值与 BrandSummary 的同名字段一致；null 表示暂无可核实数据 */
export interface BrandTagInput {
  lineTypes: string[] | null;
  protocols: string[] | null;
  regions: string[] | null;
  clientPlatforms: string[] | null;
  subscriptionFormats: string[] | null;
  /** 档案里写明的订阅链接政策；没写明时传 null，这里不替调用方推断 */
  subscriptionPolicy: SubscriptionPolicy | null;
  planKinds: PlanKind[];
}

const DEDICATED_LINE_PATTERN = /IEPL|IPLC/i;
const BGP_PATTERN = /BGP/i;

/** 缺失的字段按空列表处理：空列表推不出任何标签 */
function listOf<T>(values: T[] | null | undefined): T[] {
  return Array.isArray(values) ? values : [];
}

/** 去掉空白项与重复项（不区分大小写）后的数量，避免重复录入把数量撑大 */
function distinctCount(values: string[]): number {
  return new Set(values.map((v) => v.trim().toLowerCase()).filter((v) => v !== "")).size;
}

/** 每个标签的判定规则；Record 保证新增标签时不会漏写规则 */
const RULES: Record<BrandTagId, (input: BrandTagInput) => boolean> = {
  dedicated_line: (i) => listOf(i.lineTypes).some((s) => DEDICATED_LINE_PATTERN.test(s)),
  bgp: (i) => listOf(i.lineTypes).some((s) => BGP_PATTERN.test(s)),
  non_expiring_pack: (i) => listOf(i.planKinds).includes("non_expiring"),
  third_party_client: (i) => listOf(i.subscriptionFormats).some((s) => s.trim() !== ""),
  official_client_only: (i) => i.subscriptionPolicy === "not_provided",
  wide_regions: (i) => distinctCount(listOf(i.regions)) >= WIDE_REGION_MIN,
  router: (i) => listOf(i.clientPlatforms).includes("router"),
  linux: (i) => listOf(i.clientPlatforms).includes("linux"),
  multi_protocol: (i) => distinctCount(listOf(i.protocols)) >= MULTI_PROTOCOL_MIN,
};

/** 按 BRAND_TAGS 的顺序返回该品牌符合的标签；不改动传入的对象 */
export function deriveBrandTags(input: BrandTagInput): BrandTagId[] {
  return BRAND_TAGS.filter((t) => RULES[t.id](input)).map((t) => t.id);
}
