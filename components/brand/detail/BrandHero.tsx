import Link from "next/link";

import { BrandIcon, type BrandIconData } from "@/components/brand/BrandIcon";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
// 审计 PF-02：站内链接只在悬停、聚焦或触摸时预取
import { IntentLink } from "@/components/layout/IntentLink";
import { ExampleBadge, SponsoredBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { AFFILIATE_REL, purchaseDiffersFromOfficial } from "@/lib/affiliate";
import { airportSuffix } from "@/lib/cjk-spacing";
import { formatDate } from "@/lib/format";
import type { BreadcrumbItem } from "@/lib/seo";
import type { Brand } from "@/lib/types";

/** 没有档案文章（或文章没写作者）时的署名 */
const DEFAULT_AUTHOR = "机场比较编辑部";

/**
 * 品牌档案页的页头：面包屑、品牌图标、H1、英文名与别名、平台整理的一句话介绍、
 * 档案文章的一句话结论（有才显示）、数据状态标识、署名与日期，以及三个站内入口。
 * 署名与日期（审计 BG-07、SC-06）：作者链接到 /about/；「首发」是品牌页首次公开的日期（brand.createdAt，与 Article 的 datePublished 相同）；
 * 「资料核实」是品牌资料的核实日期；「页面更新」是整页的更新日期（与 sitemap、结构化数据相同）。日期都写在 <time> 里。
 * 购买入口：只有已核实的入口才显示按钮；推广链接照常标注、链接到商业推广声明，rel 用全站统一的 AFFILIATE_REL。
 * 购买入口与官网是两个地址时（FLYV）写「购买入口 / 前往购买页」，不把推广域名说成官网（审计 CD-17）。
 */
export function BrandHero({
  brand,
  icon,
  breadcrumbs,
  titleSuffix,
  verdict,
  updatedAt,
  author = DEFAULT_AUTHOR,
}: {
  brand: Brand;
  icon: BrandIconData | null;
  /** 不含“首页”，Breadcrumbs 会自动补上 */
  breadcrumbs: BreadcrumbItem[];
  /** H1 里「X机场」后面的说明文字，例如“档案：套餐、线路与评测” */
  titleSuffix: string;
  /** 品牌档案文章的一句话结论；没有文章时为 null */
  verdict: string | null;
  /** 页面内容的最近更新日期 */
  updatedAt: string;
  /** 署名：档案文章的作者；没有文章时用编辑部 */
  author?: string;
}) {
  const affiliate = brand.purchaseLinkType === "affiliate";
  const distinctPurchase = purchaseDiffersFromOfficial(brand);
  const aliases = brand.aliases?.length ? brand.aliases : null;

  return (
    <header className="container-x pt-8 pb-6 sm:pt-10">
      <Breadcrumbs items={breadcrumbs} />

      <div className="card-glass mt-5 p-5 sm:p-7 lg:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
          <div className="min-w-0 lg:max-w-3xl">
            <div className="flex items-center gap-4">
              <BrandIcon name={brand.name} icon={icon} size={72} priority />
              <div className="min-w-0">
                <p className="kicker-lab mb-2">Brand · 品牌资料档案</p>
                <div className="flex flex-wrap gap-1.5">
                  {brand.isExample ? <ExampleBadge /> : null}
                  {brand.sponsored ? <SponsoredBadge /> : null}
                  <StatusBadge status={brand.dataStatus} />
                </div>
              </div>
            </div>

            {/* 「X机场」：品牌名以拉丁字母或数字结尾时留一个空格（Firefly 机场），中文结尾不留（微风网络机场）（审计 KW-03） */}
            <h1 className="mt-5 text-[1.65rem] leading-tight font-bold tracking-tight break-words sm:text-4xl lg:text-[2.5rem] lg:leading-[1.15]">
              <span className="text-lab">{brand.name}</span>
              {`${airportSuffix(brand.name)}${titleSuffix}`}
            </h1>

            {brand.nameEn || aliases ? (
              <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm leading-6 text-muted">
                {brand.nameEn ? (
                  <span>
                    英文名 <span className="text-slate-200">{brand.nameEn}</span>
                  </span>
                ) : null}
                {aliases ? (
                  <span>
                    又称 <span className="text-slate-200">{aliases.join("、")}</span>
                  </span>
                ) : null}
              </p>
            ) : null}

            <p className="mt-4 text-base leading-7 text-slate-200 sm:text-lg sm:leading-8">{brand.summary}</p>

            {verdict ? (
              <div className="mt-4 rounded-xl border border-accent/25 bg-accent/5 px-4 py-3">
                <p className="text-xs font-semibold tracking-wide text-accent">一句话结论</p>
                <p className="mt-1 text-[15px] leading-7 text-slate-100">{verdict}</p>
                <p className="mt-1 text-xs leading-5 text-muted">依据已核对的品牌资料与套餐条件整理，不是实测结论。</p>
              </div>
            ) : null}

            <dl className="tnum mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs leading-5 text-muted">
              <div className="flex gap-1.5">
                <dt>作者</dt>
                <dd className="text-slate-200">
                  <IntentLink href="/about/" className="link-inline">
                    {author}
                  </IntentLink>
                </dd>
              </div>
              <div className="flex gap-1.5">
                <dt>首发</dt>
                <dd className="text-slate-200">
                  <time dateTime={formatDate(brand.createdAt)}>{formatDate(brand.createdAt)}</time>
                </dd>
              </div>
              <div className="flex gap-1.5">
                <dt>资料核实</dt>
                <dd className="text-slate-200">{brand.verifiedAt ? <time dateTime={formatDate(brand.verifiedAt)}>{formatDate(brand.verifiedAt)}</time> : "尚未核实"}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt>页面更新</dt>
                <dd className="text-slate-200">
                  <time dateTime={formatDate(updatedAt)}>{formatDate(updatedAt)}</time>
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <a href="#plans" className="btn-primary btn-sm">
                查看套餐价格
              </a>
              <CompareToggle slug={brand.slug} name={brand.name} />
              <a href="#similar" className="btn-secondary btn-sm">
                与同类品牌对比
              </a>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 rounded-xl border border-border bg-bg/40 p-4 text-sm lg:w-64">
            <p className="text-xs font-semibold tracking-wide text-muted">{distinctPurchase ? "购买入口" : "官网入口"}</p>
            {brand.purchaseUrl ? (
              <a href={brand.purchaseUrl} target="_blank" rel={affiliate ? AFFILIATE_REL : "nofollow noopener"} className="btn-primary btn-sm">
                {`${distinctPurchase ? "前往购买页" : "前往官网"}${affiliate ? "（推广链接）" : ""}`}
              </a>
            ) : (
              <span className="text-xs leading-5 text-muted">暂无已核实的购买入口，不展示购买按钮。</span>
            )}
            {affiliate ? (
              <Link href="/disclosure/" className="text-xs leading-5 text-muted hover:text-primary">
                含联盟推广链接，详见商业推广声明
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
