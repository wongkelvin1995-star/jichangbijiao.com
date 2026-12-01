import { COMPARE_MAX, COMPARE_STORAGE_KEY } from "./compare-store";

/**
 * 本站写进访客浏览器 localStorage 的全部键（审计 SC-03）。隐私政策 /privacy/ 的「浏览器本地存储」一节按这里逐条列出；
 * 新增、改名或删除一个键时同步改这里，tests/privacy-claims.test.ts 会检查用到 localStorage 的源文件没有超出这份清单。
 */
export const RECENT_COMPARISONS_STORAGE_KEY = "jcb:compare-recent:v1";
export const RECENT_COMPARISONS_MAX = 5;
export const FLOATING_NAV_STORAGE_KEY = "jcbj.floating-nav.pos";

export interface LocalStorageEntry {
  key: string;
  purpose: string;
}

export const LOCAL_STORAGE_ENTRIES: LocalStorageEntry[] = [
  { key: COMPARE_STORAGE_KEY, purpose: `品牌比较清单里选中的品牌（最多 ${COMPARE_MAX} 个）；清空比较清单时一并删除` },
  { key: RECENT_COMPARISONS_STORAGE_KEY, purpose: `比较工具里最近比较过的品牌组合（最多 ${RECENT_COMPARISONS_MAX} 组）` },
  { key: FLOATING_NAV_STORAGE_KEY, purpose: "右下角快捷导航按钮被拖动后的位置" },
];
