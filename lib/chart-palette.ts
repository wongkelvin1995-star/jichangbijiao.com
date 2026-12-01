/**
 * 图表配色（已用 dataviz 校验脚本在深色表面 #111D30 上验证：
 * 亮度带、色度、色觉缺陷区分度、普通视觉区分度、对比度全部通过）。
 * 分类色按固定顺序分配，不循环生成。
 */
export const CHART_CATEGORICAL = ["#0A95D6", "#C27A0A", "#8B5CF6"] as const;

/** 单序列（幅度）颜色 */
export const CHART_SINGLE = CHART_CATEGORICAL[0];

/** 时段对比：非高峰 / 晚高峰 */
export const CHART_TIME_OF_DAY = {
  off_peak: CHART_CATEGORICAL[0],
  peak: CHART_CATEGORICAL[1],
  other: CHART_CATEGORICAL[2],
} as const;

export const CHART_GRID = "rgba(148, 163, 184, 0.16)";
export const CHART_AXIS_TEXT = "#94A3B8";
