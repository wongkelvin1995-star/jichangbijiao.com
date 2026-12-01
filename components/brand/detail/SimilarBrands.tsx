import Link from "next/link";

import { ArticleCard } from "@/components/article/ArticleCard";
import { ComparisonCard } from "@/components/article/ComparisonCard";
import { BrandIcon } from "@/components/brand/BrandIcon";
import type { ComparisonEntry } from "@/lib/comparisons";
import { compareHref } from "@/lib/compare-store";
import { PROFILE_RANK_CONFIG } from "@/lib/profile-ranking";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import type { SimilarBrand } from "@/lib/similar";
import type { Article } from "@/lib/types";

function ArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** 页面底部固定的站内入口：都是已有的栏目，不是新的购买入口 */
const SITE_LINKS: { href: string; label: string; note: string }[] = [
  { href: "/compare/", label: "两个品牌并排比较", note: "比较清单最多放四个品牌，两两并排逐项对照资料" },
  { href: "/pricing/", label: "全站套餐价格表", note: "按实际付款与折算月价筛选" },
  // 后两个入口的说法跟着实测口径走：暂停期间榜单排的是资料面排名，测速专区里没有本站实测记录
  FIELD_TEST_POLICY.paused
    ? { href: "/ranking/", label: "机场排行榜", note: `${PROFILE_RANK_CONFIG.boardTitle}，${PROFILE_RANK_CONFIG.boardTag}` }
    : { href: "/ranking/", label: "综合评分排行榜", note: "只排进入评分门槛的品牌" },
  FIELD_TEST_POLICY.paused
    ? { href: "/speedtests/", label: "节点测速专区", note: "测速方法与品牌方提供的数据" }
    : { href: "/speedtests/", label: "本站测速记录", note: "已公开的实测记录与测试条件" },
];

/**
 * 品牌档案页的“同类品牌对比与相关文章”：
 *  - 同类品牌由 lib/similar.ts 按可核对的客观条件算出（共同标签、月付起步价、节点地区），理由原样列出，算不出就照实说明；
 *  - 对比文章只列已发布的编辑文章（/articles/[slug]/），没有就不输出这一块；
 *  - 相关指南只列已发布的指南文章；
 *  - 最后是四个固定的站内栏目入口。
 * 服务端组件，不含任何交互状态。
 */
export function SimilarBrands({
  brandName,
  brandSlug,
  similar,
  comparisons,
  guides,
}: {
  brandName: string;
  brandSlug: string;
  /** findSimilarBrands 的结果，或文章 frontmatter.similarBrands 指定的品牌 */
  similar: SimilarBrand[];
  /** 涉及本品牌的已发布对比文章 */
  comparisons: ComparisonEntry[];
  /** 相关指南文章（已发布） */
  guides: Article[];
}) {
  return (
    <div className="min-w-0 space-y-8">
      <div className="min-w-0">
        <h3 className="text-base font-semibold">同类品牌</h3>
        <p className="mt-1 text-xs leading-5 text-muted">
          由共同的分类标签、月付起步价和节点地区的重合情况算出，只说明两家的资料条件相近，不是对品牌优劣的判断。
        </p>

        {similar.length ? (
          <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {similar.map(({ brand, reasons }) => (
              <li key={brand.id} className="card card-hover flex h-full min-w-0 flex-col p-5">
                <div className="flex min-w-0 items-center gap-3">
                  <BrandIcon name={brand.name} icon={brand.icon} size={44} />
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-text" title={brand.name}>
                      {/* 卡片里指向品牌页的两个链接不预取（审计 PF-02） */}
                      <Link href={`/brands/${brand.slug}/`} prefetch={false} className="hover:text-primary">
                        {brand.name}
                      </Link>
                    </h4>
                    {brand.nameEn ? <p className="truncate text-xs leading-5 text-muted">{brand.nameEn}</p> : null}
                  </div>
                </div>

                {reasons.length ? (
                  <ul className="mt-4 flex-1 space-y-1.5 text-sm leading-6 text-muted" aria-label={`${brand.name}与${brandName}的相近之处`}>
                    {reasons.map((reason) => (
                      <li key={reason} className="flex min-w-0 gap-2">
                        <span aria-hidden="true" className="dot mt-2.5 bg-primary" />
                        <span className="tnum min-w-0">{reason}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 flex-1 text-sm leading-6 text-muted">资料里暂无可核对的共同条件，这一项由编辑指定。</p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={compareHref([brandSlug, brand.slug])} className="btn-secondary btn-sm">
                    并排比较
                    <span className="sr-only">
                      ：{brandName} 与 {brand.name}
                    </span>
                    <ArrowIcon />
                  </Link>
                  <Link href={`/brands/${brand.slug}/`} prefetch={false} className="btn-ghost btn-sm">
                    查看档案
                    <span className="sr-only">：{brand.name}</span>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border bg-bg/40 px-4 py-3.5 text-sm leading-6 text-muted">
            暂时算不出资料相近的品牌。配对需要分类标签、月付套餐或节点地区资料，资料补全后这里会自动更新。
          </p>
        )}
      </div>

      {comparisons.length ? (
        <div className="min-w-0">
          <h3 className="text-base font-semibold">已发布的对比文章</h3>
          <p className="mt-1 text-xs leading-5 text-muted">编辑撰写的两个品牌对比，数据核对完成后才发布。</p>
          <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {comparisons.map((entry) => (
              <ComparisonCard key={entry.id} entry={entry} />
            ))}
          </ul>
        </div>
      ) : null}

      {guides.length ? (
        <div className="min-w-0">
          <h3 className="text-base font-semibold">相关指南</h3>
          <p className="mt-1 text-xs leading-5 text-muted">与这个品牌的套餐、线路或客户端有关的站内指南。</p>
          <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {guides.map((a) => (
              <ArticleCard key={a.frontmatter.slug} article={a} href={`/guides/${a.frontmatter.slug}/`} />
            ))}
          </ul>
        </div>
      ) : null}

      <div className="min-w-0">
        <h3 className="text-base font-semibold">继续在站内比较</h3>
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SITE_LINKS.map((link) => (
            <li key={link.href} className="min-w-0">
              <Link
                href={link.href}
                className="flex min-h-9 min-w-0 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors duration-200 hover:border-primary/40 hover:bg-surface-hover"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-text">{link.label}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted">{link.note}</span>
                </span>
                <span className="shrink-0 text-muted">
                  <ArrowIcon />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
