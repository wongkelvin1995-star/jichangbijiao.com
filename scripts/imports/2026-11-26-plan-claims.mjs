/**
 * 2026-11-26 套餐说明只写套餐条款，品牌对速度与使用场景的说法归到品牌自述（审计 CD-04）。
 *
 * 背景：套餐说明（data/plans.json 的 notes）显示在价格表、品牌页套餐表、对比工具的「附加说明」里，
 * 同一行还显示「已核实」。下面三处把品牌自述写进了套餐说明，看起来像是核实过的套餐条件：
 *  - 大佬云 8 个周期套餐：「晚高峰不限速」；
 *  - 飞猫云 16 个周期套餐：「高峰不降速」；
 *  - FLYV「原生 IP · 独享黄金专线」：「适合 TikTok、跨境电商」。
 * 前两句品牌自述里本来就有（officialClaims.speedPolicy 与 highlights，页面上标「品牌自述」），这里只从套餐说明里删掉；
 * 「不限速」这一项套餐条款仍由各套餐的 speedLimitMbps（"unlimited"）表达，不受影响。
 * FLYV 那一句品牌自述里没有，移到 officialClaims.highlights（品牌页「自述优势与流量规则」框，标「品牌自述」）。
 *
 * 不改动：价格、流量、周期、设备、限速字段、来源、核实日期与更新日期（事实没有变化，只是把品牌自述移出套餐说明）。
 * 已下线的星岛梦 16 个套餐的「晚高峰不降速」不在已发布页面上，不动。
 *
 * 每处改动写明原文：当前值等于原文才替换；已经等于新值就跳过（可重复运行）；两者都不是就报错退出，不写任何文件。
 * 这几条说明最早由 2026-11-12-brand-materials.mjs 写入，那里已同步改成新写法；
 * 如果用旧版本整批重新生成过套餐，再运行一次本脚本即可。npm run validate 会拦下套餐说明里的速度与场景说法。
 *
 * 运行：node scripts/imports/2026-11-26-plan-claims.mjs
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

const DALAOYUN_FROM = "流量每月重置，未用完不结转；晚高峰不限速；没有半年付";
const DALAOYUN_TO = "流量每月重置，未用完不结转；没有半年付";
const FEIMAOYUN_FROM = "季付及以上从购买日起每 30 天刷新流量，未用完不结转（月付的重置规则资料未说明）；高峰不降速。两年付 7 折、三年付 6 折仅给出比例，精确价格未录入";
const FEIMAOYUN_TO = "季付及以上从购买日起每 30 天刷新流量，未用完不结转（月付的重置规则资料未说明）。两年付 7 折、三年付 6 折仅给出比例，精确价格未录入";

/** 套餐说明：[套餐 ID, 原文, 新值] */
const PLAN_NOTES = [
  ...["chuyun-fuli-monthly", "chuyun-jinjie-monthly", "lingyun-monthly", "lingyun-quarterly", "lingyun-annual", "yuyun-monthly", "yuyun-quarterly", "yuyun-annual"].map(
    (s) => [`dalaoyun-${s}`, DALAOYUN_FROM, DALAOYUN_TO],
  ),
  ...["xingyao", "xinghuan", "yinhe", "yuzhou"].flatMap((tier) =>
    ["monthly", "quarterly", "semiannual", "annual"].map((cycle) => [`feimaoyun-${tier}-${cycle}`, FEIMAOYUN_FROM, FEIMAOYUN_TO]),
  ),
  ["flyv-huangjin-monthly", "适合 TikTok、跨境电商；不适用优惠码", "不适用优惠码"],
];

/** 移到品牌自述的说法：[品牌 ID, 加进 officialClaims.highlights 的一条] */
const CLAIM_HIGHLIGHTS = [["flyv", "独享黄金专线适合 TikTok、跨境电商"]];

const problems = [];
const SPEED_OR_SCENARIO = /(?:晚)?高峰[^，,；;。]{0,6}?(?:不限速|不降速|稳定)|单节点(?:最高|峰值)|低延迟|适合/;
for (const [id, , to] of PLAN_NOTES) if (SPEED_OR_SCENARIO.test(to)) problems.push(`脚本清单有误：套餐 ${id} 的新值仍有速度或场景说法`);

function only(list, key, id, file) {
  const found = list.filter((x) => x[key] === id);
  if (found.length !== 1) {
    problems.push(`${file} 里 ${key} 为 ${id} 的记录有 ${found.length} 条，应为 1 条`);
    return null;
  }
  return found[0];
}

const plans = read("data/plans.json");
const planResults = PLAN_NOTES.map(([id, from, to]) => {
  const plan = only(plans, "id", id, "data/plans.json");
  if (!plan) return { id, status: null };
  if (plan.notes === to) return { id, status: "already" };
  if (plan.notes !== from) {
    problems.push(`套餐 ${id} 的 notes 当前是「${plan.notes}」，不是预期的原文「${from}」`);
    return { id, status: null };
  }
  plan.notes = to;
  return { id, status: "changed" };
});

const brands = read("data/brands.json");
const claimResults = CLAIM_HIGHLIGHTS.map(([id, text]) => {
  const brand = only(brands, "id", id, "data/brands.json");
  if (!brand) return { id, status: null };
  if (!brand.officialClaims) {
    problems.push(`品牌 ${id} 没有 officialClaims，不能加品牌自述`);
    return { id, status: null };
  }
  const list = brand.officialClaims.highlights ?? [];
  if (list.includes(text)) return { id, status: "already" };
  brand.officialClaims.highlights = [...list, text];
  return { id, status: "changed" };
});

if (problems.length) {
  for (const p of problems) console.error(`✘ ${p}`);
  console.error(`\n没有写入任何文件：${problems.length} 处与预期对不上，请先核对数据。`);
  process.exit(1);
}

if (planResults.some((r) => r.status === "changed")) write("data/plans.json", plans);
if (claimResults.some((r) => r.status === "changed")) write("data/brands.json", brands);

const LABEL = { changed: "已改", already: "此前已改" };
const tally = (rows) => Object.entries(rows.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {})).map(([k, n]) => `${LABEL[k]} ${n}`).join("，");
console.log(`  套餐说明 ${planResults.length} 条：${tally(planResults)}`);
for (const r of claimResults) console.log(`  品牌自述 ${r.id}（${LABEL[r.status]}）：highlights 加上「${CLAIM_HIGHLIGHTS.find(([id]) => id === r.id)[1]}」`);

// 清单之外、已发布品牌的套餐说明里仍有速度或场景说法：只提醒（npm run validate 会拦下）
const published = new Set(brands.filter((b) => b.status === "published").map((b) => b.id));
for (const p of plans) if (published.has(p.brandId) && p.notes && SPEED_OR_SCENARIO.test(p.notes)) console.warn(`⚠ 套餐 ${p.id} 的说明仍有速度或场景说法：${p.notes}`);
console.log("✔ 套餐说明清理完成");
