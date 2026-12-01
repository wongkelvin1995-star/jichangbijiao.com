/**
 * 编辑对比文章导入：把 content-import/ 下的 Markdown 原稿转成站内的对比文章草稿。
 *
 * 用法：
 *   node scripts/imports/comparison-articles-import.mjs            试运行，只报告，不写文件
 *   node scripts/imports/comparison-articles-import.mjs --write    导入为草稿并生成核对记录
 *   node scripts/imports/comparison-articles-import.mjs --write --force   覆盖已存在的文章（旧文件先备份）
 *
 * 规则：
 *  - 原稿正文原样保留，不用模板改写；只做 MDX 需要的字符转义，并把第一个一级标题移到 frontmatter。
 *  - 导入后的文章状态一律是 draft，data/comparisons.json 里登记的状态也是 draft，不会自动发布。
 *  - 文中的金额、流量等数字与品牌数据对不上时，只写进核对记录（docs/reviews/<slug>.md），
 *    不改品牌数据，也不改原文；由人核对后再决定以哪一边为准。
 *  - 已存在的文章不覆盖，除非加 --force。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
const matter = require("gray-matter");

const WRITE = process.argv.includes("--write");
const FORCE = process.argv.includes("--force");
const IMPORT_DIR = path.join(root, "content-import");
const OUT_DIR = path.join(root, "content", "comparisons");
const REVIEW_DIR = path.join(root, "docs", "reviews");
const COMPARISONS_FILE = path.join(root, "data", "comparisons.json");
const TODAY = new Date().toISOString().slice(0, 10);

const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8").replace(/^﻿/, ""));
const manifest = readJson("content-import/manifest.json");
const brands = readJson("data/brands.json");
const plans = readJson("data/plans.json");
const comparisons = readJson("data/comparisons.json");

const MONTHS = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12, biennial: 24, triennial: 36, one_time: null };
const near = (list, v) => list.some((a) => Math.abs(a - v) < 0.0006);

/** 两个品牌的套餐里出现过的金额与流量（含折算月价、每 GB 成本、周期总流量） */
function allowedNumbers(brandIds) {
  const money = [];
  const gb = [];
  for (const p of plans.filter((x) => brandIds.includes(x.brandId))) {
    const months = MONTHS[p.billingCycle];
    money.push(p.price);
    if (months) {
      const m = Math.round((p.price / months) * 100) / 100;
      money.push(m, Math.round(m * 10) / 10, Math.round(m));
    }
    if (p.trafficGB !== null && p.trafficGB !== undefined) {
      gb.push(p.trafficGB);
      const total = p.trafficPeriod === "monthly" && months ? p.trafficGB * months : p.trafficGB;
      gb.push(total);
      if (total > 0) {
        const per = p.price / total;
        money.push(Math.round(per * 10000) / 10000, Math.round(per * 1000) / 1000, Math.round(per * 100) / 100);
      }
    }
  }
  return { money, gb };
}

