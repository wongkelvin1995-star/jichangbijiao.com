/**
 * 品牌方提供的检测记录在比较表里的一行说明。
 *
 * 首页比较表的「流媒体 / AI」「测速数据」两行原来只看品牌自述与本站测速；品牌方交来的检测记录已经公开在
 * /speedtests/<slug>/ 上，这里把每类记录里最新的一条整理成一句话，连同记录页地址交给表格。
 * 只读记录里已有的数字（节点数、延迟范围与中位数、可以打开的服务数），不下结论；
 * 这些记录本站没有复测，页面上照样标注「品牌方提供 · 本站未复测」，也不参与评分。
 */
import { fieldTestSlug, testedDateText } from "./field-tests";
import type { FieldTest } from "./types";

export interface BrandRecordNote {
  /** latency：节点延迟记录；connectivity：服务连通性记录 */
  kind: "latency" | "connectivity";
  /** 测试日期（YYYY-MM-DD，北京时间），取 testedAt 的前 10 位 */
  date: string;
  /** 一句话摘要，全部来自记录里的数字 */
  text: string;
  /** 记录页地址 */
  href: string;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * @param tests 一个品牌已公开的实测记录，按测试时间从新到旧（lib/data.ts 的 getFieldTestsByBrand）
 * @returns 每类最多一条：最新的品牌方延迟记录、最新的品牌方连通性记录；没有就是空数组
 */
export function brandRecordNotes(tests: FieldTest[]): BrandRecordNote[] {
  const notes: BrandRecordNote[] = [];
  const own = tests.filter((t) => t.conductedBy === "brand" && t.testedAt);

  // 逐节点的延迟记录与只有地区汇总的延迟记录（2026-12-11 起），取最新的一条
  const latency = own.find((t) => t.kind === "node_latency" || t.kind === "region_latency");
  if (latency && latency.kind === "node_latency") {
    const readings = latency.nodes.map((n) => n.latencyMs).filter((v): v is number => typeof v === "number");
    if (readings.length) {
      notes.push({
        kind: "latency",
        date: testedDateText(latency) ?? latency.testedAt!.slice(0, 10),
        text: `客户端延迟：${latency.nodes.length} 个节点，${Math.min(...readings)}–${Math.max(...readings)} ms，中位数 ${median(readings)} ms`,
        href: `/speedtests/${fieldTestSlug(latency.id)}/`,
      });
    }
  } else if (latency && latency.kind === "region_latency") {
    const total = latency.regions.reduce((n, r) => n + r.nodes, 0);
    const mins = latency.regions.map((r) => r.minMs).filter((v): v is number => v !== null);
    const maxs = latency.regions.map((r) => r.maxMs).filter((v): v is number => v !== null);
    if (mins.length && maxs.length) {
      notes.push({
        kind: "latency",
        date: testedDateText(latency) ?? latency.testedAt!.slice(0, 10),
        text: `客户端延迟：${total} 个节点，${Math.min(...mins)}–${Math.max(...maxs)} ms${latency.timeoutNodes.length ? `，${latency.timeoutNodes.length} 个超时` : ""}`,
        href: `/speedtests/${fieldTestSlug(latency.id)}/`,
      });
    }
  }

  const connectivity = own.find((t) => t.kind === "connectivity");
  if (connectivity && connectivity.kind === "connectivity") {
    const ok = connectivity.services.filter((s) => s.reachable === true).length;
    notes.push({
      kind: "connectivity",
      date: connectivity.testedAt!.slice(0, 10),
      text: `检测 ${connectivity.services.length} 个服务，${ok} 个可以打开`,
      href: `/speedtests/${fieldTestSlug(connectivity.id)}/`,
    });
  }
  return notes;
}
