import type { RegionCode } from "./types";

export interface RegionInfo {
  code: RegionCode;
  label: string;
  description: string;
  /** 主要测速地区（首页测速专区与筛选默认展示的 7 个） */
  major: boolean;
}

export const REGIONS: RegionInfo[] = [
  { code: "HK", label: "香港", description: "距离近、延迟低，常用于日常网页与流媒体", major: true },
  { code: "JP", label: "日本", description: "延迟较低，常用于游戏与日区流媒体", major: true },
  { code: "SG", label: "新加坡", description: "东南亚枢纽，常用于 AI 工具与跨境服务", major: true },
  { code: "TW", label: "台湾", description: "延迟低，常用于台区流媒体与游戏", major: true },
  { code: "US", label: "美国", description: "延迟较高，用于美区服务与大带宽下载", major: true },
  { code: "KR", label: "韩国", description: "延迟较低，常用于游戏与韩区内容", major: true },
  { code: "EU", label: "欧洲", description: "延迟高，用于欧洲服务与合规场景", major: true },
  { code: "MY", label: "马来西亚", description: "东南亚地区节点", major: false },
  { code: "VN", label: "越南", description: "东南亚地区节点", major: false },
  { code: "PH", label: "菲律宾", description: "东南亚地区节点", major: false },
  { code: "TH", label: "泰国", description: "东南亚地区节点", major: false },
  { code: "IN", label: "印度", description: "南亚地区节点", major: false },
  { code: "AR", label: "阿根廷", description: "南美地区节点", major: false },
  { code: "TR", label: "土耳其", description: "欧亚交界地区节点", major: false },
  { code: "BR", label: "巴西", description: "南美地区节点", major: false },
  { code: "RU", label: "俄罗斯", description: "东欧地区节点", major: false },
];

export const MAJOR_REGIONS: RegionInfo[] = REGIONS.filter((r) => r.major);

export const REGION_LABEL: Record<RegionCode, string> = Object.fromEntries(
  REGIONS.map((r) => [r.code, r.label]),
) as Record<RegionCode, string>;

export function regionLabel(code: RegionCode | string): string {
  return (REGION_LABEL as Record<string, string>)[code] ?? code;
}

/** 主要地区 + 数据中实际出现的其他地区（保持 REGIONS 的顺序） */
export function regionsForDisplay(present: Iterable<RegionCode | string>): RegionInfo[] {
  const set = new Set(present);
  return REGIONS.filter((r) => r.major || set.has(r.code));
}
