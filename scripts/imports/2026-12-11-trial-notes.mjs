/**
 * 2026-12-11 站长确认：有一说一、星岛梦都没有试用（「有一说一和星岛梦都没有试用」）。
 * 资料库（2026-12-09）里这两家没有试用一项，品牌资料完整度因此停在 99%；补上后为 100%。
 * 同时把两篇品牌档案里「资料没有列出试用说明」的说法改成照实的写法（文章内容改了，updatedAt 跟着改）。
 * 可重复运行。
 * 运行：node scripts/imports/2026-12-11-trial-notes.mjs
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const rel = (p) => path.join(root, p);
const DATE = "2026-12-11";
const TRIAL = { u1s1: "无免费试用", xingdaomeng: "无免费试用" };

const file = "data/brands.json";
const raw = fs.readFileSync(rel(file), "utf8").replace(/^﻿/, "");
const brands = JSON.parse(raw);
for (const [id, note] of Object.entries(TRIAL)) {
  const b = brands.find((x) => x.id === id);
  if (!b) throw new Error(`找不到品牌 ${id}`);
  if (b.support.trialNote === note) continue;
  if (b.support.trialNote) throw new Error(`${id} 已有试用说明「${b.support.trialNote}」，没有覆盖`);
  b.support.trialNote = note;
  b.updatedAt = DATE;
}
const next = `${JSON.stringify(brands, null, 2)}\n`;
const wrote = [];
if (next !== raw) {
  fs.writeFileSync(rel(file), next, "utf8");
  wrote.push("brands");
}

const EDITS = {
  "content/brands/u1s1.mdx": [["资料没有列出试用说明，退款写的是需通过工单咨询。", "没有免费试用，退款写的是需通过工单咨询。"]],
  "content/brands/xingdaomeng.mdx": [
    ['"想先试用再付费的人，资料没有列出试用说明"', '"想先免费试用再付费的人，星岛梦没有免费试用"'],
    ["资料没有列出试用说明，退款一栏写的是", "没有免费试用，退款一栏写的是"],
  ],
};
for (const [p, pairs] of Object.entries(EDITS)) {
  const before = fs.readFileSync(rel(p), "utf8");
  let t = before;
  for (const [a, b] of pairs) {
    if (t.includes(a)) t = t.replace(a, b);
    else if (!t.includes(b)) throw new Error(`${p} 找不到：${a}`);
  }
  if (t !== before) {
    t = t.replace(/^updatedAt: .*$/m, `updatedAt: ${DATE}`);
    fs.writeFileSync(rel(p), t, "utf8");
    wrote.push(path.basename(p));
  }
}
console.log(`完成：${wrote.length ? `写入 ${wrote.join("、")}` : "内容没有变化"}`);
