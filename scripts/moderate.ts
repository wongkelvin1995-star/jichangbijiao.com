/**
 * 读者反馈审核脚本（无后台 UI 的首期方案）。
 *
 *   npm run moderate -- list                       # 列出待审核
 *   npm run moderate -- show <id>
 *   npm run moderate -- approve <id> [--note "编辑备注"]   # 写入 data/reviews.json（公开展示，需重新构建）
 *   npm run moderate -- reject <id> [--note "原因"]
 *   npm run moderate -- purge                      # 删除提交满 180 天的待审核与已拒绝记录（隐私政策；生产环境每天用定时任务运行，见 docs/DEPLOYMENT.md）
 */
import fs from "node:fs";
import path from "node:path";

import { loadEnv } from "./env.mjs";
import { pendingFile, readJsonl, rejectedFile, writeJsonl, type PendingReview } from "../lib/feedback-store";
import { reviewSchema } from "../lib/schemas";
import type { Review } from "../lib/types";

loadEnv();

const args = process.argv.slice(2);
const cmd = args[0];
const id = args[1];
const noteIdx = args.indexOf("--note");
const note = noteIdx !== -1 ? args[noteIdx + 1] : null;
const reviewsPath = path.join(process.cwd(), "data", "reviews.json");

function readReviews(): Review[] {
  return JSON.parse(fs.readFileSync(reviewsPath, "utf8")) as Review[];
}
function writeReviews(rows: Review[]) {
  fs.writeFileSync(reviewsPath, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
}

const pending = readJsonl<PendingReview>(pendingFile());

switch (cmd) {
  case "list": {
    if (!pending.length) {
      console.log("没有待审核的反馈。");
      break;
    }
    for (const r of pending) {
      console.log(`${r.id}  [${r.kind}] ${r.targetType}:${r.targetId}  ${r.createdAt}\n   ${r.content.slice(0, 80).replace(/\n/g, " ")}${r.content.length > 80 ? "…" : ""}`);
    }
    break;
  }
  case "show": {
    const r = pending.find((x) => x.id === id);
    if (!r) {
      console.error("未找到该 ID");
      process.exit(1);
    }
    console.log(JSON.stringify(r, null, 2));
    break;
  }
  case "approve": {
    const r = pending.find((x) => x.id === id);
    if (!r) {
      console.error("未找到该 ID");
      process.exit(1);
    }
    const approved: Review = {
      id: r.id,
      kind: r.kind,
      targetType: r.targetType,
      targetId: r.targetId,
      content: r.content,
      contact: null, // 联系方式不进入公开文件
      status: "approved",
      createdAt: r.createdAt,
      moderatedAt: new Date().toISOString(),
      moderatorNote: note,
      displayName: r.displayName ?? null,
    };
    reviewSchema.parse(approved);
    const rows = readReviews().filter((x) => x.id !== approved.id);
    rows.push(approved);
    writeReviews(rows);
    writeJsonl(pendingFile(), pending.filter((x) => x.id !== id));
    console.log(`已通过 ${id}，写入 data/reviews.json。重新构建后公开展示；联系方式已从公开文件剔除。`);
    break;
  }
  case "reject": {
    const r = pending.find((x) => x.id === id);
    if (!r) {
      console.error("未找到该 ID");
      process.exit(1);
    }
    const rejected = readJsonl<PendingReview>(rejectedFile());
    rejected.push({ ...r, status: "rejected", moderatedAt: new Date().toISOString(), moderatorNote: note });
    writeJsonl(rejectedFile(), rejected);
    writeJsonl(pendingFile(), pending.filter((x) => x.id !== id));
    console.log(`已拒绝 ${id}。`);
    break;
  }
  case "purge": {
    // 隐私政策：待审核与已拒绝的反馈自提交之日起最多保存 180 天（按 createdAt 算，已拒绝的不按审核日期顺延）。
    // 没有到期的记录时不改写文件：网站进程随时可能往 pending.jsonl 追加新反馈，少写一次就少一次覆盖新提交的机会。
    const cutoff = Date.now() - 180 * 86_400_000;
    const fresh = (r: PendingReview) => new Date(r.createdAt).getTime() > cutoff;
    const rejected = readJsonl<PendingReview>(rejectedFile());
    const kept = rejected.filter(fresh);
    if (kept.length !== rejected.length) writeJsonl(rejectedFile(), kept);
    const keptPending = pending.filter(fresh);
    if (keptPending.length !== pending.length) writeJsonl(pendingFile(), keptPending);
    console.log(`已清理：拒绝 ${rejected.length - kept.length} 条，待审核 ${pending.length - keptPending.length} 条。`);
    break;
  }
  default:
    console.log("用法：npm run moderate -- list | show <id> | approve <id> [--note ...] | reject <id> [--note ...] | purge");
}
