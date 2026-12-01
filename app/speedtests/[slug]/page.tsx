import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SpeedHistoryChart } from "@/components/brand/SpeedHistoryChart";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { FieldTestDetail, fieldTestPageDescription, fieldTestPageTitle, fieldTestPath } from "@/components/speed/FieldTestDetail";
import { ExampleBadge } from "@/components/ui/StatusBadge";
import { getBrandById, getBrandIcon, getFieldTestBySlug, getFieldTestsByBrand, getSpeedTestBySlug, getSpeedTestsByBrand } from "@/lib/data";
import { formatDateTime, formatNumber, NO_DATA_LABEL, TIME_OF_DAY_LABEL } from "@/lib/format";
import { getRecordPageDates } from "@/lib/page-dates";
import { regionLabel } from "@/lib/regions";
import { buildMetadata, webPageJsonLd } from "@/lib/seo";
import { recordStaticParams } from "@/lib/static-params";
import type { Brand, SpeedTest } from "@/lib/types";
import { toSpeedTestView } from "@/lib/view-models";

type Params = { slug: string };

// 只认 generateStaticParams 给出的 slug（审计 TS-04、BG-13）：不存在或未公开的记录、大小写不同的地址直接走 app/not-found.tsx，
// 返回带页头、H1 与页脚的完整 404 页面，响应头不是一年的 s-maxage
export const dynamicParams = false;

/** 本站速度测试记录 + 其他实测记录（records 的 slug 是记录 ID 去掉 ft- 前缀）；与页面查找函数同一套可见性 */
export function generateStaticParams(): Params[] {
  return recordStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const test = getSpeedTestBySlug(slug);
  const brand = test ? getBrandById(test.brandId) : undefined;
  if (test && brand) {
    const date = test.testedAt.slice(0, 10);
    const path = `/speedtests/${test.slug}/`;
    return buildMetadata({
      title: `${brand.name} ${regionLabel(test.region)}节点测速（${date}，${TIME_OF_DAY_LABEL[test.timeOfDay]}）`,
      description: `${brand.name}${regionLabel(test.region)}节点在 ${date} ${TIME_OF_DAY_LABEL[test.timeOfDay]}的实测：延迟 ${formatNumber(test.latencyMs, 0, " ms")}、下载 ${formatNumber(test.downloadMbps, 0, " Mbps")}、上传 ${formatNumber(test.uploadMbps, 0, " Mbps")}、丢包 ${formatNumber(test.packetLossPct, 1, "%")}。测试网络：${test.testNetwork}；工具：${test.testTool}。`,
      path,
      noindex: !!test.isExample,
      // 与 sitemap、WebPage 同一个规则（lib/page-dates.ts 的 getRecordPageDates）；记录页是 website 类型，
      // Open Graph 不输出这个日期，写在这里只为说明口径。标题里的日期仍是测试日期
      modifiedTime: getRecordPageDates(path, { testedAt: test.testedAt }).modifiedAt ?? undefined,
    });
  }

  const field = getFieldTestBySlug(slug);
  const fieldBrand = field ? getBrandById(field.brandId) : undefined;
  if (field && fieldBrand) {
    const path = fieldTestPath(field);
    return buildMetadata({
      // 同品牌的记录一起传入：同一天有同名记录时标题自动带上时刻，保证不重复
      title: fieldTestPageTitle(field, fieldBrand.name, getFieldTestsByBrand(fieldBrand.id)),
      description: fieldTestPageDescription(field, fieldBrand.name),
      path,
      noindex: !!field.isExample,
      // 收录日期与更新记录点名日期取较晚，与 sitemap、WebPage 相同（website 类型不写进 Open Graph）
      modifiedTime: getRecordPageDates(path, field).modifiedAt ?? undefined,
    });
  }

  return { title: "页面不存在", robots: { index: false, follow: false } };
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === null || value === undefined || value === NO_DATA_LABEL;
  return (
    <div className="flex flex-col gap-1 border-b border-border/60 py-3 last:border-b-0 sm:flex-row sm:gap-4">
      <dt className="w-36 shrink-0 text-xs font-semibold tracking-wide text-muted">{label}</dt>
      <dd className={`tnum text-sm ${empty ? "no-data" : "text-slate-200"}`}>{empty ? NO_DATA_LABEL : value}</dd>
    </div>
  );
}

