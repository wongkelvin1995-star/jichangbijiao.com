import type { RegionCode } from "@/lib/types";
import type { SpeedTestView } from "@/lib/view-models";

import { NodePerformanceLab } from "../speed/NodePerformanceLab";

/**
 * 旧入口，保留给还在引用它的页面（目前是品牌页的“节点测速记录”）。
 * 现在只是节点性能实验室（components/speed/NodePerformanceLab.tsx）的一层包装，新页面请直接使用后者。
 *
 * 这里固定用 recordsOnly 模式：只输出地区选择与各地区的本站实测记录，不带地区说明和指标卡。
 * 传进来的 tests 往往只是一个品牌的记录，页面本身也已经有自己的正文，
 * 完整的说明文字只在 /speedtests/ 出现一次，避免每个页面重复同一大段内容。
 * compact 为 true 时记录表只列最近几条，并且不画图。
 * regions：只列出这些地区（品牌页传品牌资料里的地区）；不传时列出全部主要地区。
 */
export function SpeedtestSection({ tests, compact = false, regions }: { tests: SpeedTestView[]; compact?: boolean; regions?: readonly RegionCode[] | null }) {
  return <NodePerformanceLab tests={tests} external={[]} recordsOnly compact={compact} regions={regions} />;
}
