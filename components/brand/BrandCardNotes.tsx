import type { BrandSummary } from "@/lib/view-models";

const ROWS = [
  { key: "line", label: "线路" },
  { key: "advantage", label: "优势" },
  { key: "usage", label: "使用" },
  { key: "caution", label: "注意" },
] as const;

/**
 * 品牌卡上的四行简短说明：线路 / 优势 / 使用 / 注意（data/brand-cards.json）。
 * 没有录入时不渲染，卡片保持原样。服务端与客户端组件都可以使用。
 */
export function BrandCardNotes({ card }: { card: BrandSummary["card"] }) {
  if (!card) return null;
  return (
    <dl className="mt-4 space-y-1.5 border-t border-border/60 pt-3 text-xs leading-5">
      {ROWS.map((row) => (
        <div key={row.key} className="flex gap-2">
          <dt className={`shrink-0 font-semibold ${row.key === "caution" ? "text-warning" : "text-primary"}`}>{row.label}</dt>
          <dd className="min-w-0 text-muted">{card[row.key]}</dd>
        </div>
      ))}
    </dl>
  );
}
