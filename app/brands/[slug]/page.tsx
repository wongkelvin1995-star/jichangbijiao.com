import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DataStatusRow } from "@/components/brand/DataStatusRow";
import { BrandHero } from "@/components/brand/detail/BrandHero";
import { BrandHistoryBlock, type BrandHistoryItem } from "@/components/brand/detail/BrandHistoryBlock";
import { BrandSectionNav, type SectionNavItem } from "@/components/brand/detail/BrandSectionNav";
import { BrandSidebar } from "@/components/brand/detail/BrandSidebar";
import { PlanTables } from "@/components/brand/detail/PlanTables";
import { SectionBlock } from "@/components/brand/detail/SectionBlock";
import { SimilarBrands } from "@/components/brand/detail/SimilarBrands";
import { FieldTestCard } from "@/components/brand/FieldTestCard";
import { SpeedHistoryChart } from "@/components/brand/SpeedHistoryChart";
import { BrandCompat } from "@/components/compat/BrandCompat";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { SpeedtestSection } from "@/components/home/SpeedtestSection";
import { deferSizeStyle, type DeferSize } from "@/components/layout/Section";
import { JsonLd } from "@/components/seo/JsonLd";
import { FaqList } from "@/components/ui/FaqList";
import { AFFILIATE_REL, officialIsAffiliate } from "@/lib/affiliate";
import { getPublishedGuides } from "@/lib/articles";
import { editorialFaqForJsonLd, getBrandArticle } from "@/lib/brand-articles";
import { deviceLimitSummary, regionCountNote } from "@/lib/brand-display";
import { brandAirportName } from "@/lib/cjk-spacing";
import { getPublishedComparisonsForBrand } from "@/lib/comparisons";
import {
  getApprovedReviews,
  getBrandBySlug,
  getBrandHistory,
  getBrandPageLastModified,
  getFieldTestsByBrand,
  getPlansByBrand,
  getSourcesByIds,
  getSpeedTestsByBrand,
} from "@/lib/data";
import { CLIENT_PLATFORM_LABEL, formatDate, formatMoney, NO_DATA_LABEL, nodeCountLabel, SOURCE_TYPE_LABEL } from "@/lib/format";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import { regionLabel } from "@/lib/regions";
import { brandPageJsonLd, buildMetadata, faqJsonLd } from "@/lib/seo";
import { findSimilarBrands, type SimilarBrand } from "@/lib/similar";
import { brandStaticParams } from "@/lib/static-params";
import { trafficPendingGroups, trafficPendingSentence } from "@/lib/traffic-pending";
import type { Article } from "@/lib/types";
import { buildBrandSummary, getBrandSummaries, getCompatRows, toSpeedTestView } from "@/lib/view-models";

type Params = { slug: string };

// 只认 generateStaticParams 给出的 slug（审计 TS-04、BG-13）：未知、下线或草稿品牌直接走 app/not-found.tsx，返回完整的 404 页面
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return brandStaticParams();
}

/** H1 里「X机场」后面的说明文字（「评测」按站长 2026-11-26 决定保留） */
const TITLE_SUFFIX = "档案：套餐、线路与评测";

/**
 * 页面上的十二个章节，顺序固定。编号由实际渲染出来的章节算出，
 * 所以没有档案文章（不显示常见问题）时，页内导航与章节标签上的编号仍然连续。
 */
