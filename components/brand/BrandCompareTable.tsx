import { Fragment, type ReactNode } from "react";

import { deviceLimitSummary, regionCountNote } from "@/lib/brand-display";
import { CLIENT_PLATFORM_LABEL, formatGB, formatMoney, formatNumber, NO_DATA_LABEL } from "@/lib/format";
import { formatCostPerGB, lowestCostPerGBNote } from "@/lib/pricing";
import type { RecordLink } from "@/lib/record-links";
import { regionLabel } from "@/lib/regions";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import { TRAFFIC_PENDING_LABEL, trafficPendingGroups } from "@/lib/traffic-pending";
import type { BrandSummary } from "@/lib/view-models";

// 审计 PF-02：对照表里的站内链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "../layout/IntentLink";
import { StatusBadge } from "../ui/StatusBadge";

type Side = "a" | "b";

/** 两个品牌各自的外部记录链接（lib/record-links.ts 的 externalRecordLinks），由页面传入 */
export interface BrandCompareRecords {
  a: RecordLink[];
  b: RecordLink[];
}

/** 外部记录由谁提供：只有品牌方 →「品牌方」，只有第三方 →「第三方」，两种都有 →「品牌方或第三方」 */
function providerLabel(records: BrandCompareRecords | undefined): string {
  const kinds = new Set([...(records?.a ?? []), ...(records?.b ?? [])].map((r) => r.conductedBy));
  if (kinds.has("third_party")) return kinds.has("brand") ? "品牌方或第三方" : "第三方";
  return "品牌方";
}

/** 本站实测的一格没有数据时：实测口径暂停期间写口径（不写成资料缺失），否则写「暂无可核实数据」 */
function siteTestMissing(x: BrandSummary): string {
  return x.statuses.speed.paused ? FIELD_TEST_POLICY.statement : NO_DATA_LABEL;
}

/**
 * 服务端渲染的静态对照表（对比文章页使用，可被抓取）。
 * 审计 CC-12：本站测速与品牌方提供的记录分开两行。「本站测速记录」「晚高峰保留率（本站实测）」只算本站自己的测速，
 * 实测口径暂停期间写「本站暂不提供实测截图」；品牌方或第三方提供的测速与检测单列一行，写明份数与「本站未复测」，
 * 链接文字带品牌名与日期（复核 KW-09：两个品牌同一天的同名记录，链接文字也不会一样）。
 * 设备限制按套餐类别分开写（审计 CD-12），流量换算待确认的最大月流量带标注（审计 CD-13）。
 */
