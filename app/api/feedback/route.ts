import { NextResponse } from "next/server";

import { appendPending, clientIp, createRateLimiter, hashIp, newReviewId, PENDING_MAX_BYTES, pendingQueueFull } from "@/lib/feedback-store";
import { feedbackSubmissionSchema } from "@/lib/schemas";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 简单的进程内限流：每个 IP 10 分钟内最多 5 次。
 * 计数表最多记 10,000 个 IP，过期的随请求清掉，满了先淘汰最久没有提交的（审计 SC-02）。
 * IP 怎么取、依赖什么部署前提，见 lib/feedback-store.ts 的 clientIp()。
 */
const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 5, maxKeys: 10_000 });

/** 请求体上限 16 KB：正常填写的表单（正文最多 2000 字）不到 10 KB */
const MAX_BODY_BYTES = 16 * 1024;

/** URL 的 host（含非默认端口）；解析不了返回 null */
function hostOf(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

const SITE_HOST = hostOf(SITE_URL);

/**
 * 浏览器发出的 POST 都带 Origin；带了就必须是本站，即与 NEXT_PUBLIC_SITE_URL 或本次请求的 Host 同主机。
 * "null" 之类解析不了的值一律拒绝。不带 Origin 的请求（脚本、curl）不在这里拦，交给限流。
 */
function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin === null) return true;
  const host = hostOf(origin);
  if (!host) return false;
  const requestHost = req.headers.get("host")?.toLowerCase() ?? hostOf(req.url);
  return host === SITE_HOST || host === requestHost;
}

/** 只收 application/json（可带 charset 等参数）。跨站的 HTML 表单只能发 urlencoded、multipart 或 text/plain，这里一起挡掉 */
function isJsonRequest(req: Request): boolean {
  const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  return type === "application/json";
}

/**
 * 读取请求体，超过 maxBytes 就返回 null。
 * Content-Length 可能没有（分块传输）或者不实，所以先看声明的长度，读的时候再逐块累计。
 * 超限时只停止读取，不调用 cancel：在 Node 上 cancel 会销毁底层请求流，可能直接断开连接，客户端就收不到 413。
 */
async function readBodyLimited(req: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) return null;
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

export async function POST(req: Request) {
  // 先只看请求头：来源、类型、声明的长度（审计 SC-02）
  if (!originAllowed(req)) {
    return NextResponse.json({ ok: false, message: "请从本站页面提交反馈" }, { status: 403 });
  }
  if (!isJsonRequest(req)) {
    return NextResponse.json({ ok: false, message: "请求格式错误：只接受 JSON" }, { status: 415 });
  }

  let body: unknown;
  try {
    const text = await readBodyLimited(req, MAX_BODY_BYTES);
    if (text === null) {
      return NextResponse.json({ ok: false, message: "提交内容过大（上限 16 KB）" }, { status: 413 });
    }
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false, message: "请求格式错误" }, { status: 400 });
  }

  const parsed = feedbackSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json({ ok: false, message: first?.message ?? "内容不合法" }, { status: 400 });
  }
  const data = parsed.data;

  // 蜜罐命中：返回“成功”但不保存，避免机器人探测
  if (data.website) {
    return NextResponse.json({ ok: true, id: newReviewId() });
  }

  const ip = clientIp(req.headers);
  const ipHash = hashIp(ip);
  if (limiter.limited(ipHash)) {
    return NextResponse.json({ ok: false, message: "提交过于频繁，请稍后再试" }, { status: 429 });
  }

  // 待审核文件到上限就暂停接收，并在服务器日志里告警
  if (pendingQueueFull()) {
    console.error(`[feedback] 待审核文件已达上限（${PENDING_MAX_BYTES} 字节），暂停接收新反馈。请用 npm run moderate 处理积压。`);
    return NextResponse.json(
      { ok: false, message: "反馈队列已满，请稍后再试，或通过联系方式页面的邮箱提交。" },
      { status: 503 },
    );
  }

  const id = newReviewId();
  try {
    appendPending({
      id,
      kind: data.kind,
      targetType: data.targetType,
      targetId: data.targetId,
      content: data.content,
      contact: data.contact || null,
      displayName: data.displayName || null,
      status: "pending",
      createdAt: new Date().toISOString(),
      ipHash,
      userAgent: req.headers.get("user-agent")?.slice(0, 200) ?? null,
    });
  } catch (err) {
    console.error("[feedback] 无法写入反馈文件：", err);
    return NextResponse.json(
      { ok: false, message: "反馈服务暂不可用（存储不可写）。请通过联系方式页面的邮箱提交。" },
      { status: 503 },
    );
  }

  return NextResponse.json({ ok: true, id });
}

export function GET() {
  return NextResponse.json({ ok: false, message: "Method not allowed" }, { status: 405 });
}
