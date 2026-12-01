import fs from "node:fs";
import path from "node:path";
import { createHmac, randomBytes } from "node:crypto";

import type { Review } from "./types";

/**
 * 读者反馈存储（首期：文件 JSONL，无数据库）。
 *  - 待审核：<FEEDBACK_DATA_DIR>/pending.jsonl（每行一条，含 ipHash，不公开）
 *  - 已拒绝：<FEEDBACK_DATA_DIR>/rejected.jsonl
 *  - 审核通过：写入 data/reviews.json（纳入版本控制，构建后公开展示）
 * 审核操作通过 scripts/moderate.ts 执行。
 * 文件末尾是待审核文件的上限；客户端 IP 与限流在 lib/rate-limit.ts（这里转出，旧的导入照常可用）。
 */

export interface PendingReview extends Review {
  ipHash: string;
  userAgent?: string | null;
}

export function feedbackDir(): string {
  const custom = process.env.FEEDBACK_DATA_DIR;
  // 两个分支都加 turbopackIgnore：反馈文件（含联系方式与 IP 哈希）不能被构建追踪进部署产物（审计 SC-05）
  if (!custom) return path.join(/* turbopackIgnore: true */ process.cwd(), "data", "submissions");
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), custom);
}

export function pendingFile(): string {
  return path.join(feedbackDir(), "pending.jsonl");
}

export function rejectedFile(): string {
  return path.join(feedbackDir(), "rejected.jsonl");
}

/** FEEDBACK_IP_SALT 至少多少个字符才采用（审计 SC-03：公开的默认盐可以枚举 IPv4 还原原始 IP） */
export const IP_HASH_KEY_MIN_LENGTH = 32;

/** 没有配置密钥时，本进程随机生成的密钥：只在内存里，重启就换 */
let processKey: Buffer | null = null;
let fallbackWarned = false;

/** IP 哈希用的密钥：FEEDBACK_IP_SALT（够长时）；否则本进程的随机密钥。生产环境缺少配置时提示一次，不输出任何值 */
function ipHashKey(): string | Buffer {
  const configured = process.env.FEEDBACK_IP_SALT?.trim();
  if (configured && configured.length >= IP_HASH_KEY_MIN_LENGTH) return configured;
  processKey ??= randomBytes(32);
  if (!fallbackWarned && process.env.NODE_ENV === "production") {
    fallbackWarned = true;
    console.warn(
      "[feedback] 没有设置 FEEDBACK_IP_SALT（至少 32 个字符），IP 哈希改用本进程随机生成的密钥：重启后同一 IP 的哈希会变。设置方法见 docs/DEPLOYMENT.md 第 1 节。",
    );
  }
  return processKey;
}

/** 反馈记录里保存的 IP 哈希：HMAC-SHA256，取前 24 位十六进制。不保存原始 IP，没有密钥无法由哈希反查（审计 SC-03） */
export function hashIp(ip: string): string {
  return createHmac("sha256", ipHashKey()).update(ip).digest("hex").slice(0, 24);
}

export function newReviewId(): string {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `fb-${stamp}-${randomBytes(3).toString("hex")}`;
}

export function appendPending(review: PendingReview): void {
  const dir = feedbackDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(pendingFile(), `${JSON.stringify(review)}\n`, "utf8");
}

export function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as T);
}

export function writeJsonl<T>(file: string, rows: T[]): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : ""), "utf8");
}

/* ---------------- 提交接口的防滥用（审计 SC-02） ---------------- */
// 客户端 IP 与限流挪到了 lib/rate-limit.ts（IndexNow 管理接口也要用）；这里转出，旧的导入照常可用
export { clientIp, createRateLimiter, type RateLimiter, type RateLimiterOptions } from "./rate-limit";

/** 待审核文件的大小上限（5 MB）。到上限后接口暂停收新反馈：防止磁盘被刷满，审核脚本也要把整个文件读进内存 */
export const PENDING_MAX_BYTES = 5 * 1024 * 1024;

/** 待审核文件是否已到上限。文件不存在或读不到大小时返回 false（写不进去由 appendPending 报错） */
export function pendingQueueFull(maxBytes: number = PENDING_MAX_BYTES): boolean {
  try {
    return fs.statSync(pendingFile()).size >= maxBytes;
  } catch {
    return false;
  }
}
