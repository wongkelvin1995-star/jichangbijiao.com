import type { Metadata } from "next";
import Link from "next/link";

import { ArticleCard } from "@/components/article/ArticleCard";
import { ComparisonCard } from "@/components/article/ComparisonCard";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { BrandHighlights } from "@/components/home/BrandHighlights";
import { BrandPriceBoard } from "@/components/home/BrandPriceBoard";
import { BuyingGuide } from "@/components/home/BuyingGuide";
import { Collapsible } from "@/components/home/Collapsible";
import { CompareValue } from "@/components/home/CompareValue";
import { DualCompare } from "@/components/home/DualCompare";
import { FilterSystem } from "@/components/home/FilterSystem";
import { GamingFeature } from "@/components/home/GamingFeature";
import { Hero } from "@/components/home/Hero";
import { InsightsIntro } from "@/components/home/InsightsIntro";
import { KnowledgeBase } from "@/components/home/KnowledgeBase";
import { MethodologySummary } from "@/components/home/MethodologySummary";
import { PriceTeaser } from "@/components/home/PriceTeaser";
import { PricingValue } from "@/components/home/PricingValue";
import { ScenarioNav } from "@/components/home/ScenarioNav";
import { UserTierPicks } from "@/components/home/UserTierPicks";
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/seo/JsonLd";
import { NodeLabSummary } from "@/components/speed/NodeLabSummary";
import { FaqList } from "@/components/ui/FaqList";
import { getFeaturedGuides, getGuidesByCategory, getPublishedGuides } from "@/lib/articles";
import { getPublishedComparisonEntries } from "@/lib/comparisons";
import { getComparisons, getSiteStats } from "@/lib/data";
import { NeedFinder } from "@/components/home/NeedFinder";
import { RelatedBlog } from "@/components/home/RelatedBlog";
import { buildNeedCategories } from "@/lib/need-categories";
import { homeFaqGroups } from "@/lib/faq";
import { buildBrandBoard, summarizeBoard } from "@/lib/home-brand-board";
import { getDualCompareProps, getFilterBrandCards, selectHomePricePreview } from "@/lib/home-compare-views";
import { BRAND_HIGHLIGHTS, GUIDE_BLOCKS, GUIDE_LEAD, USER_TIERS } from "@/lib/home-guide-content";
import { getHomeSeo } from "@/lib/home-seo";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { countPlansByKind, PLAN_KIND_LABEL, PLAN_KIND_ORDER } from "@/lib/price-board";
import { REGIONS } from "@/lib/regions";
import { buildMetadata, faqJsonLd, webPageJsonLd } from "@/lib/seo";
import { getAllPlanViews, getBrandSummaries } from "@/lib/view-models";
import { countWord } from "@/lib/zh-numerals";

// 首页 Title 与描述（2026-11-25 站长决定）：品牌数现算；Title 以站名开头，documentTitle 不会再加「｜机场比较」后缀（lib/seo.ts）
const HOME = getHomeSeo();

export const metadata: Metadata = buildMetadata({
  title: HOME.title,
  description: HOME.description,
  path: "/",
});

