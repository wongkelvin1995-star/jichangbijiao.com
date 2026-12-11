// 只读：MD（20 家现有品牌）与站内数据的差异报告。用法：node scripts/imports/lib/_diff-brand-md.mjs <MD 路径> <输出 JSON>
import fs from "node:fs";
import { brandIdFor, findPlan } from "./match-brand-md-2026-12-09.mjs";
import { parseIndex, parseSection, splitSections } from "./parse-brand-md-2026-12-09.mjs";

const text = fs.readFileSync(process.argv[2], "utf8");
const brands = JSON.parse(fs.readFileSync("data/brands.json", "utf8"));
const plans = JSON.parse(fs.readFileSync("data/plans.json", "utf8"));
const idx = parseIndex(text).slice(0, 20);
const secs = splitSections(text).slice(0, 20).map(parseSection);
const report = [];
for (let i = 0; i < 20; i++) {
  const md = { ...secs[i], indexName: idx[i].name, indexUrl: idx[i].url, rank: idx[i].rank };
  const id = brandIdFor(md.indexName, brands);
  const b = brands.find((x) => x.id === id);
  const site = plans.filter((p) => p.brandId === id);
  const used = new Set();
  const priceDiff = [];
  const trafficDiff = [];
  const onlyMd = [];
  const ambiguous = [];
  for (const p of md.plans) {
    for (const c of p.cycles) {
      const r = findPlan(site, p, c.cycle);
      if (!r.plan) {
        (r.how.startsWith("多个") ? ambiguous : onlyMd).push(`${p.name} ${c.cycle} ¥${c.price}${p.trafficGB ? ` ${p.trafficGB}GB` : ""}（${r.how}）`);
        continue;
      }
      used.add(r.plan.id);
      if (r.plan.price !== c.price) priceDiff.push(`${r.plan.id}：¥${r.plan.price} → ¥${c.price}`);
      if (p.trafficGB !== null && r.plan.trafficGB !== p.trafficGB) trafficDiff.push(`${r.plan.id}：${r.plan.trafficGB} → ${p.trafficGB} GB`);
    }
  }
  const onlySite = site.filter((p) => !used.has(p.id)).map((p) => `${p.id}（${p.name} ${p.billingCycle} ¥${p.price}）`);
  const fields = {
    purchaseUrl: [b.purchaseUrl, md.indexUrl],
    founded: [b.founded, md.founded],
    nodeCount: [b.nodeCount, md.nodeCount],
    nodesByRegion: [JSON.stringify(b.nodesByRegion), JSON.stringify(md.nodesByRegion)],
    protocols: [JSON.stringify(b.protocols), md.protocol],
    trial: [b.support?.trialNote ?? null, md.trial],
    refund: [b.support?.refundNote ?? null, md.refund],
    payment: [JSON.stringify(b.paymentMethods), md.payment],
    channels: [JSON.stringify(b.support?.channels), md.supportChannels],
    promo: [`${b.promo?.code ?? ""} ${b.promo?.discount ?? ""}`, `${md.promoCode} ${md.promoDiscount}`],
  };
  report.push({ rank: md.rank, id, name: b.name, status: b.status, priceDiff, trafficDiff, onlyMd, onlySite, ambiguous, fields, notes: md.planUnread });
}
fs.writeFileSync(process.argv[3], JSON.stringify(report, null, 2));
for (const r of report) {
  console.log(`\n## ${r.rank} ${r.name}（${r.id}，${r.status}）`);
  if (r.priceDiff.length) console.log(`  价格不同 ${r.priceDiff.length}：${r.priceDiff.join("；")}`);
  if (r.trafficDiff.length) console.log(`  流量不同 ${r.trafficDiff.length}：${r.trafficDiff.join("；")}`);
  if (r.onlyMd.length) console.log(`  只在 MD ${r.onlyMd.length}：${r.onlyMd.join("；")}`);
  if (r.onlySite.length) console.log(`  只在站内 ${r.onlySite.length}：${r.onlySite.join("；")}`);
  if (r.ambiguous.length) console.log(`  配对不唯一：${r.ambiguous.join("；")}`);
  for (const [k, [a, m]] of Object.entries(r.fields)) if (String(a ?? "") !== String(m ?? "") && m !== null) console.log(`  ${k}：${a} → ${m}`);
}
