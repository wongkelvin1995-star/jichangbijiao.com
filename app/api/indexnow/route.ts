import { NextResponse } from "next/server";
import { z } from "zod";

import sitemap from "@/app/sitemap";
import { adminTokenProblem, bearerTokenMatches } from "@/lib/admin-auth";
import { isValidIndexNowKey, submitIndexNow, verifyKeyFile } from "@/lib/indexnow";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { IS_PRODUCTION_SITE, SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  paths: z.array(z.string().regex(/^\/[^\s]*$/)).min(1).max(1000),
});

/**
 * 受保护的 IndexNow 提交端点（供发布流程调用；站长 2026-11-26 决定保留并加固，审计 SC-07、BG-11）。
 *  - 必须带 Authorization: Bearer <INDEXNOW_ADMIN_TOKEN>。令牌只来自服务器环境变量，至少 32 个字符、不能与公开的 INDEXNOW_KEY 相同；
 *    没有设置或不合格时端点关闭。令牌用恒定时间比较（lib/admin-auth.ts），日志从不记录令牌和请求头。
 *  - 端点关闭与令牌不对返回同一个 404，外部看不出端点有没有开启。
 *  - 每个客户端 IP 10 分钟内最多 10 次请求（含失败的），超过返回 429；IP 的取法与反馈接口相同（lib/rate-limit.ts）。
 *  - 只在生产环境提交；只提交 sitemap 里的页面（删除页面的通知用 npm run indexnow -- --paths）；提交前先确认密钥文件可以公开访问。
 *  - 出错时只返回通用说明，详情（去掉密钥与令牌后）写进服务器日志。
 */
const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 10, maxKeys: 1000 });

const notFound = () => NextResponse.json({ ok: false, message: "Not found" }, { status: 404 });

/** 令牌配置不合格的提示只打一次，免得每个请求都刷日志 */
let configWarned = false;
let publishedPaths: Set<string> | null = null;

/** sitemap 里的站内路径，第一次用到时算一次 */
function sitemapPaths(): Set<string> {
  publishedPaths ??= new Set(sitemap().map((entry) => new URL(entry.url).pathname));
  return publishedPaths;
}

/** 写日志前去掉密钥与令牌 */
function redact(text: string, secrets: (string | undefined)[]): string {
  return secrets.reduce<string>((out, s) => (s ? out.split(s).join("<已隐藏>") : out), text);
}

export async function POST(req: Request) {
  if (limiter.limited(clientIp(req.headers))) {
    return NextResponse.json({ ok: false, message: "请求过于频繁，请稍后再试" }, { status: 429 });
  }

  const adminToken = process.env.INDEXNOW_ADMIN_TOKEN;
  const key = process.env.INDEXNOW_KEY;
  const problem = adminTokenProblem(adminToken, key);
  if (problem || !adminToken || !isValidIndexNowKey(key)) {
    if (problem && problem !== "missing" && !configWarned) {
      configWarned = true;
      console.warn(
        problem === "too-short"
          ? "[indexnow] INDEXNOW_ADMIN_TOKEN 少于 32 个字符，/api/indexnow/ 保持关闭。"
          : "[indexnow] INDEXNOW_ADMIN_TOKEN 与 INDEXNOW_KEY 相同（密钥是公开的），/api/indexnow/ 保持关闭。",
      );
    }
    return notFound();
  }
  if (!bearerTokenMatches(req.headers.get("authorization"), adminToken)) {
    console.warn("[indexnow] 拒绝了一个令牌不正确的请求（不记录令牌）");
    return notFound();
  }
  if (!IS_PRODUCTION_SITE) {
    return NextResponse.json({ ok: false, message: "只允许在生产环境提交" }, { status: 403 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "请求格式错误" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "paths 不合法" }, { status: 400 });
  }

  // 只提交 sitemap 里的页面：草稿、演示数据、接口地址与不存在的路径都不会被提交
  const allowed = sitemapPaths();
  const requested = [...new Set(parsed.data.paths)];
  const paths = requested.filter((p) => !p.startsWith("/api/") && allowed.has(p));
  const skipped = requested.filter((p) => !paths.includes(p));
  if (!paths.length) {
    return NextResponse.json({ ok: false, message: "没有可提交的页面：只接受 sitemap 里的页面（路径以 / 结尾）", skipped }, { status: 400 });
  }

  try {
    // 密钥文件不能公开访问时，IndexNow 可能照样回 202，却丢掉这次提交：先确认，再提交（审计 BG-11）
    const check = await verifyKeyFile(SITE_URL, key);
    if (!check.ok) {
      console.error(`[indexnow] 密钥文件校验没有通过，本次没有提交：${redact(check.detail, [key, adminToken])}`);
      return NextResponse.json({ ok: false, message: "密钥文件校验没有通过，本次没有提交" }, { status: 502 });
    }
    const result = await submitIndexNow({ siteUrl: SITE_URL, key, paths });
    return NextResponse.json({
      ok: result.ok,
      status: result.status,
      meaning: result.meaning,
      submitted: result.submitted,
      skipped,
      attempts: result.attempts,
      note: "成功响应只表示已通知搜索引擎，不代表已收录。",
    });
  } catch (err) {
    console.error(`[indexnow] 提交失败：${redact(err instanceof Error ? err.message : String(err), [key, adminToken])}`);
    return NextResponse.json({ ok: false, message: "提交失败，详情见服务器日志" }, { status: 500 });
  }
}