function stripMd(s) {
  return s.replace(/[#>*_`|]/g, "").replace(/\[(.+?)\]\(.+?\)/g, "$1").replace(/\s+/g, " ").trim();
}

/** MDX 会把 { } 和不成对的 < 当作语法，原稿里的这些字符需要转义；代码块保持原样 */
function mdxSafe(body) {
  let inFence = false;
  return body
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\r?\n/)
    .map((line) => {
      if (/^```/.test(line.trim())) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      return line.replace(/[{}]/g, (c) => `\\${c}`).replace(/<(?![A-Za-z/!])/g, "&lt;");
    })
    .join("\n");
}

function pickLine(body, labels) {
  const re = new RegExp(`^\\s*(?:\\*\\*)?(?:${labels.join("|")})(?:\\*\\*)?\\s*[:：]\\s*(.+?)\\s*$`, "im");
  const m = re.exec(body);
  return m ? { value: m[1].replace(/^\*\*|\*\*$/g, "").trim(), rest: body.replace(m[0], "") } : null;
}

function audit(text, entry) {
  const [a, b] = entry.brandIds.map((id) => brands.find((x) => x.id === id));
  const allowed = allowedNumbers(entry.brandIds);
  const lines = text.split(/\r?\n/);
  const rows = { money: [], gb: [], founded: [], protocol: [], speed: [] };
  lines.forEach((line, i) => {
    const where = `第 ${i + 1} 行`;
    const snippet = stripMd(line).slice(0, 90);
    for (const m of line.matchAll(/¥\s?(\d+(?:\.\d+)?)/g)) {
      if (!near(allowed.money, Number(m[1]))) rows.money.push(`| ¥${m[1]} | ${where} | ${snippet} |`);
    }
    for (const m of line.matchAll(/(\d+(?:\.\d+)?)\s?(GB|TB)/g)) {
      const v = m[2] === "TB" ? Number(m[1]) * 1024 : Number(m[1]);
      if (!near(allowed.gb, v)) rows.gb.push(`| ${m[1]} ${m[2]} | ${where} | ${snippet} |`);
    }
    if (/成立于|创立于|成立时间|创办于|始于\s?\d{4}/.test(line)) rows.founded.push(`| ${where} | ${snippet} |`);
    if (/协议/.test(line) && /IEPL|IPLC|BGP/i.test(line)) rows.protocol.push(`| ${where} | ${snippet} |`);
    if (/\d+\s?(Mbps|ms|MB\/s)|延迟低|低延迟|速度快|很快|稳定|晚高峰不|秒开|流畅/.test(line)) rows.speed.push(`| ${where} | ${snippet} |`);
  });

  const checks = [
    ["套餐比较表格", /^\s*\|.+\|\s*$/m.test(text)],
    ["价格与流量分析", /价格|流量/.test(text)],
    ["线路和节点分析", /线路|节点/.test(text)],
    ["客户端兼容说明", /客户端|订阅/.test(text)],
    ["适合人群分析", /适合|人群|怎么选/.test(text)],
    ["常见问题 FAQ", /常见问题|FAQ/i.test(text)],
    ["数据来源与核验日期", /来源|核验|核实/.test(text)],
    ["二级标题", /^##\s/m.test(text)],
  ];

  const out = [];
  out.push(`# 核对记录：${entry.title}`, "", `- 文章：content/comparisons/${entry.slug}.mdx（状态 draft）`, `- 原稿：content-import/${entry.file}`, `- 涉及品牌：${a?.name ?? entry.brandIds[0]}、${b?.name ?? entry.brandIds[1]}`, `- 生成时间：${TODAY}`, "");
  out.push("这份记录只列出需要人工核对的地方。原文和品牌数据都没有被改动；每一条处理完之后再把文章状态改为 in_review，全部核对无误后才改为 published。", "");
  out.push("## 一、结构检查", "");
  for (const [label, ok] of checks) out.push(`- ${ok ? "有" : "**缺**"}：${label}`);
  out.push("", "## 二、金额：在两个品牌的套餐数据里找不到对应值", "");
  out.push(rows.money.length ? "| 金额 | 位置 | 上下文 |\n|---|---|---|\n" + rows.money.join("\n") : "没有发现对不上的金额。");
  out.push("", "找不到不一定是错的（例如差价、合计、优惠后的金额），但每一条都要确认出处；确实与数据冲突的，写明原文的说法、数据里的值和各自的来源日期。", "");
  out.push("## 三、流量：在两个品牌的套餐数据里找不到对应值", "");
  out.push(rows.gb.length ? "| 流量 | 位置 | 上下文 |\n|---|---|---|\n" + rows.gb.join("\n") : "没有发现对不上的流量。");
  out.push("", "注意区分每月重置的流量与一次性的总流量，不能把一次性总流量写成每月流量。", "");
  out.push("## 四、成立时间与品牌历史", "");
  out.push(`数据里的成立时间：${a?.name ?? ""} ${a?.founded ?? "资料待核实"}；${b?.name ?? ""} ${b?.founded ?? "资料待核实"}。除此之外没有任何可核实的历史资料。`, "");
  out.push(rows.founded.length ? "| 位置 | 上下文 |\n|---|---|\n" + rows.founded.join("\n") : "文中没有提到成立时间。");
  out.push("", "## 五、协议与线路可能混用的句子", "");
  out.push("IEPL、IPLC、BGP 是线路类别，VLESS、Shadowsocks、Trojan、Hysteria2 是代理协议，两者不能互相替代。", "");
  out.push(rows.protocol.length ? "| 位置 | 上下文 |\n|---|---|\n" + rows.protocol.join("\n") : "没有发现同时提到“协议”和线路类别的句子。");
  out.push("", "## 六、速度、延迟与稳定性的说法", "");
  out.push("本站没有公开的实测记录。下面这些句子发布前要改成有出处的说法（例如写明“品牌自述”），或者删去。", "");
  out.push(rows.speed.length ? "| 位置 | 上下文 |\n|---|---|\n" + rows.speed.join("\n") : "没有发现这类说法。");
  out.push("", "## 七、发布前还要确认", "", "- 实际下单页面的价格与流量重置规则，和文中、和品牌档案是否一致。", "- 文中的品牌说法是否都标了“品牌自述”或“官方说明”。", "- frontmatter 里的 description、tags、sources、faq 是否补全，reviewedAt 是否填写。", "");
  return { report: out.join("\n"), counts: { money: rows.money.length, gb: rows.gb.length, founded: rows.founded.length, protocol: rows.protocol.length, speed: rows.speed.length }, missing: checks.filter((c) => !c[1]).map((c) => c[0]) };
}

function yamlString(s) {
  return JSON.stringify(String(s));
}

let found = 0;
let written = 0;
const missingFiles = [];
const nextComparisons = [...comparisons];

for (const entry of manifest) {
  const src = path.join(IMPORT_DIR, entry.file);
  if (!fs.existsSync(src)) {
    missingFiles.push(entry);
    continue;
  }
  found++;
  for (const id of entry.brandIds) if (!brands.some((b) => b.id === id)) throw new Error(`manifest 里的品牌 ${id} 不在 data/brands.json 中（${entry.file}）`);

  const raw = fs.readFileSync(src, "utf8").replace(/^﻿/, "");
  const parsed = matter(raw);
  let body = parsed.content;
  const fmIn = parsed.data ?? {};

  // 第一个一级标题就是文章标题，页面的 H1 由模板输出，正文里不再保留
  let title = typeof fmIn.title === "string" ? fmIn.title : null;
  const h1 = /^#\s+(.+?)\s*$/m.exec(body);
  if (h1) {
    title = title ?? h1[1].trim();
    body = body.replace(h1[0], "");
  }
  title = title ?? entry.title;

  let seoTitle = typeof fmIn.seoTitle === "string" ? fmIn.seoTitle : null;
  const seoLine = pickLine(body, ["Meta Title", "SEO Title", "SEO 标题", "SEO标题"]);
  if (seoLine) {
    seoTitle = seoTitle ?? seoLine.value;
    body = seoLine.rest;
  }
  let description = typeof fmIn.description === "string" ? fmIn.description : null;
  const descLine = pickLine(body, ["Meta Description", "SEO Description", "SEO 描述", "SEO描述", "描述"]);
  if (descLine) {
    description = description ?? descLine.value;
    body = descLine.rest;
  }
  if (!description) {
    const firstPara = body.split(/\r?\n\s*\r?\n/).map(stripMd).find((p) => p.length >= 30 && !p.startsWith("目录"));
    description = firstPara ?? entry.intent;
  }
  if (description.length > 198) description = `${description.slice(0, 196)}…`;
  if (description.length < 20) description = `${description}（${entry.intent}）`.slice(0, 198);

  const { report, counts, missing } = audit(body, { ...entry, title });
  const target = path.join(OUT_DIR, `${entry.slug}.mdx`);
  const exists = fs.existsSync(target);

  console.log(`\n■ ${entry.file} → content/comparisons/${entry.slug}.mdx`);
  console.log(`  标题：${title}`);
  console.log(`  正文约 ${stripMd(body).length} 字；待核对：金额 ${counts.money} 处、流量 ${counts.gb} 处、成立时间 ${counts.founded} 处、协议与线路 ${counts.protocol} 处、速度说法 ${counts.speed} 处`);
  if (missing.length) console.log(`  结构上缺少：${missing.join("、")}`);
  if (exists && !FORCE) {
    console.log("  已存在同名文章，跳过（不覆盖）。确实要替换请加 --force，旧文件会先备份。");
    continue;
  }
  if (!WRITE) continue;

  if (exists) {
    const backupDir = path.join(IMPORT_DIR, "_backup");
    fs.mkdirSync(backupDir, { recursive: true });
    fs.copyFileSync(target, path.join(backupDir, `${entry.slug}.${TODAY}.mdx`));
  }
  const fm = [
    "---",
    `title: ${yamlString(title)}`,
    ...(seoTitle ? [`seoTitle: ${yamlString(seoTitle.slice(0, 70))}`] : []),
    `slug: ${entry.slug}`,
    `description: ${yamlString(description)}`,
    "status: draft",
    "category: comparison",
    `intent: ${yamlString(entry.intent)}`,
    `publishedAt: ${TODAY}`,
    `updatedAt: ${TODAY}`,
    `author: ${yamlString(typeof fmIn.author === "string" ? fmIn.author : "机场比较编辑部")}`,
    `tags: [${entry.tags.map(yamlString).join(", ")}]`,
    `relatedBrands: [${entry.brandIds.join(", ")}]`,
    "related: []",
    "sources: []",
    "faq: []",
    "---",
    "",
  ].join("\n");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(target, `${fm}${mdxSafe(body).trim()}\n`, "utf8");
  fs.mkdirSync(REVIEW_DIR, { recursive: true });
  fs.writeFileSync(path.join(REVIEW_DIR, `${entry.slug}.md`), report, "utf8");

  const record = {
    id: `cmp-${entry.slug}`,
    slug: entry.slug,
    brandIds: entry.brandIds,
    title,
    status: "draft",
    contentFile: `${entry.slug}.mdx`,
    createdAt: TODAY,
    updatedAt: TODAY,
  };
  const at = nextComparisons.findIndex((c) => c.slug === entry.slug);
  if (at >= 0) nextComparisons[at] = { ...nextComparisons[at], ...record, id: nextComparisons[at].id, createdAt: nextComparisons[at].createdAt };
  else nextComparisons.push(record);
  written++;
  console.log(`  已导入为草稿，核对记录：docs/reviews/${entry.slug}.md`);
}

if (WRITE && written) fs.writeFileSync(COMPARISONS_FILE, `${JSON.stringify(nextComparisons, null, 2)}\n`, "utf8");

console.log(`\n共 ${manifest.length} 篇待导入的文章：找到原稿 ${found} 篇，缺少原稿 ${missingFiles.length} 篇${WRITE ? `，本次导入 ${written} 篇` : "（试运行，未写入任何文件）"}。`);
if (missingFiles.length) {
  console.log("缺少的原稿（请放进 content-import/）：");
  for (const e of missingFiles) console.log(`  - ${e.file}  ${e.title}`);
}
