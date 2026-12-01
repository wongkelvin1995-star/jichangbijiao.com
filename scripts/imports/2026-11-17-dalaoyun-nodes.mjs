/**
 * 2026-11-17：按站长指示，把大佬云的节点数据改以「品牌方提供的节点批量记录」为准。
 *
 * 背景：
 *  - data/brands.json 原记载 59 个节点、6 个地区（含韩国），来自 2026-11-12 核对的品牌资料文档，
 *    该次更正写在 changelog 的 2026-11-12-brand-supplement 条目里。
 *  - data/field-tests.json 的 ft-dalaoyun-node-batch-2026-09-23（品牌方提供、本站未复测）
 *    共 60 个节点，分属香港 20、台湾 10、新加坡 10、日本 10、美国 10，备注写明「没有韩国节点」。
 *  - 两者冲突。站长 2026-11-17 决定按实测图改。
 *
 * 本次改动（只动 dalaoyun 一个品牌）：
 *  - nodeCount    59 -> 60
 *  - regions      去掉 KR，留香港、台湾、日本、新加坡、美国
 *  - nodesByRegion null -> 按图的分地区数量填入，五项相加正好等于 60，总数因此可被验证
 *  - summary      同步这两个数字
 *
 * 没有动的：
 *  - 品牌资料文档里「有韩国节点」这个自述没有被删掉，而是留在品牌档案文章的 FAQ 里，
 *    写明资料与图不一致、购买前先问客服。不要把它从页面上抹掉。
 *  - dataStatus 仍是 verified：变的是这一个字段的依据，不是整份档案的核实状态。
 *    但依据换成了品牌方提供、本站未复测的图，这一点写进了 changelog。
 *
 * 用法：node scripts/imports/2026-11-17-dalaoyun-nodes.mjs [--write]
 */

import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const WRITE = process.argv.includes("--write");
const BRANDS_FILE = path.join(root, "data", "brands.json");
const FIELD_TESTS_FILE = path.join(root, "data", "field-tests.json");

const TEST_ID = "ft-dalaoyun-node-batch-2026-09-23";

const brands = JSON.parse(fs.readFileSync(BRANDS_FILE, "utf8"));
const tests = JSON.parse(fs.readFileSync(FIELD_TESTS_FILE, "utf8"));

const brand = brands.find((b) => b.id === "dalaoyun");
const test = tests.find((t) => t.id === TEST_ID);
if (!brand) throw new Error("brands.json 里找不到 dalaoyun");
if (!test) throw new Error(`field-tests.json 里找不到 ${TEST_ID}`);

// 分地区数量直接从记录里数出来，不在脚本里抄一遍，避免两处对不上
const byRegion = {};
for (const n of test.nodes) byRegion[n.region] = (byRegion[n.region] ?? 0) + 1;
const total = test.nodes.length;
const sum = Object.values(byRegion).reduce((a, b) => a + b, 0);
if (sum !== total) throw new Error(`分地区数量相加 ${sum} 与节点总数 ${total} 对不上，先查数据`);

// 地区按本站既有的展示顺序排，不按字母序
const ORDER = ["HK", "TW", "JP", "SG", "US", "KR", "MY", "VN", "PH", "TH", "IN", "EU", "AR", "TR", "BR", "RU"];
const regions = Object.keys(byRegion).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
const nodesByRegion = {};
for (const r of regions) nodesByRegion[r] = byRegion[r];

const before = {
  nodeCount: brand.nodeCount,
  regions: [...(brand.regions ?? [])],
  nodesByRegion: brand.nodesByRegion,
  summary: brand.summary,
};

const REGION_CN = { HK: "香港", TW: "台湾", JP: "日本", SG: "新加坡", US: "美国", KR: "韩国" };
const regionText = regions.map((r) => REGION_CN[r] ?? r).join("、");

const nextSummary = before.summary
  .replace(/覆盖[^，]*?\d+\s*个地区共\s*\d+\s*个节点/, `覆盖${regionText} ${regions.length} 个地区共 ${total} 个节点`);
if (nextSummary === before.summary) {
  console.log("⚠ summary 没有匹配到要替换的句子，请人工检查这一句：");
  console.log("   " + before.summary);
}

console.log("=== 依据 ===");
console.log(`  ${TEST_ID}  由${test.conductedBy === "brand" ? "品牌方提供、本站未复测" : test.conductedBy}，测于 ${String(test.testedAt).slice(0, 10)}`);
console.log(`  图中节点 ${total} 个：${regions.map((r) => `${REGION_CN[r] ?? r} ${byRegion[r]}`).join("、")}（相加 = ${sum}）`);
console.log(`  记录备注：${test.notes}`);
console.log("");
console.log("=== 将要改动 dalaoyun ===");
console.log(`  nodeCount       ${before.nodeCount}  ->  ${total}`);
console.log(`  regions         ${before.regions.join(",")}  ->  ${regions.join(",")}`);
console.log(`  nodesByRegion   ${JSON.stringify(before.nodesByRegion)}  ->  ${JSON.stringify(nodesByRegion)}`);
console.log(`  summary（前后对照）`);
console.log(`    旧：${before.summary}`);
console.log(`    新：${nextSummary}`);

if (!WRITE) {
  console.log("\n（未写入。确认无误后加 --write 重跑。）");
} else {
  brand.nodeCount = total;
  brand.regions = regions;
  brand.nodesByRegion = nodesByRegion;
  brand.summary = nextSummary;
  brand.updatedAt = "2026-11-17";
  fs.writeFileSync(BRANDS_FILE, `${JSON.stringify(brands, null, 2)}\n`, "utf8");
  console.log(`\n已写入 ${path.relative(root, BRANDS_FILE)}`);
  console.log("提醒：content/brands/dalaoyun.mdx 与 content/comparisons/dalaoyun-vs-wavenet.mdx 里的文字要一起改。");
}
