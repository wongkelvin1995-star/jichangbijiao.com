import type { Metadata } from "next";
import Link from "next/link";

import { BRAND_ICON_NOTE } from "@/components/brand/BrandIcon";
import { PageHeader } from "@/components/layout/PageHeader";
import { deferSizeStyle, type DeferSize } from "@/components/layout/Section";
import { JsonLd } from "@/components/seo/JsonLd";
import { BrandDataTable, type BrandDataRow } from "@/components/statistics/BrandDataTable";
import { StatCounter } from "@/components/ui/StatCounter";
import { getSiteStats } from "@/lib/data";
import { CLIENT_PLATFORM_LABEL, deviceLimitLabel, NO_DATA_LABEL } from "@/lib/format";
import { BOARD_BRAND_SLUGS } from "@/lib/home-brand-board";
import { getBrandDataStartDate, getStaticPageLastModified } from "@/lib/page-dates";
import { PLAN_KIND_LABEL } from "@/lib/price-board";
import { regionLabel } from "@/lib/regions";
import { buildMetadata, datasetJsonLd, itemListJsonLd, webPageJsonLd } from "@/lib/seo";
import { PROFILE_FIELDS } from "@/lib/statuses";
import { getBrandSummaries } from "@/lib/view-models";

const SEO = {
  title: "机场品牌资料统计中心：套餐、设备、节点地区与资料完整度",
  description:
    "按品牌汇总本站已整理的机场资料：收录品牌数、套餐条数、支持设备与客户端、节点地区覆盖、基础资料完整度与最近更新日期。只统计资料面的事实，不包含任何速度或在线率结论。",
  path: "/statistics/",
};

export const metadata: Metadata = buildMetadata(SEO);

/**
 * 机场品牌资料与运营信息统计中心。
 *
 * 全部数字来自 data/ 下已录入的品牌与套餐资料，由数据层实时算出，页面里不写任何固定数值。
 * 这里只统计「资料面」：收录了多少、整理了多少、字段填了多少、什么时候更新的。
 * 速度、延迟、丢包、在线率与解锁结论都不在这一页——本站没有这些实测数据，
 * 也不会用品牌方提供的截图代替（口径见 /methodology/）。
 */

/**
 * 表格优先展示的品牌顺序：直接用首页价格对照表的名单，页面上「与首页顺序一致」的说法才不会因为两边各改各的而失真；
 * 其余品牌按平台收录顺序（displayOrder）接在后面。不影响 data/ 里的 displayOrder。
 */
const PRIORITY_SLUGS: readonly string[] = BOARD_BRAND_SLUGS;

const SECTIONS = [
  { id: "overview", label: "资料总览" },
  { id: "coverage", label: "基础资料覆盖情况" },
  { id: "brands", label: "品牌资料与运营信息表" },
  { id: "method", label: "数据来源与统计方法" },
];

/**
 * 02–04 延后渲染前的占位高度（内容框，base 用于 1024px 以下，lg 用于 1024px 及以上；审计 D-04）：
 * 390px 与 1440px 宽的实测高度取整到 100px（2026-11-26）；渲染过一次后浏览器改用真实高度。
 */
const DEFER_SIZE = {
  coverage: { base: 1600, lg: 700 },
  brands: { base: 2700, lg: 2400 },
  method: { base: 2100, lg: 1300 },
} satisfies Record<string, DeferSize>;

