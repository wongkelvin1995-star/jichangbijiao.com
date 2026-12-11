import Link from "next/link";

import {
  fieldTestLabel,
  fieldTestName,
  fieldTestSlug,
  formatSpeed,
  regionsPresent,
  summarizeBatchByRegion,
  summarizeLatencyByRegion,
  summarizeUnlockByRegion,
  testedDateText,
  testedPeriodText,
  toMbps,
  type Stat,
} from "@/lib/field-tests";
import { EVIDENCE_TYPE_LABEL, formatDateTime, formatNumber, SERVICE_CATEGORY_LABEL, TEST_CONDUCTOR_LABEL } from "@/lib/format";
import { regionLabel } from "@/lib/regions";
import type {
  ConnectivityTest,
  ExitIpTest,
  FieldTest,
  NodeBatchTest,
  NodeLatencyTest,
  NodeUnlockTest,
  RegionLatencyTest,
  SpeedTestRecord,
} from "@/lib/types";

import { ExampleBadge } from "../ui/StatusBadge";

const NO_READING = "无读数";

function ms(v: number | null | undefined): string {
  if (v === null || v === undefined) return NO_READING;
  return `${formatNumber(v, Number.isInteger(v) ? 0 : 1)} ms`;
}

function msRange(s: Stat | null): string {
  return s ? `${s.min}–${s.max} ms` : NO_READING;
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-slate-200">{children}</dd>
    </div>
  );
}

