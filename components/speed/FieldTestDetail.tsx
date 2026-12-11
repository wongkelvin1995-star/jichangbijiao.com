import Link from "next/link";

import { BrandIcon, type BrandIconData } from "@/components/brand/BrandIcon";
import { RegionBars, type RegionBarDatum } from "@/components/charts/RegionBars";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { ExampleBadge } from "@/components/ui/StatusBadge";
import { joinCjk } from "@/lib/cjk-spacing";
import {
  FIELD_TEST_CONDUCTOR_SHORT,
  fieldTestCrumb,
  fieldTestHeading,
  fieldTestName,
  fieldTestPageTitle,
  fieldTestSlug,
  fieldTestWhen,
  formatSpeed,
  isUnlocked,
  regionsPresent,
  summarizeBatchByRegion,
  testedPeriodText,
  summarizeLatencyByRegion,
  summarizeUnlockByRegion,
  toMbps,
  type Stat,
} from "@/lib/field-tests";
import { EVIDENCE_TYPE_LABEL, formatDateTime, formatNumber, NO_DATA_LABEL, SERVICE_CATEGORY_LABEL, TEST_CONDUCTOR_LABEL } from "@/lib/format";
import { buildRecordSummary } from "@/lib/record-summary";
import { regionLabel } from "@/lib/regions";
import { webPageJsonLd } from "@/lib/seo";
import type {
  ConnectivityTest,
  ExitIpTest,
  FieldTest,
  FieldTestKind,
  NodeBatchTest,
  NodeLatencyTest,
  NodeUnlockTest,
  RegionCode,
  RegionLatencyTest,
  SpeedTestRecord,
  TestConductor,
} from "@/lib/types";

import { RecordRegionDiffNote, RecordTimingNote } from "./RecordContextNotes";

const NO_READING = "无读数";

const CONDUCTOR_WHO: Record<TestConductor, string> = {
  site: "本站",
  brand: "品牌方",
  third_party: "第三方",
};

export function fieldTestPath(test: FieldTest): string {
  return `/speedtests/${fieldTestSlug(test.id)}/`;
}

function testDate(test: FieldTest): string | null {
  return test.testedAt ? test.testedAt.slice(0, 10) : null;
}

function clamp(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

/** 中文前缀后只在接拉丁字母或数字时留空格 */
function joinCn(prefix: string, s: string): string {
  return /^[A-Za-z0-9]/.test(s) ? `${prefix} ${s}` : `${prefix}${s}`;
}

function nodeCountOf(test: FieldTest): number | null {
  if (test.kind === "region_latency") return test.regions.reduce((n, r) => n + r.nodes, 0);
  return "nodes" in test ? test.nodes.length : null;
}

/** 站内保存的凭证图片（public/evidence/ 下），记录页直接显示 */
function evidenceImages(test: FieldTest) {
  return test.evidence.filter((e) => e.path && /^\/evidence\/.+\.(webp|png|jpe?g)$/i.test(e.path));
}

/** 线路带宽（Gbps）：从测试线路文字里读出来，读不出返回 null */
function lineGbps(net: string | null): number | null {
  if (!net) return null;
  const g = net.match(/(\d+(?:\.\d+)?)\s*Gbps/i);
  if (g) return Number(g[1]);
  const m = net.match(/(\d+(?:\.\d+)?)\s*Mbps/i);
  if (m) return Number(m[1]) / 1000;
  return null;
}

/**
 * 记录页的 Title 与 H1、面包屑一样在 lib/field-tests.ts 里按记录实际内容生成（解锁检测按检测了哪些服务起名），
 * 这里转出，generateMetadata 与本组件的结构化数据用同一个函数。
 */
export { fieldTestPageTitle };

/** 记录页 meta description 的字数上限（审计 TS-06、TS-12） */
export const RECORD_DESCRIPTION_MAX_CHARS = 120;

/**
 * 记录页的 meta description：记录名称、测试方，加上记录摘要的短句（lib/record-summary.ts，只由这条记录的数据生成，16 页各不相同，审计 TS-12）。
 * 品牌方或第三方提供的记录写明「本站未复测」。超过 RECORD_DESCRIPTION_MAX_CHARS 字时从短句末尾按逗号整段去掉，不在半句中间截断；
 * 只剩一段仍然超长时才硬截（现有记录都用不到）。
 */
export function fieldTestPageDescription(test: FieldTest, brandName: string): string {
  const who = test.conductedBy === "site" ? FIELD_TEST_CONDUCTOR_SHORT.site : `${FIELD_TEST_CONDUCTOR_SHORT[test.conductedBy]}，本站未复测`;
  const head = `${fieldTestName(test, brandName)}（${who}）：`;
  const clauses = buildRecordSummary(test).brief.split("，");
  while (clauses.length > 1 && [...`${head}${clauses.join("，")}。`].length > RECORD_DESCRIPTION_MAX_CHARS) clauses.pop();
  return clamp(`${head}${clauses.join("，")}。`, RECORD_DESCRIPTION_MAX_CHARS);
}

// ---------- 小组件 ----------

function ms(v: number | null | undefined): string {
  if (v === null || v === undefined) return NO_READING;
  return `${formatNumber(v, Number.isInteger(v) ? 0 : 1)} ms`;
}

function msRange(s: Stat | null): string {
  return s ? `${s.min}–${s.max} ms` : NO_READING;
}

function SummaryCard({ label, value, numeric = false }: { label: string; value: string | null; numeric?: boolean }) {
  const empty = value === null || value === "";
  return (
    <div className="card p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-sm leading-6 ${empty ? "no-data" : numeric ? "tnum text-slate-200" : "text-slate-200"}`}>
        {empty ? NO_DATA_LABEL : value}
      </dd>
    </div>
  );
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-xl font-bold tracking-tight sm:text-2xl">
      {children}
    </h2>
  );
}