/** 本站速度测试记录的详情（原有分支，内容未改动） */
function SpeedTestDetail({ test, brand }: { test: SpeedTest; brand: Brand }) {
  const path = `/speedtests/${test.slug}/`;
  const history = getSpeedTestsByBrand(brand.id).map((t) => toSpeedTestView(t, brand));
  const sameRegion = history.filter((t) => t.region === test.region && t.id !== test.id);
  const date = test.testedAt.slice(0, 10);
  // 本站自己的速度测试没有单独的收录日期：发布日期就是测试日期，更新日期再与更新记录点名日期取较晚
  const { publishedAt, modifiedAt } = getRecordPageDates(path, { testedAt: test.testedAt });

  return (
    <>
      <JsonLd
        data={webPageJsonLd({
          title: `${brand.name} ${regionLabel(test.region)}节点测速 ${date}`,
          description: test.notes ?? "",
          path,
          publishedTime: publishedAt ?? undefined,
          modifiedTime: modifiedAt ?? undefined,
        })}
      />
      <PageHeader
        breadcrumbs={[
          { name: "节点测速", path: "/speedtests/" },
          { name: `${brand.name} ${regionLabel(test.region)} ${date}`, path },
        ]}
        kicker="Speed test · 测速详情"
        title={`${brand.name} ${regionLabel(test.region)}节点测速记录`}
        description={
          <>
            {formatDateTime(test.testedAt)} · {TIME_OF_DAY_LABEL[test.timeOfDay]} · 方法版本 {test.methodologyVersion}
            {test.isExample ? (
              <>
                {" "}
                <ExampleBadge />
              </>
            ) : null}
          </>
        }
      />

      <div className="container-x grid gap-8 pb-8 lg:grid-cols-[1fr_1fr]">
        <section aria-labelledby="result">
          <h2 id="result" className="text-xl font-bold">
            测试结果
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "延迟", v: formatNumber(test.latencyMs, 0, " ms") },
              { label: "下载", v: formatNumber(test.downloadMbps, 0, " Mbps") },
              { label: "上传", v: formatNumber(test.uploadMbps, 0, " Mbps") },
              { label: "抖动", v: formatNumber(test.jitterMs, 0, " ms") },
              { label: "丢包率", v: formatNumber(test.packetLossPct, 1, "%") },
              { label: "时段", v: TIME_OF_DAY_LABEL[test.timeOfDay] },
            ].map((m) => (
              <div key={m.label} className="card p-4">
                <p className="text-xs text-muted">{m.label}</p>
                <p className={`mt-1 text-xl font-bold ${m.v === NO_DATA_LABEL ? "no-data text-sm" : "tnum"}`}>{m.v}</p>
              </div>
            ))}
          </div>

          <h2 className="mt-8 text-xl font-bold">测试环境与凭证</h2>
          <dl className="card mt-4 px-5 py-2">
            <Row
              label="品牌 / 节点"
              value={
                <>
                  <Link href={`/brands/${brand.slug}/`} className="text-primary hover:underline">
                    {brand.name}
                  </Link>{" "}
                  · {test.nodeName ?? "节点未命名"}
                </>
              }
            />
            <Row label="地区" value={regionLabel(test.region)} />
            <Row label="测试日期" value={formatDateTime(test.testedAt)} />
            <Row label="测试网络" value={test.testNetwork} />
            <Row label="测试工具" value={test.testTool} />
            <Row label="客户端" value={test.clientApp ?? null} />
            <Row label="协议" value={test.protocol ?? null} />
            <Row label="方法版本" value={test.methodologyVersion} />
            <Row
              label="数据凭证"
              value={
                test.evidence.length ? (
                  <ul className="space-y-1">
                    {test.evidence.map((e, i) => (
                      <li key={i}>
                        <span className="badge-neutral mr-2">{e.type}</span>
                        {e.path ? (
                          <a href={e.path} className="text-primary hover:underline" target="_blank" rel="noopener">
                            查看文件
                          </a>
                        ) : (
                          <span className="text-muted">{e.note ?? "凭证未公开"}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null
              }
            />
            <Row label="备注" value={test.notes ?? null} />
          </dl>
          <p className="mt-3 text-xs leading-5 text-muted">
            数据类型：平台实际测试数据。单次测速只能反映测试当时的网络状况；比较品牌时请使用同一地区、同一测试网络下的多次记录。
          </p>
        </section>

        <section aria-labelledby="history">
          <h2 id="history" className="text-xl font-bold">
            历史记录
          </h2>
          <div className="mt-4">
            <SpeedHistoryChart tests={history} />
          </div>
          {sameRegion.length ? (
            <ul className="mt-4 space-y-2">
              {sameRegion.map((t) => (
                <li key={t.id}>
                  <Link href={`/speedtests/${t.slug}/`} className="card card-hover flex items-center justify-between px-4 py-3 text-sm">
                    <span>
                      <span className="tnum">{formatDateTime(t.testedAt)}</span>
                      <span className={`ml-2 ${t.timeOfDay === "peak" ? "badge-warning" : "badge-neutral"}`}>{TIME_OF_DAY_LABEL[t.timeOfDay]}</span>
                    </span>
                    <span className="tnum text-muted">
                      {formatNumber(t.latencyMs, 0, " ms")} · {formatNumber(t.downloadMbps, 0, " Mbps")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">该品牌在此地区暂无其他记录。</p>
          )}
          <div className="mt-8">
            <FeedbackForm targetType="speedtest" targetId={test.id} targetLabel={`${brand.name} ${regionLabel(test.region)} ${date}`} compact />
          </div>
        </section>
      </div>
    </>
  );
}

/**
 * /speedtests/[slug]/ 同时服务两种记录：
 *  1. 本站速度测试记录（data/speedtests.json，slug 直接取自记录）
 *  2. 其他实测记录（data/field-tests.json，slug 为记录 ID 去掉 ft- 前缀）
 * 两种都找不到时返回 404。
 */
export default async function SpeedTestPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const test = getSpeedTestBySlug(slug);
  const brand = test ? getBrandById(test.brandId) : undefined;
  if (test && brand) return <SpeedTestDetail test={test} brand={brand} />;

  const field = getFieldTestBySlug(slug);
  const fieldBrand = field ? getBrandById(field.brandId) : undefined;
  if (!field || !fieldBrand) notFound();

  const icon = getBrandIcon(fieldBrand.id);
  // 发布日期＝本站收录日期（publishedAt），更新日期＝收录日期与更新记录点名日期取较晚；测试日期只作为「测试时间」（审计 TS-05）
  const dates = getRecordPageDates(fieldTestPath(field), field);
  return (
    <FieldTestDetail
      test={field}
      // regions 给记录与品牌资料的地区差异说明用（审计 CC-20）
      brand={{ name: fieldBrand.name, slug: fieldBrand.slug, regions: fieldBrand.regions ?? null }}
      publishedAt={dates.publishedAt}
      modifiedAt={dates.modifiedAt}
      icon={icon ? { src: icon.src, width: icon.width, height: icon.height, kind: icon.kind } : null}
      others={getFieldTestsByBrand(fieldBrand.id).filter((t) => t.id !== field.id)}
    />
  );
}
