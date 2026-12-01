import { useCallback, useEffect, useSyncExternalStore } from "react";

import type { FilterPlan } from "@/lib/filters";
import { createJsonResource, type JsonResource, type LoadState } from "@/lib/static-json";

/**
 * 首页智能筛选的套餐资料（审计 PF-01）：页面只带品牌卡片要显示的字段，套餐从构建时生成的静态 JSON 载入。
 * 地区、客户端、设备数量、「只看有实测」这些品牌层面的条件和不带套餐条件的排序都不需要套餐，服务端渲染与水合也不需要；
 * 只有读者表现出使用筛选器的意图（ensure），或选了月均预算、每月流量、每 GB 成本、购买周期时才请求，整页只请求一次。
 */
export const FILTER_PLANS_URL = "/api/filter-plans.json";

export interface FilterPlansPayload {
  /** 键为品牌 id，值为该品牌全部套餐 */
  plans: Record<string, FilterPlan[]>;
}

/** 校验返回的 JSON：plans 是对象，每个值都是数组；不合格按载入失败处理 */
export function isFilterPlansPayload(value: unknown): value is FilterPlansPayload {
  if (typeof value !== "object" || value === null) return false;
  const plans = (value as { plans?: unknown }).plans;
  return typeof plans === "object" && plans !== null && !Array.isArray(plans) && Object.values(plans).every((v) => Array.isArray(v));
}

const KEY = "all";
const resources = new Map<string, JsonResource<FilterPlansPayload>>();

/** 每个数据版本一份缓存（实际上一个页面只有一个版本）；?v= 只用来区分两次构建的数据，路由本身不读它 */
function filterPlansResource(version: string): JsonResource<FilterPlansPayload> {
  let resource = resources.get(version);
  if (!resource) {
    resource = createJsonResource<FilterPlansPayload>(() => `${FILTER_PLANS_URL}?v=${encodeURIComponent(version)}`, isFilterPlansPayload);
    resources.set(version, resource);
  }
  return resource;
}

/**
 * needed 为 true（有套餐层面的条件）时自动请求；ensure 供表单的悬停、聚焦提前请求；retry 在失败后重新请求。
 * state 为 undefined 表示还没请求过。
 */
export function useFilterPlans(
  needed: boolean,
  version: string,
): { state: LoadState<FilterPlansPayload> | undefined; ensure: () => void; retry: () => void } {
  const resource = filterPlansResource(version);
  // 订阅只为在载入状态变化时重新渲染；服务端与水合时快照固定为 0
  useSyncExternalStore(resource.subscribe, resource.getVersion, () => 0);

  useEffect(() => {
    if (needed) resource.request(KEY);
  }, [needed, resource]);

  const ensure = useCallback(() => resource.request(KEY), [resource]);
  const retry = useCallback(() => resource.retry(KEY), [resource]);
  return { state: resource.get(KEY), ensure, retry };
}
