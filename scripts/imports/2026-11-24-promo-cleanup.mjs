/**
 * 2026-11-24 优惠码清理（2026-11-18 审计复核 R2-01、R2-07）。
 *
 * 商业推广声明（/disclosure/）写的是：优惠码属于推广信息，放在标注“推广信息”的独立区块中。
 * 品牌页的「推广信息：优惠码」框和侧栏的同名区块已经写全了每个品牌的优惠码条件（data/brands.json 的 promo），
 * 但下面两处数据还把优惠码条件当成普通说明，显示在没有推广标注的位置：
 *  - brand-cards.json：14 个已发布品牌的“注意”一行写着优惠码的适用范围或限制。这一行显示在品牌页的“注意”、
 *    首页与 /brands/ 的品牌卡、排行榜的“购买前留意”和对比工具的“注意”段落里。
 *    这里只删掉优惠码那一句，同一行里退款、试用、付费周期、地区、设备的说明一字不改。
 *  - plans.json：浪网“年付标准”的备注是“不适用优惠码 lw888”，把码本身带进了价格表、价格表的悬停说明和对比工具的“附加说明”。
 *    改成与其他套餐备注一致的“不适用优惠码”，不写码。
 *
 * 不改动的部分：价格、流量、周期、设备、来源，以及核实日期与更新日期（事实没有变化，只是把推广内容移出这些位置）。
 * 已下线的星岛梦（xingdaomeng）不在清单里，不动。
 *
 * 每处改动都写明原文：当前值等于原文才替换；已经等于新值就跳过（脚本可以重复运行）；
 * 两者都不是就报错退出，不写任何文件。
 *
 * 浪网这条备注最早由 2026-11-12-brand-materials.mjs 写入（2026-11-24 时那里仍是旧写法）。
 * 如果那里还没改，整批重新生成套餐以后再运行一次本脚本，备注会重新改成“不适用优惠码”。
 *
 * 运行：node scripts/imports/2026-11-24-promo-cleanup.mjs
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^\uFEFF/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

/** 品牌卡“注意”一行：[品牌 ID, 原文, 删掉优惠码那一句以后] */
const CAUTIONS = [
  ["lingdongyun", "优惠码不适用穿云、流量包与定制；无免费试用", "无免费试用"],
  ["muguang-jiasu", "优惠码不适用年付轻量版；无免费试用；退款条件需先问客服", "无免费试用；退款条件需先问客服"],
  ["breezenet", "不支持退款；无免费试用；优惠码只适用乘风、破风、御风", "不支持退款；无免费试用"],
  ["feimaoyun", "优惠码限新用户季付及以上；无免费试用；退款需联系客服", "无免费试用；退款需联系客服"],
  ["wavenet", "退款与试用需联系客服；优惠码不适用年付标准", "退款与试用需联系客服"],
  ["flyv", "优惠码限新用户首单；退款与试用需联系客服", "退款与试用需联系客服"],
  ["yinxingren", "一次性流量包限 1–3 台设备；小流量包不适用优惠码；无免费试用", "一次性流量包限 1–3 台设备；无免费试用"],
  ["wuyou", "没有半年付；MINI 链接不适用优惠码；退款依订单条件处理", "没有半年付；退款依订单条件处理"],
  ["firefly", "没有半年付；优惠码限新用户且不适用年付版；退款走工单", "没有半年付；退款走工单"],
  ["weituyun", "优惠码限新用户，不适用两款年付版；退款无固定比例和期限", "退款无固定比例和期限"],
  ["quanqiuyun", "节点只有港台日新美，其他地区需联系客服；独享节点不适用优惠码", "节点只有港台日新美，其他地区需联系客服"],
  ["kuajie", "只有轻云有季付价；优惠码限新用户", "只有轻云有季付价"],
  ["shanyue", "年付版不适用优惠码；退款需通过工单申请", "退款需通过工单申请"],
  ["u1s1", "就是好用包不适用优惠码；退款需通过工单咨询", "退款需通过工单咨询"],
];

