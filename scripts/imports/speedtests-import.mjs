/**
 * 测速记录导入（CSV / JSON → data/speedtests.json）。
 *
 * 用法：
 *   node scripts/imports/speedtests-import.mjs                     试跑 scripts/imports/raw/speedtests-*.csv，不写文件
 *   node scripts/imports/speedtests-import.mjs <文件路径>            试跑指定的 CSV 或 JSON 文件
 *   node scripts/imports/speedtests-import.mjs <文件路径> --write    确认无误后写入 data/speedtests.json
 *
 * 默认是试跑（--dry-run）：只打印将要写入的内容，不改任何文件；写入必须显式加 --write。
 *
 * 记录的字段名固定为：
 *   brandId, region, nodeName, testDate, testLocation, isp, tool, latencyMs, jitterMs,
 *   packetLossPercent, downloadMbps, uploadMbps, sampleCount, evidenceUrl, verificationStatus
 *   （可选：timeOfDay, clientApp, protocol, notes）
 *
 * 规则（与 /methodology/ 公布的一致，转换细节见 scripts/imports/lib/speedtest-records.mjs）：
 *  - 空单元格是缺失值，转成 null；延迟、下载、上传写 0 会直接报错，0 在这里只会是占位符。
 *  - 品牌 id 必须在 data/brands.json 里，地区必须是站内使用的地区代码，否则整批不导入。
 *  - 只有 verificationStatus 为 verified、填了 evidenceUrl、且延迟与下载不是同时为空的记录才生成 published，
 *    其余为 draft（页面不显示，也不参与评分）。
 *  - 同 id 的记录按 id 覆盖，其余追加在末尾；本脚本不会删除已有记录。
 */
import fs from "node:fs";
import path from "node:path";

import { buildSpeedTests, checkColumns, mergeById, parseCsv, REQUIRED_COLUMNS } from "./lib/speedtest-records.mjs";

const root = process.cwd();
const RAW_DIR = path.join(root, "scripts", "imports", "raw");
const DATA_FILE = path.join(root, "data", "speedtests.json");
/** 模板只是字段说明，默认扫描时跳过；直接指定它会在“example-brand”上报错，这是故意的 */
const TEMPLATE_FILES = ["speedtests-template.csv", "speedtests-template.json"];

const argv = process.argv.slice(2);
const flags = argv.filter((a) => a.startsWith("--"));
const positional = argv.filter((a) => !a.startsWith("--"));
const unknownFlags = flags.filter((f) => !["--write", "--dry-run", "--help"].includes(f));
if (unknownFlags.length) {
  console.error(`不认识的参数：${unknownFlags.join(" ")}。可用参数：--write、--dry-run、--help`);
  process.exit(1);
}
if (flags.includes("--help")) {
  console.log("用法：node scripts/imports/speedtests-import.mjs [文件路径] [--write]");
  console.log("默认试跑，不写文件；确认输出无误后再加 --write 写入 data/speedtests.json。");
  console.log(`字段名：${REQUIRED_COLUMNS.join(", ")}`);
  process.exit(0);
}
const write = flags.includes("--write");

/** 文件名的显示写法：项目内用相对路径，项目外用原路径 */
function show(file) {
  const rel = path.relative(root, file);
  return rel.startsWith("..") ? file : rel;
}

/** 要读的文件：命令行给了就用它，否则扫描 raw 目录里的 speedtests-*.csv */
function inputFiles() {
  if (positional.length > 1) throw new Error("一次只能导入一个文件");
  if (positional.length === 1) {
    const file = path.resolve(root, positional[0]);
    if (!fs.existsSync(file)) throw new Error(`找不到文件：${file}`);
    return [file];
  }
  const found = fs
    .readdirSync(RAW_DIR)
    .filter((f) => /^speedtests-.+\.csv$/i.test(f) && !TEMPLATE_FILES.includes(f))
    .sort()
    .map((f) => path.join(RAW_DIR, f));
  if (!found.length) {
    throw new Error(`${show(RAW_DIR)} 里没有 speedtests-*.csv。请按 speedtests-template.csv 的表头准备文件，或者在命令行里直接指定文件路径。`);
  }
  return found;
}

