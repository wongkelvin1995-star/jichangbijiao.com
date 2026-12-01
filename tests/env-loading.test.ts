/**
 * 脚本的环境变量加载（scripts/env.mjs）与构建前的密钥文件生成（scripts/write-indexnow-key.mjs）。
 * 审计 BG-01：原来的加载器在 NODE_ENV 未设置时只读 .env.development，从不读 .env.<mode>.local，
 * 写在 .env.production.local 的 INDEXNOW_KEY 永远读不到，构建不生成 public/<key>.txt。
 * 站长 2026-11-26 决定（决定 8）：生产构建（NEXT_PUBLIC_SITE_ENV=production）读不到 INDEXNOW_KEY 时报错并中止构建；
 * 审计 BG-11：清理旧密钥文件时只删内容与文件名相同的 .txt，security.txt 这类手工放的文件保留。
 * 每个用例都在系统临时目录里放假的 .env 文件，用子进程运行（工作目录指向临时目录），不碰项目自己的 public/。
 * 运行：npx tsx --test tests/env-loading.test.ts
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const ENV_MODULE = pathToFileURL(path.join(ROOT, "scripts", "env.mjs")).href;
const KEY_SCRIPT = path.join(ROOT, "scripts", "write-indexnow-key.mjs");
/** 测试用的假密钥（合法格式） */
const FAKE_KEY = "fixture-key-0001abcd";

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

/** 建一个临时“项目根目录”，写入给定的 .env 文件 */
function fixture(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jcbj-env-"));
  tempDirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content, "utf8");
  }
  return dir;
}

/** 子进程的环境：去掉开发者 shell 里可能有的相关变量，再加上用例指定的（NODE_ENV 也可能被去掉，所以要断言类型） */
function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(NODE_ENV|INDEXNOW_|NEXT_PUBLIC_|__NEXT_|ONLY_)/.test(k)) continue;
    env[k] = v;
  }
  return { ...env, ...extra } as NodeJS.ProcessEnv;
}

/** 在 cwd 里加载 env.mjs，返回 loadEnv() 的结果和几个变量 */
function probe(cwd: string, extraEnv: Record<string, string> = {}) {
  const code = [
    `const { loadEnv } = await import(${JSON.stringify(ENV_MODULE)});`,
    "const r = loadEnv();",
    "const pick = (k) => process.env[k] ?? null;",
    "console.log(JSON.stringify({ ...r, url: pick('NEXT_PUBLIC_SITE_URL'), key: pick('INDEXNOW_KEY'), dev: pick('ONLY_DEV'), devLocal: pick('ONLY_DEV_LOCAL'), prod: pick('ONLY_PROD'), local: pick('ONLY_LOCAL'), base: pick('ONLY_BASE') }));",
  ].join("\n");
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd, env: childEnv(extraEnv), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim()) as {
    mode: string;
    files: string[];
    url: string | null;
    key: string | null;
    dev: string | null;
    devLocal: string | null;
    prod: string | null;
    local: string | null;
    base: string | null;
  };
}

/** 和 next build 一样的四层文件，外加开发用的两层 */
const ALL_FILES = {
  ".env.development": "NEXT_PUBLIC_SITE_URL=http://localhost:3000\nONLY_DEV=1\n",
  ".env.development.local": "NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3001\nONLY_DEV_LOCAL=1\n",
  ".env.production.local": `NEXT_PUBLIC_SITE_ENV=production\nNEXT_PUBLIC_SITE_URL=https://jichangbijiao.com\nINDEXNOW_KEY=${FAKE_KEY}\n`,
  ".env.local": "NEXT_PUBLIC_SITE_URL=https://local.example\nONLY_LOCAL=1\n",
  ".env.production": "NEXT_PUBLIC_SITE_URL=https://wrong.example\nONLY_PROD=1\n",
  ".env": "NEXT_PUBLIC_SITE_URL=https://base.example\nONLY_BASE=1\n",
};

