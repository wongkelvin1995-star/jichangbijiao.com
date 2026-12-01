import styles from "./ranking.module.css";

export interface SectionNavItem {
  /** 页内模块的 id（不带 #） */
  id: string;
  label: string;
}

/** 排行榜页的模块锚点，顺序与页面模块一致 */
export const RANKING_SECTIONS: SectionNavItem[] = [
  { id: "ranking", label: "综合榜" },
  { id: "brands", label: "品牌速览" },
  { id: "compare", label: "横向比较" },
  { id: "pricing", label: "价格榜" },
  { id: "speed", label: "节点测速" },
  { id: "compat", label: "兼容性" },
  { id: "dossiers", label: "品牌档案" },
  { id: "reading", label: "推荐阅读" },
  { id: "method", label: "评分方法" },
  { id: "faq", label: "常见问题" },
];

/**
 * 页内导航：一行可左右滑动的选择片，全部是普通锚点链接，不需要脚本。
 * 大屏（lg 及以上）吸在站点导航栏下面；手机上跟随页面滚动，不占用屏幕高度。
 * 必须直接放在页面的长容器里（例如 <main> 的直接子元素），吸顶才会持续到页面底部。
 */
export function SectionNav({ items = RANKING_SECTIONS }: { items?: SectionNavItem[] }) {
  if (!items.length) return null;
  return (
    <nav aria-label="本页模块导航" className={`${styles.nav} z-30 border-b border-border/70 lg:sticky lg:top-16`}>
      <div className="container-x">
        <ul className={`${styles.navList} flex gap-2 overflow-x-auto px-1 py-2`}>
          {items.map((item) => (
            <li key={item.id} className="shrink-0">
              <a href={`#${item.id}`} className="chip">
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
