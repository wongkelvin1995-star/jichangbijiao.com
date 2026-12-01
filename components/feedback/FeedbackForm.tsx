"use client";

import { useId, useState } from "react";

import { CONTACT_EMAIL } from "@/lib/site";
import type { ReviewKind, ReviewTarget } from "@/lib/types";

const KIND_LABEL: Record<ReviewKind, string> = {
  feedback: "使用反馈",
  correction: "数据纠错",
  report: "举报问题",
};

/** 邮件正文的长度上限：mailto 链接太长时部分邮件程序打不开 */
const MAX_CONTENT = 1500;

/**
 * 读者反馈与纠错：用邮件发送（2026-12-01 起）。
 * 网站改成纯静态页面之后没有接收表单的服务器，这里不向本站提交任何内容：
 * 按读者填的类型与内容生成一封写好收件人、主题与正文的邮件，在读者自己的邮件程序里打开，由读者决定是否发送。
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

  const subject = `[${KIND_LABEL[kind]}] ${targetLabel ?? targetId}`;
  const body = `${content.trim()}\n\n——\n页面：${targetType} / ${targetId}`;
  const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const ready = content.trim().length >= 10;

  return (
    <div className={`card ${compact ? "p-5" : "p-6"}`} role="group" aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className="text-base font-semibold">
        读者反馈与纠错{targetLabel ? <span className="ml-2 text-sm font-normal text-muted">· {targetLabel}</span> : null}
      </h3>
      <p className="mt-1 text-xs leading-5 text-muted">
        反馈用邮件发送：在下面写好内容，点按钮会在你的邮件程序里生成一封邮件，由你自己发出。本页不向网站提交任何内容。我们不会生成或虚构任何用户评论。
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
            内容（10–{MAX_CONTENT} 字）{kind === "correction" ? "，请注明正确数据与来源链接" : ""}
          </label>
          <textarea
            id={`${uid}-content`}
            className="textarea min-h-28"
            maxLength={MAX_CONTENT}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={kind === "correction" ? "例如：某套餐月付价格应为 ¥xx，来源：官网套餐页（链接），截图日期……" : "你的使用体验、建议或发现的问题"}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {ready ? (
            <a href={mailto} className="btn-primary">
              用邮件发送
            </a>
          ) : (
            <span className="btn-primary cursor-not-allowed opacity-50" aria-disabled="true">
              用邮件发送
            </span>
          )}
          <p className="text-xs leading-5 text-muted">
            也可以直接写信到{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="link-inline break-all">
              {CONTACT_EMAIL}
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