export default function HomePage() {
  const brands = getBrandSummaries();
  const plans = getAllPlanViews();
  const stats = getSiteStats();
  const featured = getFeaturedGuides(6);
  const scenarioIds = new Set(getGuidesByCategory("scenario").map((a) => a.frontmatter.scenario ?? ""));
  // 原创内容的规模数字：实时算出，页面里不写死。注意 withSources 只数真正列了外部资料的篇数
  const publishedGuides = getPublishedGuides();
  const guideStats = {
    count: publishedGuides.length,
    chars: publishedGuides.reduce((n, a) => n + a.charCount, 0),
    faqCount: publishedGuides.reduce((n, a) => n + a.frontmatter.faq.length, 0),
    withSources: publishedGuides.filter((a) => a.frontmatter.sources.length > 0).length,
  };
  const comparisons = getComparisons().map((c) => ({ slug: c.slug, brandIds: c.brandIds, status: c.status, title: c.title }));
  const comparisonEntries = getPublishedComparisonEntries();
  // 七品牌价格对照：价格、流量与每 GB 成本全部由套餐数据现算，页面上不写死任何数字
  const boardRows = buildBrandBoard(brands.filter((b) => !b.isExample));
  const boardSummary = summarizeBoard(boardRows);
  // 标题里的品牌数（「七家机场的核心差异」）：由对照表现算，不写死；十以内用中文数字（lib/zh-numerals.ts）
  const boardWord = countWord(boardRows.length);
  // 核心优势摘要实际显示的卡片数：对照表里有、也写了摘要的品牌
  const highlightCount = boardRows.filter((r) => BRAND_HIGHLIGHTS.some((h) => h.slug === r.slug)).length;

  // 首页筛选、双品牌比较与价格预览只把要显示的字段传给浏览器（审计 PF-01）；
  // 其余资料按需从 /api/ 下的静态 JSON 载入，请求地址带上数据版本号，页面与 JSON 不会混用两次构建的数据
  const dataVersion = stats.lastDataUpdate ?? "0";
  const dual = getDualCompareProps(brands);

  // Hero 右侧的数据概览：只用已核验的真实数据（套餐的计费周期分布、各地区有多少品牌覆盖）
  const realBrands = brands.filter((b) => !b.isExample);
  const verifiedPlans = plans.filter((p) => !p.isExample && p.dataStatus === "verified");
  const kindCounts = countPlansByKind(verifiedPlans);
  const regionCounts = new Map<string, number>();
  for (const b of realBrands) for (const r of b.regions ?? []) regionCounts.set(r, (regionCounts.get(r) ?? 0) + 1);
  const overview = {
    planKinds: PLAN_KIND_ORDER.filter((k) => kindCounts[k] > 0).map((k) => ({ label: PLAN_KIND_LABEL[k], count: kindCounts[k] })),
    regionCoverage: REGIONS.filter((r) => regionCounts.has(r.code))
      .map((r) => ({ label: r.label, brands: regionCounts.get(r.code) ?? 0 }))
      .sort((a, b) => b.brands - a.brands)
      .slice(0, 8),
    totalBrands: realBrands.length,
  };

  // 首页 FAQ 里的数字：全部由数据现算
  const periodicPlans = verifiedPlans.filter((p) => p.tier === "period");
  const packLimits = verifiedPlans
    .filter((p) => p.billingCycle === "one_time" && typeof p.deviceLimit === "number")
    .map((p) => p.deviceLimit as number);
  const faqGroups = homeFaqGroups({
    brandCount: realBrands.length,
    planCount: verifiedPlans.length,
    periodicPlanCount: periodicPlans.length,
    periodicUnlimitedCount: periodicPlans.filter((p) => p.deviceLimit === "unlimited").length,
    limitedPackRange: packLimits.length ? { min: Math.min(...packLimits), max: Math.max(...packLimits) } : null,
    guideCount: publishedGuides.length,
    comparisonCount: comparisonEntries.length,
  });
  const faqItems = faqGroups.flatMap((g) => g.items);
  const needCategories = buildNeedCategories(brands);

  return (
    <>
      <JsonLd
        data={[
          // dateModified 与 sitemap lastmod 用同一个函数（审计 TS-05、TS-10）；dataVersion 仍按资料更新日期
          webPageJsonLd({ title: HOME.title, description: HOME.description, path: "/", modifiedTime: getStaticPageLastModified("/") }),
          faqJsonLd(faqItems),
        ]}
      />

      {/* 02 Hero */}
      <Hero
        brands={brands.map((b) => ({ slug: b.slug, name: b.name, nameEn: b.nameEn, aliases: b.aliases, isExample: b.isExample }))}
        stats={stats}
        overview={overview}
      />

      {/* 按需求选择机场（2026-12-11 站长决定）：数据条件现算的分类，不是排名，不写推荐理由；首屏按钮链到 #by-need */}
      <Section
        id="by-need"
        kicker="02 · 按需求选择机场"
        title="按需求看机场推荐：先用条件缩小范围"
        description="低预算、每 GB 成本、大流量、长期付费、多设备与偶尔使用，每一类都写明数据条件，符合的品牌由套餐资料现算。"
      >
        <NeedFinder categories={needCategories} />
      </Section>

      {/*
        03 智能筛选：标题、文案与视觉层级按改版要求调整。
        筛选规则唯一的改动：2026-11-18 站长决定，月均预算、每月流量、每 GB 成本与购买周期要由同一个套餐同时满足（lib/filters.ts）。
        deferSize 是延后渲染前的占位高度估计（审计 PF-03）：base 取 390px 宽实测的区块高度减去上下内边距，lg 为估计值。
      */}
      <Section
        id="filter"
        lab
        deferSize={{ base: 12700, lg: 6500 }}
        kicker="03 · SMART FILTER / 智能筛选"
        title={
          <>
            智能筛选机场，找到<span className="text-primary">更适合你的套餐</span>
          </>
        }
        description="从月付预算、套餐流量、每 GB 成本，到节点地区与客户端兼容性，通过多维条件快速缩小选择范围。"
        action={
          <Link href="/brands/" className="btn-secondary">
            浏览全部机场品牌
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        }
      >
        {/* 每一块都要 min-w-0：grid 子项默认 min-width:auto，里面 920px 的价格表会把整页撑宽 */}
        <div className="grid gap-12">
          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">机场套餐怎么挑：先算用量，再比价格</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              下面这段是选购方法，不推销任何一家。价格与流量都引自已核验的套餐资料，可以自己回表核对。
            </p>
            <div className="mt-5">
              <BuyingGuide lead={GUIDE_LEAD} blocks={GUIDE_BLOCKS} />
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">{`${boardWord}家机场的核心差异`}</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              每段只写资料面能查证的条件——套餐、流量、地区、设备与订阅政策，不含速度或稳定性结论。
            </p>
            {/* 七张卡片在手机上占约 3.6 屏，折起来让筛选器不至于太靠下；正文仍在 HTML 里 */}
            <div className="mt-4">
              <Collapsible summary={`展开${countWord(highlightCount)}家机场的核心优势摘要（${highlightCount} 家）`}>
                <BrandHighlights rows={boardRows} highlights={BRAND_HIGHLIGHTS} />
              </Collapsible>
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">{`${boardWord}品牌价格与每 GB 成本对照`}</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              月付、年付与一次性流量包分列，口径不混用；缺字段的格子照实留空，不补估算值。
            </p>
            <div className="mt-5">
              <BrandPriceBoard rows={boardRows} latestVerifiedAt={boardSummary.latestVerifiedAt} />
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">按使用强度选：轻度、中度与重度</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              列出的理由都是具体套餐与价格流量，不是性能承诺；点进去是该品牌的完整资料页。
            </p>
            <div className="mt-5">
              <UserTierPicks tiers={USER_TIERS} />
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">按你的条件筛选</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              按月付预算、套餐流量、每 GB 成本、节点地区与客户端兼容性缩小范围；缺少该字段的品牌不参与匹配，不会用猜测值凑数。
            </p>
            <div className="mt-5">
              <FilterSystem brands={getFilterBrandCards(brands)} dataVersion={dataVersion} />
            </div>
          </div>
        </div>
      </Section>

      {/* 04 双品牌比较 */}
      <Section
        id="compare"
        kicker="04 · 双品牌比较"
        title={
          <>
            两个品牌并排比较：看清机场套餐差异，找到<span className="text-primary">适合自己的选择</span>
          </>
        }
        description="低价套餐、大流量宣传和节点数量，很容易盖过真正的使用需求。把两家的套餐价格、流量规则、线路配置、设备数量与客户端兼容放在同一套口径下并排看，才能分辨各自的优势与限制。"
        action={
          <Link href="/compare/" className="btn-secondary btn-sm">
            打开完整比较工具
          </Link>
        }
      >
        <CompareValue />
        <DualCompare index={dual.index} initial={dual.initial} comparisons={comparisons} dataVersion={dataVersion} />
      </Section>

      {/* 05 套餐价格总表 */}
      <Section
        id="pricing"
        kicker="05 · 套餐价格总表"
        title={
          <>
            套餐价格与每 GB 成本：如何选到<span className="text-primary">真正划算的机场套餐</span>
          </>
        }
        description="低价不一定等于高性价比。不同品牌的月付价格、流量额度、付款周期与使用规则差别明显，把每 GB 成本和自己的真实用量放在一起算，才判断得出套餐值不值。表中是真实计费价格，月均价只是换算值，并标注实际付款周期。"
        action={
          <Link href="/pricing/" className="btn-secondary btn-sm">
            查看价格比较页
          </Link>
        }
      >
        <PricingValue />
        {/* 首页只放服务端排好的前 8 行（与 /pricing/ 默认排序相同），筛选、排序与视图切换在 /pricing/ */}
        <PriceTeaser rows={selectHomePricePreview(plans)} total={plans.length} />
      </Section>

      {/*
        06 节点性能实验室的摘要（站长 2026-11-26 决定 9）：首页不再放完整的地区面板，只放记录概况与去 /speedtests/ 的链接；
        各地区的线路说明、测速方法与逐条记录只在 /speedtests/ 出现一次。份数、地区与日期都由 NodeLabSummary 按数据现算。
        区块标题不变；摘要末尾已有「查看节点性能实验室」按钮，标题旁不再放第二个指向同一页的入口。
        说明文字不重复摘要里已有的内容（本站实测口径、品牌方提供的标注、份数、日期与地区）。
      */}
      <Section
        id="speedtests"
        lab
        kicker="06 · NODE PERFORMANCE LAB / 测速与检测记录概况"
        title="全球节点测速与性能指南"
        description="首页只汇总本站收录的节点测速与检测记录：各类记录的份数与涉及的品牌数、测试日期和节点所在地区，不列读数，也不据此比较品牌快慢。"
      >
        <NodeLabSummary />
      </Section>

      {/*
        07 原创分析与指南。
        id 保持 scenarios：complete-guide-2026.mdx 里链接的是 /#scenarios，改 id 会断链。
        原 08「原创分析与指南」的精选文章卡片并入这里，08 只留品牌深度对比，避免两个模块同名。
      */}
      <Section
        id="scenarios"
        lab
        kicker="07 · ORIGINAL INSIGHTS / 原创分析与指南"
        title={
          <>
            原创分析与指南：从实际问题出发，找到<span className="text-primary">适合你的解决方案</span>
          </>
        }
        action={
          <Link href="/guides/" className="btn-secondary">
            全部原创内容
          </Link>
        }
      >
        <div className="grid gap-10">
          <InsightsIntro stats={guideStats} />

          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">按使用场景找专题</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
              每个场景一篇独立专题，说明这一类用法最该看的指标与最常见的误判。
            </p>
            <div className="mt-5">
              <ScenarioNav available={scenarioIds} />
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">精选原创文章</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">按读者最常遇到的问题整理，每篇都标注最近更新日期。</p>
            {featured.length ? (
              <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {featured.map((a) => (
                  <ArticleCard key={a.frontmatter.slug} article={a} href={`/guides/${a.frontmatter.slug}/`} />
                ))}
              </ul>
            ) : (
              <p className="mt-5 text-muted">暂无已发布文章。</p>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-text sm:text-2xl">游戏网络专题</h3>
            <div className="mt-5">
              <GamingFeature />
            </div>
          </div>
        </div>
      </Section>

      {/* 08 品牌深度对比文章 */}
      <Section
        id="articles"
        kicker="08 · 品牌深度对比"
        title="两家一起看的深度对比文章"
        description="编辑逐项核对两个品牌的套餐、流量、线路与客户端条件，结论只建立在已核验的资料上。"
        action={
          <Link href="/articles/" className="btn-secondary btn-sm">
            全部对比文章
          </Link>
        }
      >
        {comparisonEntries.length ? (
          // 手机一列、平板两列、宽屏三列（六篇时正好两排）。条数不写死：
          // 已发布几篇就显示几篇，最多六张，其余去 /articles/ 看。
          <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {comparisonEntries.slice(0, 6).map((e) => (
              <ComparisonCard key={e.slug} entry={e} />
            ))}
          </ul>
        ) : (
          <p className="text-muted">暂无已发布的对比文章。</p>
        )}
      </Section>

      {/* 09 机场知识库 */}
      <Section id="knowledge" kicker="09 · 机场知识库" title="先弄懂这些概念，再看参数" description="机场是什么、IEPL、IPLC、BGP、Clash、智能分流、全局模式、TUN、DNS、线路选择与套餐知识。">
        <KnowledgeBase />
      </Section>

      {/* 10 评分方法与数据透明度 */}
      <Section id="methodology" kicker="10 · 评分方法与数据透明度" title="评分怎么算，数据从哪来" description="测试环境、数据采集规则、评分模型、更新机制与局限性全部公开。">
        <MethodologySummary />
      </Section>

      {/* 11 FAQ 与读者反馈 */}
      <Section
        id="faq"
        kicker="11 · FAQ 与读者反馈"
        title="常见问题"
        description={`关于机场推荐、价格、流量、线路、客户端、测速与纠错的 ${faqItems.length} 个常见问题，全部展开。`}
      >
        <div className="grid gap-10">
          {faqGroups.map((group) => (
            <div key={group.title}>
              <h3 className="mb-4 text-lg font-semibold text-text">
                {group.title}
                <span className="tnum ml-2 text-sm font-normal text-muted">{group.items.length} 个问题</span>
              </h3>
              <FaqList items={group.items} openAll className="grid items-start gap-3 lg:grid-cols-2" />
            </div>
          ))}
          <div className="max-w-2xl">
            <FeedbackForm targetType="site" targetId="home" targetLabel="首页" compact />
          </div>
        </div>
      </Section>

      {/* 12 延伸阅读：同一站长运营的关联博客，全站只此一处 */}
      <RelatedBlog />
    </>
  );
}