function NodeBatchBody({ test }: { test: NodeBatchTest }) {
  const rows = summarizeBatchByRegion(test);
  const unit = test.speedUnit;
  return (
    <>
      <div className="table-wrap mt-4">
        <table className="data-table">
          <caption className="sr-only">各地区节点批量测速汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">节点数</th>
              <th scope="col" className="num">TLS RTT 中位数</th>
              <th scope="col" className="num">TLS RTT 范围</th>
              <th scope="col" className="num">平均速度中位数</th>
              <th scope="col" className="num">平均速度范围</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region}>
                <td className="font-semibold text-text">{regionLabel(r.region)}</td>
                <td className="num">{r.nodes}</td>
                <td className="num">{r.tlsRtt ? ms(r.tlsRtt.median) : NO_READING}</td>
                <td className="num">{msRange(r.tlsRtt)}</td>
                <td className="num font-semibold">
                  {r.avgSpeed ? formatSpeed(r.avgSpeed.median, unit) : NO_READING}
                  {r.avgSpeed && unit === "MB/s" ? (
                    <span className="block text-xs font-normal text-muted">约 {formatNumber(toMbps(r.avgSpeed.median, unit), 0)} Mbps</span>
                  ) : null}
                </td>
                <td className="num">
                  {r.avgSpeed ? `${formatSpeed(r.avgSpeed.min, unit)} – ${formatSpeed(r.avgSpeed.max, unit)}` : NO_READING}
                  {r.noSpeed ? <span className="block text-xs text-warning">另有 {r.noSpeed} 个节点速度为 0，未计入</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function NodeLatencyBody({ test }: { test: NodeLatencyTest }) {
  const rows = summarizeLatencyByRegion(test);
  return (
    <>
      <div className="table-wrap mt-4">
        <table className="data-table">
          <caption className="sr-only">各地区节点延迟汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">节点数</th>
              <th scope="col" className="num">延迟中位数</th>
              <th scope="col" className="num">最低</th>
              <th scope="col" className="num">最高</th>
              <th scope="col" className="num">超时或无读数</th>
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
                <td className="num">{r.noReading}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function NodeUnlockBody({ test }: { test: NodeUnlockTest }) {
  const rows = summarizeUnlockByRegion(test);
  return (
    <>
      <div className="table-wrap mt-4">
        <table className="data-table">
          <caption className="sr-only">各地区解锁节点数汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">节点数</th>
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
      <p className="mt-2 text-xs text-muted">表中数字为检测结果显示“解锁”的节点数；逐节点结果见完整记录。</p>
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
      <p className="mt-4 text-sm text-slate-200">
        检测 <span className="tnum font-semibold text-text">{test.services.length}</span> 个网站，
        <span className="tnum font-semibold text-text">{ok}</span> 个可以打开。
      </p>
      <div className="mt-3 space-y-3">
        {categories.map((c) => (
          <div key={c}>
            <h4 className="text-xs font-semibold tracking-wide text-muted">{SERVICE_CATEGORY_LABEL[c]}</h4>
            <ul className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
              {test.services
                .filter((s) => s.category === c)
                .map((s) => (
                  <li key={s.name} className="flex justify-between gap-2 border-b border-border/40 py-1">
                    <span className="min-w-0 truncate text-slate-200">{s.name}</span>
                    <span className={`tnum shrink-0 ${s.reachable ? "text-success" : "text-danger"}`}>
                      {s.reachable ? "可用" : "不可用"}
                      {s.latencyMs !== null ? ` · ${s.latencyMs} ms` : ""}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">连通性只说明这些网站在测试时能否打开，以及一次请求的往返时间；它不等于流媒体的地区解锁，也不代表账号一定可以正常使用。</p>
    </>
  );
}

function ExitIpBody({ test }: { test: ExitIpTest }) {
  return (
    <dl className="mt-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
      <Meta label="节点">{test.nodeName ?? `${regionLabel(test.region)}节点`}</Meta>
      <Meta label="出口位置">{test.location ?? NO_READING}</Meta>
      <Meta label="ASN">{test.asn ?? NO_READING}</Meta>
      <Meta label="所属网络">{test.org ?? NO_READING}</Meta>
      {test.ipSource ? <Meta label="IP 来源标签">{test.ipSource}</Meta> : null}
      {test.ipType ? <Meta label="IP 属性标签">{test.ipType}</Meta> : null}
      {test.purity ? <Meta label="纯净度读数">{test.purity}</Meta> : null}
    </dl>
  );
}

/** 地区延迟汇总：各地区一行，读数按图上照录 */
function RegionLatencyBody({ test }: { test: RegionLatencyTest }) {
  const rows = regionsPresent(test.regions).map((code) => test.regions.find((r) => r.region === code)!);
  return (
    <>
      <div className="table-wrap mt-4">
        <table className="data-table">
          <caption className="sr-only">各地区节点延迟汇总</caption>
          <thead>
            <tr>
              <th scope="col">地区</th>
              <th scope="col" className="num">节点数</th>
              <th scope="col" className="num">平均延迟</th>
              <th scope="col" className="num">最低–最高</th>
              <th scope="col" className="num">超时</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region}>
                <td className="font-semibold text-text">{regionLabel(r.region)}</td>
                <td className="num">{r.nodes}</td>
                <td className="num">{ms(r.avgMs)}</td>
                <td className="num">{r.minMs !== null && r.maxMs !== null ? `${r.minMs}–${r.maxMs} ms` : NO_READING}</td>
                <td className={`num ${r.nodes - r.responded ? "text-warning" : ""}`}>{r.nodes - r.responded}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {test.timeoutNodes.length ? <p className="mt-2 text-xs leading-5 text-warning">超时：{test.timeoutNodes.join("、")}</p> : null}
    </>
  );
}

/** 测速网站测试：每个测速服务器一行 */
function SpeedTestBody({ test }: { test: SpeedTestRecord }) {
  const mbps = (v: number | null) => (v === null ? NO_READING : `${formatNumber(v, Number.isInteger(v) ? 0 : 1)}`);
  return (
    <div className="table-wrap mt-4">
      <table className="data-table">
        <caption className="sr-only">各测速服务器的下载、上传与延迟</caption>
        <thead>
          <tr>
            <th scope="col">地区</th>
            <th scope="col" className="num">下载 Mbps</th>
            <th scope="col" className="num">上传 Mbps</th>
            <th scope="col" className="num">延迟</th>
            <th scope="col" className="num">丢包</th>
          </tr>
        </thead>
        <tbody>
          {test.servers.map((s) => (
            <tr key={`${s.region}-${s.location}`}>
              <td className="font-semibold text-text">{regionLabel(s.region)}</td>
              <td className="num">{mbps(s.downloadMbps)}</td>
              <td className="num">{mbps(s.uploadMbps)}</td>
              <td className="num">{ms(s.latencyMs)}</td>
              <td className={`num ${s.lossPct === null ? "no-data" : ""}`}>{s.lossPct === null ? "未测出" : `${s.lossPct}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * 一条实测记录的卡片：头部是记录名称与测试方，随后是测试条件，主体按记录类型渲染。
 * 记录名称与记录页同源（fieldTestLabel）：解锁检测按实际检测的服务命名。
 * 品牌页只放分地区汇总，逐节点明细只在记录页（审计 CD-06）：同一批读数不在两个网址上各出一遍。
 * 底部链接到记录页，读屏另有「品牌名 + 记录名 + 日期」，不同品牌同一天的记录链接文字也不相同（审计 KW-09）。
 * 服务端组件，不含交互。
 */
export function FieldTestCard({ test, brandName }: { test: FieldTest; brandName: string }) {
  const evidence = test.evidence.map((e) => `${EVIDENCE_TYPE_LABEL[e.type]}${e.note ? `（${e.note}）` : ""}`).join("；");
  return (
    <article id={test.id} className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-text">
          {fieldTestLabel(test)}
          {test.isExample ? (
            <>
              {" "}
              <ExampleBadge />
            </>
          ) : null}
        </h3>
        <span className={test.conductedBy === "site" ? "badge-success" : "badge-warning"}>{TEST_CONDUCTOR_LABEL[test.conductedBy]}</span>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs leading-5 sm:grid-cols-2">
        <Meta label="测试时间">{test.testedAt ? (testedPeriodText(test) ?? `${formatDateTime(test.testedAt)}（北京时间）`) : NO_READING}</Meta>
        <Meta label="工具">{test.testTool}</Meta>
        <Meta label="测试网络">{test.testNetwork ?? NO_READING}</Meta>
        {test.clientApp || test.protocol ? <Meta label="客户端与协议">{[test.clientApp, test.protocol].filter(Boolean).join(" · ")}</Meta> : null}
        {test.kind === "connectivity" && test.via ? <Meta label="检测出口">{test.via}</Meta> : null}
        <Meta label="凭证">{evidence || NO_READING}</Meta>
      </dl>
      {test.kind === "node_batch" ? <NodeBatchBody test={test} /> : null}
      {test.kind === "node_latency" ? <NodeLatencyBody test={test} /> : null}
      {test.kind === "node_unlock" ? <NodeUnlockBody test={test} /> : null}
      {test.kind === "connectivity" ? <ConnectivityBody test={test} /> : null}
      {test.kind === "exit_ip" ? <ExitIpBody test={test} /> : null}
      {test.kind === "region_latency" ? <RegionLatencyBody test={test} /> : null}
      {test.kind === "speed_test" ? <SpeedTestBody test={test} /> : null}
      {test.notes ? <p className="mt-3 text-xs leading-5 text-muted">{test.notes}</p> : null}
      {test.status === "published" ? (
        <p className="mt-4">
          <Link href={`/speedtests/${fieldTestSlug(test.id)}/`} prefetch={false} className="link-inline text-sm">
            {"nodes" in test ? "查看逐节点读数与完整记录" : test.evidence.some((e) => e.path?.startsWith("/evidence/")) ? "查看测速图与完整记录" : "查看完整记录"}
            <span className="sr-only">{`：${fieldTestName(test, brandName)}${test.testedAt ? `（${testedDateText(test)}）` : ""}`}</span>
          </Link>
        </p>
      ) : null}
    </article>
  );
}
