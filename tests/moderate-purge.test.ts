/**
 * npm run moderate -- purge（隐私政策：待审核与已拒绝的反馈自提交之日起最多保存 180 天，审计 SC-03）：
 *  - 两类记录都按提交日期（createdAt）算，已拒绝的不按审核日期顺延；
 *  - 没有到期的记录时不改写文件（网站进程可能正在追加新反馈）。
 * 每个用例在系统临时目录里放假的反馈文件（FEEDBACK_DATA_DIR 指向那里），子进程的工作目录也是临时目录，不碰项目自己的 data/。
 * 运行：npx tsx --test tests/moderate-purge.test.ts
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

import type { PendingReview } from "../lib/feedback-store";

const ROOT = process.cwd();
/** 项目自己装的 tsx（按它的 exports 解析，不写死内部路径） */
const TSX_CLI = createRequire(path.join(ROOT, "package.json")).resolve("tsx/cli");
const SCRIPT = path.join(ROOT, "scripts", "moderate.ts");
const DAY = 86_400_000;

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

/** 一条反馈记录：只有 id 与日期因用例而不同 */
function row(id: string, createdDaysAgo: number, extra: Partial<PendingReview> = {}): PendingReview {
  return {
    id,
    kind: "feedback",
    targetType: "site",
    targetId: "contact",
    content: "测试用的反馈内容，至少十个字。",
    contact: null,
    status: "pending",
    createdAt: new Date(Date.now() - createdDaysAgo * DAY).toISOString(),
    moderatedAt: null,
    moderatorNote: null,
    displayName: null,
    ipHash: "0".repeat(24),
    userAgent: null,
    ...extra,
  };
}

const jsonl = (rows: PendingReview[]) => rows.map((r) => JSON.stringify(r)).join("\n") + "\n";

function fixture(pending: PendingReview[], rejected: PendingReview[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jcbj-purge-"));
  tempDirs.push(dir);
  fs.writeFileSync(path.join(dir, "pending.jsonl"), jsonl(pending), "utf8");
  fs.writeFileSync(path.join(dir, "rejected.jsonl"), jsonl(rejected), "utf8");
  return dir;
}

/** 子进程运行 purge：去掉开发者 shell 里可能有的相关变量，只给 FEEDBACK_DATA_DIR */
function purge(dir: string) {
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(FEEDBACK_|NODE_ENV$|NEXT_PUBLIC_)/.test(k)) continue;
    env[k] = v;
  }
  env.FEEDBACK_DATA_DIR = dir;
  return spawnSync(process.execPath, [TSX_CLI, SCRIPT, "purge"], { cwd: dir, env: env as NodeJS.ProcessEnv, encoding: "utf8" });
}

const ids = (file: string) =>
  fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => (JSON.parse(l) as PendingReview).id);

describe("moderate purge：按提交日期保存 180 天", () => {
  it("待审核与已拒绝都按 createdAt 删除满 180 天的记录；已拒绝的不因为审核日期较近而保留", () => {
    const dir = fixture(
      [row("p-old", 200), row("p-new", 1)],
      [row("r-old", 200, { status: "rejected", moderatedAt: new Date(Date.now() - 10 * DAY).toISOString() }), row("r-new", 5, { status: "rejected" })],
    );
    const r = purge(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /已清理：拒绝 1 条，待审核 1 条。/);
    assert.deepEqual(ids(path.join(dir, "pending.jsonl")), ["p-new"]);
    assert.deepEqual(ids(path.join(dir, "rejected.jsonl")), ["r-new"]);
  });

  it("没有到期的记录：两个文件都不改写（内容与修改时间不变）", () => {
    const dir = fixture([row("p-1", 1), row("p-2", 179)], [row("r-1", 30, { status: "rejected" })]);
    const files = ["pending.jsonl", "rejected.jsonl"].map((f) => path.join(dir, f));
    const before = files.map((f) => ({ text: fs.readFileSync(f), mtime: fs.statSync(f).mtimeMs }));
    const r = purge(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /已清理：拒绝 0 条，待审核 0 条。/);
    files.forEach((f, i) => {
      assert.ok(fs.readFileSync(f).equals(before[i].text), `${path.basename(f)} 的内容变了`);
      assert.equal(fs.statSync(f).mtimeMs, before[i].mtime, `${path.basename(f)} 被改写了`);
    });
  });
});
