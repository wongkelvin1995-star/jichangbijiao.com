import type { Metadata } from "next";
import Link from "next/link";

import { BrandIcon, type BrandIconData } from "@/components/brand/BrandIcon";
import { PageHeader } from "@/components/layout/PageHeader";
import { deferSizeStyle, type DeferSize } from "@/components/layout/Section";
import { JsonLd } from "@/components/seo/JsonLd";
import { NodePerformanceLab } from "@/components/speed/NodePerformanceLab";
import { ExampleBadge } from "@/components/ui/StatusBadge";
import { articleUrl, getGuideBySlug, getGuides } from "@/lib/articles";
import { getBrandIcon, getBrands, getFieldTestsByBrand } from "@/lib/data";
import { fieldTestName, fieldTestSlug, testedDateText } from "@/lib/field-tests";
import { FIELD_TEST_KIND_LABEL, NO_DATA_LABEL, TEST_CONDUCTOR_LABEL } from "@/lib/format";
import { SITE_RECORD_FIELDS, SITE_RECORD_REQUIREMENTS } from "@/lib/metric-guides";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { MAJOR_REGIONS } from "@/lib/regions";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import { buildMetadata, datasetJsonLd, webPageJsonLd } from "@/lib/seo";
import type { Brand, FieldTest, FieldTestKind } from "@/lib/types";
import { getAllSpeedTestViews, getExternalBatchSummaries } from "@/lib/view-models";

/**
 * 节点性能实验室（/speedtests/）：各地区的线路说明、测速指标说明、测速方法入口，
 * 以及本站实测记录与外部测速数据的索引。
 *
 * 规则：
 *  - 页面上的数量全部由数据算出；本站没有测速记录时照实写“还没有公开”，不写成 0 条，也不承诺“最新实测”。
 *  - 外部测速数据（品牌方或第三方提供）单独成节并带提示，不进入本站记录的数量。
 *  - Dataset 结构化数据只在确实有本站实测记录时输出，与页面可见内容一致。
 *  - 测速记录的公开条件只在本页“测速记录的公开条件”（#record-requirements）写一次，各地区面板链接过来，不逐个重复（审计 CC-16）。
 */

const REGION_NAMES = MAJOR_REGIONS.map((r) => r.label).join("、");

/**
 * 外部测速数据（品牌方或第三方提供，本站未复测）的提供方，按已公开品牌的已发布记录现算，不写死（审计 KW-01、CC-16）。
 */
function externalProvider(tests: FieldTest[]): { title: string; desc: string } | null {
  const brand = tests.some((t) => t.conductedBy === "brand");
  const third = tests.some((t) => t.conductedBy === "third_party");
  if (brand && third) return { title: "外部测速数据", desc: "品牌方与第三方提供" };
  if (brand) return { title: "品牌方测速数据", desc: "品牌方提供" };
  if (third) return { title: "第三方测速数据", desc: "第三方提供" };
  return null;
}

/** 算作测速的记录类型；其余类型（解锁、连通性、出口 IP）是检测，不叫测速 */
const SPEED_KINDS: readonly FieldTestKind[] = ["node_latency", "node_batch", "region_latency", "speed_test"];

/**
 * 外部记录按类型分开数（审计 E-R3）：测速记录与各类检测记录各写各的份数，不把解锁检测也算进“测速数据”。
 * 写法如「N 份机场节点测速记录与 M 份解锁检测记录」，没有的类型不写；份数都是现算的，检测类的名称取 FIELD_TEST_KIND_LABEL 并去掉开头的“节点”。
 */
function externalRecordCounts(tests: FieldTest[]): string {
  const speed = tests.filter((t) => SPEED_KINDS.includes(t.kind)).length;
  const checks = (Object.keys(FIELD_TEST_KIND_LABEL) as FieldTestKind[])
    .filter((kind) => !SPEED_KINDS.includes(kind))
    .map((kind) => ({ n: tests.filter((t) => t.kind === kind).length, label: `${FIELD_TEST_KIND_LABEL[kind].replace(/^节点/, "")}记录` }))
    .filter((c) => c.n > 0);
  const parts = [...(speed > 0 ? [{ n: speed, label: "测速记录" }] : []), ...checks].map((p, i) => `${p.n} 份${i === 0 ? "机场节点" : ""}${p.label}`);
  return parts.map((p, i) => (i === 0 ? p : i === parts.length - 1 ? `与 ${p}` : `、${p}`)).join("");
}

