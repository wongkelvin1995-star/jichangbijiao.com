/**
 * IndexNow 提交脚本。只在真实的发布 / 实质修改 / 删除事件后运行。
 *
 * 用法（要提交的 URL 从下面几种来源里选一种）：
 *   npm run indexnow -- --verify                              # 检查密钥文件是否可公开访问
 *   npm run indexnow -- --paths / /guides/foo/                # 提交指定路径
 *   npm run indexnow -- --changelog 2026-11-12-site-launch    # 提交某条更新记录的受影响路径，并写回提交状态
 *   npm run indexnow -- --since 2026-11-18                    # 提交该日期及之后全部更新记录的受影响路径，并逐条写回提交状态
 *   npm run indexnow -- --sitemap                             # 提交 sitemap 里的全部 URL（读构建产物 .next/server/app/sitemap.xml.body）
 *   npm run indexnow -- --sitemap https://jichangbijiao.com/sitemap.xml   # 也可以给本地文件路径或 http(s) 地址
 *   npm run indexnow -- --sitemap --since 2026-11-18          # 只提交 sitemap 里 lastmod 不早于该日期的 URL
 *   任意来源加 --dry-run：只打印将要提交的 URL，不发送（来源是本地文件或构建产物时完全不联网）
 *   正式提交（不带 --dry-run）前会先确认密钥文件可以公开访问，校验不通过就不提交；刚手动核对过时可以加 --skip-verify 跳过。
 *
 * 环境变量：NEXT_PUBLIC_SITE_URL（规范域名）、INDEXNOW_KEY。
 * 由 scripts/env.mjs 按生产构建的规则读取 .env.production.local / .env.local / .env.production / .env，
 * shell 里已设置的变量优先。日志里不输出密钥本身。
 */
import fs from "node:fs";
import path from "node:path";

import { describeLoadedEnv, loadEnv } from "./env.mjs";
import {
  collectChangelogSince,
  filterSitemapSince,
  isIsoDate,
  isValidIndexNowKey,
  parseSitemapXml,
  sitePathsFromUrls,
  submitIndexNow,
  verifyKeyFile,
  type ChangelogPaths,
} from "../lib/indexnow";

const loadedEnv = loadEnv();

const args = process.argv.slice(2);
const has = (flag: string) => args.includes(flag);
const after = (flag: string): string[] => {
  const i = args.indexOf(flag);
  if (i === -1) return [];
  const out: string[] = [];
  for (let j = i + 1; j < args.length && !args[j].startsWith("--"); j++) out.push(args[j]);
  return out;
};

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
const key = process.env.INDEXNOW_KEY ?? "";
/** 密钥文件的 URL 里含有密钥：打印前替换掉 */
const redact = (text: string) => (key ? text.split(key).join("<INDEXNOW_KEY>") : text);

/** next build 预渲染的 sitemap（app/sitemap.ts 的输出） */
const BUILT_SITEMAP = path.join(".next", "server", "app", "sitemap.xml.body");
const changelogPath = path.join(process.cwd(), "data", "changelog.json");

/** 永远不提交草稿 / 演示 / API 路径 */
const isSubmittable = (p: string) => !p.startsWith("/api/") && !p.includes("example-demo");
const isAbsoluteUrl = (v: string) => /^https?:\/\//i.test(v);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readChangelog(): ChangelogPaths[] {
  return JSON.parse(fs.readFileSync(changelogPath, "utf8")) as ChangelogPaths[];
}

/** --sitemap 的来源：http(s) 地址、本地文件，或者不给参数时读构建产物（不联网） */
async function readSitemap(source: string | undefined): Promise<{ label: string; xml: string }> {
  if (source && isAbsoluteUrl(source)) {
    const res = await fetch(source);
    if (!res.ok) fail(`读取 sitemap 失败：${source} 返回 HTTP ${res.status}`);
    return { label: source, xml: await res.text() };
  }
  const file = path.resolve(process.cwd(), source ?? BUILT_SITEMAP);
  if (!fs.existsSync(file)) {
    fail(
      source
        ? `找不到 sitemap 文件：${file}`
        : `找不到构建产物 ${BUILT_SITEMAP}。先运行 npm run build，或者用 --sitemap <文件或 https 地址> 指定来源，例如 --sitemap ${siteUrl}/sitemap.xml`,
    );
  }
  const builtAt = fs.statSync(file).mtime.toLocaleString("zh-CN", { hour12: false });
  return { label: source ? file : `构建产物 ${BUILT_SITEMAP}（生成于 ${builtAt}）`, xml: fs.readFileSync(file, "utf8") };
}

/** --paths 的值（保持原顺序）：站内路径补齐开头的 /；绝对 URL 换成站内路径，不属于本站的直接报错 */
function normalizeCliPaths(values: string[]): string[] {
  const out: string[] = [];
  const foreign: string[] = [];
  for (const v of values) {
    if (!isAbsoluteUrl(v)) {
      out.push(v.startsWith("/") ? v : `/${v}`);
      continue;
    }
    const r = sitePathsFromUrls([v], siteUrl);
    out.push(...r.paths);
    foreign.push(...r.foreign);
  }
  if (foreign.length) fail(`这些 URL 不属于 ${siteUrl}：${foreign.join("、")}`);
  return out;
}

