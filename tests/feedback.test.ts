/**
 * 读者反馈接口的防滥用（审计 SC-02）：
 *  - 限流按 X-Real-IP 或 X-Forwarded-For 的最后一跳计数，伪造第一个值绕不过去；
 *  - 计数表会清掉过期的键，键数有上限；
 *  - 请求体超过 16 KB 返回 413（看 Content-Length，读的时候也累计），不是 JSON 返回 415，Origin 不是本站返回 403；
 *  - 待审核文件到上限后返回 503；校验、蜜罐与成功响应保持原样。
 * 所有写入都指向系统临时目录（FEEDBACK_DATA_DIR），不碰项目的 data/。
 * 运行：npx tsx --test tests/feedback.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it, mock } from "node:test";

import { GET, POST } from "../app/api/feedback/route";
import {
  clientIp,
  createRateLimiter,
  feedbackDir,
  hashIp,
  PENDING_MAX_BYTES,
  pendingFile,
  pendingQueueFull,
  readJsonl,
  type PendingReview,
} from "../lib/feedback-store";
import { SITE_URL } from "../lib/site";

// feedbackDir() 每次调用时才读环境变量，所以在这里改就能让路由写进临时目录
const TEMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "jcbj-feedback-"));
const ORIGINAL_DIR = process.env.FEEDBACK_DATA_DIR;
process.env.FEEDBACK_DATA_DIR = TEMP_ROOT;
after(() => {
  if (ORIGINAL_DIR === undefined) delete process.env.FEEDBACK_DATA_DIR;
  else process.env.FEEDBACK_DATA_DIR = ORIGINAL_DIR;
  fs.rmSync(TEMP_ROOT, { recursive: true, force: true });
});

/** 换一个空的临时反馈目录 */
function freshDataDir(): string {
  const dir = fs.mkdtempSync(path.join(TEMP_ROOT, "case-"));
  process.env.FEEDBACK_DATA_DIR = dir;
  return dir;
}

const ENDPOINT = "http://localhost:3001/api/feedback/";
const VALID = { kind: "feedback", targetType: "site", targetId: "home", content: "自动化测试：这条反馈只用来验证接口。", consent: true };
/** 与 route.ts 的 MAX_BODY_BYTES 一致 */
const LIMIT = 16 * 1024;

let ipSeq = 0;
/** 每个用例换一个文档专用网段（RFC 5737）的地址，互不占用限流额度 */
function nextIp(): string {
  ipSeq += 1;
  return `198.51.100.${ipSeq}`;
}

function feedbackRequest({ body = JSON.stringify(VALID), headers = {} }: { body?: BodyInit; headers?: Record<string, string> } = {}): Request {
  return new Request(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
    duplex: "half",
  } as RequestInit);
}

async function readJson(res: Response) {
  return (await res.json()) as { ok: boolean; message?: string; id?: string };
}

const pendingRows = () => readJsonl<PendingReview>(pendingFile());

/** 把合法的 JSON 用尾部空格补到正好 bytes 字节（JSON.parse 允许尾部空白） */
function paddedJson(bytes: number): string {
  const json = JSON.stringify(VALID);
  return json + " ".repeat(bytes - Buffer.byteLength(json));
}

describe("测试环境", () => {
  it("反馈只写进系统临时目录，不碰项目的 data/", () => {
    freshDataDir();
    assert.ok(feedbackDir().startsWith(TEMP_ROOT));
    assert.ok(!pendingFile().startsWith(path.join(process.cwd(), "data")));
  });
});