function ScrollHint() {
  return <p className="mt-2 text-xs text-muted md:hidden">可左右滑动查看全部列</p>;
}

// ---------- 按记录类型渲染 ----------

function NodeBatchBody({ test }: { test: NodeBatchTest }) {
  const rows = summarizeBatchByRegion(test);
  const unit = test.speedUnit;
  const caption = `数据来源：${TEST_CONDUCTOR_LABEL[test.conductedBy]}。速度按工具输出的 ${unit} 记录。`;
  const speedData: RegionBarDatum[] = rows.map((r) => ({
    label: regionLabel(r.region),
    value: r.avgSpeed ? r.avgSpeed.median : null,
    detail: r.avgSpeed && unit === "MB/s" ? `约 ${formatNumber(toMbps(r.avgSpeed.median, unit), 0)} Mbps` : `${r.nodes} 个节点`,
  }));
  const rttData: RegionBarDatum[] = rows.map((r) => ({
    label: regionLabel(r.region),
    value: r.tlsRtt ? r.tlsRtt.median : null,
    detail: `${r.nodes} 个节点`,
  }));

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <RegionBars title={`各地区平均速度中位数（${unit}）`} unit={unit} data={speedData} caption={caption} />
        <RegionBars title="各地区 TLS RTT 中位数（ms）" unit="ms" data={rttData} caption={caption} />
      </div>

      <h3 className="mt-8 text-base font-semibold text-text">各地区汇总</h3>
      <div className="table-wrap mt-3">
        <table className="data-table">
          <caption className="sr-only">各地区节点批量测速汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">
                节点数
              </th>
              <th scope="col" className="num">
                平均速度中位数
              </th>
              <th scope="col" className="num">
                平均速度范围
              </th>
              <th scope="col" className="num">
                TLS RTT 中位数
              </th>
              <th scope="col" className="num">
                TLS RTT 范围
              </th>
              <th scope="col" className="num">
                未测出速度的节点数
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region}>
                <td className="font-semibold text-text">{regionLabel(r.region)}</td>
                <td className="num">{r.nodes}</td>
                <td className="num font-semibold">
                  {r.avgSpeed ? formatSpeed(r.avgSpeed.median, unit) : NO_READING}
                  {r.avgSpeed && unit === "MB/s" ? (
                    <span className="block text-xs font-normal text-muted">约 {formatNumber(toMbps(r.avgSpeed.median, unit), 0)} Mbps</span>
                  ) : null}
                </td>
                <td className="num">
                  {r.avgSpeed ? `${formatSpeed(r.avgSpeed.min, unit)} – ${formatSpeed(r.avgSpeed.max, unit)}` : NO_READING}
                  {r.avgSpeed && unit === "MB/s" ? (
                    <span className="block text-xs text-muted">
                      约 {formatNumber(toMbps(r.avgSpeed.min, unit), 0)} – {formatNumber(toMbps(r.avgSpeed.max, unit), 0)} Mbps
                    </span>
                  ) : null}
                </td>
                <td className="num">{r.tlsRtt ? ms(r.tlsRtt.median) : NO_READING}</td>
                <td className="num">{msRange(r.tlsRtt)}</td>
                <td className={`num ${r.noSpeed ? "text-warning" : ""}`}>{r.noSpeed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />
      {/* 统计口径与 lib/field-tests.ts 的 summarizeBatchByRegion 一致：平均速度只算测出速度的节点，TLS RTT 算全部有读数的节点（审计 CC-20） */}
      <p className="mt-2 text-xs leading-5 text-muted">速度为 0 或没有读数的节点单独计数，不计入平均速度的中位数与范围；TLS RTT 的中位数与范围包含这些节点有读数的部分。</p>

      <h3 className="mt-8 text-base font-semibold text-text">逐节点读数</h3>
      <div className="table-wrap mt-3">
        <table className="data-table">
          <caption className="sr-only">逐节点测速读数，共 {test.nodes.length} 个节点</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col">节点</th>
              <th scope="col" className="num">
                TLS RTT
              </th>
              <th scope="col" className="num">
                HTTPS 延迟
              </th>
              <th scope="col" className="num">
                平均速度
              </th>
              <th scope="col" className="num">
                最高速度
              </th>
            </tr>
          </thead>
          <tbody>
            {test.nodes.map((n, i) => (
              <tr key={`${n.name}-${i}`}>
                <td className="text-muted">{regionLabel(n.region)}</td>
                <td className="text-text">{n.name}</td>
                <td className={`num ${n.tlsRttMs === null ? "no-data" : ""}`}>{ms(n.tlsRttMs)}</td>
                <td className={`num ${n.httpsMs === null ? "no-data" : ""}`}>{ms(n.httpsMs)}</td>
                <td className={`num ${n.avgSpeed === null ? "no-data" : ""}`}>{formatSpeed(n.avgSpeed, unit)}</td>
                <td className={`num ${n.maxSpeed === null ? "no-data" : ""}`}>{formatSpeed(n.maxSpeed, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />
    </>
  );
}

function NodeLatencyBody({ test }: { test: NodeLatencyTest }) {
  const rows = summarizeLatencyByRegion(test);
  const caption = `数据来源：${TEST_CONDUCTOR_LABEL[test.conductedBy]}。读数为客户端一次延迟测试的结果。`;
  const data: RegionBarDatum[] = rows.map((r) => ({
    label: regionLabel(r.region),
    value: r.latency ? r.latency.median : null,
    detail: `${r.nodes} 个节点`,
  }));

  return (
    <>
      <RegionBars title="各地区延迟中位数（ms）" unit="ms" data={data} caption={caption} />

      <h3 className="mt-8 text-base font-semibold text-text">各地区汇总</h3>
      <div className="table-wrap mt-3">
        <table className="data-table">
          <caption className="sr-only">各地区节点延迟汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">
                节点数
              </th>
              <th scope="col" className="num">
                延迟中位数
              </th>
              <th scope="col" className="num">
                最低
              </th>
              <th scope="col" className="num">
                最高
              </th>
              <th scope="col" className="num">
                超时或无读数
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region}>
                <td className="font-semibold text-text">{regionLabel(r.region)}</td>
                <td className="num">{r.nodes}</td>
                <td className="num font-semibold">{r.latency ? ms(r.latency.median) : NO_READING}</td>
                <td className="num">{r.latency ? ms(r.latency.min) : NO_READING}</td>
                <td className="num">{r.latency ? ms(r.latency.max) : NO_READING}</td>
                <td className={`num ${r.noReading ? "text-warning" : ""}`}>{r.noReading}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />

      <h3 className="mt-8 text-base font-semibold text-text">逐节点读数</h3>
      <div className="table-wrap mt-3">
        <table className="data-table">
          <caption className="sr-only">逐节点延迟读数，共 {test.nodes.length} 个节点</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col">节点</th>
              <th scope="col" className="num">
                延迟
              </th>
            </tr>
          </thead>
          <tbody>
            {test.nodes.map((n, i) => (
              <tr key={`${n.name}-${i}`}>
                <td className="text-muted">{regionLabel(n.region)}</td>
                <td className="text-text">{n.name}</td>
                <td className={`num ${n.latencyMs === null ? "no-data" : ""}`}>{ms(n.latencyMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />
    </>
  );
}

function NodeUnlockBody({ test }: { test: NodeUnlockTest }) {
  const rows = summarizeUnlockByRegion(test);
  return (
    <>
      <h3 className="text-base font-semibold text-text">各地区解锁节点数</h3>
      <div className="table-wrap mt-3">
        <table className="data-table">
          <caption className="sr-only">各地区显示解锁的节点数汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">
                节点数
              </th>
              {test.services.map((s) => (
                <th key={s} scope="col" className="num">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region}>
                <td className="font-semibold text-text">{regionLabel(r.region)}</td>
                <td className="num">{r.nodes}</td>
                {r.unlocked.map((count, i) => (
                  <td key={test.services[i]} className={`num ${count === r.nodes ? "" : "text-warning"}`}>
                    {count}/{r.nodes}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />
      <p className="mt-2 text-xs leading-5 text-muted">
        表中数字是该地区检测结果显示“解锁”的节点数与该地区节点总数。逐节点结果按工具输出原样记录，括号里的字母是工具识别到的地区。
      </p>

      <h3 className="mt-8 text-base font-semibold text-text">逐节点检测结果</h3>
      <div className="table-wrap mt-3">
        <table className="data-table">
          <caption className="sr-only">逐节点解锁检测结果，共 {test.nodes.length} 个节点</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col">节点</th>
              {test.services.map((s) => (
                <th key={s} scope="col">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {test.nodes.map((n, i) => (
              <tr key={`${n.name}-${i}`}>
                <td className="text-muted">{regionLabel(n.region)}</td>
                <td className="text-text">{n.name}</td>
                {test.services.map((s, j) => {
                  const r = n.results[j];
                  if (r === undefined || r === "") {
                    return (
                      <td key={s} className="no-data text-xs">
                        {NO_DATA_LABEL}
                      </td>
                    );
                  }
                  return (
                    <td key={s} className={`text-xs ${isUnlocked(r) ? "text-slate-200" : "text-warning"}`}>
                      {r}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />
    </>
  );
}

function ConnectivityBody({ test }: { test: ConnectivityTest }) {
  const categories = (Object.keys(SERVICE_CATEGORY_LABEL) as (keyof typeof SERVICE_CATEGORY_LABEL)[]).filter((c) =>
    test.services.some((s) => s.category === c),
  );
  const ok = test.services.filter((s) => s.reachable).length;
  return (
    <>
      <p className="text-sm leading-6 text-slate-200">
        检测 <span className="tnum font-semibold text-text">{test.services.length}</span> 个网站，
        <span className="tnum font-semibold text-text">{ok}</span> 个可以打开
        {test.via ? `，检测出口是${test.via}` : ""}。
      </p>
      <div className="mt-4 space-y-5">
        {categories.map((c) => (
          <section key={c} aria-label={SERVICE_CATEGORY_LABEL[c]}>
            <h3 className="text-sm font-semibold text-text">{SERVICE_CATEGORY_LABEL[c]}</h3>
            <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {test.services
                .filter((s) => s.category === c)
                .map((s) => (
                  <li key={s.name} className="flex items-center justify-between gap-3 border-b border-border/50 py-1.5">
                    <span className="min-w-0 truncate text-slate-200">{s.name}</span>
                    <span className={`tnum shrink-0 text-xs ${s.reachable ? "text-success" : "text-danger"}`}>
                      {s.reachable ? "可以打开" : "打不开"}
                      {s.latencyMs !== null ? ` · ${s.latencyMs} ms` : ` · ${NO_READING}`}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function ExitIpBody({ test }: { test: ExitIpTest }) {
  const items: { label: string; value: string | null }[] = [
    { label: "地区", value: regionLabel(test.region) },
    { label: "节点", value: test.nodeName ?? null },
    { label: "出口位置", value: test.location },
    { label: "ASN", value: test.asn },
    { label: "所属网络", value: test.org },
    { label: "IP 来源标签", value: test.ipSource ?? null },
    { label: "IP 属性标签", value: test.ipType ?? null },
    { label: "纯净度读数", value: test.purity ?? null },
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((it) => (
        <SummaryCard key={it.label} label={it.label} value={it.value} />
      ))}
    </dl>
  );
}

function RegionLatencyBody({ test }: { test: RegionLatencyTest }) {
  const rows = regionsPresent(test.regions).map((code) => test.regions.find((r) => r.region === code)!);
  const caption = `数据来源：${TEST_CONDUCTOR_LABEL[test.conductedBy]}。图上只给出各地区的平均、最低与最高延迟，没有逐节点读数。`;
  const data: RegionBarDatum[] = rows.map((r) => ({ label: regionLabel(r.region), value: r.avgMs, detail: `${r.nodes} 个节点` }));
  return (
    <>
      <RegionBars title="各地区平均延迟（ms）" unit="ms" data={data} caption={caption} />

      <h3 className="mt-8 text-base font-semibold text-text">各地区汇总</h3>
      <div className="table-wrap mt-3">
        <table className="data-table">
          <caption className="sr-only">各地区节点延迟汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">
                节点数
              </th>
              <th scope="col" className="num">
                有读数
              </th>
              <th scope="col" className="num">
                平均延迟
              </th>
              <th scope="col" className="num">
                最低
              </th>
              <th scope="col" className="num">
                最高
              </th>
              <th scope="col" className="num">
                超时
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region}>
                <td className="font-semibold text-text">{regionLabel(r.region)}</td>
                <td className="num">{r.nodes}</td>
                <td className="num">{r.responded}</td>
                <td className="num font-semibold">{ms(r.avgMs)}</td>
                <td className="num">{ms(r.minMs)}</td>
                <td className="num">{ms(r.maxMs)}</td>
                <td className={`num ${r.nodes - r.responded ? "text-warning" : ""}`}>{r.nodes - r.responded}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />
      {test.timeoutNodes.length ? <p className="mt-2 text-sm leading-6 text-warning">超时的节点：{test.timeoutNodes.join("、")}。</p> : null}
      {test.sampleNodes?.length ? (
        <>
          <h3 className="mt-8 text-base font-semibold text-text">图上列出的部分节点</h3>
          <p className="mt-1 text-xs leading-5 text-muted">只是图上举例的 {test.sampleNodes.length} 个节点，不是全部节点。</p>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {test.sampleNodes.map((n) => (
              <li key={n.name} className="flex items-center justify-between gap-3 border-b border-border/50 py-1.5">
                <span className="min-w-0 truncate text-slate-200">{n.name}</span>
                <span className="tnum shrink-0 text-muted">{ms(n.latencyMs)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

function SpeedTestBody({ test }: { test: SpeedTestRecord }) {
  const mbps = (v: number | null) => (v === null ? NO_READING : `${formatNumber(v, Number.isInteger(v) ? 0 : 1)} Mbps`);
  const pct = (v: number | null) => (v === null ? "未测出" : `${formatNumber(v, Number.isInteger(v) ? 0 : 1)}%`);
  const caption = `数据来源：${TEST_CONDUCTOR_LABEL[test.conductedBy]}。速度为测速网站给出的读数。`;
  const down: RegionBarDatum[] = test.servers.map((s) => ({ label: regionLabel(s.region), value: s.downloadMbps, detail: s.location }));
  return (
    <>
      <RegionBars title="各测速服务器下载速度（Mbps）" unit="Mbps" data={down} caption={caption} />
      <div className="table-wrap mt-6">
        <table className="data-table">
          <caption className="sr-only">各测速服务器的下载、上传、延迟、抖动与丢包</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col">服务器</th>
              <th scope="col" className="num">
                下载
              </th>
              <th scope="col" className="num">
                上传
              </th>
              <th scope="col" className="num">
                延迟
              </th>
              <th scope="col" className="num">
                抖动
              </th>
              <th scope="col" className="num">
                丢包
              </th>
              <th scope="col" className="num">
                时间
              </th>
            </tr>
          </thead>
          <tbody>
            {test.servers.map((s) => (
              <tr key={`${s.region}-${s.location}`}>
                <td className="font-semibold text-text">{regionLabel(s.region)}</td>
                <td className="text-slate-200">{s.location}</td>
                <td className="num font-semibold">{mbps(s.downloadMbps)}</td>
                <td className="num">{mbps(s.uploadMbps)}</td>
                <td className="num">{ms(s.latencyMs)}</td>
                <td className="num">{ms(s.jitterMs)}</td>
                <td className={`num ${s.lossPct === null ? "no-data" : ""}`}>{pct(s.lossPct)}</td>
                <td className="num text-muted">{s.testedAt?.match(/T(\d{2}:\d{2})/)?.[1] ?? NO_READING}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScrollHint />
    </>
  );
}

function TestData({ test }: { test: FieldTest }) {
  if (test.kind === "node_batch") return <NodeBatchBody test={test} />;
  if (test.kind === "node_latency") return <NodeLatencyBody test={test} />;
  if (test.kind === "node_unlock") return <NodeUnlockBody test={test} />;
  if (test.kind === "connectivity") return <ConnectivityBody test={test} />;
  if (test.kind === "region_latency") return <RegionLatencyBody test={test} />;
  if (test.kind === "speed_test") return <SpeedTestBody test={test} />;
  return <ExitIpBody test={test} />;
}

// ---------- 读数说明 ----------

/**
 * 「读数说明」一节：每类记录两句读法，完整读法链接到指南与方法页（审计 TS-12）。
 * 原来每页四五条同样的说明在 16 个记录页上重复，改成一句话，这一页自己的内容放在「记录摘要」里。
 */
const READING_NOTE: Record<FieldTestKind, string> = {
  node_batch: "TLS RTT 是建立加密连接时的一次往返，HTTPS 延迟是完成一次网页请求的时间，都不等于游戏里的 ping；速度为 0 或没有读数的节点不计入速度统计。",
  node_unlock: "显示「解锁」只说明检测脚本当时取到了对应地区的内容，不代表账号一定能登录或播放；汇总表里是显示解锁的节点数，不是成功率。",
  node_latency: "延迟是客户端对节点做一次测试的往返时间，超时记为无读数；延迟低不代表速度快。",
  connectivity: "能打开不等于地区解锁，客户端的分流规则也可能让部分网站直连、不经过节点。",
  exit_ip: "出口位置、ASN 与所属网络都是检测工具的读数，位置来自 IP 库，不一定是服务器的物理位置。",
  region_latency: "这类记录只有各地区的平均、最低与最高延迟，是客户端延迟测试的汇总，不等于下载速度，也不说明长期在线率；超时节点不计入平均值。",
  speed_test: "测速网站的读数反映测试那一刻、经那个节点到测速服务器的速度，受测试者自己的宽带上限影响；延迟是到测速服务器的往返时间。",
};

// ---------- 页面 ----------

export interface FieldTestDetailProps {
  test: FieldTest;
  /** regions：品牌资料列出的地区，用来和记录里的节点地区对照（审计 CC-20）；没有资料时为 null */
  brand: { name: string; slug: string; regions?: RegionCode[] | null };
  /**
   * 本站收录这份记录的日期（data/field-tests.json 的 publishedAt），写进 WebPage 的 datePublished，页面上显示为「本站收录」；
   * 由页面用 lib/page-dates.ts 的 getRecordPageDates 给出；测试日期只作为「测试时间」（审计 TS-05）。
   */
  publishedAt: string | null;
  /**
   * 页面的更新日期，写进 WebPage 的 dateModified。由页面用 lib/page-dates.ts 的 getRecordPageDates 算出
   * （收录日期与更新记录里点名这一页的日期取较晚），与 sitemap 的 lastmod、generateMetadata 的 modifiedTime 是同一个值。
   * 必须传：只用收录日期的话，记录页改了文字也看不出变过。页面上显示的「测试时间」仍是测试日期，不受它影响。
   */
  modifiedAt: string | null;
  /** 品牌图标；没有素材时传 null */
  icon?: BrandIconData | null;
  /** 同品牌的其他已公开记录（不含当前这条） */
  others?: FieldTest[];
}

/**
 * 实测记录详情页（/speedtests/[slug]/ 中非速度测试的分支）。
 * 服务端组件：所有数值在渲染时由记录计算，没有客户端脚本，除页面底部的反馈表单外不含交互。
 * 「记录摘要」只由这条记录的数据生成（lib/record-summary.ts），测试时段只在摘要里写一次（审计 TS-12、CC-11）。
 */
export function FieldTestDetail({ test, brand, publishedAt, modifiedAt, icon = null, others = [] }: FieldTestDetailProps) {
  const date = testDate(test);
  const summary = buildRecordSummary(test);
  const path = fieldTestPath(test);
  const isSite = test.conductedBy === "site";
  const nodeCount = nodeCountOf(test);
  const threads = test.kind === "node_batch" ? (test.threads ?? null) : null;
  const wideBand = test.kind === "node_batch" && (lineGbps(test.testNetwork) ?? 0) >= 2;
  const evidence = test.evidence.map((e) => `${EVIDENCE_TYPE_LABEL[e.type]}${e.note ? `（${e.note}）` : ""}`).join("；");
  const brandAnchor = `/brands/${brand.slug}/${isSite ? "#tests" : "#provided-tests"}`;
  const title = fieldTestPageTitle(test, brand.name, others);
  const description = fieldTestPageDescription(test, brand.name);
  // H1、面包屑与反馈表单里的记录名都按记录实际内容生成；同品牌有同名记录时自动带上时间区分
  const heading = fieldTestHeading(test, brand.name, others);
  const crumb = fieldTestCrumb(test, brand.name, others);
  const siblings = [test, ...others];

  const lead = isSite
    ? "这份数据是本站实测，测试条件与原始凭证列在下面。"
    : `这份数据由${CONDUCTOR_WHO[test.conductedBy]}提供，本站没有复测，不计入本站的实测记录，也不参与评分。`;
  const lineLabel = isSite ? "测试网络" : "测试线路";
  const measured = `测量方式：${joinCn("用", test.testTool)}${
    test.testNetwork ? `，${joinCn(`${lineLabel}是`, test.testNetwork)}` : `，记录里没有写明${lineLabel}`
  }${threads ? `，下载线程数 ${threads}` : ""}。`;

  return (
    <>
      {/* 发布日期是本站收录的日期，不是测试日期（审计 TS-05）；与页面上的「本站收录」一致 */}
      <JsonLd
        data={webPageJsonLd({
          title,
          description,
          path,
          publishedTime: publishedAt ?? undefined,
          modifiedTime: modifiedAt ?? undefined,
        })}
      />
      <PageHeader
        breadcrumbs={[
          { name: "节点测速", path: "/speedtests/" },
          { name: crumb, path },
        ]}
        kicker="Field test · 记录详情"
        title={heading}
        description={
          <>
            {date ? (testedPeriodText(test) ?? `${formatDateTime(test.testedAt)}（北京时间）`) : "测试时间未公开"} ·{" "}
            <span className={isSite ? "text-success" : "text-warning"}>{TEST_CONDUCTOR_LABEL[test.conductedBy]}</span>
            {test.isExample ? (
              <>
                {" "}
                <ExampleBadge />
              </>
            ) : null}
          </>
        }
        aside={
          icon ? (
            <Link href={`/brands/${brand.slug}/`} className="inline-flex items-center gap-3 text-sm text-slate-200 hover:text-primary">
              <BrandIcon name={brand.name} icon={icon} size={56} />
              <span>{brand.name}</span>
            </Link>
          ) : null
        }
      />

      <div className="container-x space-y-10 pb-12">
        <section
          aria-labelledby="provenance"
          className={`rounded-[var(--radius-card)] border p-5 sm:p-6 ${isSite ? "border-success/35 bg-success/5" : "border-warning/35 bg-warning/5"}`}
        >
          <span className={isSite ? "badge-success" : "badge-warning"}>{TEST_CONDUCTOR_LABEL[test.conductedBy]}</span>
          <h2 id="provenance" className="mt-3 text-lg font-semibold text-text">
            数据来源
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-200">{lead}</p>
          {/* 收录与更新日期：与 WebPage 的 datePublished / dateModified 相同（审计 TS-05） */}
          {publishedAt ? (
            <p className="mt-2 text-sm leading-6 text-muted">
              本站收录：<time dateTime={publishedAt}>{publishedAt}</time>
              {modifiedAt && modifiedAt !== publishedAt ? (
                <>
                  ；页面更新：<time dateTime={modifiedAt}>{modifiedAt}</time>（改动见
                  <Link href="/updates/" className="link-inline ml-1">
                    更新记录
                  </Link>
                  ）
                </>
              ) : null}
              。
            </p>
          ) : null}
          <p className="mt-2 text-sm leading-6 text-slate-200">{measured}</p>
          {/* 时效：只和页面自己的更新日期比较，不读构建当天的日期（审计 CC-11） */}
          <RecordTimingNote testedAt={test.testedAt} modifiedAt={modifiedAt} />
          {wideBand ? (
            <p className="mt-2 text-sm leading-6 text-warning">
              测试使用大带宽线路{threads ? "和多线程" : ""}，读数通常高于日常使用。
            </p>
          ) : null}
        </section>

        {/* 记录摘要：只由这条记录的数据生成，每页不同（审计 TS-12） */}
        <section aria-labelledby="record-summary">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <SectionTitle id="record-summary">记录摘要</SectionTitle>
            <span className={isSite ? "badge-success" : "badge-warning"}>{TEST_CONDUCTOR_LABEL[test.conductedBy]}</span>
          </div>
          <p className="mt-3 max-w-3xl text-[15px] leading-7 text-slate-200">{summary.sentences.join("")}</p>
        </section>

        <section aria-labelledby="summary">
          <SectionTitle id="summary">测试条件</SectionTitle>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <SummaryCard label="测试时间" value={date ? (testedPeriodText(test) ?? `${formatDateTime(test.testedAt)}（北京时间）`) : null} />
            <SummaryCard label="工具" value={test.testTool} />
            <SummaryCard label={lineLabel} value={test.testNetwork} />
            <SummaryCard label="客户端与协议" value={[test.clientApp, test.protocol].filter(Boolean).join(" · ") || null} />
            {nodeCount !== null ? <SummaryCard label="节点数" value={`${nodeCount} 个`} numeric /> : null}
            {test.kind === "speed_test" ? <SummaryCard label="测速服务器" value={`${test.servers.length} 个`} numeric /> : null}
            {test.kind === "connectivity" && test.via ? <SummaryCard label="检测出口" value={test.via} /> : null}
            <SummaryCard label="凭证" value={evidence || null} />
          </dl>
          {test.notes ? <p className="mt-3 text-sm leading-6 text-muted">{test.notes}</p> : null}
          {/* 地区对照：记录里的节点地区与品牌资料列出的地区（审计 CC-20） */}
          {"nodes" in test ? <RecordRegionDiffNote nodes={test.nodes} profileRegions={brand.regions ?? null} /> : null}
          {test.kind === "region_latency" ? <RecordRegionDiffNote nodes={test.regions} profileRegions={brand.regions ?? null} /> : null}
        </section>

        <section aria-labelledby="data" className="min-w-0">
          <SectionTitle id="data">测试数据</SectionTitle>
          <div className="mt-4 min-w-0">
            <TestData test={test} />
          </div>
        </section>

        {/* 品牌方交来的汇总图：放在数据表之后，图下写明来源与本站做过的裁剪（2026-12-11） */}
        {evidenceImages(test).length ? (
          <section aria-labelledby="evidence-image" className="min-w-0">
            <SectionTitle id="evidence-image">{isSite ? "测试截图" : `${CONDUCTOR_WHO[test.conductedBy]}提供的测速图`}</SectionTitle>
            {evidenceImages(test).map((e) => (
              <figure key={e.path} className="mt-4 max-w-3xl">
                {/* 静态导出没有图片优化服务，直接用 img；给出宽高，加载前预留位置 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={e.path!}
                  alt={`${fieldTestName(test, brand.name)}（${TEST_CONDUCTOR_LABEL[test.conductedBy]}）`}
                  width={e.width ?? undefined}
                  height={e.height ?? undefined}
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-full rounded-[var(--radius-card)] border border-border"
                />
                <figcaption className="mt-2 text-xs leading-5 text-muted">
                  {TEST_CONDUCTOR_LABEL[test.conductedBy]}。{e.note ?? ""}
                </figcaption>
              </figure>
            ))}
          </section>
        ) : null}

        {/* 读数说明：一句读法加指南与方法页链接；方法页的链接文字用它的 H1，实测暂停期间不叫「测试方法」（审计 TS-12、KW-09） */}
        <section aria-labelledby="how-to-read">
          <SectionTitle id="how-to-read">读数说明</SectionTitle>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-200">
            {READING_NOTE[test.kind]}完整读法见
            <Link
              href={test.kind === "node_batch" ? "/guides/reading-batch-speedtest-charts/" : "/guides/node-speedtest-guide-2026/"}
              className="link-inline mx-1"
            >
              {test.kind === "node_batch" ? "怎么读批量测速图" : "节点测速指南"}
            </Link>
            ，本站怎样区分自测与外部数据、外部数据为什么不参与评分，见
            <Link href="/methodology/" className="link-inline ml-1">
              评分方法与数据透明度
            </Link>
            。
          </p>
        </section>

        <section aria-labelledby="related">
          <SectionTitle id="related">相关记录与页面</SectionTitle>
          {others.length ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {others.map((t) => {
                const when = fieldTestWhen(t, siblings);
                return (
                  <li key={t.id}>
                    <Link href={fieldTestPath(t)} className="card card-hover flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <span className="min-w-0">
                        <span className="block font-medium text-text">{fieldTestName(t, brand.name)}</span>
                        <span className="tnum block text-xs text-muted">{when ?? "日期未公开"}</span>
                      </span>
                      <span className={`shrink-0 ${t.conductedBy === "site" ? "badge-success" : "badge-warning"}`}>
                        {FIELD_TEST_CONDUCTOR_SHORT[t.conductedBy]}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">{brand.name}暂时没有其他已公开的记录。</p>
          )}
          <p className="mt-4 text-sm leading-6 text-muted">
            {/* 中文品牌名两边不留空格，拉丁字母结尾的留一个（复核 R1-04） */}
            <Link href={brandAnchor} className="link-inline">
              {joinCjk(joinCjk("查看", brand.name), "的完整资料与测速区块")}
            </Link>
            ，或
            <Link href="/speedtests/" className="link-inline">
              返回节点测速记录
            </Link>
            。
          </p>
        </section>

        <FeedbackForm targetType="speedtest" targetId={test.id} targetLabel={crumb} compact />
      </div>
    </>
  );
}
