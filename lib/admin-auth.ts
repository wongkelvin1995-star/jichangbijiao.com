import { createHash, timingSafeEqual } from "node:crypto";

/**
 * 管理接口的令牌检查（审计 SC-07，站长 2026-11-26 决定）：目前只有 IndexNow 管理接口（app/api/indexnow/route.ts）在用。
 * 令牌只来自服务器环境变量；这里的函数只返回原因或真假，从不返回、拼接或记录令牌本身。
 */

/** 管理令牌的最短长度（审计 SC-07）：32 字节随机数的十六进制是 64 个字符，生成方法见 docs/DEPLOYMENT.md 第 1 节 */
export const ADMIN_TOKEN_MIN_LENGTH = 32;

export type AdminTokenProblem = "missing" | "too-short" | "same-as-key";

/** 令牌配置有问题时返回原因（端点保持关闭），没问题返回 null。只返回原因，从不返回令牌本身 */
export function adminTokenProblem(token: string | undefined, indexNowKey: string | undefined): AdminTokenProblem | null {
  if (!token) return "missing";
  if (token.length < ADMIN_TOKEN_MIN_LENGTH) return "too-short";
  // 密钥公开在 /<key>.txt，令牌与它相同就等于公开了令牌
  if (indexNowKey && token === indexNowKey) return "same-as-key";
  return null;
}

/**
 * Authorization: Bearer <令牌> 与 expected 是否一致。两边先各做 SHA-256，再用 timingSafeEqual 比较等长的摘要：
 * 比较耗时与令牌的内容、长度都无关。没有 Bearer 前缀或令牌为空一律不通过。
 */
export function bearerTokenMatches(header: string | null | undefined, expected: string): boolean {
  const given = /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(header ?? "")?.[1] ?? "";
  const a = createHash("sha256").update(given, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b) && given.length > 0 && expected.length > 0;
}
