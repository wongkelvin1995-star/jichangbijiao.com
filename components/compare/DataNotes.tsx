import Link from "next/link";

import type { CompareBrand } from "@/lib/compare-brand";
import { NO_DATA_LABEL, TEST_CONDUCTOR_LABEL, formatDate } from "@/lib/format";
import { CONTACT_EMAIL } from "@/lib/site";
import { SPEED_PAUSED_LABEL } from "@/lib/statuses";

/** 四种来源口径各一句说明：它们互不替代，页面上永远分开标注 */
const LEGEND: { term: string; badge: string; text: string }[] = [
  {
    term: "品牌自述",
    badge: "badge-warning",
    text: "品牌官网、公告或客服给出的说法，本站只照原样记录，不代表已经核实。",
  },
  {
    term: "本站已核验资料",
    badge: "badge-success",
    text: "编辑逐项对照官方公开页面后录入，并记下来源与核实日期。",
  },
  {
    term: "本站独立实测",
    badge: "badge-primary",
    text: "本站自己测试、自己公开记录与凭证的数据，只有这一类会进入本站的测速统计与两个实测维度的评分。资料面排名不用实测，只用本站已核验的资料。",
  },
  {
    term: "尚未验证",
    badge: "badge-neutral",
    text: `没有可靠依据的项目一律写成${NO_DATA_LABEL}，不用 0、估计值或横线代替。`,
  },
];

function BrandSources({ brand }: { brand: CompareBrand }) {
  return (
    <div className="rounded-xl border border-border bg-bg/40 p-4">
      <h4 className="text-sm font-semibold text-text">{brand.name}</h4>
      <dl className="mt-3 space-y-1.5 text-sm leading-6">
        <div className="flex flex-wrap justify-between gap-x-4">
          <dt className="text-xs text-muted">来源条数</dt>
          <dd className="tnum text-text">{brand.sourceCount > 0 ? `${brand.sourceCount} 条` : <span className="no-data">{NO_DATA_LABEL}</span>}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4">
          <dt className="text-xs text-muted">资料核实日期</dt>
          <dd className="tnum text-text">
            {brand.verifiedAt ? formatDate(brand.verifiedAt) : <span className="no-data">{NO_DATA_LABEL}</span>}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4">
          <dt className="text-xs text-muted">资料更新日期</dt>
          <dd className="tnum text-text">{formatDate(brand.updatedAt)}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4">
          <dt className="text-xs text-muted">本站测速记录</dt>
          <dd className="tnum text-text">{brand.speed.count > 0 ? `${brand.speed.count} 条` : brand.statuses.speed.paused ? SPEED_PAUSED_LABEL : "尚未测试"}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4">
          <dt className="text-xs text-muted">品牌方提供的测试记录</dt>
          <dd className="tnum text-text">{brand.fieldTests.external > 0 ? `${brand.fieldTests.external} 份` : "没有"}</dd>
        </div>
      </dl>
      <Link href={`/brands/${brand.slug}/#sources`} prefetch={false} className="link-inline mt-3 inline-block text-sm">
        查看 {brand.name} 的资料来源列表
      </Link>
    </div>
  );
}

/**
 * 数据说明与纠错：先分清四种来源口径，再给出两家各自的来源条数与日期，最后是纠错入口。
 * 所有数字都来自品牌数据，没有记录时写明没有，不补零。
 * 这里的站内链接都不预取（审计 PF-02），点击时再载入。
 */
export function DataNotes({ a, b }: { a: CompareBrand; b: CompareBrand }) {
  const external = a.fieldTests.external > 0 || b.fieldTests.external > 0;

  return (
    <div className="card p-5 sm:p-7">
      <h3 className="text-base font-semibold text-text sm:text-lg">四种口径怎么区分</h3>
      <dl className="mt-3 grid gap-3 md:grid-cols-2">
        {LEGEND.map((item) => (
          <div key={item.term} className="rounded-xl border border-border bg-bg/40 p-4">
            <dt>
              <span className={item.badge}>{item.term}</span>
            </dt>
            <dd className="mt-2 text-sm leading-6 text-muted">{item.text}</dd>
          </div>
        ))}
      </dl>
      {external ? (
        <p className="mt-3 text-sm leading-6 text-muted">
          本页出现的品牌方测试数据标注为{TEST_CONDUCTOR_LABEL.brand}，与本站自己的测量分开显示，不参与评分与排序。
        </p>
      ) : null}

      <h3 className="mt-7 text-base font-semibold text-text sm:text-lg">两家的来源与日期</h3>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <BrandSources brand={a} />
        <BrandSources brand={b} />
      </div>

      <h3 className="mt-7 text-base font-semibold text-text sm:text-lg">发现资料有误</h3>
      <p className="mt-2 text-sm leading-7 text-muted">
        请写明品牌名称、具体项目、你看到的正确信息以及可以查证的来源。核对属实后会更新资料，并在更新记录里留下这次改动。
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <a href={`mailto:${CONTACT_EMAIL}`} className="link-inline">
          {CONTACT_EMAIL}
        </a>
        <Link href="/contact/" prefetch={false} className="link-inline">
          纠错与联系方式
        </Link>
        <Link href="/updates/" prefetch={false} className="link-inline">
          数据更新记录
        </Link>
        <Link href="/methodology/" prefetch={false} className="link-inline">
          数据与评分方法
        </Link>
      </div>
    </div>
  );
}
