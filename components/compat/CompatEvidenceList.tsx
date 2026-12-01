import Link from "next/link";

import { collectCompatEvidence, type CompatEvidence, type CompatRow } from "@/lib/compat";
import { fieldTestLabel, fieldTestName, fieldTestSlug } from "@/lib/field-tests";
import { formatDateTime, NO_DATA_LABEL, TEST_CONDUCTOR_LABEL } from "@/lib/format";

interface BrandRef {
  name: string;
  slug: string;
}

/** 检测记录属于哪个品牌：CompatEvidence 自身不带品牌，从引用它的那一行取 */
function brandsByTest(rows: CompatRow[]): Map<string, BrandRef> {
  const map = new Map<string, BrandRef>();
  for (const row of rows) {
    for (const cell of row.cells) {
      for (const evidence of [cell.site, cell.external]) {
        if (evidence !== null && !map.has(evidence.testId)) map.set(evidence.testId, { name: row.brandName, slug: row.brandSlug });
      }
    }
  }
  return map;
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-slate-200">{value.trim() ? value : <span className="no-data">{NO_DATA_LABEL}</span>}</dd>
    </div>
  );
}

/**
 * 标题里的记录名称：与记录页 H1、品牌页卡片同一个函数（fieldTestLabel），按整条记录实际检测的服务起名。
 * 不能只按记录类型取名：Firefly 同一天的流媒体与 AI 两份解锁检测会变成两个一样的「节点解锁检测」。
 * brand 只决定标题里是否显示品牌名；brandName 不论是否显示都传入，用于「查看这条检测记录」链接的读屏名称。
 */
function EvidenceItem({ evidence, brand, brandName }: { evidence: CompatEvidence; brand: BrandRef | null; brandName: string | null }) {
  // 链接的读屏名称：品牌名加记录名称与测试日期，与记录页 H1 同一个函数（fieldTestName），各条记录互不相同（审计 KW-09）
  const recordName = brandName ? fieldTestName(evidence, brandName) : fieldTestLabel(evidence);
  const date = evidence.testedAt.slice(0, 10);
  return (
    <li className="flex min-w-0 flex-col rounded-xl border border-border bg-bg/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="min-w-0 text-sm leading-6 font-semibold text-text">
          {brand ? (
            <>
              <Link href={`/brands/${brand.slug}/#compat`} prefetch={false} className="hover:text-primary">
                {brand.name}
              </Link>
              <span className="text-muted"> · </span>
            </>
          ) : null}
          {fieldTestLabel(evidence)}
        </h4>
        {/* 本站实测用蓝色而不是绿色：一条检测记录存在，不等于其中的服务验证通过 */}
        <span className={evidence.conductedBy === "site" ? "badge-primary" : "badge-warning"}>{TEST_CONDUCTOR_LABEL[evidence.conductedBy]}</span>
      </div>
      <dl className="mt-2.5 space-y-1 text-xs leading-5">
        <Meta label="测试时间" value={`北京时间 ${formatDateTime(evidence.testedAt)}`} />
        <Meta label="测试线路与网络" value={evidence.testNetwork} />
        <Meta label="检测工具" value={evidence.testTool} />
      </dl>
      <Link
        href={`/speedtests/${fieldTestSlug(evidence.testId)}/`}
        prefetch={false}
        className="mt-auto inline-flex min-h-9 items-center gap-1 self-start pt-2 text-xs font-medium text-primary hover:underline"
      >
        查看这条检测记录<span className="sr-only">：{recordName}（{date}）</span>
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>
    </li>
  );
}

const GRID_CLASS = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";

/**
 * 检测时间与环境：矩阵（或单个品牌）引用到的每一条检测记录各列一次，按测试时间从新到旧。
 * 一条记录也没有时明确写出来，不留空白。
 * limit 给出时，超出的记录收进原生 <details>，仍然在 HTML 里。
 */
export function CompatEvidenceList({
  rows,
  showBrand = true,
  limit,
  heading = "检测时间与环境",
  className = "",
}: {
  rows: CompatRow[];
  showBrand?: boolean;
  limit?: number;
  heading?: string;
  className?: string;
}) {
  const evidence = collectCompatEvidence(rows);
  const brands = brandsByTest(rows);
  const cut = limit !== undefined && limit > 0 && evidence.length > limit ? limit : evidence.length;
  const head = evidence.slice(0, cut);
  const rest = evidence.slice(cut);
  const item = (e: CompatEvidence) => (
    <EvidenceItem key={e.testId} evidence={e} brand={showBrand ? (brands.get(e.testId) ?? null) : null} brandName={brands.get(e.testId)?.name ?? null} />
  );

  return (
    <div className={className}>
      <h3 className="text-base font-semibold text-text">{heading}</h3>
      {evidence.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border px-4 py-5 text-sm leading-6 text-muted">
          目前没有任何检测记录。本站完成检测，或收到品牌方提供的检测结果之后，测试时间、测试线路、检测工具会逐条列在这里。
        </p>
      ) : (
        <>
          <p className="mt-1.5 text-xs leading-5 text-muted">
            共 <span className="tnum">{evidence.length}</span> 条检测记录，按测试时间从新到旧排列。标有本站未复测的记录不参与状态判断。
          </p>
          <ul className={`mt-3 ${GRID_CLASS}`}>{head.map(item)}</ul>
          {rest.length > 0 ? (
            <details className="group/evidence mt-3">
              <summary className="inline-flex min-h-9 items-center text-sm font-medium text-primary hover:underline">
                <span className="group-open/evidence:hidden">
                  展开其余 <span className="tnum">{rest.length}</span> 条检测记录
                </span>
                <span className="hidden group-open/evidence:inline">收起其余检测记录</span>
              </summary>
              <ul className={`mt-3 ${GRID_CLASS}`}>{rest.map(item)}</ul>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
