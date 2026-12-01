/**
 * 受保护的 IndexNow 提交端点 app/api/indexnow/route.ts（站长 2026-11-26 决定 8，审计 SC-07、BG-11）：
 *  - 令牌没设置、太短、与公开的密钥相同时端点关闭；令牌不对、没有 Bearer 前缀或为空，返回与关闭时完全相同的 404；
 *  - 日志里不出现令牌；同一个 IP 10 分钟内第 11 次请求返回 429；
 *  - 只提交 sitemap 里的页面，其余放进 skipped；先确认密钥文件，再请求 IndexNow 端点；
 *  - 密钥文件不对时不提交（502）；提交出错时只返回通用说明（500），服务器日志里去掉密钥与令牌。
 * 测试里不联网：先加载 tests/helpers/block-network.mjs，fetch 一调用就抛错；需要网络的用例用 mock 换掉 fetch，用完恢复。
 * 运行：npx tsx --test tests/indexnow-route.test.ts
 */
import "./helpers/block-network.mjs";

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { afterEach, describe, it, mock } from "node:test";

import type * as RouteModule from "../app/api/indexnow/route";
import { INDEXNOW_ENDPOINT } from "../lib/indexnow";

// lib/site.ts 在加载时读取环境变量：先设成生产环境，再加载路由
process.env.NEXT_PUBLIC_SITE_ENV = "production";
process.env.NEXT_PUBLIC_SITE_URL = "https://jichangbijiao.com";

// 路由经由 app/sitemap.ts 读数据，lib/data.ts 第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { POST } = localRequire("../app/api/indexnow/route") as typeof RouteModule;

/** 测试用的假密钥与假令牌（合法格式），不是任何真实配置 */
const KEY = "fixture-key-0001abcd";
const TOKEN = "fixture-admin-token-0123456789abcdef0123456789ab";
const SITE = "https://jichangbijiao.com";
const KEY_FILE_URL = `${SITE}/${KEY}.txt`;

let ipCounter = 0;
/** 每个请求默认用不同的 IP，免得互相占用限流名额 */
function request(options: { auth?: string | null; body?: unknown; ip?: string } = {}): Request {
  ipCounter += 1;
  const headers: Record<string, string> = { "content-type": "application/json", "x-real-ip": options.ip ?? `198.51.100.${ipCounter}` };
  if (options.auth) headers.authorization = options.auth;
  return new Request(`${SITE}/api/indexnow/`, {
    method: "POST",
    headers,
    body: JSON.stringify(options.body ?? { paths: ["/"] }),
  });
}

function setEnv(token: string | undefined, key: string | undefined = KEY) {
  if (token === undefined) delete process.env.INDEXNOW_ADMIN_TOKEN;
  else process.env.INDEXNOW_ADMIN_TOKEN = token;
  if (key === undefined) delete process.env.INDEXNOW_KEY;
  else process.env.INDEXNOW_KEY = key;
}

/** 所有 console 输出拼在一起，用来检查日志里有没有出现令牌或密钥 */
function logged(m: { mock: { calls: { arguments: unknown[] }[] } }): string {
  return m.mock.calls.map((c) => c.arguments.map(String).join(" ")).join("\n");
}

afterEach(() => {
  mock.restoreAll();
  delete process.env.INDEXNOW_ADMIN_TOKEN;
  delete process.env.INDEXNOW_KEY;
});

describe("端点关闭与令牌检查", () => {
  it("测试令牌是 48 个字符，与密钥不同", () => {
    assert.equal(TOKEN.length, 48);
    assert.notEqual(TOKEN, KEY);
  });

  it("没有设置令牌：404，端点关闭", async () => {
    setEnv(undefined);
    const res = await POST(request({ auth: `Bearer ${TOKEN}` }));
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { ok: false, message: "Not found" });
  });

  it("令牌少于 32 个字符：404，日志提示一次，不含令牌", async () => {
    const short = "x".repeat(31);
    setEnv(short);
    const warn = mock.method(console, "warn", () => {});
    const res = await POST(request({ auth: `Bearer ${short}` }));
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { ok: false, message: "Not found" });
    assert.equal(warn.mock.callCount(), 1);
    assert.ok(!logged(warn).includes(short), logged(warn));
    // 同样的配置再来一次：不再重复提示
    await POST(request({ auth: `Bearer ${short}` }));
    assert.equal(warn.mock.callCount(), 1);
  });

  it("令牌与公开的 INDEXNOW_KEY 相同：404", async () => {
    const sameAsKey = "fixture-key-same-as-token-0000000000000000";
    setEnv(sameAsKey, sameAsKey);
    mock.method(console, "warn", () => {});
    const res = await POST(request({ auth: `Bearer ${sameAsKey}` }));
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { ok: false, message: "Not found" });
  });

  it("令牌不对、没有 Bearer 前缀、为空：都返回与端点关闭时相同的 404，日志不含令牌", async () => {
    setEnv(undefined);
    const closed = await (await POST(request({ auth: `Bearer ${TOKEN}` }))).text();
    setEnv(TOKEN);
    const warn = mock.method(console, "warn", () => {});
    const attempts = [`Bearer ${TOKEN}x`, `Bearer ${TOKEN.slice(0, -1)}`, TOKEN, `Token ${TOKEN}`, "Bearer ", null];
    for (const auth of attempts) {
      const res = await POST(request({ auth }));
      assert.equal(res.status, 404, String(auth));
      assert.equal(await res.text(), closed, String(auth));
    }
    assert.ok(warn.mock.callCount() > 0);
    assert.ok(!logged(warn).includes(TOKEN.slice(0, 20)), logged(warn));
  });
});

