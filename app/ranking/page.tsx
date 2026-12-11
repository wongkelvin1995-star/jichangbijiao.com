import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { CompatMatrix } from "@/components/compat/CompatMatrix";
import { BrandDirectory } from "@/components/ranking/BrandDirectory";
import { deferSizeStyle, type DeferSize } from "@/components/layout/Section";
import { BrandRankSummary } from "@/components/ranking/BrandRankSummary";
import { MethodSummary } from "@/components/ranking/MethodSummary";
import { PriceBoard } from "@/components/ranking/PriceBoard";
import { RankingBoard } from "@/components/ranking/RankingBoard";
import { RankingHero } from "@/components/ranking/RankingHero";
import { RecommendedReading } from "@/components/ranking/RecommendedReading";
import { RANKING_SECTIONS, SectionNav } from "@/components/ranking/SectionNav";
import { JsonLd } from "@/components/seo/JsonLd";
import { NodeLabSummary } from "@/components/speed/NodeLabSummary";
import { FaqList } from "@/components/ui/FaqList";
import { compareHref, COMPARE_MAX, COMPARE_PAIR } from "@/lib/compare-store";
import { COMPAT_STATE_LABEL } from "@/lib/compat";
import { getProfileRanking, getSiteStats } from "@/lib/data";
import { RANKING_FAQ } from "@/lib/faq";
import { NO_DATA_LABEL } from "@/lib/format";
import { RANKING_METHOD_HEADING } from "@/lib/hub-headings";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { encodePriceBoard } from "@/lib/price-board-view";
import { PROFILE_DIMENSIONS, PROFILE_RANK_CONFIG } from "@/lib/profile-ranking";
import { fieldTestsPausedFor, unscoredEditorialDimensions } from "@/lib/ranking-facts";
import { buildBrandRankSummary } from "@/lib/ranking-summary";
import { DIMENSION_LABEL, FIELD_TEST_DIMENSIONS, FIELD_TEST_POLICY, SCORE_WEIGHTS } from "@/lib/scoring";
import { buildMetadata, faqJsonLd, itemListJsonLd, webPageJsonLd } from "@/lib/seo";
import { getAllPlanViews, getBrandSummaries, getCompatRows, type BrandSummary } from "@/lib/view-models";

/**
 * 标题与描述跟着实测口径走，两者必须一起变，不能标题还写「综合评分」而描述写不排综合名次：
 *  - 口径暂停：榜单排的是「资料面排名（不含实测）」，标题和描述都照实写，「不含实测」同时写进标题和描述；
 *  - 恢复实测：回到综合评分的写法。
 */
const SEO = FIELD_TEST_POLICY.paused
  ? {
      // 2026-12-11：Title 补上「机场排名」这个问法（关键词映射见 docs/seo/KEYWORD_MAPPING.md）
      title: `2026 机场排行榜与机场排名：${PROFILE_RANK_CONFIG.boardTitle}（${PROFILE_RANK_CONFIG.boardTag}）与价格榜`,
      description: `按已核实的资料给已收录的机场品牌排名：${PROFILE_DIMENSIONS.map((d) => PROFILE_RANK_CONFIG.labels[d]).join("、")}三项计分，规则与每家的计分输入全部公开。${FIELD_TEST_POLICY.statement}，名次${PROFILE_RANK_CONFIG.boardTag}，不代表哪家更快更稳。另有分计费周期的套餐价格榜与品牌档案。`,
      path: "/ranking/",
    }
  : {
      title: "2026 机场排行榜：综合评分、套餐价格榜与节点测速",
      description:
        "按公开评分模型比较已收录的机场品牌：综合评分、分计费周期的套餐价格榜、节点测速记录、AI 与流媒体兼容性与品牌档案。只有全部维度数据都达标的品牌才会获得名次，数据不足的项目显示暂无可核实数据。",
      path: "/ranking/",
    };

export const metadata: Metadata = buildMetadata(SEO);

