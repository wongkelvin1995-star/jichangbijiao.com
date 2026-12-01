/**
 * 2026-11-17 恢复大佬云上线。
 *
 * 背景：2026-11-16 站长给出 18 个机场的推广链接并说明「只放以上的机场名字和资讯，其他一并删除」，
 * 大佬云不在清单里，被 scripts/imports/2026-11-16-brand-lineup.mjs 下线（status 改为 archived）。
 * 2026-11-17 站长要求把大佬云恢复上线，以便发布「大佬云 VS 浪网」对比文章。
 *
 * 这个脚本对称反转当初下线时改动的四处，只动大佬云，不碰星岛梦（仍保持下线）：
 *   1. data/brands.json：status archived → published
 *   2. data/field-tests.json：ft-dalaoyun-node-batch-2026-09-23 archived → published
 *   3. content/brands/dalaoyun.mdx：frontmatter status archived → published
 *   4. content-import/manifest.json：补回 dalaoyun-vs-wavenet 这篇待导入的对比文章
 *
 * 注意：下线期间 data/ 里的套餐（11 条，全部已核验）、品牌卡、图标、来源都原样保留，
 * 所以恢复不需要重新录入任何资料。
 *
 * 用法：node scripts/imports/2026-11-17-restore-dalaoyun.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-11-17";
const ID = "dalaoyun";
const root = process.cwd();

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

// ---------- 1. 品牌状态 ----------
const brands = read("data/brands.json");
const brand = brands.find((b) => b.id === ID);
if (!brand) throw new Error(`data/brands.json 里没有品牌 ${ID}`);

if (brand.status === "published") {
  console.log(`· 大佬云已经是 published，跳过`);
} else {
  brand.status = "published";
  brand.updatedAt = DATE;
  write("data/brands.json", brands);
  console.log(`✔ 大佬云 status → published（displayOrder ${brand.displayOrder}，dataStatus ${brand.dataStatus}）`);
}

// 推广链接提醒：2026-11-16 那批新链接不含大佬云，所以它的 purchaseUrl 还是更新前的那条
console.log(`  推广链接：${brand.purchaseUrl ?? "无"}（类型 ${brand.purchaseLinkType ?? "未标注"}）`);
console.log(`  ⚠ 这条链接不在 2026-11-16 站长提供的 18 条新链接里，恢复上线后需要站长确认是否仍然有效`);

// ---------- 2. 外部实测记录 ----------
const fieldTests = read("data/field-tests.json");
const restoredTests = [];
for (const t of fieldTests) {
  if (t.brandId === ID && t.status === "archived") {
    t.status = "published";
    restoredTests.push(t.id);
  }
}
if (restoredTests.length) {
  write("data/field-tests.json", fieldTests);
  console.log(`✔ 恢复实测记录 ${restoredTests.length} 条：${restoredTests.join("、")}`);
} else {
  console.log("· 没有需要恢复的实测记录");
}

// ---------- 3. 品牌档案文章 ----------
const mdxPath = path.join(root, "content/brands", `${brand.slug}.mdx`);
if (fs.existsSync(mdxPath)) {
  const raw = fs.readFileSync(mdxPath, "utf8");
  const next = raw.replace(/^status:\s*archived\s*$/m, "status: published");
  if (next !== raw) {
    fs.writeFileSync(mdxPath, next, "utf8");
    console.log(`✔ content/brands/${brand.slug}.mdx 的 status → published`);
  } else {
    console.log(`· content/brands/${brand.slug}.mdx 的 status 不是 archived，未改动`);
  }
} else {
  console.log(`⚠ 找不到 content/brands/${brand.slug}.mdx`);
}

// ---------- 4. 待导入的对比文章清单 ----------
const MANIFEST = "content-import/manifest.json";
const manifest = read(MANIFEST);
const SLUG = "dalaoyun-vs-wavenet";
if (manifest.some((m) => m.slug === SLUG)) {
  console.log(`· ${MANIFEST} 里已有 ${SLUG}，跳过`);
} else {
  manifest.push({
    file: `${SLUG}.md`,
    slug: SLUG,
    brandIds: [ID, "wavenet"],
    title: "大佬云与浪网的流量成本与长期订阅预算",
    tags: ["大佬云", "浪网", "每 GB 成本", "长期订阅"],
    intent: "想在大佬云和浪网之间做选择，需要算清月度与年度的实际总支出",
    note: "2026-11-16 大佬云下线时从清单移除，2026-11-17 站长要求恢复上线后补回。",
  });
  write(MANIFEST, manifest);
  console.log(`✔ ${MANIFEST} 补回 ${SLUG}`);
}

console.log("\n完成。接着跑 npm run validate 确认没有引用残留。");