const SECTIONS = [
  { id: "intro", nav: "品牌介绍", title: "品牌介绍与定位", en: "PROFILE" },
  { id: "history", nav: "发展记录", title: "品牌故事与发展记录", en: "HISTORY" },
  { id: "features", nav: "核心特色", title: "核心特色与线路优势", en: "FEATURES" },
  { id: "plans", nav: "套餐价格", title: "完整套餐与价格", en: "PLANS" },
  { id: "network", nav: "节点与协议", title: "节点地区与协议", en: "NETWORK" },
  { id: "clients", nav: "设备与客户端", title: "支持设备与客户端", en: "CLIENTS" },
  { id: "tests", nav: "实测速度", title: "实测速度与稳定性", en: "SPEED TESTS" },
  { id: "compat", nav: "AI 与流媒体", title: "AI 与流媒体兼容情况", en: "COMPATIBILITY" },
  { id: "advice", nav: "适合人群", title: "适合人群和选择建议", en: "ADVICE" },
  { id: "faq", nav: "常见问题", title: "品牌常见问题", en: "FAQ" },
  { id: "sources", nav: "资料来源", title: "资料来源与更新时间", en: "SOURCES" },
  { id: "similar", nav: "同类与相关", title: "同类品牌对比与相关文章", en: "SIMILAR BRANDS" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

/**
 * 章节延后渲染前的占位高度（内容框，base 用于 1024px 以下，lg 用于 1024px 及以上；审计 D-04）：
 * 18 个品牌页在 390px 与 1440px 宽实测高度的中位数，取整到 100px（2026-11-26）。这只是第一次渲染前的估计，
 * 渲染过一次后浏览器改用真实高度。
 * 「实测速度」一节（tests）2026-11-26 去掉了各地区的「待测」面板和品牌方记录卡片里的逐节点明细，
 * 去掉地区面板后高度接近默认值，待实测：先不单独设，沿用 SectionBlock 的默认值，构建后重新量过再填。
 * 没列出的章节与多数品牌的实测相差不到三成，沿用 SectionBlock 的默认值。
 */
const DEFER_SIZES: Partial<Record<SectionId, DeferSize>> = {
  history: { base: 300, lg: 200 },
  features: { base: 1500, lg: 1100 },
  plans: { base: 5200, lg: 1900 },
  compat: { base: 2100, lg: 1200 },
  similar: { base: 3000, lg: 1800 },
};

/** 读者反馈区块的占位高度（同上的实测方法） */
const FEEDBACK_DEFER_SIZE: DeferSize = { base: 700, lg: 600 };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = getBrandBySlug(slug);
  if (!brand) return { title: "页面不存在", robots: { index: false, follow: false } };
  const path = `/brands/${brand.slug}/`;

  // 有档案文章时，Title 与 Description 用文章 frontmatter 里人工写定的版本
  const article = getBrandArticle(brand.slug);
  if (article) {
    const fm = article.frontmatter;
    return buildMetadata({
      title: fm.title,
      description: fm.description,
      path,
      noindex: !!brand.isExample,
      type: "article",
      // 整页只有一个发布日期：品牌页首次公开的日期，与更新记录第一次点名这一页一致（审计 BG-07）
      publishedTime: brand.createdAt,
      // 页面级的修改时间：与页面上的「页面更新」、WebPage 结构化数据和 sitemap 用同一个日期
      modifiedTime: getBrandPageLastModified(brand, fm.updatedAt),
    });
  }

  // 「X机场」：拉丁字母结尾的品牌名后面留一个空格（审计 KW-03）
  const airport = brandAirportName(brand.name);
  const title = `${airport}资料：套餐价格、节点与测速记录`;
  const plans = getPlansByBrand(brand.id);
  const monthlyPeriod = plans.filter((p) => p.billingCycle === "monthly" && (p.tier ?? "period") === "period");
  const fromPrice = monthlyPeriod.length ? Math.min(...monthlyPeriod.map((p) => p.price)) : null;
  const facts: string[] = [];
  if (brand.regions?.length) facts.push(`覆盖${brand.regions.map(regionLabel).join("、")}${brand.nodeCount ? `共 ${nodeCountLabel(brand.nodeCount, brand.nodeCountPlus)} 个节点` : ""}`);
  if (brand.lineTypes?.length) facts.push(`线路：${brand.lineTypes.join("、")}`);
  if (fromPrice !== null) facts.push(`周期套餐月付 ${formatMoney(fromPrice)} 起`);
  const statusNote = brand.dataStatus === "verified" ? "数据已核实并附来源与核实日期" : "数据来自品牌提供的资料，待对照官网核实";
  const lead = `${airport}${brand.nameEn ? `（${brand.nameEn}）` : ""}资料：`;
  const description = facts.length
    ? `${lead}${facts.join("，")}。本页列出全部套餐价格与流量规则、每 GB 成本、客户端支持、客服信息与测速记录；${statusNote}。`
    : `${lead}套餐、价格、节点与测速数据目前处于待核实状态，核实后更新；本页说明已收集字段与数据来源规则。`;
  return buildMetadata({ title, description: description.slice(0, 200), path, noindex: !!brand.isExample, modifiedTime: getBrandPageLastModified(brand, null) });
}

function Field({ label, children, empty }: { label: string; children?: React.ReactNode; empty?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border/60 py-3 last:border-b-0 sm:flex-row sm:gap-4">
      <dt className="w-36 shrink-0 text-xs font-semibold tracking-wide text-muted sm:pt-0.5">{label}</dt>
      <dd className={`min-w-0 text-sm break-words ${empty ? "no-data" : "text-slate-200"}`}>{empty ? NO_DATA_LABEL : children}</dd>
    </div>
  );
}

function NoData() {
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

/**
 * 品牌提供的宣传内容统一放进这种带标注的框里，和本站整理的数据分开。
 * 每个框都带「品牌自述」标签；说明来源的脚注每页只写一次，放在页面上第一个框里（footer 为 true，审计 CD-05）。
 */
function ClaimBox({ title, children, footer = false }: { title: string; children: React.ReactNode; footer?: boolean }) {
  return (
    <div className="card min-w-0 border-warning/30 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-text">{title}</h3>
        <span className="badge-warning">品牌自述</span>
      </div>
      <div className="mt-3 space-y-3 text-sm leading-7 text-slate-200">{children}</div>
      {footer ? <p className="mt-3 text-xs leading-5 text-muted">标有「品牌自述」的内容来自品牌提供的宣传资料，未经本站实测核实，不参与评分与排序。</p> : null}
    </div>
  );
}

function SubCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card min-w-0 p-5">
      <h3 className="text-sm font-semibold text-text">{title}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function Bullets({ items, label }: { items: string[]; label: string }) {
  return (
    <ul className="space-y-1.5 text-sm leading-6 text-slate-200" aria-label={label}>
      {items.map((item) => (
        <li key={item} className="flex min-w-0 gap-2">
          <span aria-hidden="true" className="dot mt-2.5 bg-primary" />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function BrandPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const brand = getBrandBySlug(slug);
  if (!brand) notFound();

  const summary = buildBrandSummary(brand);
  const article = getBrandArticle(brand.slug);
  const fm = article?.frontmatter ?? null;
  const slots = article?.slots ?? {};
  const path = `/brands/${brand.slug}/`;
  // 页面内容的更新日期：档案文章、品牌资料、更新记录三者取最新（与 sitemap 的 lastmod 同一个函数）
  const lastUpdated = getBrandPageLastModified(brand, fm?.updatedAt);

  const tests = getSpeedTestsByBrand(brand.id).map((t) => toSpeedTestView(t, brand));
  // 速度测试以外的实测记录：本站实测的放在“本站实测”，品牌方或第三方提供的单独成块
  const fieldTests = getFieldTestsByBrand(brand.id);
  const siteFieldTests = fieldTests.filter((t) => t.conductedBy === "site");
  const providedFieldTests = fieldTests.filter((t) => t.conductedBy !== "site");
  const hasSiteTests = tests.length > 0 || siteFieldTests.length > 0;
  // 这个品牌没有本站实测时，提示文字不能再叫读者「以本站实测为准」：照实说明为什么没有，不下速度结论
  const noSiteTestReason = summary.statuses.speed.paused ? FIELD_TEST_POLICY.statement : "本站还没有公开这个品牌的实测记录";

  const sources = getSourcesByIds(brand.sourceIds);
  const reviews = getApprovedReviews("brand", brand.id);
  const history: BrandHistoryItem[] = getBrandHistory(brand.id).map((event) => ({
    date: event.date,
    title: event.title,
    detail: event.detail ?? null,
    sources: getSourcesByIds(event.sourceIds).map((s) => ({ id: s.id, title: s.title, url: s.url ?? null })),
  }));
  const compatRow = getCompatRows({ includeExamples: true }).find((r) => r.brandId === brand.id) ?? null;
  // 品牌自述的各个部分：分别放到对应的章节，统一带“品牌自述”标注
  const claims = brand.officialClaims ?? null;
  const positioning = claims?.positioning ?? null;
  const claimsNote = claims?.note ?? null;
  const claimHighlights = claims?.highlights?.length ? claims.highlights : null;
  const speedPolicy = claims?.speedPolicy ?? null;
  const audiences = claims?.audiences?.length ? claims.audiences : null;
  // 品牌自述框的脚注每页只写一次（审计 CD-05）：写在页面上第一个出现的品牌自述框里（章节顺序：介绍、特色、兼容、适合人群）
  const firstClaimBox =
    positioning || claimsNote
      ? "intro"
      : claimHighlights || speedPolicy
        ? "features"
        : summary.claimedStreaming?.length || summary.claimedAi?.length
          ? "compat"
          : audiences
            ? "advice"
            : null;
  // 流量换算待确认的套餐（FLYV、浪网的商业档）：套餐表上方写一句说明（审计 CD-13）
  const pendingTraffic = trafficPendingSentence(trafficPendingGroups(summary.plans));
  const platforms = brand.clients?.platforms ?? null;
  const platformEntries = platforms ? Object.entries(platforms) : [];
  // 主要特点写在品牌档案文章的 frontmatter 里；没有文章时这一块不出现
  const highlights = fm?.highlights ?? summary.highlights;

  // 同类品牌：默认按客观条件算出前三个；文章里指定了 similarBrands 就按指定的顺序列出
  const allSummaries = getBrandSummaries();
  const scored = findSimilarBrands(summary, allSummaries, allSummaries.length);
  const similar: SimilarBrand[] = fm?.similarBrands.length
    ? fm.similarBrands
        .map((id) => {
          const match = scored.find((s) => s.brand.id === id);
          if (match) return match;
          const picked = allSummaries.find((b) => b.id === id);
          return picked ? { brand: picked, sharedTags: [], score: 0, reasons: [] } : null;
        })
        .filter((s): s is SimilarBrand => s !== null)
    : scored.slice(0, 3);

  const comparisons = getPublishedComparisonsForBrand(brand.id);
  const publishedGuides = getPublishedGuides();
  const relatedGuides: Article[] = [];
  for (const guide of [
    ...(fm?.related ?? []).map((s) => publishedGuides.find((g) => g.frontmatter.slug === s)),
    ...publishedGuides.filter((g) => g.frontmatter.relatedBrands.includes(brand.id)),
  ]) {
    if (guide && relatedGuides.length < 6 && !relatedGuides.some((g) => g.frontmatter.slug === guide.frontmatter.slug)) relatedGuides.push(guide);
  }

  const faqItems = fm?.faq ?? [];
  const showFaq = faqItems.length > 0;
  const sections = SECTIONS.filter((s) => s.id !== "faq" || showFaq);
  const navItems: SectionNavItem[] = sections.map((s) => ({ id: s.id, label: s.nav }));
  const block = (id: SectionId) => {
    const index = sections.findIndex((s) => s.id === id);
    const meta = sections[index];
    return { id, title: meta.title, kicker: `${String(index + 1).padStart(2, "0")} · ${meta.en}`, deferSize: DEFER_SIZES[id] };
  };

  return (
    <>
      <JsonLd
        data={[
          // WebPage 与 Article：整页只有一个 datePublished（品牌页首次公开的日期），dateModified 与页面上的「页面更新」相同；
          // Article 的 about 是这个品牌（Organization），英文名与别名写进 alternateName（审计 BG-07、KW-03）
          ...brandPageJsonLd({
            path,
            brandName: brand.name,
            alternateNames: [brand.nameEn, ...(brand.aliases ?? [])].filter((n): n is string => !!n),
            publishedAt: brand.createdAt,
            modifiedAt: lastUpdated,
            webPage: { title: fm ? fm.title : `${brandAirportName(brand.name)}资料`, description: fm ? fm.description : brand.summary },
            article: fm ? { headline: fm.title, description: fm.description, author: fm.author } : null,
          }),
          // FAQPage 只放编辑问答：优惠码问答属于推广信息，页面上照常显示（问题带“推广信息”标注），不写进结构化数据
          showFaq ? faqJsonLd(editorialFaqForJsonLd(faqItems, brand)) : null,
        ]}
      />

      <BrandHero
        brand={brand}
        icon={summary.icon}
        breadcrumbs={[
          { name: "品牌百科", path: "/brands/" },
          { name: brand.name, path },
        ]}
        titleSuffix={TITLE_SUFFIX}
        verdict={fm?.verdict ?? null}
        updatedAt={lastUpdated}
        author={fm?.author}
      />

      <div className="container-x pb-5">
        <BrandSectionNav items={navItems} />
      </div>

      {/* 大屏幕：正文栏 + 右侧资料栏；手机：单栏，资料卡在正文前，其余侧栏内容排到最后（见 BrandSidebar） */}
      <div className="container-x grid items-start gap-8 pb-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* min-w-0：栏内有最小宽度 640px 的表格，不加这一条手机上整页会被撑宽；加了之后表格在自己的框里横向滚动 */}
        <div id={fm ? "review" : undefined} className="order-2 min-w-0 space-y-12 lg:order-1">
          {/* 01 品牌介绍与定位：正文栏的第一个章节，不延后渲染（审计 PF-03） */}
          <SectionBlock
            {...block("intro")}
            defer={false}
            note="来源类型：品牌官方公开资料 / 平台独立整理。字段缺失即显示“暂无可核实数据”，不用 0 或短横线代替。"
            editorial={slots.intro}
          >
            <dl className="card min-w-0 px-5 py-2">
              {/* 官网入口本身就是推广链接时照实标注，rel 用全站统一的 AFFILIATE_REL（站长 2026-11-26 决定） */}
              <Field label={officialIsAffiliate(brand) ? "官网入口（推广链接）" : "官网"} empty={!brand.officialUrl}>
                {brand.officialUrl ? (
                  <a
                    href={brand.officialUrl}
                    target="_blank"
                    rel={officialIsAffiliate(brand) ? AFFILIATE_REL : "nofollow noopener noreferrer"}
                    className="link-inline break-all"
                  >
                    {brand.officialUrl}
                  </a>
                ) : null}
              </Field>
              <Field label="收录套餐" empty={summary.planCount === 0}>
                <span className="tnum">
                  {summary.planCount} 个，其中已核验 {summary.verifiedPlanCount} 个
                </span>
              </Field>
              <Field label="客户支持" empty={!brand.support}>
                {brand.support?.channels.length ? brand.support.channels.join("、") : <span className="no-data">客服渠道资料未列明</span>}
                {brand.support?.responseNote ? <span className="text-muted"> · {brand.support.responseNote}</span> : null}
                {brand.support?.refundNote ? <div className="mt-1 text-xs leading-5 text-muted">退款：{brand.support.refundNote}</div> : null}
                {brand.support?.trialNote ? <div className="mt-0.5 text-xs leading-5 text-muted">试用：{brand.support.trialNote}</div> : null}
              </Field>
              <Field label="支付方式" empty={!brand.paymentMethods?.length}>
                {brand.paymentMethods?.join("、")}
                {brand.paymentNote ? <div className="mt-1 text-xs leading-5 text-muted">{brand.paymentNote}</div> : null}
              </Field>
            </dl>

            {positioning || claimsNote ? (
              <ClaimBox title="品牌定位" footer={firstClaimBox === "intro"}>
                {positioning ? <p>{positioning}</p> : null}
                {claimsNote ? <p className="text-xs leading-6 text-muted">{claimsNote}</p> : null}
              </ClaimBox>
            ) : null}
          </SectionBlock>

          {/* 02 品牌故事与发展记录 */}
          <SectionBlock {...block("history")} note="只收录带来源的事件；成立时间取自品牌资料，本站未另行查证工商登记。">
            <BrandHistoryBlock founded={brand.founded ?? null} events={history} />
          </SectionBlock>

          {/* 03 核心特色与线路优势 */}
          <SectionBlock
            {...block("features")}
            note={
              hasSiteTests
                ? "线路类型与主要特点依据品牌资料和套餐条件整理；速度与稳定性表现以下方的实测记录为准。"
                : `线路类型与主要特点依据品牌资料和套餐条件整理，不是速度或稳定性的结论；${noSiteTestReason}。`
            }
            editorial={slots.features}
          >
            {brand.lineTypes?.length || highlights.length ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {brand.lineTypes?.length ? (
                  <SubCard title="线路类型">
                    <ul className="flex flex-wrap gap-1.5" aria-label="线路类型">
                      {brand.lineTypes.map((t) => (
                        <li key={t} className="badge-primary">
                          {t}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs leading-5 text-muted">线路名称说明的是数据走法，不等于本站验证过的速度。</p>
                  </SubCard>
                ) : null}
                {highlights.length ? (
                  <SubCard title="主要特点">
                    <Bullets items={highlights} label="主要特点" />
                    <p className="mt-3 text-xs leading-5 text-muted">依据套餐与资料条件整理，不是实测结论。</p>
                  </SubCard>
                ) : null}
              </div>
            ) : null}

            {summary.card ? (
              <dl className="card min-w-0 px-5 py-2">
                <Field label="线路">{summary.card.line}</Field>
                <Field label="优势">{summary.card.advantage}</Field>
                <Field label="使用">{summary.card.usage}</Field>
                <Field label="注意">{summary.card.caution}</Field>
              </dl>
            ) : null}

            {claimHighlights || speedPolicy ? (
              <ClaimBox title="自述优势与流量规则" footer={firstClaimBox === "features"}>
                {claimHighlights ? <Bullets items={claimHighlights} label="品牌自述的优势" /> : null}
                {speedPolicy ? (
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-muted">限速 / 倍率 / 流量规则</p>
                    <p className="mt-1">{speedPolicy}</p>
                  </div>
                ) : null}
              </ClaimBox>
            ) : null}

            {!brand.lineTypes?.length && !highlights.length && !summary.card && !claimHighlights && !speedPolicy ? (
              <p className="rounded-xl border border-dashed border-border bg-bg/40 px-4 py-3.5 text-sm leading-6 text-muted">暂无可核实的线路与特色资料。</p>
            ) : null}
          </SectionBlock>

          {/* 04 完整套餐与价格 */}
          <SectionBlock
            {...block("plans")}
            note="表中的价格是实际计费金额；折算月价只是换算值，并标注实际付款周期。待核实的套餐带“待核实”标识，核对官网后更新状态。"
            editorial={slots.plans}
          >
            {pendingTraffic ? <p className="rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm leading-6 text-warning/90">{pendingTraffic}</p> : null}
            {summary.plans.length ? (
              <PlanTables plans={summary.plans} />
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-bg/40 px-4 py-3.5 text-sm leading-6 text-muted">暂无可核实的套餐资料，核对官网后补充。</p>
            )}
          </SectionBlock>

          {/* 05 节点地区与协议 */}
          {/* 来源措辞要能同时涵盖两种情况：多数品牌的节点数来自品牌资料文档，
              个别品牌（如大佬云）改以品牌方提供的节点记录为准。两者都是品牌方材料，本站都未复测。 */}
          <SectionBlock {...block("network")} note="节点数量与各地区分布取自品牌方材料（资料文档或品牌方提供的节点记录），本站未逐个节点核查。" editorial={slots.network}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SubCard title="节点地区与数量">
                <dl className="stat-tile">
                  <dt>节点数量（品牌提供）</dt>
                  <dd>{summary.nodeCount !== null ? nodeCountLabel(summary.nodeCount, summary.nodeCountPlus) : <span className="no-data text-base">{NO_DATA_LABEL}</span>}</dd>
                </dl>
                {summary.regions?.length ? (
                  <>
                    <p className="mt-3 text-sm leading-6 text-slate-200">{summary.regions.map(regionLabel).join("、")}</p>
                    {/* 只有一部分地区给出节点数时写明，不把「列出的地区」读成「都有节点的地区」（审计 CD-12） */}
                    <p className="tnum mt-1 text-xs leading-5 text-muted">{regionCountNote(summary.regions, summary.nodesByRegion)}</p>
                  </>
                ) : (
                  <p className="mt-3 text-sm leading-6">
                    <NoData />
                  </p>
                )}
                {brand.nodesByRegion ? (
                  <dl className="tnum mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-border/60 pt-3 text-xs leading-5">
                    {Object.entries(brand.nodesByRegion).map(([region, count]) => (
                      <div key={region} className="flex justify-between gap-2">
                        <dt className="min-w-0 truncate text-muted">{regionLabel(region)}</dt>
                        <dd className="shrink-0 text-slate-200">{count}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </SubCard>

              <SubCard title="协议">
                {summary.protocols?.length ? (
                  <ul className="flex flex-wrap gap-1.5" aria-label="支持的协议">
                    {summary.protocols.map((p) => (
                      <li key={p} className="badge-neutral">
                        {p}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm leading-6">
                    <NoData />
                  </p>
                )}
                {brand.protocolNote ? <p className="mt-3 text-xs leading-5 text-muted">{brand.protocolNote}</p> : null}
              </SubCard>
            </div>
          </SectionBlock>

          {/* 06 支持设备与客户端 */}
          <SectionBlock {...block("clients")} note="客户端与订阅政策取自品牌资料；标注“待核实”的平台表示资料没有写明。" editorial={slots.clients}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SubCard title="客户端兼容性">
                {platformEntries.length ? (
                  <ul className="flex flex-wrap gap-1.5" aria-label="客户端兼容性">
                    {platformEntries.map(([key, value]) => (
                      <li key={key} className={value === true ? "badge-success" : value === false ? "badge-neutral line-through" : "badge-warning"}>
                        {CLIENT_PLATFORM_LABEL[key as keyof typeof CLIENT_PLATFORM_LABEL]}
                        {value === null ? "（待核实）" : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm leading-6">
                    <NoData />
                  </p>
                )}
              </SubCard>

              <SubCard title="订阅链接与设备数">
                <dl>
                  <Field label="订阅链接" empty={summary.subscriptionLabel === null}>
                    {summary.subscriptionLabel}
                  </Field>
                  {/* 品牌说明不限设备、但部分套餐类别限台数时分开写（审计 CD-12） */}
                  <Field label="设备限制" empty={summary.deviceLimit === null}>
                    <span className="tnum">{deviceLimitSummary(summary.deviceLimit, summary.plans)}</span>
                  </Field>
                </dl>
                {brand.clients?.note ? <p className="mt-3 text-xs leading-5 text-muted">{brand.clients.note}</p> : null}
              </SubCard>
            </div>
          </SectionBlock>

          {/* 07 实测速度与稳定性 */}
          <SectionBlock
            {...block("tests")}
            note="本站实测与外部提供的数据分开列出：只有本站实测会计入测速状态与两个实测维度的评分；外部数据不参与任何评分或名次。"
            editorial={slots.tests}
          >
            <DataStatusRow statuses={summary.statuses} />

            <div className="min-w-0 space-y-4">
              <h3 className="text-base font-semibold">本站实测</h3>
              {hasSiteTests ? null : (
                <p className="rounded-xl border border-dashed border-border bg-bg/40 px-4 py-3.5 text-sm leading-6 text-muted">
                  {summary.statuses.speed.paused ? (
                    <>
                      {`${FIELD_TEST_POLICY.statement}，所以这里没有本站的实测记录，也不对速度和稳定性下结论。各地区的线路说明与测速方法见`}
                      <Link href="/speedtests/" className="link-inline ml-1">
                        节点性能实验室
                      </Link>
                      。
                    </>
                  ) : (
                    "本站还没有公开这个品牌的实测记录。下面按地区列出待测状态，发布记录后会出现在这里。"
                  )}
                </p>
              )}
              {tests.length ? <SpeedHistoryChart tests={tests} /> : null}
              {/* 暂停公开实测、这个品牌又没有本站记录时不再列出 7 个地区的「待测」面板（审计 CD-05）；恢复后只列品牌资料里的地区 */}
              {summary.statuses.speed.paused ? null : <SpeedtestSection tests={tests} regions={summary.regions} />}
            </div>

            {siteFieldTests.length ? (
              <div className="min-w-0 space-y-4">
                <h3 className="text-base font-semibold">节点延迟、连通性与出口 IP 检测</h3>
                {siteFieldTests.map((t) => (
                  <FieldTestCard key={t.id} test={t} brandName={brand.name} />
                ))}
              </div>
            ) : null}

            {providedFieldTests.length ? (
              <div id="provided-tests" className="min-w-0 space-y-4">
                <h3 className="text-base font-semibold">外部测速数据</h3>
                <p className="text-xs leading-5 text-warning/90">
                  以下数据不是本站测的：来自品牌方或第三方测速机器人，本站没有复测，不计入实测记录，也不参与评分。这类测试多在大带宽线路上用多线程进行，读数通常高于日常使用，
                  {hasSiteTests ? "请结合本站实测判断。" : "只能当作参考，不能当成日常使用的预期。"}
                </p>
                {providedFieldTests.map((t) => (
                  <FieldTestCard key={t.id} test={t} brandName={brand.name} />
                ))}
              </div>
            ) : null}
          </SectionBlock>

          {/* 08 AI 与流媒体兼容情况 */}
          <SectionBlock {...block("compat")} note="状态只由本站实测决定；品牌方提供的检测与品牌自述单独列出，不改变状态。" editorial={slots.compat}>
            {compatRow ? (
              <div className="card min-w-0 p-5">
                <BrandCompat row={compatRow} />
              </div>
            ) : null}

            {summary.claimedStreaming?.length || summary.claimedAi?.length ? (
              <ClaimBox title="宣称支持的服务，未经本站实测" footer={firstClaimBox === "compat"}>
                {summary.claimedAi?.length ? (
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-muted">AI 工具</p>
                    <p className="mt-1">{summary.claimedAi.join("、")}</p>
                  </div>
                ) : null}
                {summary.claimedStreaming?.length ? (
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-muted">流媒体</p>
                    <p className="mt-1">{summary.claimedStreaming.join("、")}</p>
                  </div>
                ) : null}
              </ClaimBox>
            ) : null}
          </SectionBlock>

          {/* 09 适合人群和选择建议 */}
          <SectionBlock {...block("advice")} note="这一节说明资料条件适合什么用法，不替代实测结论。" editorial={slots.advice}>
            {fm && (fm.fit.length > 0 || fm.notFit.length > 0) ? (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {fm.fit.length ? (
                    <SubCard title="资料更贴合的情况">
                      <Bullets items={fm.fit} label="资料更贴合的情况" />
                    </SubCard>
                  ) : null}
                  {fm.notFit.length ? (
                    <SubCard title="需要先确认的情况">
                      <Bullets items={fm.notFit} label="需要先确认的情况" />
                    </SubCard>
                  ) : null}
                </div>
                <p className="text-xs leading-5 text-muted">依据套餐与资料条件整理，不是实测结论。</p>
              </>
            ) : null}

            {audiences ? (
              <ClaimBox title="自述适合人群" footer={firstClaimBox === "advice"}>
                <ul className="flex flex-wrap gap-1.5" aria-label="品牌自述的适合人群">
                  {audiences.map((a) => (
                    <li key={a} className="badge-neutral">
                      {a}
                    </li>
                  ))}
                </ul>
              </ClaimBox>
            ) : null}

            {!fm?.fit.length && !fm?.notFit.length && !audiences ? (
              <p className="rounded-xl border border-dashed border-border bg-bg/40 px-4 py-3.5 text-sm leading-6 text-muted">暂无可核实的适用情况资料。</p>
            ) : null}
          </SectionBlock>

          {/* 10 品牌常见问题（只有档案文章写了 FAQ 才出现） */}
          {showFaq ? (
            <SectionBlock
              {...block("faq")}
              note={
                hasSiteTests
                  ? "答案依据品牌资料与套餐条件整理，涉及速度与可用性的部分以本站实测为准。"
                  : `答案依据品牌资料与套餐条件整理；${noSiteTestReason}，涉及速度与可用性的部分不下结论。`
              }
            >
              <FaqList items={faqItems} openFirst />
            </SectionBlock>
          ) : null}

          {/* 11 资料来源与更新时间 */}
          <SectionBlock {...block("sources")}>
            {sources.length ? (
              <ul className="space-y-2 text-sm" aria-label="品牌资料来源">
                {sources.map((s) => (
                  <li key={s.id} className="card min-w-0 px-4 py-3">
                    <span className="badge-neutral mr-2">{SOURCE_TYPE_LABEL[s.type]}</span>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="nofollow noopener noreferrer" className="link-inline break-all">
                        {s.title}
                      </a>
                    ) : (
                      <span className="text-slate-200">{s.title}</span>
                    )}
                    {s.capturedAt ? (
                      <span className="tnum ml-2 text-muted">
                        采集 <time dateTime={s.capturedAt}>{s.capturedAt}</time>
                      </span>
                    ) : null}
                    {s.note ? <div className="mt-1 text-xs leading-5 text-muted">{s.note}</div> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="card min-w-0 px-5 py-6 text-sm leading-6 text-muted">
                尚未登记任何来源。该品牌档案处于“待核实”状态：平台尚未核对其官网、套餐与服务信息，因此不展示价格、速度或评分。
              </div>
            )}

            {fm?.sources.length ? (
              <div className="min-w-0">
                <h3 className="text-base font-semibold">档案文章引用的资料</h3>
                <ul className="mt-3 space-y-2 text-sm" aria-label="档案文章引用的资料">
                  {fm.sources.map((s) => (
                    <li key={s.title} className="card min-w-0 px-4 py-3">
                      {s.url ? (
                        <a href={s.url} target="_blank" rel="nofollow noopener noreferrer" className="link-inline break-all">
                          {s.title}
                        </a>
                      ) : (
                        <span className="text-slate-200">{s.title}</span>
                      )}
                      {s.accessedAt ? (
                        <span className="tnum ml-2 text-muted">
                          核对 <time dateTime={s.accessedAt}>{s.accessedAt}</time>
                        </span>
                      ) : null}
                      {s.note ? <div className="mt-1 text-xs leading-5 text-muted">{s.note}</div> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* 四个日期各说各的对象：品牌资料（核实、更新）与档案正文（更新、核验），与页头的「页面更新」分开（审计 BG-07） */}
            <dl className="card tnum min-w-0 px-5 py-2">
              <Field label="品牌资料核实" empty={!brand.verifiedAt}>
                {brand.verifiedAt ? <time dateTime={formatDate(brand.verifiedAt)}>{formatDate(brand.verifiedAt)}</time> : null}
              </Field>
              <Field label="品牌资料更新">
                <time dateTime={formatDate(brand.updatedAt)}>{formatDate(brand.updatedAt)}</time>
              </Field>
              {fm ? (
                <Field label="档案正文更新">
                  <time dateTime={formatDate(fm.updatedAt)}>{formatDate(fm.updatedAt)}</time>
                </Field>
              ) : null}
              {fm ? (
                <Field label="档案正文核验" empty={!fm.reviewedAt}>
                  {fm.reviewedAt ? <time dateTime={formatDate(fm.reviewedAt)}>{formatDate(fm.reviewedAt)}</time> : null}
                </Field>
              ) : null}
            </dl>

            <p className="text-sm leading-6 text-muted">
              数据改动都记在
              <Link href="/updates/" className="link-inline mx-1">
                更新记录
              </Link>
              里，字段口径与核验流程写在
              <Link href="/methodology/" className="link-inline mx-1">
                数据方法
              </Link>
              页。
            </p>
          </SectionBlock>

          {/* 12 同类品牌对比与相关文章 */}
          <SectionBlock {...block("similar")}>
            <SimilarBrands brandName={brand.name} brandSlug={brand.slug} similar={similar} comparisons={comparisons} guides={relatedGuides} />
          </SectionBlock>

          {/* 读者反馈：审核通过的反馈与纠错入口。与上面的章节一样延后排版与绘制（审计 PF-03），HTML 内容不变 */}
          <section id="feedback" aria-labelledby="reviews" className="min-w-0 cv-auto" style={deferSizeStyle(FEEDBACK_DEFER_SIZE)}>
            {/* h2 保留原来的 id="reviews"，旧链接 /brands/<slug>/#reviews 仍然可用 */}
            <h2 id="reviews" className="text-2xl leading-tight font-bold tracking-tight sm:text-[1.75rem]">
              读者反馈
            </h2>
            <p className="mt-2 text-xs leading-5 text-muted">用户提交的反馈，经人工审核后展示；平台不生成任何虚构评论。</p>
            {reviews.length ? (
              <ul className="mt-5 space-y-3">
                {reviews.map((r) => (
                  <li key={r.id} className="card min-w-0 px-5 py-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="badge-neutral">{r.kind === "correction" ? "纠错" : r.kind === "report" ? "举报" : "反馈"}</span>
                      <span>{r.displayName || "读者"}</span>
                      <time dateTime={formatDate(r.createdAt)} className="tnum">
                        {formatDate(r.createdAt)}
                      </time>
                      <span className="badge-success">已审核</span>
                    </div>
                    <p className="mt-2 leading-6 text-slate-200">{r.content}</p>
                    {r.moderatorNote ? <p className="mt-2 text-xs leading-5 text-muted">编辑备注：{r.moderatorNote}</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 text-sm leading-6 text-muted">暂无经审核的读者反馈。</p>
            )}
            <div className="mt-6">
              <FeedbackForm targetType="brand" targetId={brand.id} targetLabel={brand.name} compact />
            </div>
          </section>
        </div>

        <BrandSidebar summary={summary} promo={brand.promo ?? null} updatedAt={lastUpdated} className="lg:order-2" />
      </div>
    </>
  );
}
