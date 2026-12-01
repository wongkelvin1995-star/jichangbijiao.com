"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import {
  clearCompare,
  COMPARE_MAX,
  COMPARE_MIN,
  compareHref,
  getCompareServerSnapshot,
  getCompareSnapshot,
  parseCompareSnapshot,
  removeFromCompare,
  subscribeCompare,
  writeCompareSelection,
} from "@/lib/compare-store";
import type { BrandSummary } from "@/lib/view-models";

import { BrandIcon } from "../brand/BrandIcon";

export interface CompareTrayBrand {
  slug: string;
  name: string;
  icon: BrandSummary["icon"];
}

/**
 * 底部的比较清单栏：列出已选的品牌，可以逐个移除、清空，选够数量后进入比较页。
 * 没有选品牌时不渲染；在比较页（/compare/）本身也不显示。
 * 存储里已经不在品牌列表里的 slug 不显示，并从存储里清掉，免得占用名额。
 * 显示时在正常文档流里放一个同高的占位块，页面最后的内容不会被挡住。
 */
export function CompareTray({ brands }: { brands: CompareTrayBrand[] }) {
  const pathname = usePathname();
  const snapshot = useSyncExternalStore(subscribeCompare, getCompareSnapshot, getCompareServerSnapshot);
  const stored = useMemo(() => parseCompareSnapshot(snapshot), [snapshot]);
  const selected = useMemo(() => {
    const bySlug = new Map(brands.map((b) => [b.slug, b]));
    return stored.flatMap((slug) => {
      const brand = bySlug.get(slug);
      return brand ? [brand] : [];
    });
  }, [stored, brands]);

  useEffect(() => {
    if (brands.length > 0 && stored.length !== selected.length) writeCompareSelection(selected.map((b) => b.slug));
  }, [brands.length, stored, selected]);

  const onComparePage = (pathname ?? "").replace(/\/+$/, "") === "/compare";
  if (onComparePage || selected.length === 0) return null;

  const slugs = selected.map((b) => b.slug);
  const missing = COMPARE_MIN - selected.length;

  return (
    <>
      {/* 占位块与下面固定栏同高（手机两行，平板以上一行；触屏上按钮加高到 44px，占位跟着加高，审计 UI-11） */}
      <div
        aria-hidden="true"
        className="h-[6.5rem] shrink-0 sm:h-[3.75rem] pointer-coarse:h-[7.125rem] sm:pointer-coarse:h-[4.125rem]"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      />
      <aside
        aria-label="品牌比较清单"
        className="fade-up fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 backdrop-blur-md"
        style={{ paddingBottom: "env(safe-area-inset-bottom)", boxShadow: "0 -12px 40px -24px rgba(0, 0, 0, 0.8)" }}
      >
        <div className="container-x flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <p className="shrink-0 text-xs text-muted" aria-live="polite">
              <span className="sr-only sm:not-sr-only">比较清单 </span>
              <span className="tnum font-semibold text-text">
                {selected.length}/{COMPARE_MAX}
              </span>
            </p>
            <ul className="scroll-x flex min-w-0 flex-1 items-center gap-2">
              {selected.map((b) => (
                <li key={b.slug} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface pl-1.5">
                  <BrandIcon name={b.name} icon={b.icon} size={28} />
                  <span className="max-w-[8rem] truncate text-xs font-medium text-text" title={b.name}>
                    {b.name}
                  </span>
                  {/* 触屏上把可点区域向外扩 4px，接近 44px，不改变布局（审计 UI-11） */}
                  <button
                    type="button"
                    className="relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-200 hover:bg-surface-hover hover:text-text"
                    aria-label={`从比较清单移除 ${b.name}`}
                    onClick={() => removeFromCompare(b.slug)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2">
            <button type="button" className="btn-ghost btn-sm" onClick={() => clearCompare()}>
              清空
            </button>
            {missing > 0 ? (
              <span className="btn-secondary btn-sm cursor-not-allowed opacity-60" aria-disabled="true">
                再选 {missing} 个品牌
              </span>
            ) : (
              <Link href={compareHref(slugs)} className="btn-primary btn-sm">
                开始对比
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
