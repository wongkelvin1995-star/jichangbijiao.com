/**
 * 品牌档案文章正文的分节解析（纯函数，校验脚本与页面共用）。
 * 正文只允许使用 BRAND_ARTICLE_SLOTS 里的固定二级标题；每一节的内容会放到品牌页对应的位置。
 */
import { BRAND_ARTICLE_SLOTS } from "./schemas";
import type { BrandArticleSlot } from "./types";

export interface SplitResult {
  slots: Partial<Record<BrandArticleSlot, string>>;
  /** 不在固定标题列表里的二级标题 */
  unknownHeadings: string[];
  /** 重复出现的固定标题 */
  duplicateHeadings: string[];
  /** 缺少的必填分节（标题文字） */
  missingRequired: string[];
  /** 第一个二级标题之前是否有正文（不允许） */
  hasPreamble: boolean;
}

export function splitBrandArticle(body: string): SplitResult {
  const byHeading = new Map<string, BrandArticleSlot>(BRAND_ARTICLE_SLOTS.map((s) => [s.heading, s.key]));
  const buffers = new Map<BrandArticleSlot, string[]>();
  const unknownHeadings: string[] = [];
  const duplicateHeadings: string[] = [];
  let current: BrandArticleSlot | null = null;
  let hasPreamble = false;
  let inFence = false;

  for (const rawLine of body.split(/\r?\n/)) {
    if (/^```/.test(rawLine.trim())) inFence = !inFence;
    const m = inFence ? null : /^##\s+(.+?)\s*#*\s*$/.exec(rawLine);
    if (m) {
      const heading = m[1].replace(/[*_`]/g, "").trim();
      const key = byHeading.get(heading);
      if (!key) {
        unknownHeadings.push(heading);
        current = null;
        continue;
      }
      if (buffers.has(key)) duplicateHeadings.push(heading);
      else buffers.set(key, []);
      current = key;
      continue;
    }
    if (current) buffers.get(current)?.push(rawLine);
    else if (rawLine.trim() && !unknownHeadings.length) hasPreamble = true;
  }

  const slots: Partial<Record<BrandArticleSlot, string>> = {};
  for (const [key, lines] of buffers) {
    const text = lines.join("\n").trim();
    if (text) slots[key] = text;
  }
  const missingRequired = BRAND_ARTICLE_SLOTS.filter((s) => s.required && !slots[s.key]).map((s) => s.heading);
  return { slots, unknownHeadings, duplicateHeadings, missingRequired, hasPreamble };
}

/** 估算正文字数：去掉代码块、标签与 Markdown 标记后的字符数 */
export function countArticleChars(markdown: string): number {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[#>*_`|\-]+/g, "")
    .replace(/\s+/g, "").length;
}
