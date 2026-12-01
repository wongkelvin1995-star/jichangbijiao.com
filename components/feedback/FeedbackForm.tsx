"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { feedbackReceivedMessage } from "@/lib/feedback-display";
import type { ReviewKind, ReviewTarget } from "@/lib/types";

const KIND_LABEL: Record<ReviewKind, string> = {
  feedback: "使用反馈",
  correction: "数据纠错",
  report: "举报问题",
};

/**
 * 读者反馈表单：真实提交到 /api/feedback，进入人工审核队列。
 * 不会自动展示，也不会生成任何虚构评论。
 */
export function FeedbackForm({
  targetType,
  targetId,
  targetLabel,
  compact = false,
}: {
  targetType: ReviewTarget;
  targetId: string;
  targetLabel?: string;
  compact?: boolean;
}) {
  const uid = useId();
  const [kind, setKind] = useState<ReviewKind>("feedback");
  const [content, setContent] = useState("");
  const [contact, setContact] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // 蜜罐
  const [state, setState] = useState<{ status: "idle" | "submitting" | "ok" | "error"; message?: string }>({ status: "idle" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState({ status: "submitting" });
    try {
      // trailingSlash: true 对 API 路由同样生效，直接请求带斜杠的地址避免 308 重定向
      const res = await fetch("/api/feedback/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, targetType, targetId, content, contact, displayName, consent, website }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; id?: string };
      if (res.ok && json.ok) {
        // 只有品牌页会展示审核通过的反馈：提示按表单所在的页面区分（lib/feedback-display.ts，审计 SC-04）
        setState({ status: "ok", message: feedbackReceivedMessage(targetType, json.id ?? "") });
        setContent("");
        setContact("");
        setDisplayName("");
        setConsent(false);
      } else {
        setState({ status: "error", message: json.message ?? "提交失败，请稍后再试。" });
      }
    } catch {
      setState({ status: "error", message: "网络错误，请稍后再试。" });
    }
  }

  return (
    <form onSubmit={submit} className={`card ${compact ? "p-5" : "p-6"}`} aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className="text-base font-semibold">
        读者反馈与纠错{targetLabel ? <span className="ml-2 text-sm font-normal text-muted">· {targetLabel}</span> : null}
      </h3>
      <p className="mt-1 text-xs leading-5 text-muted">
        提交后进入人工审核。我们只公开经审核的真实反馈，不会生成或虚构任何用户评论。
      </p>

      <div className="mt-4 grid gap-4">
        <fieldset>
          <legend className="label">反馈类型</legend>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(KIND_LABEL) as ReviewKind[]).map((k) => (
              <label key={k} className={`cursor-pointer ${kind === k ? "badge-primary" : "badge-neutral hover:text-text"}`}>
                <input type="radio" name={`${uid}-kind`} value={k} className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
                {KIND_LABEL[k]}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor={`${uid}-content`} className="label">
            内容（10–2000 字）{kind === "correction" ? "，请注明正确数据与来源链接" : ""}
          </label>
          <textarea
            id={`${uid}-content`}
            className="textarea min-h-28"
            required
            minLength={10}
            maxLength={2000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={kind === "correction" ? "例如：某套餐月付价格应为 ¥xx，来源：官网套餐页（链接），截图日期……" : "你的使用体验、建议或发现的问题"}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-name`} className="label">
              公开署名（可选，默认“读者”）
            </label>
            <input id={`${uid}-name`} className="input" maxLength={40} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${uid}-contact`} className="label">
              联系方式（可选，不公开）
            </label>
            <input id={`${uid}-contact`} className="input" maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="邮箱或 Telegram" />
          </div>
        </div>

        {/* 蜜罐字段：对用户隐藏，机器人常会填写 */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor={`${uid}-website`}>网站</label>
          <input id={`${uid}-website`} tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>

        <label className="flex items-start gap-2.5 text-sm text-slate-200">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-[#38BDF8]" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
          <span>
            我已阅读
            <Link href="/privacy/" className="link-inline mx-1">
              隐私政策
            </Link>
            ，同意平台保存此反馈用于审核与数据核实。
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary" disabled={state.status === "submitting" || !consent || content.trim().length < 10}>
            {state.status === "submitting" ? "提交中…" : "提交反馈"}
          </button>
          {state.message ? (
            <p role="status" className={`text-sm ${state.status === "ok" ? "text-success" : "text-danger"}`}>
              {state.message}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}