export default function StatisticsPage() {
  const stats = getSiteStats();
  // 必须滤掉演示品牌：开发与预览环境下 getBrandSummaries() 会带上 data/examples/ 里的演示数据，
  // 而 getSiteStats() 从来不含演示数据。不滤的话这一页的分母会和卡片上的品牌数对不上。
  const summaries = getBrandSummaries().filter((b) => !b.isExample);

  const priorityRank = (slug: string) => {
    const i = PRIORITY_SLUGS.indexOf(slug);
    return i >= 0 ? i : PRIORITY_SLUGS.length;
  };
  const ordered = [...summaries].sort(
    (a, b) => priorityRank(a.slug) - priorityRank(b.slug) || (a.displayOrder ?? 9999) - (b.displayOrder ?? 9999),
  );

  const rows: BrandDataRow[] = ordered.map((b) => ({
    slug: b.slug,
    name: b.name,
    nameEn: b.nameEn,
    icon: b.icon,
    planCount: b.planCount,
    verifiedPlanCount: b.verifiedPlanCount,
    planKinds: b.planKinds.map((k) => PLAN_KIND_LABEL[k]),
    deviceLabel: deviceLimitLabel(b.deviceLimit),
    platforms: (b.clientPlatforms ?? []).map((p) => CLIENT_PLATFORM_LABEL[p]),
    regionLabels: (b.regions ?? []).map(regionLabel),
    nodeCount: b.nodeCount,
    nodeCountPlus: b.nodeCountPlus,
    profileFilled: b.statuses.profile.filled,
    profileTotal: b.statuses.profile.total,
    profileMissing: b.statuses.profile.missing,
    updatedAt: b.updatedAt,
  }));

  // 13 项基础资料逐项的覆盖情况：哪一项是全站的短板，一眼能看出来
  const coverage = PROFILE_FIELDS.map((f) => {
    const missing = summaries.filter((s) => s.statuses.profile.missing.includes(f.label));
    return { label: f.label, have: summaries.length - missing.length, missingNames: missing.map((s) => s.name) };
  }).sort((a, b) => a.have - b.have || a.label.localeCompare(b.label, "zh-CN"));

  const gaps = coverage.filter((c) => c.have < summaries.length);
  const lastBrandUpdate = ordered.map((b) => b.updatedAt).sort().at(-1) ?? stats.lastDataUpdate;
  const totalRegions = new Set(ordered.flatMap((b) => b.regions ?? [])).size;
  // 修改时间：品牌与套餐资料的最新日期与更新记录点名日期取较晚，与 sitemap 同一个函数（审计 TS-10）
  const modified = getStaticPageLastModified(SEO.path);
  const dataStart = getBrandDataStartDate();

  return (
    <>
      <JsonLd
        data={[
          webPageJsonLd({ ...SEO, modifiedTime: modified }),
          datasetJsonLd({
            name: "机场品牌资料与运营信息统计",
            description: SEO.description,
            path: SEO.path,
            dateModified: modified,
            // 时间范围从最早收录品牌的日期起、持续更新（ISO 8601 开放区间）；测量项与页面描述列的六项一致（审计 TS-10）
            ...(dataStart ? { temporalCoverage: `${dataStart}/..` } : {}),
            variableMeasured: ["收录品牌数", "套餐条数", "支持设备与客户端", "节点地区覆盖", "基础资料完整度", "最近更新日期"],
          }),
          itemListJsonLd(
            "已收录的机场品牌",
            ordered.map((b) => ({ name: b.name, path: `/brands/${b.slug}/` })),
          ),
        ]}
      />

      <PageHeader
        breadcrumbs={[{ name: "资料统计中心", path: "/statistics/" }]}
        kicker="STATISTICS · 资料统计"
        title="机场品牌资料与运营信息统计中心"
        description={
          <>
            这一页把本站已经整理好的机场资料按品牌汇总：收录了多少品牌、整理了多少套餐、每个品牌的基础资料填到什么程度、
            最近一次更新是什么时候。所有数字由数据文件实时算出，页面里没有写死的数值。
            这里只统计<strong className="text-text">资料面</strong>的事实，不包含速度、延迟、在线率或解锁结论。
          </>
        }
      >
        <nav aria-label="页内导航" className="mt-5 flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="chip">
              {s.label}
            </a>
          ))}
        </nav>
      </PageHeader>

      {/* ---------- 01 资料总览 ---------- */}
      <section id="overview" aria-labelledby="overview-title" className="container-x pb-10">
        <p className="section-kicker">01 · Overview</p>
        <h2 id="overview-title" className="section-title">
          资料总览
        </h2>
        <p className="section-desc">四个数字分别回答：收录了多少家、整理了多少套餐、资料填得有多全、最近一次动过是什么时候。</p>

        <div className="reveal mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card card-hover p-5">
            <p className="text-xs text-muted">已收录机场品牌</p>
            <p className="stat-value mt-1">
              <StatCounter value={stats.brands} />
              <span className="ml-1 text-sm font-medium tracking-normal text-muted">个</span>
            </p>
            <p className="mt-2 text-xs leading-5 text-muted">
              公开展示中的品牌。草稿与已下线的品牌不计入，也不会出现在下面的表格里。
            </p>
            <Link href="/brands/" className="mt-3 inline-block text-xs font-medium text-primary hover:underline">
              浏览品牌百科
            </Link>
          </div>

          <div className="card card-hover p-5">
            <p className="text-xs text-muted">已整理机场套餐</p>
            <p className="stat-value mt-1">
              <StatCounter value={stats.totalPlans} />
              <span className="ml-1 text-sm font-medium tracking-normal text-muted">个</span>
            </p>
            <p className="mt-2 text-xs leading-5 text-muted">
              {stats.verifiedPlans === stats.totalPlans
                ? `全部 ${stats.totalPlans.toLocaleString("zh-CN")} 个套餐都已核验价格与流量口径。`
                : `其中 ${stats.verifiedPlans.toLocaleString("zh-CN")} 个已核验，其余标注「待核实」。`}
            </p>
            <Link href="/pricing/" className="mt-3 inline-block text-xs font-medium text-primary hover:underline">
              查看价格总表
            </Link>
          </div>

          <div className="card-glass p-5 sm:col-span-2">
            <p className="text-xs text-muted">品牌资料完整度</p>
            <p className="stat-value mt-1">
              <StatCounter value={stats.profileCompletionPct} />
              <span className="ml-1 text-sm font-medium tracking-normal text-muted">%</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg/80" aria-hidden="true">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-secondary"
                style={{ width: `${stats.profileCompletionPct}%` }}
              />
            </div>
            <p className="mt-3 text-xs leading-5 text-muted">
              {stats.brands} 个品牌、每个品牌 {stats.profileFieldCount} 项基础资料，平均填到 {stats.profileCompletionPct}%。
              其中 <strong className="text-text">{stats.profileCompleteBrands}</strong> 个品牌 {stats.profileFieldCount} 项全部有可核实的值
              {gaps.length ? `；全站还差的项目集中在「${gaps.map((g) => g.label).join("、")}」。` : "，没有空缺项。"}
            </p>
          </div>

          <div className="card card-hover p-5">
            <p className="text-xs text-muted">最近一次资料更新</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-text sm:text-3xl">
              {lastBrandUpdate ? <time dateTime={lastBrandUpdate}>{lastBrandUpdate}</time> : <span className="no-data text-base">{NO_DATA_LABEL}</span>}
            </p>
            <p className="mt-2 text-xs leading-5 text-muted">品牌资料文件里最新的一条更新日期。每次改动都会写进更新记录。</p>
            <Link href="/updates/" className="mt-3 inline-block text-xs font-medium text-primary hover:underline">
              查看更新记录
            </Link>
          </div>

          <div className="card p-5 sm:col-span-2 lg:col-span-3">
            <p className="text-sm leading-7 text-slate-200">
              这一页不出现速度、延迟、丢包率与在线率。本站没有可发布的节点测速记录，也不会把品牌方提供的测速截图当成本站实测；
              品牌宣传里的「全线专线」「100% 解锁」一律按品牌自述处理，不进入任何统计口径。
              判定规则写在<Link href="/methodology/" className="link-inline">评分方法与数据透明度</Link>。
            </p>
          </div>

          <div className="card p-5">
            <p className="text-xs text-muted">节点地区覆盖</p>
            <p className="stat-value mt-1">
              <StatCounter value={totalRegions} />
              <span className="ml-1 text-sm font-medium tracking-normal text-muted">个地区</span>
            </p>
            <p className="mt-2 text-xs leading-5 text-muted">已收录品牌的节点地区去重后的总数，取自各品牌的公开资料。</p>
          </div>
        </div>
      </section>

      {/*
        02–04 在首屏以下：加 cv-auto 延后排版与绘制（审计 PF-03；不包 Suspense，原因见 components/layout/Section.tsx）。
        服务端 HTML 的文字、标题与链接不变；01 资料总览是页头下的第一个区块，不延后。
      */}
      {/* ---------- 02 基础资料覆盖情况 ---------- */}
      <section id="coverage" aria-labelledby="coverage-title" className="container-x pb-10 cv-auto" style={deferSizeStyle(DEFER_SIZE.coverage)}>
        <p className="section-kicker">02 · Coverage</p>
        <h2 id="coverage-title" className="section-title">
          基础资料覆盖情况
        </h2>
        <p className="section-desc">
          每个品牌有 {stats.profileFieldCount} 项基础资料。下面按「有可核实值的品牌数」从少到多排列，排在最前面的就是全站的短板。
        </p>

        <ul className="reveal mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {coverage.map((c) => {
            const pct = Math.round((c.have / summaries.length) * 100);
            const full = c.have === summaries.length;
            return (
              <li key={c.label} className="card p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-text">{c.label}</span>
                  <span className="tnum text-sm text-muted">
                    {c.have}/{summaries.length}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg/80" aria-hidden="true">
                  <div
                    className={`h-full rounded-full ${full ? "bg-gradient-to-r from-primary to-secondary" : "bg-warning/70"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className={`mt-2 text-xs leading-5 ${full ? "text-muted" : "text-warning/90"}`}>
                  {full ? "全部品牌都有可核实的值" : `待完善：${c.missingNames.join("、")}`}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ---------- 03 品牌资料与运营信息表 ---------- */}
      <section id="brands" aria-labelledby="brands-title" className="container-x pb-10 cv-auto" style={deferSizeStyle(DEFER_SIZE.brands)}>
        <p className="section-kicker">03 · Brands</p>
        <h2 id="brands-title" className="section-title">
          品牌资料与运营信息表
        </h2>
        <p className="section-desc">
          每一行都是该品牌已录入的资料，可以按资料状态、节点地区筛选，按套餐条数、完整度或更新日期排序。
          表格默认显示全部 {rows.length} 个品牌，不依赖脚本。
        </p>

        <div className="reveal mt-6">
          <BrandDataTable rows={rows} />
        </div>

        <p className="mt-4 text-xs leading-5 text-muted">
          「资料已收录」表示 {stats.profileFieldCount} 项基础资料全部有可核实的值；「资料待完善」表示还有项目没有来源可依，
          具体缺哪一项写在同一格里。两个标签只反映资料录入进度，不代表对服务质量的评价。{BRAND_ICON_NOTE}
        </p>
      </section>

      {/* ---------- 04 数据来源与统计方法 ---------- */}
      <section id="method" aria-labelledby="method-title" className="container-x pb-14 cv-auto" style={deferSizeStyle(DEFER_SIZE.method)}>
        <p className="section-kicker">04 · Method</p>
        <h2 id="method-title" className="section-title">
          数据来源与统计方法
        </h2>

        <div className="prose-article mt-6 max-w-3xl">
          <h3>这些数字从哪里来</h3>
          <p>
            页面上的每一个数字都在构建时从 <code>data/</code> 下的品牌与套餐数据文件算出，没有任何一个是手写进页面的。
            品牌资料只通过带日期的导入脚本录入，每次录入都会记下来源与核实日期；因此当资料发生变化时，这一页会跟着变，
            不需要有人记得回来改数字。这也是为什么本站的文章正文里不写「收录 N 个品牌」这类会过期的句子。
          </p>

          <h3>「资料完整度」是怎么算的</h3>
          <p>
            每个品牌有 {stats.profileFieldCount} 项基础资料：
            {PROFILE_FIELDS.map((f) => f.label).join("、")}。
            一项只有在有可核实的值时才算填好——留空、写「待核实」或只有品牌宣传说法都不算。
            完整度就是这 {stats.profileFieldCount} 项里填好的比例，{stats.brands} 个品牌取平均得到总览里的 {stats.profileCompletionPct}%。
            它衡量的是<strong>本站整理到什么程度</strong>，不是品牌服务的好坏：一个资料齐全的品牌不等于更好的品牌。
          </p>

          <h3>统计结果说明了什么</h3>
          <p>
            {stats.profileCompleteBrands} 个品牌的 {stats.profileFieldCount} 项资料已经全部有值，
            其余 {stats.brands - stats.profileCompleteBrands} 个品牌各差
            {gaps.length === 1 ? `同一项——${gaps[0].label}` : "一到几项"}。
            {gaps.length === 1
              ? `也就是说，全站资料的唯一空缺集中在「${gaps[0].label}」这一项上，其他 ${stats.profileFieldCount - 1} 项在所有品牌上都已经补齐。`
              : "各项的缺口分布见上面的覆盖情况。"}
            套餐方面，{stats.totalPlans.toLocaleString("zh-CN")} 个已整理套餐中
            {stats.verifiedPlans === stats.totalPlans ? "全部完成了价格与流量口径的核验" : `有 ${stats.verifiedPlans.toLocaleString("zh-CN")} 个完成了核验`}，
            这是价格比较和每 GB 成本能够成立的前提。
          </p>

          <h3>这一页不统计什么</h3>
          <ul>
            <li>
              <strong>速度、延迟、丢包率、抖动</strong>：需要本站在固定环境下实测并留存凭证。没有记录就不出现在任何统计里，
              也不会用品牌方提供的测速截图代替。
            </li>
            <li>
              <strong>节点在线率</strong>：本站没有对任何品牌做过持续的节点可用性监测，因此不存在这项数据。
              官网能打开不等于节点在线，两者不能互相推断。
            </li>
            <li>
              <strong>解锁结论</strong>：流媒体与 AI 工具的可用性高度依赖出口 IP、地区与检测时间，
              品牌宣传的「支持 Netflix / ChatGPT」只作为品牌自述记录，不作为统计口径。
            </li>
            <li>
              <strong>排名</strong>：这一页的默认顺序是首页价格对照表里的品牌在前（与首页顺序一致），其余按平台收录顺序，不是按优劣排序。名次在
              <Link href="/ranking/">机场排行榜</Link>
              ：综合分要全部评分维度都有数据才计算；本站暂不提供实测截图期间，榜单按已核实的资料排出「资料面排名」，只比月付价格与订阅链接政策，不含实测。
            </li>
          </ul>

          <h3>推广关系与数据的隔离</h3>
          <p>
            本站的部分品牌链接是联盟推广链接，购买后可能获得返佣。推广关系在
            <Link href="/disclosure/">商业推广声明</Link>中逐项披露，并且不参与这一页的任何统计、排序或标签判定——
            表格的默认顺序来自首页对照表的编排与平台收录顺序，资料状态与完整度只由已录入的字段决定。
          </p>
        </div>
      </section>
    </>
  );
}
