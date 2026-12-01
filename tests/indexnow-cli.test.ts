/**
 * scripts/indexnow.ts 的命令行行为。
 * 审计 BG-01：默认环境下 CLI 读不到 .env.production.local 里的配置，直接拒绝运行；
 * 审计 BG-04：只按单条更新记录提交会漏掉 sitemap 里 31/76 个 URL，所以加了 --sitemap 和 --since。
 * 用例在系统临时目录里放假的 .env、更新记录和 sitemap，子进程的工作目录指向那里，不读写项目自己的数据。
 *
 * 不联网（审计复核 R1-05）：只靠 --dry-run 不够，万一 dry-run 的处理坏了，每次跑测试都会拿测试密钥向真实的 IndexNow 端点提交。
 * 所以每个子进程都先加载 tests/helpers/block-network.mjs（经 NODE_OPTIONS 的 --import），fetch 与 node:http(s) 一调用就抛错；
 * 每次运行都检查输出里没有只有真正提交后才会打印的「IndexNow 响应」。不带 --dry-run 的运行，先确认拦截在子进程里生效才会执行。
 * 运行：npx tsx --test tests/indexnow-cli.test.ts
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { INDEXNOW_ENDPOINT } from "../lib/indexnow";
// 拦截模块抛出的错误以它开头。导入时这个模块也在测试进程本身生效：测试进程同样发不出请求
import { BLOCKED_MESSAGE } from "./helpers/block-network.mjs";

const ROOT = process.cwd();
/** 项目自己装的 tsx（按它的 exports 解析，不写死内部路径） */
const TSX_CLI = createRequire(path.join(ROOT, "package.json")).resolve("tsx/cli");
const SCRIPT = path.join(ROOT, "scripts", "indexnow.ts");
const FAKE_KEY = "fixture-key-0001abcd";
/** 子进程预加载的拦截模块；Windows 上 --import 只认 file:// URL，不认盘符开头的路径 */
const BLOCK_NETWORK = pathToFileURL(path.join(ROOT, "tests", "helpers", "block-network.mjs")).href;
/** 只有真正发出提交、收到响应之后，脚本才会打印这几个字 */
const SUBMIT_RESPONSE = "IndexNow 响应";
/** 本机地址（端口 9 通常没有服务监听）：拦截万一没有生效，请求也只发到本机，不会连到外网 */
const LOCAL_SITEMAP_URL = "http://127.0.0.1:9/sitemap.xml";

const CHANGELOG = [
  { id: "2026-11-19-new-guide", date: "2026-11-19", type: "content", summary: "测试", affectedPaths: ["/", "/guides/new/"], indexNowSubmitted: false, indexNowSubmittedAt: null },
  { id: "2026-11-18-brand", date: "2026-11-18", type: "data", summary: "测试", affectedPaths: ["/", "/brands/x/", "/api/hidden/"], indexNowSubmitted: false, indexNowSubmittedAt: null },
  { id: "2026-11-12-launch", date: "2026-11-12", type: "site", summary: "测试", affectedPaths: ["/guides/old/"], indexNowSubmitted: false, indexNowSubmittedAt: null },
];

const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>https://jichangbijiao.com/</loc><lastmod>2026-11-19</lastmod></url>
<url><loc>https://jichangbijiao.com/guides/new/</loc><lastmod>2026-11-18</lastmod></url>
<url><loc>https://jichangbijiao.com/guides/old/</loc><lastmod>2026-11-12</lastmod></url>
<url><loc>https://jichangbijiao.com/speedtests/record-a/</loc></url>
</urlset>
`;

let dir = "";
let changelogBefore = "";

before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "jcbj-indexnow-"));
  const files: Record<string, string> = {
    // 开发配置是 localhost：如果脚本还按开发模式加载，就会因为不是 https 而拒绝运行
    ".env.development": "NEXT_PUBLIC_SITE_ENV=development\nNEXT_PUBLIC_SITE_URL=http://localhost:3000\n",
    ".env.production.local": `NEXT_PUBLIC_SITE_ENV=production\nNEXT_PUBLIC_SITE_URL=https://jichangbijiao.com\nINDEXNOW_KEY=${FAKE_KEY}\n`,
    "data/changelog.json": `${JSON.stringify(CHANGELOG, null, 2)}\n`,
    "sitemap-local.xml": SITEMAP,
    ".next/server/app/sitemap.xml.body": SITEMAP,
  };
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content, "utf8");
  }
  changelogBefore = fs.readFileSync(path.join(dir, "data", "changelog.json"), "utf8");
});

