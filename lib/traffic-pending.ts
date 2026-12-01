/**
 * 流量换算待确认的套餐（审计 CD-13；站长 2026-11-26 默认决定：数值不改，但凡显示这个流量、或由它算出的每 GB 成本，都要看得到「待确认」）。
 * 品牌资料按 TB 标注，本站换算成 GB 录入，换算口径（1000 还是 1024）待站长确认。
 * 识别依据是导入脚本写进套餐说明的固定写法：「官方标注 1.8 TB，按 1800 GB 录入，待确认」「官方标注 2 TB，按 2000 GB 录入，是否为 2048 GB 待确认」。
 * 站长确认换算、导入脚本删掉说明里的「待确认」以后，这里自动不再标注。
 * 纯函数，服务端与客户端都可以直接使用。
 */

const PATTERN = /官方标注\s*([\d.]+)\s*TB，按\s*(\d+)\s*GB\s*录入[^；;。]*?待确认/;

/** 表格单元格里跟在流量后面的短标注 */
export const TRAFFIC_PENDING_TAG = "换算待确认";

/** 说明句、每 GB 成本说明里的写法 */
export const TRAFFIC_PENDING_LABEL = "流量换算待确认";

export interface TrafficPending {
  /** 官方标注的 TB 数，按原文，例如 "1.8" */
  stated: string;
  /** 本站录入的 GB 数 */
  recordedGB: number;
}

/** 套餐说明里写着「官方标注 X TB，按 N GB 录入，…待确认」时返回换算值；别的说明（包括本来就按 GB 标注的大流量套餐）返回 null */
export function trafficPendingOf(notes: string | null | undefined): TrafficPending | null {
  const m = notes ? PATTERN.exec(notes) : null;
  return m ? { stated: m[1], recordedGB: Number(m[2]) } : null;
}

export interface TrafficPendingGroup extends TrafficPending {
  /** 套餐名（同一档不同付款周期的套餐同名，合成一组） */
  planName: string;
  /** 这一档有几个套餐（付款周期） */
  count: number;
}

/** 一个品牌里流量换算待确认的套餐，按套餐名与换算值合成一组，顺序按套餐第一次出现的位置 */
export function trafficPendingGroups(plans: readonly { name: string; notes?: string | null }[]): TrafficPendingGroup[] {
  const groups = new Map<string, TrafficPendingGroup>();
  for (const p of plans) {
    const pending = trafficPendingOf(p.notes);
    if (!pending) continue;
    const key = `${p.name}|${pending.stated}|${pending.recordedGB}`;
    const g = groups.get(key);
    if (g) g.count += 1;
    else groups.set(key, { ...pending, planName: p.name, count: 1 });
  }
  return [...groups.values()];
}

/** 品牌页「完整套餐与价格」上方的一句说明；没有待确认的套餐时为 null */
export function trafficPendingSentence(groups: readonly TrafficPendingGroup[]): string | null {
  if (!groups.length) return null;
  const parts = groups.map((g) => `${g.planName}（${g.count} 个套餐）官方标注 ${g.stated} TB，本站按 ${g.recordedGB} GB 录入`);
  return `${TRAFFIC_PENDING_LABEL}：${parts.join("；")}。表中的流量与每 GB 成本都按录入值计算，确认换算后更新。`;
}