/** 读一个文件，返回原始记录数组 */
function readRecords(file) {
  const raw = fs.readFileSync(file, "utf8");
  const name = show(file);
  if (/\.json$/i.test(file)) {
    let parsed;
    try {
      parsed = JSON.parse(raw.replace(/^﻿/, ""));
    } catch (err) {
      throw new Error(`${name} 不是合法的 JSON：${err.message}`);
    }
    if (!Array.isArray(parsed)) throw new Error(`${name} 的顶层不是数组，请写成一个记录数组`);
    return parsed;
  }
  const rows = parseCsv(raw);
  const columns = Object.keys(rows[0] ?? {});
  const { missing, unknown } = checkColumns(columns);
  if (missing.length) throw new Error(`${name} 的表头缺少必填列：${missing.join("、")}`);
  if (unknown.length) console.log(`  提示：${name} 有本脚本不使用的列（${unknown.join("、")}），这些列会被忽略`);
  return rows;
}

function display(value, suffix = "") {
  return value === null || value === undefined ? "空" : `${value}${suffix}`;
}

function main() {
  const brands = JSON.parse(fs.readFileSync(path.join(root, "data", "brands.json"), "utf8"));
  const brandIds = new Set(brands.map((b) => b.id));
  const existing = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));

  const files = inputFiles();
  const incoming = [];
  for (const file of files) {
    const name = show(file);
    const rows = readRecords(file);
    console.log(`读取 ${name}：${rows.length} 条原始记录`);
    const built = buildSpeedTests(rows, { brandIds, labelOf: (i) => `${name} 第 ${i + 1} 条记录` });
    incoming.push(...built);
  }

  const duplicates = incoming.map((r) => r.id).filter((id, i, all) => all.indexOf(id) !== i);
  if (duplicates.length) throw new Error(`多个文件里出现了相同的记录 id：${[...new Set(duplicates)].join("、")}`);

  const { merged, added, replaced } = mergeById(existing, incoming);

  console.log("");
  for (const r of incoming) {
    const mark = replaced.includes(r.id) ? "覆盖" : "新增";
    const state = r.status === "published" ? "公开" : "草稿";
    console.log(`  ${mark} ${state}  ${r.id}`);
    console.log(
      `        时段 ${r.timeOfDay}，延迟 ${display(r.latencyMs, " ms")}，下载 ${display(r.downloadMbps, " Mbps")}，上传 ${display(r.uploadMbps, " Mbps")}，丢包 ${display(r.packetLossPct, "%")}`,
    );
    console.log(`        测试网络 ${r.testNetwork}，工具 ${r.testTool}，凭证 ${r.evidence.length} 条，采样 ${display(r.sampleCount, " 次")}`);
  }

  const published = incoming.filter((r) => r.status === "published").length;
  console.log("");
  console.log(`共 ${incoming.length} 条：新增 ${added.length} 条，覆盖 ${replaced.length} 条；其中公开 ${published} 条，草稿 ${incoming.length - published} 条`);
  console.log(`data/speedtests.json 现有 ${existing.length} 条，导入后为 ${merged.length} 条`);

  if (!write) {
    console.log("");
    console.log("这是试跑，没有写入任何文件。确认以上内容无误后，加 --write 再运行一次。");
    return;
  }
  fs.writeFileSync(DATA_FILE, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
  console.log("");
  console.log(`已写入 ${show(DATA_FILE)}。接着运行 npm run validate 校验，并在 data/changelog.json 里补一条更新记录。`);
}

try {
  main();
} catch (err) {
  console.error(`导入中止：${err.message}`);
  process.exit(1);
}