describe("clientIp：限流用的 IP", () => {
  it("优先取代理写入的 X-Real-IP", () => {
    const h = new Headers({ "x-real-ip": "203.0.113.5", "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    assert.equal(clientIp(h), "203.0.113.5");
  });

  it("没有 X-Real-IP 时取 X-Forwarded-For 的最后一跳，不取客户端自带的第一个值", () => {
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 10.0.0.2, 203.0.113.9" })), "203.0.113.9");
    assert.equal(clientIp(new Headers({ "x-forwarded-for": " 6.6.6.6 ,203.0.113.9 , " })), "203.0.113.9");
  });

  it("X-Real-IP 为空时退回 X-Forwarded-For；两者都没有时为 unknown", () => {
    assert.equal(clientIp(new Headers({ "x-real-ip": "  ", "x-forwarded-for": "203.0.113.9" })), "203.0.113.9");
    assert.equal(clientIp(new Headers()), "unknown");
  });
});

describe("createRateLimiter：滑动窗口，计数表有上限", () => {
  it("窗口内放行 max 次后拒绝；被拒的请求不计数，最早一次过期后又能放行", () => {
    const limiter = createRateLimiter({ windowMs: 1000, max: 2, maxKeys: 10 });
    assert.equal(limiter.limited("a", 0), false);
    assert.equal(limiter.limited("a", 100), false);
    assert.equal(limiter.limited("a", 200), true);
    assert.equal(limiter.limited("a", 900), true);
    // 0 时刻那次已过期，只剩 100 时刻一次
    assert.equal(limiter.limited("a", 1000), false);
    assert.equal(limiter.limited("a", 1050), true);
  });

  it("过期的键在后续请求时被清掉", () => {
    const limiter = createRateLimiter({ windowMs: 1000, max: 5, maxKeys: 100 });
    limiter.limited("a", 0);
    limiter.limited("b", 500);
    assert.equal(limiter.size, 2);
    limiter.limited("c", 1200); // a 已过期，b 还没有
    assert.equal(limiter.size, 2);
    limiter.limited("c", 1600); // b 也过期了
    assert.equal(limiter.size, 1);
    limiter.limited("d", 5000); // c 过期
    assert.equal(limiter.size, 1);
  });

  it("键数到上限时淘汰最久没有放行的键；刚放行过的键排到最后，不会先被淘汰", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2, maxKeys: 3 });
    limiter.limited("a", 0);
    limiter.limited("b", 1);
    limiter.limited("c", 2);
    limiter.limited("a", 3); // a 移到最后
    limiter.limited("d", 4); // 淘汰 b
    assert.equal(limiter.size, 3);
    assert.equal(limiter.limited("a", 5), true, "a 仍在计数表里，已用满 2 次");
    assert.equal(limiter.limited("b", 6), false, "b 已被淘汰，重新计数");
    assert.equal(limiter.size, 3);
  });

  it("大量不同的键涌入时，计数表始终不超过上限", () => {
    const limiter = createRateLimiter({ windowMs: 600_000, max: 5, maxKeys: 100 });
    let largest = 0;
    for (let i = 0; i < 10_000; i++) {
      limiter.limited(`k${i}`, i);
      largest = Math.max(largest, limiter.size);
    }
    assert.equal(largest, 100);
  });
});

describe("pendingQueueFull：待审核文件上限", () => {
  it("文件不存在时没满；到上限才算满", () => {
    freshDataDir();
    assert.equal(pendingQueueFull(), false);
    fs.writeFileSync(pendingFile(), "");
    fs.truncateSync(pendingFile(), PENDING_MAX_BYTES - 1);
    assert.equal(pendingQueueFull(), false);
    fs.truncateSync(pendingFile(), PENDING_MAX_BYTES);
    assert.equal(pendingQueueFull(), true);
  });
});

describe("POST：Content-Type 必须是 JSON（415）", () => {
  it("没有 Content-Type、text/plain、表单编码都返回 415，不写文件", async () => {
    freshDataDir();
    const json = JSON.stringify(VALID);
    const noType = new Request(ENDPOINT, { method: "POST", headers: { "x-real-ip": nextIp() }, body: new TextEncoder().encode(json) });
    assert.equal(noType.headers.get("content-type"), null);
    assert.equal((await POST(noType)).status, 415);
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x"]) {
      const res = await POST(feedbackRequest({ headers: { "content-type": type, "x-real-ip": nextIp() } }));
      assert.equal(res.status, 415, type);
    }
    assert.equal(fs.existsSync(pendingFile()), false);
  });

  it("application/json 带 charset 参数照常受理", async () => {
    freshDataDir();
    const res = await POST(feedbackRequest({ headers: { "content-type": "Application/JSON; charset=utf-8", "x-real-ip": nextIp() } }));
    assert.equal(res.status, 200);
  });
});