describe("scripts/env.mjs：与 next build 相同的加载规则", () => {
  it("NODE_ENV 未设置时按生产构建加载：.env.production.local 优先，不读 .env.development*", () => {
    const r = probe(fixture(ALL_FILES));
    assert.equal(r.mode, "production");
    assert.deepEqual(r.files, [".env.production.local", ".env.local", ".env.production", ".env"]);
    assert.equal(r.url, "https://jichangbijiao.com");
    assert.equal(r.key, FAKE_KEY);
    assert.equal(r.dev, null);
    assert.equal(r.devLocal, null);
    // 低优先级文件里独有的变量照样读到
    assert.equal(r.local, "1");
    assert.equal(r.prod, "1");
    assert.equal(r.base, "1");
  });

  it("只有 .env.production.local 时也能读到密钥（本机的实际情况）", () => {
    const r = probe(fixture({ ".env.development": ALL_FILES[".env.development"], ".env.production.local": ALL_FILES[".env.production.local"] }));
    assert.deepEqual(r.files, [".env.production.local"]);
    assert.equal(r.key, FAKE_KEY);
    assert.equal(r.url, "https://jichangbijiao.com");
  });

  it("shell / 托管平台里已设置的变量优先，文件不会覆盖", () => {
    const r = probe(fixture(ALL_FILES), { NEXT_PUBLIC_SITE_URL: "https://from-shell.example" });
    assert.equal(r.url, "https://from-shell.example");
    assert.equal(r.key, FAKE_KEY);
  });

  it("NODE_ENV=development 时按开发模式加载，不读生产文件", () => {
    const r = probe(fixture(ALL_FILES), { NODE_ENV: "development" });
    assert.equal(r.mode, "development");
    assert.deepEqual(r.files, [".env.development.local", ".env.local", ".env.development", ".env"]);
    assert.equal(r.url, "http://127.0.0.1:3001");
    assert.equal(r.key, null);
    assert.equal(r.prod, null);
  });
});

describe("scripts/write-indexnow-key.mjs：构建前生成密钥文件", () => {
  function runKeyScript(cwd: string, extraEnv: Record<string, string> = {}) {
    return spawnSync(process.execPath, [KEY_SCRIPT], { cwd, env: childEnv(extraEnv), encoding: "utf8" });
  }
  const txtFiles = (dir: string) => (fs.existsSync(path.join(dir, "public")) ? fs.readdirSync(path.join(dir, "public")).filter((f) => f.endsWith(".txt")) : []);

  it("密钥只写在 .env.production.local：生成 public/<key>.txt，内容等于密钥；旧密钥文件被清理；日志不出现密钥", () => {
    const dir = fixture({
      ".env.development": ALL_FILES[".env.development"],
      ".env.production.local": ALL_FILES[".env.production.local"],
      "public/old-key-12345678.txt": "old-key-12345678",
      "public/brand-icons/a.webp": "x",
    });
    const r = runKeyScript(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(txtFiles(dir), [`${FAKE_KEY}.txt`]);
    assert.equal(fs.readFileSync(path.join(dir, "public", `${FAKE_KEY}.txt`), "utf8"), FAKE_KEY);
    assert.ok(fs.existsSync(path.join(dir, "public", "brand-icons", "a.webp")));
    assert.match(r.stdout, /已生成密钥文件/);
    assert.match(r.stdout, /读取了 \.env\.production\.local/);
    assert.ok(!r.stdout.includes(FAKE_KEY) && !r.stderr.includes(FAKE_KEY), "日志里不能出现密钥");
  });

  it("生产构建（NEXT_PUBLIC_SITE_ENV=production）缺少密钥：报错并中止构建（退出码 1），不生成文件", () => {
    const dir = fixture({ ".env.production": "NEXT_PUBLIC_SITE_ENV=production\nNEXT_PUBLIC_SITE_URL=https://jichangbijiao.com\n" });
    const r = runKeyScript(dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /没有读到 INDEXNOW_KEY/);
    assert.match(r.stderr, /构建中止/);
    assert.deepEqual(txtFiles(dir), []);
  });

  it("清理旧密钥文件时只删内容与文件名相同的 .txt：security.txt 保留", () => {
    const securityTxt = "Contact: mailto:security@example.com\n";
    const dir = fixture({
      ".env.production.local": ALL_FILES[".env.production.local"],
      "public/security.txt": securityTxt,
      "public/old-key-12345678.txt": "old-key-12345678",
    });
    const r = runKeyScript(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(txtFiles(dir).sort(), ["security.txt", `${FAKE_KEY}.txt`].sort());
    assert.equal(fs.readFileSync(path.join(dir, "public", "security.txt"), "utf8"), securityTxt);
  });

  it("非生产构建缺少密钥：只提示跳过，不报警告", () => {
    const dir = fixture({ ".env.development": ALL_FILES[".env.development"] });
    const r = runKeyScript(dir);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /跳过密钥文件生成/);
    assert.doesNotMatch(r.stderr, /警告/);
    assert.deepEqual(txtFiles(dir), []);
  });

  it("密钥格式不合法时构建中止", () => {
    const dir = fixture({ ".env.production.local": "INDEXNOW_KEY=bad key!\n" });
    const r = runKeyScript(dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /不合法/);
    assert.deepEqual(txtFiles(dir), []);
  });
});