/** 页面上“外部测速数据”一节列出的记录，和下方 externalCount 同一来源 */
const EXTERNAL_TESTS = getBrands()
  .flatMap((b) => getFieldTestsByBrand(b.id))
  .filter((t) => t.conductedBy !== "site");
const EXTERNAL = externalProvider(EXTERNAL_TESTS);

/**
 * 主关键词「机场节点测速记录」（审计 F.2）；「延迟、抖动、丢包怎么看」让给 /guides/node-speedtest-guide-2026/。
 * 暂停公开实测期间，标题写明记录来自谁；口径恢复后改回中性写法。
 */
const SEO = {
  title:
    FIELD_TEST_POLICY.paused && EXTERNAL
      ? `机场节点测速记录：${EXTERNAL.title}与各地区线路说明`
      : "机场节点测速记录与各地区线路说明",
  // 跟着实测口径走：暂停期间先写外部记录按类型的份数与提供方（都是现算的），不预告「公开后…」，照实写各地区的本站记录是待测
  description: FIELD_TEST_POLICY.paused
    ? `${EXTERNAL ? `收录${EXTERNAL.desc}的 ${externalRecordCounts(EXTERNAL_TESTS)}（本站未复测），单独列出、不参与评分；另` : ""}按${REGION_NAMES}节点说明线路特点、运营商路由差异和测速方法。${FIELD_TEST_POLICY.statement}，各地区的本站实测记录标为待测。`
    : `按${REGION_NAMES}节点说明线路特点、运营商路由差异和测速方法。本站的实测记录公开后按地区列出，没有记录的地区标为待测。`,
  path: "/speedtests/",
};

export const metadata: Metadata = buildMetadata(SEO);

const H2_CLASS = "text-2xl font-bold tracking-tight";
const LEAD_CLASS = "mt-2 max-w-3xl text-sm leading-6 text-muted sm:text-base sm:leading-7";

/**
 * 实验室以下延后区块的占位高度（内容框；base 用于 1024px 以下，lg 用于 1024px 及以上；审计 D-04）：
 * 390px 与 1440px 宽的实测高度取整到 100px（2026-11-26）；渲染过一次后浏览器改用真实高度。
 * 本站实测的检测记录（own-field-tests）目前没有，这一节不输出、量不到，沿用 globals.css 的默认值。
 */
const DEFER_SIZE = {
  method: { base: 900, lg: 600 },
  externalFieldTests: { base: 2600, lg: 1100 },
  recordFields: { base: 2700, lg: 1000 },
} satisfies Record<string, DeferSize>;

/** 测速方法专区列出的指南：第一篇是总览，其余是延伸阅读；标题取自文章本身，文章不可见时不列出 */
const METHOD_GUIDES: { slug: string; blurb: string }[] = [
  {
    slug: "node-speedtest-guide-2026",
    blurb: "从五项指标各自测的是什么、测试条件怎么固定，到常见测速工具适合做什么、测速结果有哪些局限，按顺序讲清一次节点测速该怎么做、怎么读。",
  },
  {
    slug: "how-to-read-speedtest-reports",
    blurb: "看别人给出的测速报告时，先核对测试网络、时段、工具和日期，再按自己的用途看对应的指标。",
  },
  {
    slug: "measuring-peak-hour-stability",
    blurb: "固定测试条件，连续多天在晚高峰和非高峰各测一次，用晚高峰保留率、丢包率和抖动判断节点在晚上的表现。",
  },
];

/** 外部测速数据一节引用的读图指南 */
const BATCH_CHART_GUIDE_SLUG = "reading-batch-speedtest-charts";

