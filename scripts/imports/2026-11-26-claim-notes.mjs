/**
 * 2026-11-26 品牌自述框的说明改为照实的说法（站长 2026-11-26 决定，审计 KW-04 的一部分）。
 *
 * 背景：品牌页「品牌定位」框下面的说明（data/brands.json 的 officialClaims.note）有 12 个已发布品牌写着「以实测为准」。
 * 本站暂不提供实测截图（lib/scoring.ts 的 FIELD_TEST_POLICY），页面上没有可以「为准」的本站实测，这句话与现状不符。
 * 站长决定：「评测」「深度评测」的用词全部保留，只把这 12 条说明改成照实的写法，例如「以官方说明为准，本站暂未实测」。
 *
 * 改动范围：只改这 12 个品牌的 officialClaims.note，一字一句写明原文和新值。
 *  - 当前值等于原文才替换；已经等于新值就跳过（脚本可以重复运行）；两者都不是就报错退出，不写任何文件。
 *  - 不改品牌的 updatedAt、verifiedAt：事实没有变化，只是说明的措辞。
 *  - 已下线的星岛梦（xingdaomeng）同样写着「以实测为准」，不在已发布页面上，按站长「只改这 12 条」不动；
 *    以后恢复上线时，把它加进 NOTES 再运行一次。
 *
 * 注意：这几条说明最早由 2026-11-12-supplement.mjs、2026-11-13-finalize-batch1.mjs、2026-11-13-brand-batch2.mjs 写入。
 * 重新运行那几个旧脚本以后，要再运行一次本脚本；npm run validate 也会拦下暂停实测期间仍写着「以实测为准」的已发布品牌。
 *
 * 运行：node scripts/imports/2026-11-26-claim-notes.mjs
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, ""));
const write = (rel, value) => fs.writeFileSync(path.join(root, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");

/** 第二批品牌共用的原文与新值 */
const BATCH2_FROM = "以上为品牌自述，未经本站实测；速度、稳定性与流媒体 / AI 可用性以实测为准。";
const BATCH2_TO = "以上为品牌自述；速度、稳定性与流媒体 / AI 可用性以官方说明为准，本站暂未实测。";

/** [品牌 ID, 原文, 新值] */
const NOTES = [
  [
    "lingdongyun",
    "以上为品牌提供资料中的自述；速度、稳定性与流媒体/AI 可用性品牌自身也声明不作持续保证，以实测为准",
    "以上为品牌提供资料中的自述；速度、稳定性与流媒体/AI 可用性品牌自身也声明不作持续保证，本站暂未实测",
  ],
  ["wavenet", "以上为品牌提供资料中的自述，可用性以实测为准", "以上为品牌提供资料中的自述，可用性以官方说明为准，本站暂未实测"],
  ["wuyou", BATCH2_FROM, BATCH2_TO],
  ["firefly", BATCH2_FROM, BATCH2_TO],
  ["weituyun", `${BATCH2_FROM} 欧洲 3 个节点为英国、德国、法国各 1 个。`, `${BATCH2_TO} 欧洲 3 个节点为英国、德国、法国各 1 个。`],
  ["lingmao", BATCH2_FROM, BATCH2_TO],
  ["quanqiuyun", BATCH2_FROM, BATCH2_TO],
  ["kuajie", BATCH2_FROM, BATCH2_TO],
  ["shanyue", BATCH2_FROM, BATCH2_TO],
  ["sogoyun", BATCH2_FROM, BATCH2_TO],
  ["guangsuyun", BATCH2_FROM, BATCH2_TO],
  ["u1s1", `${BATCH2_FROM} 欧洲节点为英国、德国、法国。`, `${BATCH2_TO} 欧洲节点为英国、德国、法国。`],
];

const problems = [];
for (const [id, , to] of NOTES) if (to.includes("以实测为准")) problems.push(`脚本清单有误：${id} 的新值仍写着「以实测为准」`);

const brands = read("data/brands.json");
const results = NOTES.map(([id, from, to]) => {
  const found = brands.filter((b) => b.id === id);
  if (found.length !== 1) {
    problems.push(`data/brands.json 里 id 为 ${id} 的品牌有 ${found.length} 个，应为 1 个`);
    return { id, status: null };
  }
  const brand = found[0];
  // 2026-11-26 时这 12 个都是已发布品牌；以后某个品牌下线了，重新运行时照样改，只提醒一句
  if (brand.status !== "published") console.warn(`⚠ ${id} 现在不是已发布品牌（${brand.status}）`);
  const claims = brand.officialClaims;
  const current = claims?.note ?? null;
  if (current === to) return { id, status: "already" };
  if (current !== from) {
    problems.push(`${id} 的 officialClaims.note 当前是「${current}」，不是预期的原文「${from}」`);
    return { id, status: null };
  }
  claims.note = to;
  return { id, status: "changed" };
});

if (problems.length) {
  for (const p of problems) console.error(`✘ ${p}`);
  console.error(`\n没有写入任何文件：${problems.length} 处与预期对不上，请先核对数据。`);
  process.exit(1);
}

if (results.some((r) => r.status === "changed")) write("data/brands.json", brands);

const LABEL = { changed: "已改", already: "此前已改" };
for (const r of results) console.log(`  ${r.id}（${LABEL[r.status]}）`);

// 清单之外、已发布、仍写着「以实测为准」的品牌：只提醒，不改（npm run validate 会拦下）
const leftovers = brands.filter((b) => b.status === "published" && /以实测为准/.test(b.officialClaims?.note ?? ""));
for (const b of leftovers) console.warn(`⚠ ${b.id} 的品牌自述说明仍写着「以实测为准」：${b.officialClaims.note}`);
console.log(`✔ 品牌自述说明：本次改动 ${results.filter((r) => r.status === "changed").length} 条，清单共 ${NOTES.length} 条`);