/** 对比页上可以并排看到的项目，和 /compare/ 的表格一致 */
const COMPARE_FIELDS = "月付价格、流量、每 GB 成本、设备、节点地区、协议、客户端、实测延迟与速度、丢包率、服务支持与数据更新时间";

/** 品牌速览说明的后半段：最低月付的口径，以及筛选去哪里做。三种榜单模式共用 */
const SUMMARY_PRICE_NOTE =
  "最低月付是月付套餐里实际按月付款的最低价，不是年付或长周期折算出来的月均价；没有月付套餐的品牌写明暂无月付套餐。想按价格、流量、节点地区或客户端筛选，请到品牌百科。";

/**
 * 延后渲染的模块在第一次渲染前的占位高度（内容框，不含上下内边距；base 用于 1024px 以下，lg 用于 1024px 及以上；审计 D-04）：
 * 390px 与 1440px 宽的实测高度取整到 100px（2026-11-26）；渲染过一次后浏览器改用真实高度。模块内容大改后要重新量。
 * speed 例外：2026-11-26 换成节点性能实验室的摘要（原值 2500 / 1300 是完整地区面板的高度），现值按摘要的版式估算，下次构建后要实测校正。
 */
const DEFER_SIZE = {
  brands: { base: 1300, lg: 600 },
  compare: { base: 600, lg: 400 },
  pricing: { base: 1300, lg: 1100 },
  speed: { base: 800, lg: 500 },
  compat: { base: 2700, lg: 1700 },
  dossiers: { base: 2400, lg: 800 },
  reading: { base: 3000, lg: 1200 },
  method: { base: 1900, lg: 1000 },
  faq: { base: 1000, lg: 900 },
} satisfies Record<string, DeferSize>;

/**
 * 页内模块的统一外壳：锚点、编号小标签、H2 与说明文字。
 * 首屏以下的模块默认延后排版与绘制（审计 PF-03，移动端 TBT）：section 加 .cv-auto（content-visibility:auto），
 * 靠近视口才渲染；HTML 里的文字、标题和链接位置不变。不包 Suspense，原因见 components/layout/Section.tsx 的 defer 说明。
 * 页面上的第一个模块（#ranking）传 defer={false}。延后的模块用 style 传 deferSizeStyle(DEFER_SIZE.x)，写入 --cv-h / --cv-h-lg 占位高度。
 * className 是模板字符串：插值 ${…} 前后必须留空格，类名紧贴 ${ 时 Tailwind 扫描不到它，不会生成样式（审计 B-03：平板与桌面的模块上下内边距曾因此失效）。
 */
function ModuleSection({
  id,
  number,
  kicker,
  title,
  description,
  children,
  defer = true,
  style,
}: {
  id: string;
  number: string;
  kicker: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  defer?: boolean;
  style?: CSSProperties;
}) {
  return (
    <section id={id} className={`container-x reveal scroll-mt-24 py-10 sm:py-14 ${defer ? "cv-auto" : ""}`} style={style} aria-labelledby={`${id}-title`}>
      <p className="kicker-lab">
        {number} · {kicker}
      </p>
      <h2 id={`${id}-title`} className="section-title">
        {title}
      </h2>
      {description ? <div className="section-desc">{description}</div> : null}
      {children}
    </section>
  );
}

/** 取前几个品牌按收录顺序两两相邻组成示例组合；品牌不足时自然少几个，不写死品牌名 */
function examplePairs(brands: BrandSummary[], limit: number): [BrandSummary, BrandSummary][] {
  const pairs: [BrandSummary, BrandSummary][] = [];
  for (let i = 0; i + 1 < brands.length && pairs.length < limit; i += 1) {
    pairs.push([brands[i], brands[i + 1]]);
  }
  return pairs;
}