export function BrandCompareTable({ a, b, records }: { a: BrandSummary; b: BrandSummary; records?: BrandCompareRecords }) {
  const rows: { label: string; render: (x: BrandSummary, side: Side) => ReactNode }[] = [
    { label: "数据核实状态", render: (x) => <StatusBadge status={x.dataStatus} /> },
    {
      label: "最低月均价格",
      render: (x) =>
        x.lowestMonthly ? `${formatMoney(x.lowestMonthly.value)}/月（${x.lowestMonthly.billingLabel}一次付 ${formatMoney(x.lowestMonthly.price)}）` : NO_DATA_LABEL,
    },
    {
      // 最低单价多半来自年付或多年付：写明是哪一档、要一次付多少，不让它读成按月付款的单价。
      // 说明另起一行（不套括号：说明里本身带「（12 个月）」）
      label: "最低每 GB 成本",
      render: (x) =>
        x.lowestCostPerGB ? (
          <>
            {formatCostPerGB(x.lowestCostPerGB.value)}
            <span className="block text-xs text-muted">{lowestCostPerGBNote(x)}</span>
          </>
        ) : (
          NO_DATA_LABEL
        ),
    },
    {
      // 品牌按 TB 标注、本站换算成 GB 录入的那一档，换算口径待站长确认：数值照常显示，下面写明待确认（审计 CD-13）
      label: "最大月流量",
      render: (x) => {
        if (x.maxMonthlyTrafficGB === null) return NO_DATA_LABEL;
        const pending = trafficPendingGroups(x.plans).find((g) => g.recordedGB === x.maxMonthlyTrafficGB);
        return pending ? (
          <>
            {formatGB(x.maxMonthlyTrafficGB)}
            <span className="block text-xs text-warning/90">{`官方标注 ${pending.stated} TB，${TRAFFIC_PENDING_LABEL}`}</span>
          </>
        ) : (
          formatGB(x.maxMonthlyTrafficGB)
        );
      },
    },
    // 品牌说明不限设备、但一次性流量包写了台数时分开写，不只写「官方说明不限」（审计 CD-12）
    { label: "设备限制", render: (x) => deviceLimitSummary(x.deviceLimit, x.plans) },
    { label: "客户端", render: (x) => (x.clientPlatforms ? x.clientPlatforms.map((p) => CLIENT_PLATFORM_LABEL[p]).join("、") || NO_DATA_LABEL : NO_DATA_LABEL) },
    {
      // 资料列出的地区里只有一部分给出节点数时写清楚，不把「列出的地区」读成每个地区都有节点数（审计 CD-12）
      label: "节点地区",
      render: (x) =>
        x.regions?.length ? (
          <>
            {x.regions.map(regionLabel).join("、")}
            <span className="block text-xs text-muted">{regionCountNote(x.regions, x.nodesByRegion)}</span>
          </>
        ) : (
          NO_DATA_LABEL
        ),
    },
    { label: "线路类型", render: (x) => (x.lineTypes?.length ? x.lineTypes.join("、") : NO_DATA_LABEL) },
    {
      label: "本站测速记录",
      render: (x) => (x.speed.count ? `${x.speed.count} 条 · 平均下载 ${formatNumber(x.speed.avgDownloadMbps, 0, " Mbps")}` : siteTestMissing(x)),
    },
    {
      label: `${providerLabel(records)}提供的测速与检测`,
      render: (_x, side) => {
        const list = records?.[side];
        if (!list) return NO_DATA_LABEL;
        if (!list.length) return "0 份";
        return (
          <>
            {`${list.length} 份（本站未复测）：`}
            {list.map((r, i) => (
              <Fragment key={r.id}>
                {i ? "、" : null}
                <Link href={r.href} className="link-inline">
                  {r.linkText}
                </Link>
              </Fragment>
            ))}
          </>
        );
      },
    },
    { label: "晚高峰保留率（本站实测）", render: (x) => (x.speed.peakRetentionPct !== null ? `${x.speed.peakRetentionPct}%` : siteTestMissing(x)) },
    { label: "客户支持", render: (x) => (x.supportChannels?.length ? x.supportChannels.join("、") : NO_DATA_LABEL) },
    { label: "流媒体 / AI（品牌宣称）", render: (x) => (x.claimedStreaming?.length || x.claimedAi?.length ? `${[...(x.claimedStreaming ?? []), ...(x.claimedAi ?? [])].join("、")}（品牌自述，未核实）` : NO_DATA_LABEL) },
    { label: "核实时间", render: (x) => x.verifiedAt ?? "尚未核实" },
  ];
  return (
    <div className="table-wrap">
      <table className="data-table">
        <caption className="sr-only">
          {a.name} 与 {b.name} 数据对照表
        </caption>
        <thead>
          <tr>
            <th scope="col">项目</th>
            <th scope="col">
              <Link href={`/brands/${a.slug}/`} className="text-text hover:text-primary">
                {a.name}
              </Link>
            </th>
            <th scope="col">
              <Link href={`/brands/${b.slug}/`} className="text-text hover:text-primary">
                {b.name}
              </Link>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const cells = [r.render(a, "a"), r.render(b, "b")];
            return (
              <tr key={r.label}>
                <th scope="row" className="text-left text-xs font-semibold text-muted">
                  {r.label}
                </th>
                {cells.map((value, i) => (
                  <td key={i} className={value === NO_DATA_LABEL ? "no-data" : ""}>
                    {value}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