function ArrowIcon() {
  return (
    <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

interface BrandFieldTests {
  brand: Brand;
  icon: BrandIconData | null;
  tests: FieldTest[];
}

/**
 * 按品牌列出实测记录的索引卡。每条记录链接到它自己的记录页 /speedtests/<slug>/，
 * 品牌名称链接到品牌页的对应区块。external 为 true 时，测试方标签用提示色，与本站实测区分开。
 * 卡片与记录列表里的链接都不随视口预取（审计 PF-02、D-05）：记录多，滚动一遍会成批预取记录页与品牌页。
 */
function FieldTestIndex({ items, anchor, external }: { items: BrandFieldTests[]; anchor: string; external: boolean }) {
  return (
    <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map(({ brand, icon, tests }) => (
        <li key={brand.id} className="card min-w-0 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <BrandIcon name={brand.name} icon={icon} size={40} />
            <div className="min-w-0">
              <h3 className="text-base leading-snug font-semibold">
                <Link href={`/brands/${brand.slug}/#${anchor}`} prefetch={false} className="text-text hover:text-primary">
                  {brand.name}
                </Link>
              </h3>
              <p className="tnum text-xs leading-5 text-muted">{tests.length} 份记录，品牌页有逐条说明</p>
            </div>
          </div>
          <ul className="mt-3 space-y-2">
            {tests.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/speedtests/${fieldTestSlug(t.id)}/`}
                  prefetch={false}
                  className="group flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border/70 bg-bg/40 px-3.5 py-2.5 text-muted transition-colors duration-200 hover:border-primary/40 hover:text-primary"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 font-medium text-slate-200 group-hover:text-primary">
                      {/*
                        按记录实际检测的服务命名（审计 TS-02 / CC-01），同一品牌的两条解锁检测不会再同名；
                        链接文字带上品牌名（与记录页 H1 同一个函数 fieldTestName，审计 KW-09），不同品牌的同类记录不再是同一串文字
                      */}
                      {fieldTestName(t, brand.name)}
                      {t.isExample ? <ExampleBadge /> : null}
                    </span>
                    {/* 测试时间按北京时间书写，日期直接取字符串前 10 位，避免受服务器时区影响 */}
                    <span className="tnum mt-0.5 block text-xs leading-5 text-muted">
                      测试日期：{t.testedAt ? testedDateText(t) : <span className="no-data">{NO_DATA_LABEL}</span>}
                      {"nodes" in t ? ` · ${t.nodes.length} 个节点` : null}
                      {t.kind === "region_latency" ? ` · ${t.regions.reduce((n, r) => n + r.nodes, 0)} 个节点` : null}
                      {t.kind === "speed_test" ? ` · ${t.servers.length} 个测速服务器` : null}
                    </span>
                    <span className={`block text-xs leading-5 ${external ? "text-warning/90" : "text-accent"}`}>{TEST_CONDUCTOR_LABEL[t.conductedBy]}</span>
                  </span>
                  <ArrowIcon />
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

export default function SpeedtestsPage() {
  const tests = getAllSpeedTestViews();
  const externalBatches = getExternalBatchSummaries();

  // 本站实测的测速记录（不含只在本地加载的演示数据）
  const siteRecords = tests.filter((t) => !t.isExample);
  const siteRegions = new Set(siteRecords.map((t) => t.region)).size;
  const siteBrands = new Set(siteRecords.map((t) => t.brandId)).size;
  // 测试时间按北京时间书写，日期取字符串前 10 位
  const latestSiteDate = siteRecords.length ? siteRecords.map((t) => t.testedAt.slice(0, 10)).sort()[siteRecords.length - 1] : null;

  // 速度测试以外的实测记录：本站自己测的与外部来源的分开列出
  const byBrand = getBrands().map((brand) => {
    const icon = getBrandIcon(brand.id);
    return {
      brand,
      icon: icon ? { src: icon.src, width: icon.width, height: icon.height, kind: icon.kind } : null,
      tests: getFieldTestsByBrand(brand.id),
    };
  });
  const ownFieldTests: BrandFieldTests[] = byBrand.map((x) => ({ ...x, tests: x.tests.filter((t) => t.conductedBy === "site") })).filter((x) => x.tests.length);
  const externalFieldTests: BrandFieldTests[] = byBrand.map((x) => ({ ...x, tests: x.tests.filter((t) => t.conductedBy !== "site") })).filter((x) => x.tests.length);
  const externalCount = externalFieldTests.reduce((sum, x) => sum + x.tests.length, 0);

  // 只链接到当前可见的指南
  const availableGuides = getGuides().map(articleUrl);
  const methodGuides = METHOD_GUIDES.flatMap((g) => {
    const article = getGuideBySlug(g.slug);
    return article ? [{ href: articleUrl(article), title: article.frontmatter.title, blurb: g.blurb }] : [];
  });
  const batchChartGuide = getGuideBySlug(BATCH_CHART_GUIDE_SLUG);

  // 页面的更新日期与 sitemap lastmod 用同一个函数（审计 TS-05、TS-10）：本站记录的测试日期、外部记录的收录日期与点名本页的更新记录取最晚
  const modifiedTime = getStaticPageLastModified(SEO.path);

  return (
    <>
      <JsonLd
        data={[
          webPageJsonLd({ ...SEO, modifiedTime }),
          // 结构化数据要与页面可见内容一致：没有本站实测记录时不声明数据集
          ...(latestSiteDate
            ? [
                datasetJsonLd({
                  name: "机场节点测速记录",
                  description: `机场比较公开的本站实测节点测速记录，共 ${siteRecords.length} 条，涉及 ${siteBrands} 个品牌、${siteRegions} 个地区。每条记录注明测试时间、测试网络、测试工具与数据凭证。`,
                  path: SEO.path,
                  dateModified: latestSiteDate,
                }),
              ]
            : []),
        ]}
      />
      <PageHeader
        breadcrumbs={[{ name: "节点测速", path: "/speedtests/" }]}
        kicker="NODE PERFORMANCE LAB · 节点性能实验室"
        title="机场节点测速记录与各地区线路说明"
        description={
          <>
            <p>探索香港、日本、新加坡、台湾、美国、韩国及欧洲节点，了解不同地区的线路选择、延迟、上传下载速度、抖动、丢包率及网络环境差异。</p>
            <p className="mt-3 text-sm leading-6 sm:text-base sm:leading-7">
              {siteRecords.length > 0 ? (
                <>
                  本站目前公开 <span className="tnum font-semibold text-text">{siteRecords.length}</span> 条自己实测的节点测速记录，涉及{" "}
                  <span className="tnum">{siteBrands}</span> 个品牌、<span className="tnum">{siteRegions}</span> 个地区
                  {latestSiteDate ? (
                    <>
                      ，最近一次测试在 <time dateTime={latestSiteDate} className="tnum">{latestSiteDate}</time>
                    </>
                  ) : null}
                  。单次测速只反映当时的状况，请结合多次记录判断。
                </>
              ) : (
                <>
                  <span className="font-semibold text-text">{FIELD_TEST_POLICY.paused ? FIELD_TEST_POLICY.statement : "本站目前还没有公开自己实测的节点测速记录"}</span>
                  ，下面各地区的记录状态都显示为待测，页面提供的是各地区的线路说明和测速方法。
                </>
              )}
              {/* 外部记录的提供方与按类型的份数都现算，与页面 description 同一说法（不再把品牌方提供的写成「品牌方或第三方」） */}
              {externalCount > 0 && EXTERNAL ? (
                <>
                  {`另有${EXTERNAL.desc}的 ${externalRecordCounts(EXTERNAL_TESTS)}，本站没有复测，单独列在`}
                  <a href="#external-field-tests" className="link-inline mx-1">
                    外部测速数据
                  </a>
                  一节，不计入本站记录。
                </>
              ) : null}
            </p>
          </>
        }
      />
      <div className="container-x space-y-14 pb-8">
        {/* 页面顶部的交互区（地区选择、#region-xx 锚点选中地区），不延后渲染 */}
        <NodePerformanceLab tests={tests} external={externalBatches} availableGuides={availableGuides} />

        {/*
          实验室以下的四个区块延后处理（审计 PF-03，移动端 TBT）：.cv-auto 让离视口远的块晚一点排版与绘制，
          文字、标题与链接仍在服务端 HTML 的原位置（不包 Suspense，原因见 components/layout/Section.tsx 的 defer 说明）。
          页内锚点（#external-field-tests、#record-requirements）照常可用。
        */}
        {methodGuides.length ? (
          <section aria-labelledby="method" className="cv-auto" style={deferSizeStyle(DEFER_SIZE.method)}>
            <h2 id="method" className={H2_CLASS}>
              测速方法专区
            </h2>
            <p className={LEAD_CLASS}>想自己动手测，或者想看懂别人给出的测速结果，可以先读下面的文章。</p>
            <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {methodGuides.map((g, i) => {
                const lead = i === 0;
                return (
                  <li key={g.href} className={`min-w-0 ${lead ? "lg:col-span-2" : ""}`}>
                    {/* 卡片列表里的链接不随视口预取（审计 PF-02、D-05） */}
                    <Link href={g.href} prefetch={false} className={`card card-hover group flex h-full flex-col ${lead ? "p-5 sm:p-7" : "p-5"}`}>
                      <span className={`self-start ${lead ? "badge-primary" : "badge-neutral"}`}>{lead ? "方法总览" : "延伸阅读"}</span>
                      <h3 className={`mt-3 leading-snug font-semibold text-text group-hover:text-primary ${lead ? "text-lg sm:text-xl" : "text-base"}`}>
                        {lead ? `《${g.title}》` : g.title}
                      </h3>
                      <p className={`mt-2 flex-1 text-sm leading-6 text-muted ${lead ? "max-w-3xl sm:text-[15px] sm:leading-7" : ""}`}>{g.blurb}</p>
                      <span className="mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-primary">
                        阅读全文
                        <ArrowIcon />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {ownFieldTests.length ? (
          <section aria-labelledby="own-field-tests" className="cv-auto">
            <h2 id="own-field-tests" className={H2_CLASS}>
              节点延迟、连通性与出口 IP 检测
            </h2>
            <p className={LEAD_CLASS}>本站实测的其他记录。每条记录有自己的记录页，品牌页的“节点测速记录”里也有逐条说明。</p>
            <FieldTestIndex items={ownFieldTests} anchor="tests" external={false} />
          </section>
        ) : null}

        {externalFieldTests.length ? (
          <section aria-labelledby="external-field-tests" className="cv-auto" style={deferSizeStyle(DEFER_SIZE.externalFieldTests)}>
            <h2 id="external-field-tests" className={`${H2_CLASS} scroll-mt-24`}>
              外部测速数据
            </h2>
            <p className="mt-3 max-w-3xl rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm leading-6 text-warning/90">
              以下数据不是本站测的：来自品牌方或第三方测速机器人，本站没有复测，不计入上面的实测记录，也不参与评分。测试多在大带宽线路上用多线程进行，读数通常高于日常使用。
            </p>
            {batchChartGuide ? (
              <p className="mt-3 text-sm leading-6 text-muted">
                这类批量测速图的读法见
                <Link href={articleUrl(batchChartGuide)} className="link-inline ml-1">
                  {batchChartGuide.frontmatter.title}
                </Link>
                。
              </p>
            ) : null}
            <FieldTestIndex items={externalFieldTests} anchor="provided-tests" external />
          </section>
        ) : null}

        <section aria-labelledby="record-fields" className="cv-auto" style={deferSizeStyle(DEFER_SIZE.recordFields)}>
          <h2 id="record-fields" className={H2_CLASS}>
            测速记录的数据结构
          </h2>
          <p className={LEAD_CLASS}>本站的每一条测速记录都按同一组字段保存，公开的记录页按这些字段逐项展示。</p>
          <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {SITE_RECORD_FIELDS.map((f) => (
              <div key={f.key} className="min-w-0 rounded-xl border border-border/70 bg-surface/70 p-4">
                <dt className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="font-semibold text-text">{f.label}</span>
                  {f.nullable ? <span className="badge-neutral">没有数据时为 null</span> : null}
                </dt>
                <dd className="mt-1.5 text-sm leading-6 text-muted">
                  <code className="block font-mono text-[11px] leading-5 break-all text-muted/80">{f.key}</code>
                  {f.note}
                </dd>
              </div>
            ))}
          </dl>
          <div id="record-requirements" className="mt-5 scroll-mt-24 rounded-xl border border-border/70 bg-surface/70 p-5">
            {/* 各地区面板（完整模式）不再逐个重复这份清单，只链接到这里（审计 CC-16）；id 与 RegionGuidePanel 里的链接一致 */}
            <h3 className="text-base leading-snug font-semibold text-text">测速记录的公开条件</h3>
            <p className="mt-2 text-sm leading-6 text-muted">本站实测记录在公开之前必须写明下面几项，缺少任何一项都不会公开。各地区面板显示“待测”，表示该地区还没有公开的本站实测记录。</p>
            <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm leading-6 sm:grid-cols-2">
              {SITE_RECORD_REQUIREMENTS.map((r) => (
                <li key={r.id} className="flex gap-2.5">
                  <span className="dot mt-[0.6rem] bg-muted/60" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="font-medium text-slate-200">{r.label}</span>
                    <span className="text-muted">：{r.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card mt-5 space-y-2 p-5 text-sm leading-7 text-slate-300">
            <p>
              没有读数的项目在数据里存为 <code className="rounded bg-bg/60 px-1.5 py-0.5 font-mono text-[12px]">null</code>，页面上显示为“
              <span className="no-data">{NO_DATA_LABEL}</span>”。它不会写成 0，也不参与排序和平均。
            </p>
            <p>
              品牌方或第三方提供的数据使用另一套记录，页面上标注“{TEST_CONDUCTOR_LABEL.brand}”或“{TEST_CONDUCTOR_LABEL.third_party}”，不进入本站记录的数量，也不参与评分。完整规则见
              <Link href="/methodology/" className="link-inline ml-1">
                评分方法与数据来源
              </Link>
              。
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