async function main() {
  const envNote = `（环境变量按${describeLoadedEnv(loadedEnv)}）`;
  if (!siteUrl.startsWith("https://")) {
    fail(`NEXT_PUBLIC_SITE_URL 必须是生产环境的 https 域名，例如 https://jichangbijiao.com${envNote}`);
  }
  if (!isValidIndexNowKey(key)) {
    fail(`INDEXNOW_KEY 缺失或不合法（8–128 位字母、数字、连字符）${envNote}`);
  }

  if (has("--verify")) {
    const r = await verifyKeyFile(siteUrl, key);
    console.log(redact(r.ok ? `✔ ${r.detail}` : `✘ ${r.detail}`));
    process.exit(r.ok ? 0 : 1);
  }

  const since = has("--since") ? (after("--since")[0] ?? null) : null;
  if (has("--since") && !isIsoDate(since)) {
    fail("--since 需要一个日期，格式 YYYY-MM-DD，例如 --since 2026-11-18");
  }
  // --since 单独用时按更新记录取路径；和 --sitemap 一起用时只是按 lastmod 过滤 sitemap
  const sources = ["--paths", "--changelog", "--sitemap"].filter(has);
  if (since && !has("--sitemap")) sources.push("--since");
  if (sources.length > 1) {
    fail(`要提交的 URL 只能来自一种来源，现在同时给了 ${sources.join("、")}（--since 可以和 --sitemap 一起用，表示按 lastmod 过滤）。`);
  }

  let paths: string[];
  /** 参与这次提交的更新记录：提交成功后把它们标为已提交 */
  let changelogIds: string[] = [];
  let sourceLabel = "命令行 --paths";

  if (has("--changelog")) {
    const id = after("--changelog")[0];
    if (!id) fail("--changelog 需要记录 ID");
    const entry = readChangelog().find((e) => e.id === id);
    if (!entry) fail(`更新记录 ${id} 不存在`);
    paths = entry.affectedPaths.filter(isSubmittable);
    changelogIds = [id];
    sourceLabel = `更新记录 ${id}`;
  } else if (has("--sitemap")) {
    const { label, xml } = await readSitemap(after("--sitemap")[0]);
    let entries = parseSitemapXml(xml);
    sourceLabel = `sitemap ${label}，共 ${entries.length} 个 URL`;
    if (since) {
      const { kept, undated } = filterSitemapSince(entries, since);
      sourceLabel += `，其中 lastmod 不早于 ${since} 的 ${kept.length} 个${undated ? `（另有 ${undated} 个没有可用的 lastmod，未计入）` : ""}`;
      entries = kept;
    }
    const { paths: sitePaths, foreign } = sitePathsFromUrls(entries.map((e) => e.loc), siteUrl);
    if (foreign.length) {
      fail(`sitemap 里有 ${foreign.length} 个 URL 不属于 ${siteUrl}（例如 ${foreign[0]}），这份 sitemap 可能是用别的 NEXT_PUBLIC_SITE_URL 构建的。`);
    }
    paths = sitePaths.filter(isSubmittable);
  } else if (since) {
    const log = readChangelog().map((e) => ({ ...e, affectedPaths: e.affectedPaths.filter(isSubmittable) }));
    const collected = collectChangelogSince(log, since);
    paths = collected.paths;
    changelogIds = collected.ids;
    sourceLabel = `${since} 及之后的 ${collected.ids.length} 条更新记录`;
  } else {
    paths = normalizeCliPaths(after("--paths")).filter(isSubmittable);
  }

  paths = [...new Set(paths)];
  if (!paths.length) {
    fail("没有要提交的路径。使用 --paths、--changelog、--since 或 --sitemap。");
  }

  console.log(`来源：${sourceLabel}`);
  if (has("--dry-run")) {
    console.log(`将提交以下 ${paths.length} 个 URL（dry-run，不会发送）：`);
    for (const p of paths) console.log(`  ${siteUrl}${p}`);
    if (changelogIds.length) console.log(`正式提交成功后，会把这 ${changelogIds.length} 条更新记录标为已提交：${changelogIds.join("、")}`);
    return;
  }

  // 正式提交前先确认密钥文件能公开访问：文件缺失时 IndexNow 可能照样回 202，却丢掉这次提交（审计 BG-11）
  if (has("--skip-verify")) {
    console.warn("已跳过密钥文件校验（--skip-verify）：只在刚刚手动核对过密钥文件时使用。");
  } else {
    const check = await verifyKeyFile(siteUrl, key);
    if (!check.ok) {
      fail(redact(`密钥文件校验没有通过，本次没有提交：${check.detail}。先部署带密钥文件的构建，或运行 npm run indexnow -- --verify 排查。`));
    }
    console.log(redact(`✔ ${check.detail}`));
  }

  const result = await submitIndexNow({ siteUrl, key, paths });
  console.log(`IndexNow 响应：HTTP ${result.status} — ${result.meaning}`);
  if (result.attempts > 1) console.log(`（收到 429 后等待并重试了 ${result.attempts - 1} 次）`);
  for (const u of result.submitted) console.log(`  ${u}`);
  console.log("注意：成功响应只表示搜索引擎已收到通知，不代表已被 Bing 收录；收录情况请在 Bing Webmaster Tools 查看。");

  if (result.ok && changelogIds.length) {
    const log = JSON.parse(fs.readFileSync(changelogPath, "utf8")) as Record<string, unknown>[];
    const submittedAt = new Date().toISOString();
    const marked: string[] = [];
    for (const entry of log) {
      if (typeof entry.id !== "string" || !changelogIds.includes(entry.id)) continue;
      entry.indexNowSubmitted = true;
      entry.indexNowSubmittedAt = submittedAt;
      marked.push(entry.id);
    }
    if (marked.length) {
      fs.writeFileSync(changelogPath, `${JSON.stringify(log, null, 2)}\n`, "utf8");
      console.log(`已把提交状态写回 data/changelog.json（${marked.join("、")}）。记得重新构建并部署。`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}

main().catch((err) => {
  console.error(redact(err instanceof Error ? (err.stack ?? err.message) : String(err)));
  process.exit(1);
});
