import type { ReviewTarget } from "./types";

/**
 * 读者反馈审核通过后在哪里公开展示（审计 SC-04）。目前只有品牌页会渲染审核通过的反馈
 * （app/brands/[slug]/page.tsx 调用 getApprovedReviews("brand", …)）；其他页面收到的反馈只用于纠错和改进，不在页面上展示。
 * 改了展示位置时同步改这里、/contact/、/privacy/ 与首页常见问题的说法。
 */
export const REVIEW_TARGETS_SHOWN_PUBLICLY: readonly ReviewTarget[] = ["brand"];

/** 提交成功后的提示 */
export function feedbackReceivedMessage(targetType: ReviewTarget, id: string): string {
  return REVIEW_TARGETS_SHOWN_PUBLICLY.includes(targetType)
    ? `已收到（编号 ${id}）。审核通过后会在本品牌页的「读者反馈」区公开展示；纠错核实后更新数据。`
    : `已收到（编号 ${id}）。我们会人工审核：纠错核实后更新数据并写进更新记录；这里提交的反馈不在页面上公开展示。`;
}
