/**
 * 新增更新记录（供发布流程使用）。
 *   npm run changelog -- --type content --summary "发布文章 X" --paths /guides/x/ /guides/ [--id publish-x] [--date YYYY-MM-DD]
 * 类型：content | data | site | speedtest
 *
 * 日期按北京时间（Asia/Shanghai）取：以前用 UTC，北京时间 00:00–08:00 写入的条目会落到前一天，
 * 页面的 lastmod 与「页面更新」也跟着早一天（审计 TS-05 / BG-06）。--date 只在补记以前的改动时用。
 * id 规则（lib/changelog-id.ts）：
 *  - 给了 --id：id 为「日期-<--id>」，只能用小写字母、数字和连字符，已被占用时报错，不自动改名；
 *  - 没给：「日期-类型-摘要里的英文单词」，摘要全是中文时为「日期-类型」，与已有 id 重复时依次加 -2、-3。
 * 发布后用 npm run indexnow -- --changelog <id> 按 id 提交这条记录点名的页面，所以 id 必须唯一。
 */
import fs from "node:fs";
import path from "node:path";

import { changelogId, shanghaiDate } from "../lib/changelog-id";
import { changeLogSchema, isoDate } from "../lib/schemas";

const args = process.argv.slice(2);
const get = (flag: string) => {
  const i = args.indexOf(flag);
  return i === -1 ? null : args[i + 1];
};
const list = (flag: string) => {
  const i = args.indexOf(flag);
  if (i === -1) return [];
  const out: string[] = [];
  for (let j = i + 1; j < args.length && !args[j].startsWith("--"); j++) out.push(args[j]);
  return out;
};

const type = get("--type");
const summary = get("--summary");
const paths = list("--paths");
if (!type || !summary || !paths.length) {
  console.error("用法：--type <content|data|site|speedtest> --summary \"...\" --paths /a/ /b/ [--id 英文短名] [--date YYYY-MM-DD]");
  process.exit(1);
}

const date = get("--date") ?? shanghaiDate();
if (!isoDate.safeParse(date).success) {
  console.error(`--date 必须是 YYYY-MM-DD 格式的日期：${date}`);
  process.exit(1);
}

const file = path.join(process.cwd(), "data", "changelog.json");
const log = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")) as unknown[];

let id: string;
try {
  id = changelogId({ date, type, summary, idHint: get("--id") }, log.map((e) => (e as { id: string }).id));
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

const entry = {
  id,
  date,
  type,
  summary,
  affectedPaths: paths,
  indexNowSubmitted: false,
  indexNowSubmittedAt: null,
};
changeLogSchema.parse(entry);
log.unshift(entry);
fs.writeFileSync(file, `${JSON.stringify(log, null, 2)}\n`, "utf8");
console.log(`已新增更新记录 ${entry.id}。发布后运行：npm run indexnow -- --changelog ${entry.id}`);
