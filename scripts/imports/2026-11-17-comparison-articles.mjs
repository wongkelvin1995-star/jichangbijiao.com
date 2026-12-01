/**
 * 2026-11-17：把「08 品牌深度对比」的六篇原创对比文章登记进 data/comparisons.json。
 *
 * 为什么用脚本而不是手改 JSON：
 *  - 和品牌数据一样，内容登记也要留一份可重跑的记录；改完 MDX 再跑一次即可同步。
 *  - brandIds 不在这里写死，而是从每篇 MDX 的 frontmatter.relatedBrands 读出来，
 *    这样「文章说的是哪两家」只有一个来源，不会出现 JSON 和正文对不上的情况。
 *
 * 行为：
 *  - 只处理下面 SLUGS 里列出的六篇，且只处理 content/comparisons/ 下真实存在的文件；
 *    还没写完的篇目会被跳过并打印出来，不会写入空条目。
 *  - 已存在的条目按 slug 更新（title / status / brandIds / updatedAt），createdAt 保留首次登记的日期。
 *  - 不触碰项目原有的两篇草稿（lingdongyun-vs-muguang、breezenet-vs-flycat）。
 *
 * 用法：node scripts/imports/2026-11-17-comparison-articles.mjs [--write]
 *      不加 --write 只做检查并打印将要发生的变化。
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const matter = require("gray-matter");

const root = path.resolve(import.meta.dirname, "..", "..");
const COMPARISONS_FILE = path.join(root, "data", "comparisons.json");
const CONTENT_DIR = path.join(root, "content", "comparisons");
const WRITE = process.argv.includes("--write");

/** 本次新增的六篇。顺序即首页 08 模块的默认展示顺序。 */
const SLUGS = [
  "lingdongyun-vs-feimaoyun",
  "muguang-vs-breezenet",
  "dalaoyun-vs-wavenet",
  "flyv-vs-yinxingren",
  "v2yun-vs-lingmao",
  "flashleap-vs-guangsu",
];

/** 这两篇是项目原有的编辑草稿，等用户提供原稿后再处理，本脚本不得改动。 */
const PROTECTED = new Set(["lingdongyun-vs-muguang", "breezenet-vs-flycat"]);

const TODAY = "2026-11-17";

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
}

const brands = readJson("data/brands.json");
const brandIds = new Set(brands.map((b) => b.id));
const existing = readJson("data/comparisons.json");
const bySlug = new Map(existing.map((e) => [e.slug, e]));

const problems = [];
const missing = [];
const entries = [];

for (const slug of SLUGS) {
  const file = path.join(CONTENT_DIR, `${slug}.mdx`);
  if (!fs.existsSync(file)) {
    missing.push(slug);
    continue;
  }
  const fm = matter(fs.readFileSync(file, "utf8")).data;

  if (fm.slug !== slug) problems.push(`${slug}: frontmatter.slug 是 "${fm.slug}"，和文件名不一致`);
  if (fm.category !== "comparison") problems.push(`${slug}: category 应为 comparison，实际是 "${fm.category}"`);

  const pair = Array.isArray(fm.relatedBrands) ? fm.relatedBrands : [];
  if (pair.length !== 2) {
    problems.push(`${slug}: relatedBrands 需要正好两个品牌，实际 ${pair.length} 个`);
    continue;
  }
  const unknown = pair.filter((id) => !brandIds.has(id));
  if (unknown.length) {
    problems.push(`${slug}: relatedBrands 里有 brands.json 中不存在的 id：${unknown.join("、")}`);
    continue;
  }
  const archived = pair.filter((id) => brands.find((b) => b.id === id)?.status !== "published");
  if (archived.length) {
    problems.push(`${slug}: 关联品牌不是 published 状态：${archived.join("、")}（文章会发布但品牌页不可见）`);
  }

  const prev = bySlug.get(slug);
  entries.push({
    id: `cmp-${pair[0]}-${pair[1]}`,
    slug,
    brandIds: [pair[0], pair[1]],
    title: String(fm.title ?? "").trim(),
    status: fm.status ?? "draft",
    contentFile: `${slug}.mdx`,
    createdAt: prev?.createdAt ?? TODAY,
    updatedAt: TODAY,
  });
}

// 原有条目保持原位、原顺序；本次的六篇追加在后面（受保护的两篇一定在前）。
const kept = existing.filter((e) => !SLUGS.includes(e.slug));
for (const e of kept) {
  if (PROTECTED.has(e.slug) && e.status !== "draft") {
    problems.push(`${e.slug}: 原有草稿状态被改成了 "${e.status}"，本脚本不会改回，请人工确认`);
  }
}
const next = [...kept, ...entries];

console.log(`已存在条目 ${existing.length} 条，本次登记 ${entries.length} 条，合计 ${next.length} 条。`);
for (const e of entries) {
  const verb = bySlug.has(e.slug) ? "更新" : "新增";
  console.log(`  ${verb}  ${e.slug}  [${e.brandIds.join(" / ")}]  ${e.status}  ${e.title}`);
}
if (missing.length) console.log(`\n还没有 MDX 文件，已跳过：${missing.join("、")}`);
if (problems.length) {
  console.log("\n需要处理的问题：");
  for (const p of problems) console.log(`  - ${p}`);
}

if (!WRITE) {
  console.log("\n（未写入。确认无误后加 --write 重跑。）");
} else if (problems.length) {
  console.log("\n有未解决的问题，为避免写进半成品数据，这次不写盘。");
  process.exitCode = 1;
} else {
  fs.writeFileSync(COMPARISONS_FILE, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  console.log(`\n已写入 ${path.relative(root, COMPARISONS_FILE)}`);
}