describe("POST：Origin 必须是本站（403）", () => {
  it("外站、形似本站的域名和 null 一律 403，不写文件", async () => {
    freshDataDir();
    for (const origin of ["https://evil.example", `https://${new URL(SITE_URL).host}.evil.example`, "null"]) {
      const res = await POST(feedbackRequest({ headers: { origin, "x-real-ip": nextIp() } }));
      assert.equal(res.status, 403, origin);
    }
    assert.equal(fs.existsSync(pendingFile()), false);
  });

  it("与 NEXT_PUBLIC_SITE_URL 同源、与请求 Host 同主机，或不带 Origin（脚本）都放行", async () => {
    freshDataDir();
    const site = await POST(feedbackRequest({ headers: { origin: new URL(SITE_URL).origin, "x-real-ip": nextIp() } }));
    assert.equal(site.status, 200);
    const sameHost = await POST(feedbackRequest({ headers: { origin: "http://127.0.0.1:3001", host: "127.0.0.1:3001", "x-real-ip": nextIp() } }));
    assert.equal(sameHost.status, 200);
    const noOrigin = await POST(feedbackRequest({ headers: { "x-real-ip": nextIp() } }));
    assert.equal(noOrigin.status, 200);
    assert.equal(pendingRows().length, 3);
  });
});

describe("POST：请求体上限 16 KB（413）", () => {
  it("Content-Length 声明超过 16 KB：直接 413，一个字节都不读", async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulls += 1;
          controller.enqueue(new TextEncoder().encode(JSON.stringify(VALID)));
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    const res = await POST(feedbackRequest({ body, headers: { "content-length": String(LIMIT + 1), "x-real-ip": nextIp() } }));
    assert.equal(res.status, 413);
    assert.equal(pulls, 0);
  });

  it("没有 Content-Length 或声明不实时，读的时候累计，超过就 413", async () => {
    freshDataDir();
    const big = paddedJson(LIMIT + 1);
    assert.equal((await POST(feedbackRequest({ body: big, headers: { "x-real-ip": nextIp() } }))).status, 413);
    const understated = await POST(feedbackRequest({ body: big, headers: { "content-length": "100", "x-real-ip": nextIp() } }));
    assert.equal(understated.status, 413);
    assert.equal(fs.existsSync(pendingFile()), false);
  });

  it("很长的流式请求体：读到 16 KB 出头就停，不会全部读完", { timeout: 10_000 }, async () => {
    let produced = 0;
    const total = 1024 * 1024;
    const chunk = new Uint8Array(1024).fill(0x20);
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (produced >= total) {
          controller.close();
          return;
        }
        produced += chunk.byteLength;
        controller.enqueue(chunk);
      },
    });
    const res = await POST(feedbackRequest({ body, headers: { "x-real-ip": nextIp() } }));
    assert.equal(res.status, 413);
    assert.ok(produced <= LIMIT + 4 * 1024, `只应读到 16 KB 出头，实际产生了 ${produced} 字节`);
  });

  it("正好 16 KB 仍然受理", async () => {
    freshDataDir();
    const body = paddedJson(LIMIT);
    assert.equal(Buffer.byteLength(body), LIMIT);
    const res = await POST(feedbackRequest({ body, headers: { "x-real-ip": nextIp() } }));
    assert.equal(res.status, 200);
  });
});

