/**
 * 按需载入的静态 JSON（审计 PF-01）。
 *
 * 首页筛选器的套餐资料、比较工具里默认组合以外的品牌资料，不再整份写进页面，而是在构建时生成为 /api/ 下的静态 JSON
 * （robots.txt 已禁止抓取 /api/，响应也带 X-Robots-Tag: noindex），页面要用时才请求：
 *  - 每个 key 只请求一次；同时发起的请求合并成一个；
 *  - 失败不缓存，retry() 重新请求；超过 timeoutMs 没有响应按失败处理；
 *  - 返回的内容先过 isValid 校验，不合格也按失败处理。失败时页面显示「暂无可核实数据」，不用旧值或估计值顶替。
 * 纯模块，不依赖 React，客户端组件与测试都可以直接使用；在服务端调用 request() 什么也不做。
 */

export type LoadState<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };

export interface JsonResource<T> {
  /** 这个 key 当前的状态；还没请求过时为 undefined */
  get(key: string): LoadState<T> | undefined;
  /** 请求这个 key；正在载入或已经载入的不会重复请求，失败过的会重新请求 */
  request(key: string): void;
  /** 丢掉失败的结果，重新请求 */
  retry(key: string): void;
  /** 任何 key 的状态变化都会通知；返回取消订阅的函数（供 useSyncExternalStore 使用） */
  subscribe(listener: () => void): () => void;
  /** 每次状态变化加一（供 useSyncExternalStore 作快照） */
  getVersion(): number;
}

export function createJsonResource<T>(
  urlOf: (key: string) => string,
  isValid: (value: unknown, key: string) => value is T,
  timeoutMs = 15000,
): JsonResource<T> {
  const entries = new Map<string, LoadState<T>>();
  const listeners = new Set<() => void>();
  let version = 0;

  const emit = () => {
    version += 1;
    for (const listener of [...listeners]) listener();
  };

  const request = (key: string) => {
    if (typeof window === "undefined" || !key) return;
    const current = entries.get(key);
    if (current && current.status !== "error") return;
    entries.set(key, { status: "loading" });
    emit();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    fetch(urlOf(key), { headers: { Accept: "application/json" }, signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((value: unknown) => {
        entries.set(key, isValid(value, key) ? { status: "ready", data: value } : { status: "error" });
      })
      .catch(() => {
        entries.set(key, { status: "error" });
      })
      .finally(() => {
        clearTimeout(timer);
        emit();
      });
  };

  return {
    get: (key) => entries.get(key),
    request,
    retry: (key) => {
      if (entries.get(key)?.status === "error") entries.delete(key);
      request(key);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getVersion: () => version,
  };
}