/** 套餐备注：[套餐 ID, 原文, 新值] */
const PLAN_NOTES = [["wavenet-nianfu-biaozhun-annual", "不适用优惠码 lw888", "不适用优惠码"]];

const problems = [];

/** 新值本身先自查：品牌卡不再提优惠码，套餐备注不再写码 */
for (const [brandId, , to] of CAUTIONS) if (to.includes("优惠码")) problems.push(`脚本清单有误：品牌卡 ${brandId} 的新值仍提到优惠码`);
for (const [planId, , to] of PLAN_NOTES) if (/lw888/i.test(to)) problems.push(`脚本清单有误：套餐 ${planId} 的新值仍写着优惠码`);

/** 一条记录的一个字段按“原文 → 新值”处理，返回 changed / already；对不上时记入 problems 并返回 null */
function apply(record, field, from, to, label) {
  const current = record[field];
  if (current === to) return "already";
  if (current !== from) {
    problems.push(`${label} 的 ${field} 当前是「${current}」，不是预期的原文「${from}」`);
    return null;
  }
  record[field] = to;
  return "changed";
}

/** 按 ID 找唯一的一条记录；找不到或不唯一时记入 problems */
function only(list, key, id, file) {
  const found = list.filter((x) => x[key] === id);
  if (found.length !== 1) {
    problems.push(`${file} 里 ${key} 为 ${id} 的记录有 ${found.length} 条，应为 1 条`);
    return null;
  }
  return found[0];
}

// ---------- 品牌卡“注意” ----------
const cards = read("data/brand-cards.json");
const cardResults = CAUTIONS.map(([brandId, from, to]) => {
  const card = only(cards, "brandId", brandId, "data/brand-cards.json");
  return { id: brandId, to, status: card ? apply(card, "caution", from, to, `品牌卡 ${brandId}`) : null };
});

// ---------- 套餐备注 ----------
const plans = read("data/plans.json");
const planResults = PLAN_NOTES.map(([planId, from, to]) => {
  const plan = only(plans, "id", planId, "data/plans.json");
  return { id: planId, to, status: plan ? apply(plan, "notes", from, to, `套餐 ${planId}`) : null };
});

if (problems.length) {
  for (const p of problems) console.error(`✘ ${p}`);
  console.error(`\n没有写入任何文件：${problems.length} 处与预期的原文对不上，请先核对数据。`);
  process.exit(1);
}

if (cardResults.some((r) => r.status === "changed")) write("data/brand-cards.json", cards);
if (planResults.some((r) => r.status === "changed")) write("data/plans.json", plans);

const STATUS_LABEL = { changed: "已改", already: "此前已改" };
for (const r of cardResults) console.log(`  品牌卡 ${r.id}（${STATUS_LABEL[r.status]}）：注意 → ${r.to}`);
for (const r of planResults) console.log(`  套餐 ${r.id}（${STATUS_LABEL[r.status]}）：备注 → ${r.to}`);

// 清单之外的已发布品牌如果还在“注意”里写优惠码，这里只提醒，不改（tests/brand-promo-labels.test.ts 会拦下）
const brands = read("data/brands.json");
const published = new Set(brands.filter((b) => b.status === "published").map((b) => b.id));
const leftovers = cards.filter((c) => published.has(c.brandId) && /优惠码/.test(`${c.line}${c.advantage}${c.usage}${c.caution}`));
for (const c of leftovers) console.warn(`⚠ 品牌卡 ${c.brandId} 仍提到优惠码：${c.caution}`);

const changed = [...cardResults, ...planResults].filter((r) => r.status === "changed").length;
console.log(`✔ 优惠码清理完成：本次改动 ${changed} 处，品牌卡 ${cardResults.length} 条、套餐备注 ${planResults.length} 条已是新写法`);