describe("POST：伪造 X-Forwarded-For 绕不过限流（429）", () => {
  it("没有 X-Real-IP 时按最后一跳计数：每次换第一个值，第 6、7 次仍是 429，ipHash 也取最后一跳", async () => {
    freshDataDir();
    const proxyHop = "203.0.113.77";
    const statuses: number[] = [];
    for (let i = 1; i <= 7; i++) {
      const res = await POST(feedbackRequest({ headers: { "x-forwarded-for": `10.9.8.${i}, ${proxyHop}` } }));
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429]);
    const rows = pendingRows();
    assert.equal(rows.length, 5);
    assert.ok(rows.every((r) => r.ipHash === hashIp(proxyHop)));
  });

  it("有 X-Real-IP 时以它为准，X-Forwarded-For 怎么换都没用；别的 IP 不受影响", async () => {
    freshDataDir();
    const realIp = nextIp();
    const statuses: number[] = [];
    for (let i = 1; i <= 6; i++) {
      const res = await POST(feedbackRequest({ headers: { "x-real-ip": realIp, "x-forwarded-for": `172.16.0.${i}` } }));
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
    assert.ok(pendingRows().every((r) => r.ipHash === hashIp(realIp)));
    const other = await POST(feedbackRequest({ headers: { "x-real-ip": nextIp(), "x-forwarded-for": "172.16.0.1" } }));
    assert.equal(other.status, 200);
  });
});

describe("POST：待审核文件到上限（503）", () => {
  it("返回 503 并在服务器日志告警，文件不再变大", async () => {
    freshDataDir();
    fs.writeFileSync(pendingFile(), "");
    fs.truncateSync(pendingFile(), PENDING_MAX_BYTES);
    const logged = mock.method(console, "error", () => {});
    try {
      const res = await POST(feedbackRequest({ headers: { "x-real-ip": nextIp() } }));
      assert.equal(res.status, 503);
      assert.match((await readJson(res)).message ?? "", /队列已满/);
      assert.equal(logged.mock.callCount(), 1);
      assert.match(String(logged.mock.calls[0].arguments[0]), /待审核文件已达上限/);
    } finally {
      logged.mock.restore();
    }
    assert.equal(fs.statSync(pendingFile()).size, PENDING_MAX_BYTES);
  });
});

describe("POST：校验、蜜罐与成功响应保持原样", () => {
  it("合法提交返回 { ok: true, id }，写入一条待审核记录", async () => {
    freshDataDir();
    const ip = nextIp();
    const res = await POST(feedbackRequest({ headers: { "x-real-ip": ip, "user-agent": "feedback-test" } }));
    assert.equal(res.status, 200);
    const json = await readJson(res);
    assert.equal(json.ok, true);
    assert.match(json.id ?? "", /^fb-\d{8}-[0-9a-f]{6}$/);
    const rows = pendingRows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, json.id);
    assert.equal(rows[0].status, "pending");
    assert.equal(rows[0].content, VALID.content);
    assert.equal(rows[0].contact, null);
    assert.equal(rows[0].ipHash, hashIp(ip));
    assert.equal(rows[0].userAgent, "feedback-test");
  });

  it("蜜罐命中：返回假成功，不写文件", async () => {
    freshDataDir();
    const res = await POST(feedbackRequest({ body: JSON.stringify({ ...VALID, website: "http://spam.example" }), headers: { "x-real-ip": nextIp() } }));
    assert.equal(res.status, 200);
    assert.equal((await readJson(res)).ok, true);
    assert.equal(fs.existsSync(pendingFile()), false);
  });

  it("字段校验和 JSON 解析失败仍是 400，文案不变", async () => {
    freshDataDir();
    const short = await POST(feedbackRequest({ body: JSON.stringify({ ...VALID, content: "太短" }), headers: { "x-real-ip": nextIp() } }));
    assert.equal(short.status, 400);
    assert.equal((await readJson(short)).message, "请至少填写 10 个字");
    const broken = await POST(feedbackRequest({ body: "{", headers: { "x-real-ip": nextIp() } }));
    assert.equal(broken.status, 400);
    assert.equal((await readJson(broken)).message, "请求格式错误");
    assert.equal(fs.existsSync(pendingFile()), false);
  });

  it("GET 仍返回 405", async () => {
    assert.equal(GET().status, 405);
  });
});
