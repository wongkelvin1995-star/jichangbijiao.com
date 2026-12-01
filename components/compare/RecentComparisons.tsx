"use client";

import { useMemo, useSyncExternalStore } from "react";

import { RECENT_COMPARISONS_MAX, RECENT_COMPARISONS_STORAGE_KEY } from "@/lib/local-storage-keys";

/**
 * 最近比较记录：只保存在访客自己的浏览器里（localStorage），最多 5 组不重复的组合。
 * 服务端渲染时什么都不输出；存储不可用时退回内存副本，本次访问期间照常可用。
 * 这里只存品牌 slug，不存任何统计或测量数据。
 */

// 键名与条数也写在隐私政策里，统一放在 lib/local-storage-keys.ts（审计 SC-03）
const STORAGE_KEY = RECENT_COMPARISONS_STORAGE_KEY;
const RECENT_EVENT = "jcb-compare-recent-change";
const MAX_RECENT = RECENT_COMPARISONS_MAX;
const EMPTY_SNAPSHOT = "[]";

export interface RecentPair {
  a: string;
  b: string;
}

/** localStorage 写入失败时的内存副本；服务端始终为 null */
let memoryCopy: string | null = null;

function pairKey(pair: RecentPair): string {
  return [pair.a, pair.b].slice().sort().join("|");
}

function parsePairs(raw: string): RecentPair[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const out: RecentPair[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const { a, b } = item as Record<string, unknown>;
    if (typeof a !== "string" || typeof b !== "string") continue;
    const pair = { a: a.trim(), b: b.trim() };
    if (!pair.a || !pair.b || pair.a === pair.b) continue;
    const key = pairKey(pair);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pair);
    if (out.length === MAX_RECENT) break;
  }
  return out;
}

function getSnapshot(): string {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  if (memoryCopy !== null) return memoryCopy;
  try {
    return window.localStorage.getItem(STORAGE_KEY) || EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function getServerSnapshot(): string {
  return EMPTY_SNAPSHOT;
}

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onChange = () => callback();
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) callback();
  };
  window.addEventListener(RECENT_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(RECENT_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function commit(pairs: RecentPair[]): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(pairs.slice(0, MAX_RECENT));
  try {
    if (pairs.length) window.localStorage.setItem(STORAGE_KEY, serialized);
    else window.localStorage.removeItem(STORAGE_KEY);
    memoryCopy = null;
  } catch {
    memoryCopy = serialized;
  }
  window.dispatchEvent(new Event(RECENT_EVENT));
}

/** 把一个组合记到最近记录的最前面；同一组合（不分先后）只占一条 */
export function recordRecentPair(a: string, b: string): void {
  if (typeof window === "undefined") return;
  const pair = { a: a.trim(), b: b.trim() };
  if (!pair.a || !pair.b || pair.a === pair.b) return;
  const key = pairKey(pair);
  commit([pair, ...parsePairs(getSnapshot()).filter((p) => pairKey(p) !== key)]);
}

export function clearRecentPairs(): void {
  commit([]);
}

export function RecentComparisons({
  brands,
  current,
  onPick,
}: {
  /** 用来显示名称并剔除已经下线的品牌 */
  brands: { slug: string; name: string }[];
  current: { a: string; b: string };
  onPick: (a: string, b: string) => void;
}) {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const names = useMemo(() => new Map(brands.map((b) => [b.slug, b.name])), [brands]);
  const pairs = useMemo(() => parsePairs(raw).filter((p) => names.has(p.a) && names.has(p.b)), [raw, names]);

  if (!pairs.length) return null;

  const currentKey = pairKey(current);

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="text-sm font-semibold text-text">最近比较记录</h3>
        <button type="button" className="btn-ghost btn-sm" onClick={clearRecentPairs}>
          清空记录
        </button>
      </div>
      <p className="mt-1.5 text-xs text-muted">只保存在你的浏览器里，最多 {MAX_RECENT} 组。</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {pairs.map((pair) => {
          const isCurrent = pairKey(pair) === currentKey;
          return (
            <li key={pairKey(pair)}>
              <button
                type="button"
                className={isCurrent ? "chip-on" : "chip"}
                aria-current={isCurrent ? true : undefined}
                onClick={() => onPick(pair.a, pair.b)}
              >
                {names.get(pair.a)} vs {names.get(pair.b)}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
