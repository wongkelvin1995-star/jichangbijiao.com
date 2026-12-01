/**
 * 请求防滥用的两个小工具：客户端 IP 与进程内限流（审计 SC-02、SC-07）。
 * 反馈接口（app/api/feedback/route.ts）与 IndexNow 管理接口（app/api/indexnow/route.ts）共用。
 * 原来写在 lib/feedback-store.ts，那里仍然转出这几个名字，旧的导入照常可用。
 */

/** 逗号分隔的请求头里最后一个非空值 */
function lastListValue(value: string | null): string | null {
  if (!value) return null;
  const parts = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts[parts.length - 1] : null;
}

/**
 * 限流和 ipHash 用的客户端 IP。
 *
 * 信任前提：公网请求只能经过我们自己的 Nginx 到达 Next（Next 只监听 127.0.0.1），
 * 并且 Nginx 用 $remote_addr 覆盖 X-Real-IP 和 X-Forwarded-For（见 docs/DEPLOYMENT.md）。在这个前提下：
 *  - 优先取 X-Real-IP：由代理写入，客户端改不了；
 *  - 没有 X-Real-IP 时取 X-Forwarded-For 的最后一跳，也就是离本机最近的代理加上的地址。
 *    第一个值是客户端自己带来的，可以随意伪造，绝不能用来限流；
 *  - 两个头都没有时返回 "unknown"，这类请求共用一个计数。
 * 如果 Next 端口直接暴露在公网，或者代理没有覆盖这两个头（例如没写 proxy_set_header X-Real-IP，
 * Nginx 会把客户端自带的 X-Real-IP 原样转发），它们都能被伪造，进程内限流就会失效。
 * 所以部署时必须走反向代理，并按文档配置这两个头。
 */
export function clientIp(headers: Headers): string {
  return lastListValue(headers.get("x-real-ip")) ?? lastListValue(headers.get("x-forwarded-for")) ?? "unknown";
}

export interface RateLimiterOptions {
  /** 计数窗口（毫秒） */
  windowMs: number;
  /** 每个键在窗口内最多放行几次 */
  max: number;
  /** 计数表最多同时记录多少个键 */
  maxKeys: number;
}

export interface RateLimiter {
  /** 记一次请求；窗口内已满时返回 true。被拒的请求不计数 */
  limited(key: string, now?: number): boolean;
  /** 计数表当前记录的键数 */
  readonly size: number;
}

/**
 * 进程内的滑动窗口限流，占用的内存有上限：
 *  - 每次放行都把这个键移到 Map 末尾，所以 Map 的顺序就是「最后一次放行」的先后，
 *    过期的键总排在最前面。每次请求从头开始删，删到第一个没过期的键为止；
 *  - 键数到 maxKeys 时，淘汰最久没有放行的键。被淘汰的键下次从零计数，
 *    只有短时间内涌入大量不同 IP 时才会发生。
 */
export function createRateLimiter({ windowMs, max, maxKeys }: RateLimiterOptions): RateLimiter {
  const buckets = new Map<string, number[]>();

  function sweepExpired(now: number) {
    for (const [key, hits] of buckets) {
      if (now - hits[hits.length - 1] < windowMs) break;
      buckets.delete(key);
    }
  }

  return {
    limited(key, now = Date.now()) {
      sweepExpired(now);
      const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
      if (hits.length >= max) {
        // 原位更新：最后一次放行的时间没变，位置也不动
        buckets.set(key, hits);
        return true;
      }
      hits.push(now);
      buckets.delete(key);
      for (const oldest of buckets.keys()) {
        if (buckets.size < maxKeys) break;
        buckets.delete(oldest);
      }
      buckets.set(key, hits);
      return false;
    },
    get size() {
      return buckets.size;
    },
  };
}
