/**
 * 2026-12-11 星岛梦恢复上线后补做 2026-11-26 审计时其他品牌已做过的清理（星岛梦当时已下线，没有一起改）：
 *  1. 品牌自述说明的「以实测为准」改成照实的写法（与 2026-11-26-claim-notes.mjs 第二批品牌同一句）；
 *  2. 套餐说明里的「晚高峰不降速」去掉：套餐说明只写套餐条款，这句品牌说法已经在 officialClaims.speedPolicy 里（审计 CD-04）；
 *  3. 品牌档案文章的 title 缩短、description 以「星岛梦机场」开头（审计 TS-06、KW-03，写法与其他品牌一致）。
 * 资料本身不变。可重复运行。
 * 运行：node scripts/imports/2026-12-11-xingdaomeng-cleanup.mjs（在 2026-12-11-brand-database.mjs 之后）
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const rel = (p) => path.join(root, p);
const readJson = (p) => {
  const raw = fs.readFileSync(rel(p), "utf8").replace(/^﻿/, "");
  return { raw, data: JSON.parse(raw) };
};
const save = (p, raw, data) => {
  const next = `${JSON.stringify(data, null, 2)}\n`;
  if (next !== raw) fs.writeFileSync(rel(p), next, "utf8");
  return next !== raw;
};

const NOTE_FROM = "以上为品牌自述，未经本站实测；速度、稳定性与流媒体 / AI 可用性以实测为准。";
const NOTE_TO = "以上为品牌自述；速度、稳定性与流媒体 / AI 可用性以官方说明为准，本站暂未实测。";

const B = readJson("data/brands.json");
const xdm = B.data.find((b) => b.id === "xingdaomeng");
if (xdm.officialClaims?.note === NOTE_FROM) xdm.officialClaims.note = NOTE_TO;
else if (xdm.officialClaims?.note !== NOTE_TO) throw new Error(`星岛梦的品牌自述说明不是预期的原文：${xdm.officialClaims?.note}`);

const P = readJson("data/plans.json");
for (const p of P.data.filter((x) => x.brandId === "xingdaomeng")) {
  if (p.notes) p.notes = p.notes.replace(/[；;]\s*晚高峰不降速/, "").replace(/^晚高峰不降速[；;]?\s*/, "");
}

const mdxPath = rel("content/brands/xingdaomeng.mdx");
const mdx = fs.readFileSync(mdxPath, "utf8");
const nextMdx = mdx
  .replace(/^title: ".*"$/m, 'title: "星岛梦机场档案与套餐评测：四档周期套餐与永久流量包"')
  .replace(
    /^description: ".*"$/m,
    'description: "星岛梦机场（StarDream）资料：IEPL / IPLC 专线，50+ 节点；四档月付 ¥25 至 ¥130，每月 150 至 1000 GB，另有 ¥96 年付小包、三档永久流量包与定制套餐；官方不推荐订阅链接。"',
  )
  // 推广相关的 FAQ 与其他品牌同一写法：问题以「推广信息：」开头，答案以商业推广声明收尾
  .replace('  - q: "星岛梦的贴心小包能用优惠码吗？"', '  - q: "推广信息：星岛梦的贴心小包能用优惠码吗？"')
  // 正文不在推广框外提优惠码（优惠码只出现在品牌页标注了推广的位置与推广 FAQ）
  .replace("优惠码 nmw888 为 9 折，限新用户，不适用于贴心小包，实付金额以结算页为准。品牌自述提到", "品牌自述提到")
  .replace("要一次付 ¥96，并且不能用优惠码。", "要一次付 ¥96。")
  // 文章内容改过，updatedAt 跟着改
  .replace(/^updatedAt: 2026-11-14$/m, "updatedAt: 2026-12-11")
  .replace(
    "贴心小包只有年付，一次付 ¥96，每月 60 GB，备注为全 IPLC 专线。\"",
    "贴心小包只有年付，一次付 ¥96，每月 60 GB，备注为全 IPLC 专线。优惠码属于商业推广内容，不影响本站的数据与评分，规则写在商业推广声明页（页脚可进入）。\"",
  );
if (nextMdx !== mdx) fs.writeFileSync(mdxPath, nextMdx, "utf8");

// 品牌卡不写优惠码（审计：推广内容只放在标注了推广的位置）
const C = readJson("data/brand-cards.json");
const card = (Array.isArray(C.data) ? C.data : Object.values(C.data)).find((c) => c.brandId === "xingdaomeng");
if (card && /优惠码/.test(card.caution)) card.caution = "无固定无理由退款承诺，按订单及套餐条款执行";

const wrote = [
  save("data/brands.json", B.raw, B.data) && "brands",
  save("data/plans.json", P.raw, P.data) && "plans",
  save("data/brand-cards.json", C.raw, C.data) && "brand-cards",
  nextMdx !== mdx && "xingdaomeng.mdx",
].filter(Boolean);
console.log(`完成：${wrote.length ? `写入 ${wrote.join("、")}` : "内容没有变化"}`);
