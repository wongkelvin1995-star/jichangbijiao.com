import type { Metadata } from "next";
import Link from "next/link";

import { ComparisonCard } from "@/components/article/ComparisonCard";
import { BRAND_ICON_NOTE, BrandIcon } from "@/components/brand/BrandIcon";
import { BrandExplorer } from "@/components/explorer/BrandExplorer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/seo/JsonLd";
import { ExampleBadge } from "@/components/ui/StatusBadge";
import { compareHref } from "@/lib/compare-store";
import { ARTICLES_PATH, getPublishedComparisonEntries } from "@/lib/comparisons";
import { getPageLastModified } from "@/lib/data";
import { rankBrands } from "@/lib/explorer";
import { toExplorerBrandWire } from "@/lib/explorer-view";
import { buildMetadata, itemListJsonLd, webPageJsonLd } from "@/lib/seo";
import { findSimilarBrands } from "@/lib/similar";
import { getBrandSummaries, type BrandSummary } from "@/lib/view-models";

const SEO = {
  title: "机场品牌大全：已收录品牌的档案、套餐与线路资料",
  description:
    "机场品牌百科收录各机场品牌的档案：套餐价格与流量、节点地区、客户端兼容性和数据核验状态。可按价格、流量、地区与客户端筛选，查看深度评测文章，并把同类品牌并排比较。",
  path: "/brands/",
};

export const metadata: Metadata = buildMetadata(SEO);

/** “最新品牌档案”与“同类品牌对比”各显示几条 */
const LATEST_LIMIT = 6;
const PAIR_LIMIT = 6;

interface SuggestedPair {
  a: BrandSummary;
  b: BrandSummary;
  score: number;
  reasons: string[];
}

/**
 * 同类品牌配对：每个品牌取最相近的一个（lib/similar.ts，只按客观属性计分），
 * 两个品牌互为最相近时只保留一对，再按得分从高到低取前几对；得分相同的保持收录顺序。
 */
function suggestPairs(brands: BrandSummary[], limit: number): SuggestedPair[] {
  const seen = new Set<string>();
  const pairs: SuggestedPair[] = [];
  for (const brand of brands) {
    const best = findSimilarBrands(brand, brands, 1)[0];
    if (!best) continue;
    const key = [brand.id, best.brand.id].sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ a: brand, b: best.brand, score: best.score, reasons: best.reasons });
  }
  return pairs.sort((x, y) => y.score - x.score).slice(0, limit);
}

function ArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export default function BrandsPage() {
  // getBrandSummaries 按平台收录顺序（displayOrder）排列，不代表排名
  const brands = getBrandSummaries();
  const real = brands.filter((b) => !b.isExample);
  const lastUpdated = real.reduce<string | undefined>((max, b) => (max === undefined || b.updatedAt > max ? b.updatedAt : max), undefined);
  const verifiedPlans = real.reduce((sum, b) => sum + b.verifiedPlanCount, 0);
  const reviewed = brands.filter((b) => b.review !== null);
  const realReviewed = reviewed.filter((b) => !b.isExample).length;

  // 更新日期从新到旧，日期相同的保持收录顺序
  const latest = rankBrands(brands, "updated-desc").ranked.slice(0, LATEST_LIMIT);
  const pairs = suggestPairs(brands, PAIR_LIMIT);
  const articles = getPublishedComparisonEntries();

  const toc = [
    { href: "#list", label: "品牌搜索与筛选" },
    { href: "#latest", label: "最新品牌档案" },
    { href: "#reviews", label: "深度评测文章" },
    { href: "#similar", label: "同类品牌对比" },
    ...(articles.length ? [{ href: "#articles", label: "品牌深度对比文章" }] : []),
  ];

  return (
    <>
      <JsonLd
        data={[
          // 修改时间：品牌资料的最新日期与更新记录取较晚的那个，与 sitemap 同一个函数
          webPageJsonLd({ ...SEO, modifiedTime: getPageLastModified("/brands/", lastUpdated) }),
          itemListJsonLd("机场品牌百科", real.map((b) => ({ name: b.name, path: `/brands/${b.slug}/` }))),
        ]}
      />
      <PageHeader
        breadcrumbs={[{ name: "品牌百科", path: "/brands/" }]}
        kicker="BRAND INDEX · 品牌百科"
        title="机场品牌百科"
        description={
          <>
            当前收录 <span className="tnum font-semibold text-text">{real.length}</span> 个品牌，已核验{" "}
            <span className="tnum font-semibold text-text">{verifiedPlans}</span> 个套餐，
            {realReviewed > 0 ? (
              <>
                <span className="tnum font-semibold text-text">{realReviewed}</span> 个品牌有已发布的深度评测文章。
              </>
            ) : (
              "深度评测文章正在撰写中。"
            )}
            收录不代表推荐。没有核实的价格、官网、速度与服务承诺一律留空，列表默认按平台收录顺序排列，不代表排名。
          </>
        }
      >
        <nav aria-label="本页目录" className="mt-6">
          <ul className="flex flex-wrap gap-2">
            {toc.map((item) => (
              <li key={item.href}>
                <a href={item.href} className="chip">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageHeader>

      <Section
        id="list"
        title="品牌搜索与筛选"
        description="按名称搜索，或用价格、流量、套餐类型、节点地区、客户端与数据核验状态筛选。缺少可核实数据的品牌不会被当成符合条件，也不会被当成 0 参与排序。"
        reveal={false}
        className="pt-4 sm:pt-6"
      >
        {/* 首屏就要用的筛选工具：不延后、不包 Suspense；只把卡片和筛选用得到的字段交给客户端（lib/explorer-view.ts） */}
        <BrandExplorer brands={brands.map(toExplorerBrandWire)} />
      </Section>

      <Section id="latest" title="最新品牌档案" description="按档案最近一次更新的日期排列，日期相同的保持收录顺序。">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {latest.map((b) => (
            <li key={b.id} className="card card-hover relative flex items-center gap-3.5 p-4">
              <BrandIcon name={b.name} icon={b.icon} size={44} />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-semibold">
                  <Link href={`/brands/${b.slug}/`} prefetch={false} className="text-text after:absolute after:inset-0 after:content-[''] hover:text-primary">
                    {b.name}
                  </Link>
                </h3>
                <p className="tnum mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  更新 {b.updatedAt}
                  {b.isExample ? <ExampleBadge /> : null}
                </p>
              </div>
              <span className="shrink-0 text-muted">
                <ArrowIcon />
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="reviews" title="深度评测文章" description="已发布的品牌档案文章，按品牌收录顺序排列，每篇标注更新日期。">
        {reviewed.length ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {reviewed.map((b) =>
              b.review ? (
                <li key={b.id} className="card card-hover flex h-full flex-col p-5">
                  <div className="flex items-center gap-3">
                    <BrandIcon name={b.name} icon={b.icon} size={44} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-200">{b.name}</p>
                      <p className="tnum text-xs text-muted">更新日期 {b.review.updatedAt}</p>
                    </div>
                    {b.isExample ? (
                      <span className="ml-auto shrink-0">
                        <ExampleBadge />
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-4 text-base leading-7 font-semibold">
                    <Link href={`/brands/${b.slug}/#review`} prefetch={false} className="text-text hover:text-primary">
                      {b.review.title}
                    </Link>
                  </h3>
                  {b.review.verdict ? <p className="mt-2 line-clamp-4 flex-1 text-sm leading-6 text-muted">{b.review.verdict}</p> : <div className="flex-1" />}
                  <div className="mt-4">
                    <Link href={`/brands/${b.slug}/#review`} prefetch={false} className="btn-secondary btn-sm">
                      阅读深度评测
                      <span className="sr-only">：{b.name}</span>
                      <ArrowIcon />
                    </Link>
                  </div>
                </li>
              ) : null,
            )}
          </ul>
        ) : (
          <div className="card px-5 py-10 text-center">
            <p className="text-base font-semibold">深度评测正在撰写中</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">文章发布后会列在这里，也会出现在对应的品牌档案页。</p>
          </div>
        )}
      </Section>

      <Section
        id="similar"
        title="同类品牌对比"
        description="配对由共同的客观属性算出：分类标签、月付起步价和节点地区的重合情况。它只说明两家的资料相近，与品牌质量无关，也不是推荐。"
      >
        {pairs.length ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pairs.map((pair) => (
              <li key={`${pair.a.id}-${pair.b.id}`} className="card flex h-full flex-col p-5">
                <h3 className="sr-only">
                  {pair.a.name} 与 {pair.b.name}
                </h3>
                <div className="flex items-center gap-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <BrandIcon name={pair.a.name} icon={pair.a.icon} size={40} />
                    <Link href={`/brands/${pair.a.slug}/`} prefetch={false} className="truncate text-sm font-semibold text-text hover:text-primary" title={pair.a.name}>
                      {pair.a.name}
                    </Link>
                  </div>
                  <span aria-hidden="true" className="shrink-0 text-xs text-muted">
                    与
                  </span>
                  <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5">
                    <Link href={`/brands/${pair.b.slug}/`} prefetch={false} className="truncate text-right text-sm font-semibold text-text hover:text-primary" title={pair.b.name}>
                      {pair.b.name}
                    </Link>
                    <BrandIcon name={pair.b.name} icon={pair.b.icon} size={40} />
                  </div>
                </div>
                <ul className="tnum mt-4 flex-1 space-y-1.5 text-sm leading-6 text-muted" aria-label="相近之处">
                  {pair.reasons.map((reason) => (
                    <li key={reason} className="flex gap-2">
                      <span aria-hidden="true" className="dot mt-2.5 bg-primary" />
                      <span className="min-w-0">{reason}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4">
                  <Link href={compareHref([pair.a.slug, pair.b.slug])} prefetch={false} className="btn-secondary btn-sm">
                    并排比较
                    <span className="sr-only">
                      ：{pair.a.name} 与 {pair.b.name}
                    </span>
                    <ArrowIcon />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="card px-5 py-10 text-center">
            <p className="text-base font-semibold">暂时算不出相近的品牌</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">配对需要品牌的分类标签、月付套餐或节点地区资料，资料补全后这里会自动更新。</p>
          </div>
        )}
      </Section>

      {articles.length ? (
        <Section id="articles" title="品牌深度对比文章" description="编辑撰写的两个品牌对比文章，数据核对完成后才发布。">
          <ul className="grid gap-4 md:grid-cols-2">
            {articles.map((entry) => (
              <ComparisonCard key={entry.id} entry={entry} />
            ))}
          </ul>
        </Section>
      ) : (
        <div className="container-x pb-4">
          <p className="text-sm leading-6 text-muted">
            品牌深度对比文章正在核对数据，核对完成后发布。
            <Link href={ARTICLES_PATH} className="link-inline ml-1">
              查看对比文章栏目
            </Link>
          </p>
        </div>
      )}

      <div className="container-x pt-4 pb-12">
        <div className="divider" />
        <p className="mt-6 text-sm leading-6 text-muted">
          想补充或纠正品牌资料？请在品牌页底部提交纠错，附上官网链接与截图日期；审核通过后会更新数据并记录在更新记录中。
        </p>
        <p className="mt-2 text-xs leading-5 text-muted">{BRAND_ICON_NOTE}</p>
      </div>
    </>
  );
}
