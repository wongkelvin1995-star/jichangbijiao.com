export interface SectionNavItem {
  /** 章节锚点（不带 #） */
  id: string;
  label: string;
}

/**
 * 品牌档案页的页内导航：按页面上实际出现的章节生成，序号由顺序算出。
 * 手机上是一行可以左右滑动的选择片，平板以上自动换行。纯链接，不需要脚本。
 */
export function BrandSectionNav({ items, className = "" }: { items: SectionNavItem[]; className?: string }) {
  if (!items.length) return null;
  return (
    <nav aria-label="本页章节" className={`min-w-0 ${className}`}>
      <ol className="scroll-x flex gap-2 pb-2 md:flex-wrap md:overflow-visible md:pb-0">
        {items.map((item, i) => (
          <li key={item.id} className="shrink-0">
            <a href={`#${item.id}`} className="chip">
              <span aria-hidden="true" className="tnum text-xs text-muted/80">
                {String(i + 1).padStart(2, "0")}
              </span>
              {item.label}
            </a>
          </li>
        ))}
      </ol>
      <p className="mt-1 text-xs text-muted md:hidden">可左右滑动查看全部章节</p>
    </nav>
  );
}
