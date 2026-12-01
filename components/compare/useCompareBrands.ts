import { useCallback, useEffect, useSyncExternalStore } from "react";

import { compareBrandResource, type CompareBrand } from "@/lib/compare-brand";
import type { LoadState } from "@/lib/static-json";

/**
 * 比较工具当前两个品牌的资料（审计 PF-01），供客户端组件使用。页面已经带来的品牌（preloaded，默认组合）直接用，不请求；
 * 其余的从 /api/compare/<slug>/data.json?v=<version> 载入，每个品牌只请求一次，失败后可以重试。
 * stateOf 对还没开始请求的品牌也返回「载入中」：effect 随后就会发出请求。
 * version 是服务端传来的数据版本号（getSiteStats().lastDataUpdate），保证页面与 JSON 来自同一次构建。
 */
export function useCompareBrands(slugs: readonly string[], preloaded: Readonly<Record<string, unknown>>, version: string) {
  const resource = compareBrandResource(version);
  // 订阅只为在载入状态变化时重新渲染；服务端与水合时快照固定为 0
  useSyncExternalStore(resource.subscribe, resource.getVersion, () => 0);

  // 用字符串作依赖：slug 数组每次渲染都是新数组，内容不变时不重复执行（slug 来自品牌索引，不含逗号）
  const missing = slugs.filter((s) => s && !Object.hasOwn(preloaded, s)).join(",");
  useEffect(() => {
    if (!missing) return;
    for (const slug of missing.split(",")) resource.request(slug);
  }, [missing, resource]);

  /** 读者表现出要换到这个品牌的意图时（悬停或用方向键移到选项上、聚焦候选按钮）提前请求；页面已带来的品牌不请求 */
  const prefetch = useCallback(
    (slug: string) => {
      if (slug && !Object.hasOwn(preloaded, slug)) resource.request(slug);
    },
    [preloaded, resource],
  );

  return {
    stateOf: (slug: string): LoadState<CompareBrand> => resource.get(slug) ?? { status: "loading" },
    retry: (slug: string) => resource.retry(slug),
    prefetch,
  };
}