after(() => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

/**
 * 起一个子进程运行脚本。不导出任何环境变量（去掉开发者 shell 里可能有的相关变量），只靠 .env 文件；
 * NODE_OPTIONS 加上拦截模块，tsx 再起的子进程也继承它，脚本运行之前网络请求就已经被换掉。
 */
function spawnCli(args: string[]) {
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(NODE_ENV|INDEXNOW_|NEXT_PUBLIC_|__NEXT_)/.test(k)) continue;
    env[k] = v;
  }
  env.NODE_OPTIONS = [process.env.NODE_OPTIONS, `--import=${BLOCK_NETWORK}`].filter(Boolean).join(" ");
  return spawnSync(process.execPath, [TSX_CLI, SCRIPT, ...args], { cwd: dir, env: env as NodeJS.ProcessEnv, encoding: "utf8" });
}

let blockConfirmed = false;

/**
 * 确认拦截在子进程里生效：让脚本去读一个本机地址的 sitemap（--dry-run 也会去读），报错必须来自拦截模块。
 * 没加载拦截模块时，报错会是本机拒绝连接的 fetch failed，这里就失败。只需确认一次。
 */
function assertNetworkBlocked(): void {
  if (blockConfirmed) return;
  const r = spawnCli(["--dry-run", "--sitemap", LOCAL_SITEMAP_URL]);
  assert.equal(r.status, 1, r.stdout);
  assert.ok(r.stderr.includes(`${BLOCKED_MESSAGE}：fetch(${LOCAL_SITEMAP_URL})`), `子进程没有加载 tests/helpers/block-network.mjs：\n${r.stderr}`);
  blockConfirmed = true;
}

function run(...args: string[]) {
  // 不带 --dry-run 的命令会走到真正的提交：先确认拦截生效，再运行
  if (!args.includes("--dry-run")) assertNetworkBlocked();
  const r = spawnCli(args);
  assert.ok(!r.stdout.includes(FAKE_KEY) && !r.stderr.includes(FAKE_KEY), "输出里不能出现密钥");
  assert.ok(!r.stdout.includes(SUBMIT_RESPONSE), `输出里出现了真正提交后才有的「${SUBMIT_RESPONSE}」：\n${r.stdout}`);
  return r;
}

/** dry-run 列出的 URL */
const listed = (stdout: string) =>
  stdout
    .split(/\r?\n/)
    .filter((l) => l.startsWith("  https://"))
    .map((l) => l.trim());

