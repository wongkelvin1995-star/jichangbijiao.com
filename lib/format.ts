import type { BillingCycle, Currency, FieldTestKind, SourceType, SubscriptionPolicy, TestConductor, VerificationStatus } from "./types";

export const NO_DATA_LABEL = "暂无可核实数据";

/** 测试方标签：只有 site 属于平台实际测试数据 */
export const TEST_CONDUCTOR_LABEL: Record<TestConductor, string> = {
  site: "本站实测",
  brand: "品牌方提供 · 本站未复测",
  third_party: "第三方测速 · 本站未复测",
};

export const FIELD_TEST_KIND_LABEL: Record<FieldTestKind, string> = {
  node_latency: "节点延迟快照",
  node_batch: "节点批量测速",
  // 类型的通用名，不说检测了哪类服务。单条记录的名称按它实际检测的服务生成（lib/field-tests.ts 的 fieldTestLabel），
  // 只测了流媒体的记录不能叫「流媒体与 AI」，只测了 AI 的也一样
  node_unlock: "节点解锁检测",
  connectivity: "常用服务连通性",
  exit_ip: "出口 IP 检测",
  region_latency: "节点延迟汇总",
  speed_test: "测速网站测试",
};

/** 解锁检测按实际检测的服务类别命名，两类都测了才写「流媒体与 AI」；类别怎么判断见 lib/field-tests.ts 的 unlockScope */
export const UNLOCK_SCOPE_LABEL = {
  streaming: "节点流媒体解锁检测",
  ai: "节点 AI 服务解锁检测",
  mixed: "节点流媒体与 AI 解锁检测",
} as const;

export const EVIDENCE_TYPE_LABEL = { screenshot: "截图", log: "日志", csv: "CSV", video: "录屏" } as const;

export const SERVICE_CATEGORY_LABEL = {
  ai: "AI 工具",
  streaming: "流媒体与音乐",
  social: "社交与通讯",
  tools: "开发与基础服务",
} as const;

export function formatMoney(value: number | null | undefined, currency: Currency = "CNY", digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return NO_DATA_LABEL;
  const symbol = currency === "USD" ? "US$" : "¥";
  return `${symbol}${value.toFixed(digits)}`;
}

export function formatNumber(value: number | null | undefined, digits = 0, suffix = ""): string {
  if (value === null || value === undefined || Number.isNaN(value)) return NO_DATA_LABEL;
  return `${value.toLocaleString("zh-CN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`;
}

export function formatGB(value: number | null | undefined): string {
  if (value === null || value === undefined) return NO_DATA_LABEL;
  if (value >= 1024) return `${(value / 1024).toFixed(value % 1024 === 0 ? 0 : 1)} TB`;
  return `${value} GB`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return NO_DATA_LABEL;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return NO_DATA_LABEL;
  // 只有日期（YYYY-MM-DD）的值没有时刻：照日期显示，不让 Date 按 UTC 零点换算出一个并不存在的「08:00:00」
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (dateOnly) return `${dateOnly[1]}/${Number(dateOnly[2])}/${Number(dateOnly[3])}（未写具体时刻）`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" });
}

export const BILLING_CYCLE_LABEL: Record<BillingCycle, string> = {
  monthly: "月付",
  quarterly: "季付",
  semiannual: "半年付",
  annual: "年付",
  biennial: "两年付",
  triennial: "三年付",
  one_time: "一次性",
};

export const BILLING_CYCLE_MONTHS: Record<BillingCycle, number | null> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  annual: 12,
  biennial: 24,
  triennial: 36,
  one_time: null,
};

export const BILLING_CYCLE_ORDER: BillingCycle[] = ["monthly", "quarterly", "semiannual", "annual", "biennial", "triennial", "one_time"];

export const PLAN_TIER_LABEL = {
  period: "周期套餐",
  annual_lite: "年付小包",
  one_time: "不限时流量包",
  custom: "独享 / 定制",
} as const;

export function speedLimitLabel(v: number | "unlimited" | null | undefined): string {
  if (v === null || v === undefined) return NO_DATA_LABEL;
  if (v === "unlimited") return "官方说明不限速";
  return `${v} Mbps`;
}

export function validityLabel(v: number | "never" | null | undefined): string {
  if (v === null || v === undefined) return NO_DATA_LABEL;
  if (v === "never") return "流量不过期";
  return `${v} 天`;
}

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  verified: "已核实",
  pending: "待核实",
  unverified: "未核实",
  outdated: "已过期",
};

export const TIME_OF_DAY_LABEL = {
  off_peak: "非高峰",
  peak: "晚高峰",
  other: "其他时段",
} as const;

export const CLIENT_PLATFORM_LABEL = {
  windows: "Windows",
  macos: "macOS",
  ios: "iOS",
  android: "Android",
  linux: "Linux",
  router: "路由器",
  tv: "电视盒子",
} as const;

export function deviceLimitLabel(v: number | "unlimited" | null | undefined): string {
  if (v === null || v === undefined) return NO_DATA_LABEL;
  if (v === "unlimited") return "官方说明不限";
  return `${v} 台`;
}

/**
 * 订阅链接政策的展示文案；返回 null 表示暂无可核实数据。
 * 未显式设置 subscriptionPolicy 时：formats 非空视为正常提供，空数组视为不提供。
 */
export function subscriptionLabel(
  clients: { subscriptionFormats?: string[] | null; subscriptionPolicy?: SubscriptionPolicy | null } | null | undefined,
): string | null {
  if (!clients) return null;
  const formats = clients.subscriptionFormats ?? null;
  const policy: SubscriptionPolicy | null = clients.subscriptionPolicy ?? (formats === null ? null : formats.length ? "provided" : "not_provided");
  const list = formats?.length ? formats.join("、") : "";
  switch (policy) {
    case "provided":
      return list || "提供订阅链接";
    case "on_request":
      // 「需申请」不等于「申请就给」：能不能领到取决于品牌自己的条件（例如只对部分套餐开放），
      // 这句话必须把这层意思带上，否则读起来像是任何套餐都能申请到
      return `需向客服申请订阅链接，能否领取以客服答复为准${list ? `（可用于 ${list}）` : ""}`;
    case "not_recommended":
      return list ? `官方不推荐使用订阅链接（可导入 ${list}）` : "官方不推荐使用订阅链接与第三方客户端";
    case "not_provided":
      return "官方不提供订阅链接（仅官方客户端）";
    default:
      return null;
  }
}

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  official_site: "官方资料",
  official_doc: "官方文档",
  screenshot: "页面截图",
  speedtest: "实测记录",
  editorial: "平台整理",
  user_submission: "用户提交",
  third_party: "第三方资料",
};

/** 节点数量展示：官方口径为“N+”时带加号 */
export function nodeCountLabel(count: number | null | undefined, plus?: boolean): string {
  if (count === null || count === undefined) return NO_DATA_LABEL;
  return `${count}${plus ? "+" : ""}`;
}
