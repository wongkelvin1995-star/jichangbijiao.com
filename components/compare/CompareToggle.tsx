"use client";

import { useMemo, useSyncExternalStore } from "react";

import {
  COMPARE_MAX,
  getCompareServerSnapshot,
  getCompareSnapshot,
  parseCompareSnapshot,
  subscribeCompare,
  toggleCompare,
} from "@/lib/compare-store";

/**
 * “比较套餐”按钮：把品牌加入或移出比较清单（lib/compare-store.ts，保存在浏览器本地）。
 * 清单已满且这个品牌不在其中时按钮不可用，提示最多能比较几个品牌。
 */
export function CompareToggle({ slug, name, className = "" }: { slug: string; name: string; className?: string }) {
  const snapshot = useSyncExternalStore(subscribeCompare, getCompareSnapshot, getCompareServerSnapshot);
  const selection = useMemo(() => parseCompareSnapshot(snapshot), [snapshot]);
  const selected = selection.includes(slug);
  const full = !selected && selection.length >= COMPARE_MAX;

  return (
    <button
      type="button"
      className={`btn-secondary btn-sm ${selected ? "border-accent/60 bg-accent/10 text-accent" : ""} ${className}`}
      aria-pressed={selected}
      disabled={full}
      title={full ? `比较清单最多放 ${COMPARE_MAX} 个品牌` : undefined}
      onClick={() => toggleCompare(slug)}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {selected ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <path d="M12 5v14M5 12h14" />}
      </svg>
      {selected ? "已加入对比" : "比较套餐"}
      <span className="sr-only">：{name}</span>
    </button>
  );
}
