/**
 * 使用场景导航。每个场景对应 content/guides/ 下 category=scenario 的一篇正式内容页。
 */
export interface Scenario {
  id: string;
  label: string;
  slug: string; // /guides/[slug]/
  summary: string;
  icon: "wallet" | "globe" | "tv" | "sparkles" | "briefcase" | "devices" | "bolt" | "gamepad";
  /** 该场景最相关的指标 */
  keyMetrics: string[];
  /** 可选的分类标签，显示在卡片标题上方；不填就不显示 */
  category?: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "low-budget",
    label: "低预算",
    slug: "scenario-low-budget",
    // 价位按已核实套餐写：常规月付最低在 ¥19–¥20 一档，每月折合 10 元上下的只有年付小包（2026-11-19 核对）
    summary: "月付 20 元档与年付小包怎么取舍：每月折合 10 元上下只有年付小包，但要一次付清一年。",
    icon: "wallet",
    keyMetrics: ["每 GB 成本", "月付价格", "晚高峰表现"],
  },
  {
    id: "daily-web",
    label: "日常网页",
    slug: "scenario-daily-web",
    summary: "搜索、邮件、社交与文档协作对带宽要求低，稳定与延迟才是关键。",
    icon: "globe",
    keyMetrics: ["延迟", "丢包率", "客户端易用性"],
  },
  {
    id: "4k-streaming",
    label: "4K 流媒体",
    slug: "scenario-4k-streaming",
    summary: "4K 码率下需要持续 25 Mbps 以上的晚高峰下载速度，并留意流量消耗。",
    icon: "tv",
    keyMetrics: ["晚高峰下载速度", "流量额度", "节点地区"],
  },
  {
    id: "ai-tools",
    label: "AI 工具",
    slug: "scenario-ai-tools",
    summary: "AI 服务对流量不敏感，但对节点地区、IP 质量与连接稳定性要求较高。",
    icon: "sparkles",
    keyMetrics: ["节点地区", "连接稳定性", "延迟"],
  },
  {
    id: "remote-work",
    label: "远程办公",
    slug: "scenario-remote-work",
    summary: "视频会议与远程桌面需要低抖动、低丢包，以及可靠的客户端与分流规则。",
    icon: "briefcase",
    keyMetrics: ["抖动", "丢包率", "上传速度"],
  },
  {
    id: "multi-device",
    label: "多设备使用",
    slug: "scenario-multi-device",
    summary: "家庭或多终端场景要核对设备数量限制、路由器支持与总流量是否够用。",
    icon: "devices",
    keyMetrics: ["设备限制", "客户端兼容性", "流量额度"],
  },
  {
    id: "low-latency",
    label: "低延迟需求",
    slug: "scenario-low-latency",
    summary: "游戏与实时交互优先看延迟与抖动，IEPL/IPLC 专线与近距离节点更有优势。",
    icon: "bolt",
    keyMetrics: ["延迟", "抖动", "线路类型"],
  },
  {
    // 游戏专题：比 low-latency 更具体，讲 Steam 的下载与联机差异、按区服选线路、排障
    id: "steam-fps",
    // 与指南 H1「…游戏延迟指南」一致（站长 2026-11-26 决定）
    label: "Steam 与海外 FPS 游戏延迟指南",
    slug: "steam-fps-gaming-latency",
    summary: "多少 Ping 才能流畅游戏？如何判断节点延迟、丢包、抖动与晚高峰稳定性？",
    icon: "gamepad",
    keyMetrics: ["延迟", "抖动", "丢包率"],
    category: "GAMING / 游戏网络",
  },
];

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}
