"use client";

import { useMemo, useState } from "react";

import { CHART_TIME_OF_DAY } from "@/lib/chart-palette";
import { formatDateTime, TIME_OF_DAY_LABEL } from "@/lib/format";
import { REGIONS } from "@/lib/regions";

import type { RegionCode } from "@/lib/types";
import type { SpeedTestView } from "@/lib/view-models";

import { BarChart } from "../charts/BarChart";

/** 品牌页：某地区按时间排列的下载速度历史（晚高峰 / 非高峰两个序列，带图例） */
export function SpeedHistoryChart({ tests }: { tests: SpeedTestView[] }) {
  const regionsWithData = REGIONS.filter((r) => tests.some((t) => t.region === r.code));
  const [region, setRegion] = useState<RegionCode>(regionsWithData[0]?.code ?? "HK");

  const data = useMemo(
    () =>
      tests
        .filter((t) => t.region === region)
        .sort((a, b) => a.testedAt.localeCompare(b.testedAt))
        .map((t) => ({
          label: t.testedAt.slice(5, 10),
          value: t.downloadMbps,
          color: CHART_TIME_OF_DAY[t.timeOfDay],
          detail: `${TIME_OF_DAY_LABEL[t.timeOfDay]} · ${formatDateTime(t.testedAt)} · ${t.nodeName ?? ""}`,
        })),
    [tests, region],
  );

  if (!regionsWithData.length) return null;

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          地区
          <select className="select w-auto" value={region} onChange={(e) => setRegion(e.target.value as RegionCode)}>
            {regionsWithData.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <ul className="flex items-center gap-4 text-xs text-muted" aria-label="图例">
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: CHART_TIME_OF_DAY.off_peak }} aria-hidden="true" />
            非高峰
          </li>
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: CHART_TIME_OF_DAY.peak }} aria-hidden="true" />
            晚高峰
          </li>
        </ul>
      </div>
      <div className="mt-4">
        <BarChart data={data} unit="Mbps" title={`${REGIONS.find((r) => r.code === region)?.label}节点 · 下载速度历史`} />
      </div>
    </div>
  );
}