export default function RankingPage() {
  const stats = getSiteStats();
  const brands = getBrandSummaries();
  const plans = getAllPlanViews().filter((p) => !p.isExample);
  const compatRows = getCompatRows();

  // 综合榜与 ItemList 结构化数据只收录真实品牌里已经算出综合分的那些；一个都没有时不输出 ItemList
  const scoredReal = brands
    .filter((b) => !b.isExample && b.score.overall !== null)
    .sort((a, b) => (b.score.overall ?? 0) - (a.score.overall ?? 0) || a.name.localeCompare(b.name, "zh-CN"));

  const pairs = examplePairs(brands, 3);

  // 实测口径是否暂停、榜单此刻排的是不是「资料面排名」：只在这里判断一次，
  // 再传给首屏统计卡和榜单组件，三处不会一处说「资料面排名」、另一处说「综合榜」。
  const fieldTestsPaused = fieldTestsPausedFor(brands);
  const ranking = getProfileRanking();
  const bySlug = new Map(brands.map((b) => [b.id, b]));
  const profileRanked = ranking.rows.filter((r) => bySlug.has(r.brandId));
  const profileShown = fieldTestsPaused && scoredReal.length === 0 && profileRanked.length > 0;
  // 综合分算不出来的另一个原因：不依赖实测、但还没有任何品牌有分数的维度（目前是两项编辑评估）
  const editorialMissing = unscoredEditorialDimensions(brands);
  const dimensionCount = Object.keys(SCORE_WEIGHTS).length;
  const pausedNames = FIELD_TEST_DIMENSIONS.map((d) => `「${DIMENSION_LABEL[d]}」`).join("");
  const PR = PROFILE_RANK_CONFIG;

  // 模块名称跟着榜单走：资料面排名期间不叫「综合排行榜」，它不是综合分
  const rankingKicker = profileShown ? PR.boardTitle : "综合排行";
  const rankingTitle = profileShown ? `${PR.boardTitle}（${PR.boardTag}）` : "综合排行榜";
  // 先说这张榜是什么，再说综合分为什么暂不计算
  const rankingDescription = profileShown
    ? `按已核实的资料给 ${profileRanked.length} 个品牌排出名次：只比${PROFILE_DIMENSIONS.map((d) => PR.labels[d]).join("、")}，${PR.boardTag}，不代表哪家更快更稳。完整的综合分由 ${dimensionCount} 个维度按固定权重相加，其中${pausedNames}要用本站自己的实测；${FIELD_TEST_POLICY.statement}，这部分暂不计分${
        editorialMissing.length ? `，${editorialMissing.map((l) => `「${l}」`).join("")}的编辑评估也还没有录入` : ""
      }，所以综合分暂不计算。`
    : fieldTestsPaused
      ? `综合分由 ${dimensionCount} 个维度按固定权重相加得出，其中${pausedNames}要用本站自己的实测。${FIELD_TEST_POLICY.statement}，这部分暂不计分，所以综合分暂不计算，下面列出每个品牌已核实的综合资料。`
      : `综合分由 ${dimensionCount} 个维度按固定权重相加得出。全部维度的数据都达到门槛的品牌才有综合分和名次，其余品牌只列出已核对的资料与评分进度。`;
  // 页内导航的第一项跟着模块名称改
  const navItems = RANKING_SECTIONS.map((s) => (s.id === "ranking" && profileShown ? { ...s, label: PR.boardTitle } : s));

  // 品牌速览：名次照抄上面那张榜（综合榜，或资料面排名（不含实测）），两者都没有时按收录顺序列出、不给名次；
  // 品牌数由数据算出，不写死
  const summaryBoard = scoredReal.length ? "综合榜" : profileShown ? `${PR.boardTitle}（${PR.boardTag}）` : null;
  const summaryRows = buildBrandRankSummary(
    brands,
    scoredReal.length
      ? scoredReal.map((b, i) => ({ brandId: b.id, rank: i + 1, tied: false }))
      : profileShown
        ? profileRanked.map((r) => ({ brandId: r.brandId, rank: r.rank, tied: r.tied }))
        : [],
  );
  const summaryDescription = scoredReal.length
    ? `按综合榜的名次列出已收录的全部 ${brands.length} 个品牌和各自的最低月付价格，还没有综合分的品牌排在后面、不给名次。${SUMMARY_PRICE_NOTE}`
    : profileShown
      ? `按${summaryBoard}的名次列出已收录的全部 ${brands.length} 个品牌和各自的最低月付价格。名次只比${PROFILE_DIMENSIONS.map((d) => PR.labels[d]).join("、")}，不代表哪家更快更稳。${SUMMARY_PRICE_NOTE}`
      : `按平台收录顺序列出已收录的全部 ${brands.length} 个品牌和各自的最低月付价格，顺序不代表名次。${SUMMARY_PRICE_NOTE}`;
  const summaryLabel = summaryBoard ? `${summaryBoard}：名次、品牌与最低月付` : "已收录品牌与最低月付（按收录顺序）";

  return (
    <>
      <JsonLd
        data={[
          // dateModified 与 sitemap lastmod 用同一个函数（审计 TS-05、TS-10）
          webPageJsonLd({ ...SEO, modifiedTime: getStaticPageLastModified(SEO.path) }),
          faqJsonLd(RANKING_FAQ),
          // 结构化数据里的列表和页面上实际排出来的榜一致：有综合分就是综合榜；
          // 口径暂停期间是资料面排名，名称里带「不含实测」，不让搜索引擎把它读成综合评分；
          // position 用页面上的名次，并列的品牌共用同一个名次
          scoredReal.length
            ? itemListJsonLd("2026 机场排行榜", scoredReal.map((b) => ({ name: b.name, path: `/brands/${b.slug}/` })))
            : profileShown
              ? itemListJsonLd(
                  `2026 机场${PR.boardTitle}（${PR.boardTag}）`,
                  profileRanked.map((r) => {
                    const b = bySlug.get(r.brandId) as BrandSummary;
                    return { name: b.name, path: `/brands/${b.slug}/`, position: r.rank };
                  }),
                )
              : null,
        ]}
      />

      <RankingHero stats={stats} fieldTestsPaused={fieldTestsPaused} profileShown={profileShown} />

      <SectionNav items={navItems} />

      {/* 第一个模块在首屏附近，不延后 */}
      <ModuleSection id="ranking" number="02" kicker={rankingKicker} title={rankingTitle} description={rankingDescription} defer={false}>
        <RankingBoard brands={brands} ranking={ranking} profileShown={profileShown} />
      </ModuleSection>

      {/* 站长决定：这里不再放完整的品牌筛选，改成服务端输出的速览表，筛选去品牌百科 */}
      <ModuleSection id="brands" number="03 · 04" kicker="品牌速览" title="全部品牌速览：名次与最低月付" description={summaryDescription} style={deferSizeStyle(DEFER_SIZE.brands)}>
        <BrandRankSummary rows={summaryRows} listLabel={summaryLabel} />
      </ModuleSection>

      <ModuleSection
        id="compare"
        number="05"
        kicker="横向比较"
        title="机场横向比较工具"
        description={`在品牌百科的品牌卡片或品牌页上点击“比较套餐”，就把这个品牌加入清单，屏幕底部会出现选择栏，再点“开始对比”打开对比页面。比较清单最多放 ${COMPARE_MAX} 个品牌，对比页一次并排比较 ${COMPARE_PAIR} 个，其余候选可以随时换入。`}
        style={deferSizeStyle(DEFER_SIZE.compare)}
      >
        <div className="card mt-6 p-5 sm:p-6">
          <p className="text-sm leading-6 text-muted">
            对比页面并排显示 {COMPARE_FIELDS}。没有核对过来源的项目显示
            <span className="no-data">{NO_DATA_LABEL}</span>
            ，不会用 0 或估计值代替。
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link href="/compare/" className="btn-primary btn-sm">
              打开机场对比工具
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>

          {pairs.length ? (
            <div className="mt-5">
              <h3 className="text-sm font-semibold text-text">按收录顺序的示例组合</h3>
              <ul className="mt-2.5 flex flex-wrap gap-2">
                {pairs.map(([a, b]) => (
                  <li key={`${a.slug}-${b.slug}`}>
                    <Link href={compareHref([a.slug, b.slug])} prefetch={false} className="chip">
                      {a.name} 与 {b.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </ModuleSection>

      <ModuleSection
        id="pricing"
        number="06"
        kicker="价格榜"
        title="套餐价格排行榜"
        description="按计费类别分开排名：月付不和年付比，一次性流量包也不和周期套餐放进同一个排序。表格同时显示一次要付的金额与折算月价，避免把年付价格读成每月的支出。"
        style={deferSizeStyle(DEFER_SIZE.pricing)}
      >
        <PriceBoard data={encodePriceBoard(plans)} />
      </ModuleSection>

      {/*
        节点性能实验室的摘要（站长 2026-11-26 决定 9）：本页不再放完整的地区面板，只放记录概况与去 /speedtests/ 的链接。
        模块标题不变；说明文字不重复摘要里已有的本站实测口径、品牌方提供的标注与份数，也不再说各地区标为待测（本页已没有地区面板）。
      */}
      <ModuleSection
        id="speed"
        number="07"
        kicker="节点测速概况"
        title="节点测速可视化中心"
        description="这里只放测速与检测记录的概况：按提供方和记录类型列出份数、测试日期与节点地区，不显示具体读数。"
        style={deferSizeStyle(DEFER_SIZE.speed)}
      >
        <div className="mt-6">
          <NodeLabSummary />
        </div>
      </ModuleSection>

      <ModuleSection
        id="compat"
        number="08"
        kicker="兼容性"
        title="AI 与流媒体兼容性"
        description={`每一格只有三种状态：${COMPAT_STATE_LABEL.verified_ok}、${COMPAT_STATE_LABEL.verified_fail}、${COMPAT_STATE_LABEL.untested}。状态只由本站自己的检测决定；品牌方提供的检测数据与品牌自述会单独标出，不改变状态。`}
        style={deferSizeStyle(DEFER_SIZE.compat)}
      >
        <div className="mt-6">
          <CompatMatrix rows={compatRows} compact />
        </div>
      </ModuleSection>

      <ModuleSection
        id="dossiers"
        number="09"
        kicker="品牌档案"
        title="品牌档案"
        description="每个品牌都有自己的独立页面，收录套餐、节点地区、客户端、服务支持、资料来源与更新记录。已经写了深度评测的品牌会在卡片上标出。"
        style={deferSizeStyle(DEFER_SIZE.dossiers)}
      >
        <BrandDirectory brands={brands} />
      </ModuleSection>

      <ModuleSection
        id="reading"
        number="10"
        kicker="推荐阅读"
        title="推荐阅读"
        description="按主题整理的原创文章，标题与简介来自文章本身。还没有发布的文章不会出现在这里。"
        style={deferSizeStyle(DEFER_SIZE.reading)}
      >
        <RecommendedReading />
      </ModuleSection>

      {/* 本页语境的模块标题，不与 /methodology/ 的 H1 同名（审计 KW-02）；完整说明由 MethodSummary 的按钮链到 /methodology/ */}
      <ModuleSection
        id="method"
        number="11"
        kicker="评分方法"
        title={RANKING_METHOD_HEADING}
        description="权重、门槛、取样方式与缺数据的处理规则全部公开，便于核对页面上的每一个数字是怎么来的。"
        style={deferSizeStyle(DEFER_SIZE.method)}
      >
        <MethodSummary />
      </ModuleSection>

      <ModuleSection
        id="faq"
        number="12"
        kicker="常见问题"
        title="常见问题"
        description="关于排行榜的计算方式、测速数据来源与套餐价格比较方法。"
        style={deferSizeStyle(DEFER_SIZE.faq)}
      >
        <div className="mt-6">
          <FaqList items={RANKING_FAQ} openFirst />
        </div>
      </ModuleSection>
    </>
  );
}