describe("限流", () => {
  it("同一个 IP 10 分钟内第 11 次请求返回 429（失败的请求也计数）", async () => {
    setEnv(TOKEN);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      // 请求体不合法：前 10 次在校验请求体时就返回 400，不会去请求网络
      const res = await POST(request({ auth: `Bearer ${TOKEN}`, ip: "203.0.113.77", body: {} }));
      statuses.push(res.status);
    }
    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(400));
    assert.equal(statuses[10], 429);
  });
});

describe("提交", () => {
  /** 换掉 fetch：密钥文件返回 keyFileBody，IndexNow 端点按 endpoint 处理；记下请求顺序与提交的内容 */
  function mockFetch(keyFileBody: string, endpoint: () => Response) {
    const order: string[] = [];
    const posted: { urlList: string[] }[] = [];
    mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      order.push(url);
      if (url === KEY_FILE_URL) return new Response(keyFileBody, { status: 200 });
      if (url === INDEXNOW_ENDPOINT) {
        posted.push(JSON.parse(String(init?.body)) as { urlList: string[] });
        return endpoint();
      }
      throw new Error(`没有预料到的请求：${url}`);
    });
    return { order, posted };
  }

  it("只提交 sitemap 里的页面，其余放进 skipped；先确认密钥文件，再请求 IndexNow 端点", async () => {
    setEnv(TOKEN);
    const { order, posted } = mockFetch(KEY, () => new Response(null, { status: 202 }));
    const res = await POST(request({ auth: `Bearer ${TOKEN}`, body: { paths: ["/", "/pricing/", "/not-a-page/", "/api/feedback/"] } }));
    assert.equal(res.status, 200);
    const json = (await res.json()) as { ok: boolean; status: number; skipped: string[]; submitted: string[]; attempts: number };
    assert.equal(json.ok, true);
    assert.equal(json.status, 202);
    assert.deepEqual(json.skipped, ["/not-a-page/", "/api/feedback/"]);
    assert.deepEqual(json.submitted, [`${SITE}/`, `${SITE}/pricing/`]);
    assert.equal(json.attempts, 1);
    assert.equal(posted.length, 1);
    assert.deepEqual(posted[0].urlList, [`${SITE}/`, `${SITE}/pricing/`]);
    assert.deepEqual(order, [KEY_FILE_URL, INDEXNOW_ENDPOINT]);
  });

  it("请求的页面都不在 sitemap 里：400，不请求网络", async () => {
    setEnv(TOKEN);
    const { order } = mockFetch(KEY, () => new Response(null, { status: 202 }));
    const res = await POST(request({ auth: `Bearer ${TOKEN}`, body: { paths: ["/not-a-page/", "/api/feedback/"] } }));
    assert.equal(res.status, 400);
    assert.deepEqual(order, []);
  });

  it("密钥文件内容不对：502，不请求 IndexNow 端点，日志不含密钥", async () => {
    setEnv(TOKEN);
    const error = mock.method(console, "error", () => {});
    const { order, posted } = mockFetch("other", () => new Response(null, { status: 202 }));
    const res = await POST(request({ auth: `Bearer ${TOKEN}`, body: { paths: ["/"] } }));
    assert.equal(res.status, 502);
    assert.deepEqual(order, [KEY_FILE_URL]);
    assert.equal(posted.length, 0);
    assert.ok(!logged(error).includes(KEY), logged(error));
  });

  it("提交时出错：500，只返回通用说明；服务器日志里没有密钥和令牌", async () => {
    setEnv(TOKEN);
    const error = mock.method(console, "error", () => {});
    mockFetch(KEY, () => {
      throw new Error(`连接失败 key=${KEY} token=${TOKEN}`);
    });
    const res = await POST(request({ auth: `Bearer ${TOKEN}`, body: { paths: ["/"] } }));
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { ok: false, message: "提交失败，详情见服务器日志" });
    const text = logged(error);
    assert.ok(text.includes("提交失败"), text);
    assert.ok(!text.includes(KEY) && !text.includes(TOKEN), text);
  });
});
