/**
 * 资料面排名的核对报告：把每个品牌的计分输入、三项分数、资料分、名次、分档和换权重后的名次区间打印出来，
 * 并写入 reports/profile-ranking.md。任何人拿这份报告和 data/plans.json、data/brands.json 都能逐项复算。
 *
 * 用法：npx tsx scripts/profile-ranking-report.ts
 * 只读数据文件，不修改任何数据。规则见 lib/profile-ranking.ts 的 PROFILE_RANK_CONFIG。
 */
import fs from "node:fs";
import path from "node:path";

import {
  computeProfileRanking,
  PROFILE_DIMENSIONS,
  PROFILE_RANK_CONFIG,
  profileExcludedPlansText,
  profileRankDisclaimers,
  profileRankDriversText,
  profileRankMethod,
} from "../lib/profile-ranking";
import type { Brand, Plan } from "../lib/types";

const root = process.cwd();
const read = <T>(rel: string): T => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8")) as T;

const cfg = PROFILE_RANK_CONFIG;
const brands = read<Brand[]>("data/brands.json").filter((b) => b.status === "published" && !b.isExample);
const ids = new Set(brands.map((b) => b.id));
const plans = read<Plan[]>("data/plans.json").filter((p) => ids.has(p.brandId));
const nameOf = new Map(brands.map((b) => [b.id, b.name]));

const ranking = computeProfileRanking(brands, plans);
const method = profileRankMethod();

const money = (n: number) => `¥${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, "")}`;
const out: string[] = [];
out.push(`# ${cfg.boardTitle}（${cfg.boardTag}）核对报告`, "");
out.push(`> 由 scripts/profile-ranking-report.ts 生成。模型：${cfg.version}。`, "");
out.push(
  `参与排名 ${ranking.rows.length} 家；榜内中位数：${cfg.labels.entryPrice} ${money(ranking.medians.entryPrice)}，${cfg.labels.unitPrice} ¥${ranking.medians.unitPrice}。` +
    `权重：${PROFILE_DIMENSIONS.map((d) => `${cfg.labels[d]} ${cfg.weights[d]}%`).join("、")}。稳健性检验试了 ${ranking.neighborhoodCombos} 组权重。`,
  "",
);

out.push("## 名次表", "");
out.push(`| 名次 | 品牌 | ${cfg.scoreName} | 入门价分 | 单价分 | 订阅分 | 分档 | 换权重后的名次区间 |`, "|---|---|---|---|---|---|---|---|");
for (const r of ranking.rows) {
  out.push(
    `| ${r.rank}${r.tied ? "（并列）" : ""} | ${nameOf.get(r.brandId)} | ${r.total} | ${r.scores.entryPrice} | ${r.scores.unitPrice} | ${r.scores.subscription} | ${cfg.bandLabels[r.band]} | ${r.rankBest}–${r.rankWorst} |`,
  );
}

const driversText = profileRankDriversText(ranking.drivers, (id) => nameOf.get(id) ?? id);
if (driversText) out.push("", "## 名次跟着什么走（由数据算出）", "", driversText);

out.push("", "## 每家的计分输入", "");
out.push("| 品牌 | 月付入门价（套餐，流量） | 月付各档每 GB 单价 | 平均每 GB | 订阅链接政策 |", "|---|---|---|---|---|");
for (const r of ranking.rows) {
  out.push(
    `| ${nameOf.get(r.brandId)} | ${money(r.entry.price)}（${r.entry.planName}，${r.entry.trafficGB} GB） | ${r.tiers.map((t) => `${t.trafficGB} GB ${money(t.price)} → ${t.perGB}`).join("；")} | ${r.unitPrice} | ${cfg.subscriptionLabels[r.policy]} |`,
  );
}

out.push("", "## 按规则排除的套餐", "");
if (ranking.excludedPlans.length) {
  for (const p of ranking.excludedPlans)
    out.push(`- ${nameOf.get(p.brandId)}「${p.planName}」${money(p.price)} / ${p.trafficGB} GB（${p.planId}）：备注含「${cfg.pricePlans.excludeNoteContains}」；影响：${p.effect.kind}`);
  // 榜单页上显示的就是这一段文字
  out.push("", `页面文字：${profileExcludedPlansText(ranking.excludedPlans, (id) => nameOf.get(id) ?? id)}`);
} else out.push("- 无");

out.push("", "## 不参与排名的品牌", "");
if (ranking.unranked.length) for (const u of ranking.unranked) out.push(`- ${nameOf.get(u.brandId)}：${u.missing.join("；")}`);
else out.push("- 无");

out.push("", "## 计分规则（由常量表生成）", "");
for (const it of method.items) out.push(`- **${it.label}（权重 ${it.weightPct}%）**：${it.rule}`);
out.push(`- ${method.scope}`, `- ${method.total}`, `- ${method.ties}`, `- ${method.missing}`, `- ${method.bands}`, `- ${method.relative}`, `- ${method.notScored}`);

out.push("", "## 榜单上必须出现的说明", "");
profileRankDisclaimers().forEach((d, i) => out.push(`${i + 1}. ${d}`));
out.push("");

const target = path.join(root, "reports", "profile-ranking.md");
fs.writeFileSync(target, out.join("\n"), "utf8");

for (const r of ranking.rows) {
  console.log(
    `${String(r.rank).padStart(2)}${r.tied ? "=" : " "} ${String(nameOf.get(r.brandId)).padEnd(8, "　")} ${cfg.scoreName} ${r.total}  入门 ${r.scores.entryPrice} 单价 ${r.scores.unitPrice} 订阅 ${String(r.scores.subscription).padStart(3)}  ${cfg.bandLabels[r.band]}  ${r.rankBest}–${r.rankWorst}`,
  );
}
console.log(`\n中位数：入门价 ${money(ranking.medians.entryPrice)}，每 GB ¥${ranking.medians.unitPrice}；试算 ${ranking.neighborhoodCombos} 组权重；排除套餐 ${ranking.excludedPlans.length} 条；未参与 ${ranking.unranked.length} 家`);
if (driversText) console.log(`\n${driversText}`);
console.log(`已写入 ${path.relative(root, target)}`);
