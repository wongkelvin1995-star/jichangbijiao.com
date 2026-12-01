/**
 * 依赖本站实测的筛选与排序（站长 2026-11-26 默认决定：暂停公开实测期间停用，并写明原因）。
 * 判断「暂停」的口径与品牌页一致：实测口径暂停（lib/scoring.ts 的 FIELD_TEST_POLICY），并且这批品牌一条本站记录都没有。
 * 有任何一个品牌有了本站记录，这些选项自动恢复可用。纯函数，客户端组件可以直接使用。
 */
import type { ExplorerSortKey, StatusFilter } from "./explorer";
import { FIELD_TEST_POLICY } from "./scoring";

/** /brands/ 品牌筛选器里依赖本站实测的「数据核验状态」选项 */
export const SITE_TEST_STATUS_FILTERS: readonly StatusFilter[] = ["speed_done", "score_qualified", "has_site_tests"];

/** /brands/ 品牌筛选器里依赖本站实测的排序 */
export const SITE_TEST_SORTS: readonly ExplorerSortKey[] = ["score-desc"];

/** 停用时选项后面加的说明 */
export const SITE_TEST_OPTION_SUFFIX = "（暂不可用）";

/** 停用时选项旁边的一句话 */
export const SITE_TEST_OPTIONS_NOTE = `${FIELD_TEST_POLICY.statement}，依赖本站实测的筛选与排序暂不可用。`;

/** /brands/：每个品牌的 statuses.speed.paused 已经包含「口径暂停且没有任何本站记录」两个条件 */
export function siteTestOptionsPaused(brands: readonly { statuses: { speed: { paused: boolean } } }[]): boolean {
  return brands.length > 0 && brands.every((b) => b.statuses.speed.paused);
}

/** 首页智能筛选：卡片数据只有本站测速条数（speed.count），「只看有可核实实测资料」这一项就是按它筛的 */
export function siteSpeedFilterPaused(brands: readonly { speed: { count: number } }[]): boolean {
  return FIELD_TEST_POLICY.paused && brands.every((b) => b.speed.count === 0);
}