describe("scripts/indexnow.ts --dry-run", () => {
  it("--since：不导出环境变量也能运行，收集该日期及之后全部更新记录的路径（去重，跳过 /api/）", () => {
    const r = run("--dry-run", "--since", "2026-11-18");
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(listed(r.stdout), ["https://jichangbijiao.com/", "https://jichangbijiao.com/guides/new/", "https://jichangbijiao.com/brands/x/"]);
    assert.match(r.stdout, /2026-11-18 及之后的 2 条更新记录/);
    assert.match(r.stdout, /2026-11-19-new-guide、2026-11-18-brand/);
  });

  it("--sitemap <本地文件>：列出 sitemap 里的全部 URL", () => {
    const r = run("--dry-run", "--sitemap", "sitemap-local.xml");
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(listed(r.stdout), [
      "https://jichangbijiao.com/",
      "https://jichangbijiao.com/guides/new/",
      "https://jichangbijiao.com/guides/old/",
      "https://jichangbijiao.com/speedtests/record-a/",
    ]);
  });

  it("--sitemap 不给参数时读构建产物；加 --since 按 lastmod 过滤，没有 lastmod 的只计数", () => {
    const r = run("--dry-run", "--sitemap", "--since", "2026-11-18");
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /构建产物/);
    assert.deepEqual(listed(r.stdout), ["https://jichangbijiao.com/", "https://jichangbijiao.com/guides/new/"]);
    assert.match(r.stdout, /另有 1 个没有可用的 lastmod/);
  });

  it("原有的 --paths 与 --changelog 照常可用：--paths 保持顺序、补齐开头的 /、绝对 URL 换成站内路径", () => {
    const byPaths = run("--dry-run", "--paths", "/", "guides/glossary/", "https://jichangbijiao.com/pricing/", "/api/feedback/", "/");
    assert.equal(byPaths.status, 0, byPaths.stderr);
    assert.deepEqual(listed(byPaths.stdout), ["https://jichangbijiao.com/", "https://jichangbijiao.com/guides/glossary/", "https://jichangbijiao.com/pricing/"]);
    const byChangelog = run("--dry-run", "--changelog", "2026-11-18-brand");
    assert.equal(byChangelog.status, 0, byChangelog.stderr);
    assert.deepEqual(listed(byChangelog.stdout), ["https://jichangbijiao.com/", "https://jichangbijiao.com/brands/x/"]);
  });

  it("来源冲突或日期不合法时拒绝运行；dry-run 从不改写更新记录", () => {
    const conflict = run("--dry-run", "--since", "2026-11-18", "--paths", "/");
    assert.equal(conflict.status, 1);
    assert.match(conflict.stderr, /只能来自一种来源/);
    const badDate = run("--dry-run", "--since", "2026-02-30");
    assert.equal(badDate.status, 1);
    assert.match(badDate.stderr, /YYYY-MM-DD/);
    assert.equal(fs.readFileSync(path.join(dir, "data", "changelog.json"), "utf8"), changelogBefore);
  });
});

describe("测试里不联网（审计复核 R1-05）", () => {
  it("子进程预加载了拦截模块：脚本要读 http 地址的 sitemap 时，请求在发出之前就报错", () => {
    const r = run("--dry-run", "--sitemap", LOCAL_SITEMAP_URL);
    assert.equal(r.status, 1);
    assert.ok(r.stderr.includes(`${BLOCKED_MESSAGE}：fetch(${LOCAL_SITEMAP_URL})`), r.stderr);
    assert.deepEqual(listed(r.stdout), []);
  });

  it("即使不加 --dry-run，提交请求也发不出去：脚本报错退出，没有「IndexNow 响应」，更新记录不变", () => {
    // run() 不带 --dry-run 时会先确认拦截生效（assertNetworkBlocked），才真正运行；
    // 加 --skip-verify 跳过密钥文件校验，直接走到向 IndexNow 端点提交那一步
    const r = run("--skip-verify", "--changelog", "2026-11-18-brand");
    assert.equal(r.status, 1);
    assert.match(r.stdout, /来源：更新记录 2026-11-18-brand/);
    assert.ok(r.stderr.includes(`${BLOCKED_MESSAGE}：fetch(${INDEXNOW_ENDPOINT})`), r.stderr);
    assert.equal(fs.readFileSync(path.join(dir, "data", "changelog.json"), "utf8"), changelogBefore);
  });

  it("正式提交前先校验密钥文件：校验失败就退出，不请求 IndexNow 端点，更新记录不变（审计 BG-11）", () => {
    const r = run("--changelog", "2026-11-18-brand");
    assert.equal(r.status, 1);
    assert.ok(r.stderr.includes("密钥文件校验没有通过"), r.stderr);
    // 校验时请求的是密钥文件；打印出来的地址里密钥已被替换
    assert.ok(r.stderr.includes(`${BLOCKED_MESSAGE}：fetch(https://jichangbijiao.com/<INDEXNOW_KEY>.txt)`), r.stderr);
    assert.ok(!r.stderr.includes(`fetch(${INDEXNOW_ENDPOINT})`), r.stderr);
    assert.equal(fs.readFileSync(path.join(dir, "data", "changelog.json"), "utf8"), changelogBefore);
  });
});
