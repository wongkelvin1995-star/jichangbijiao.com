import type { ReactNode } from "react";

import { NO_DATA_LABEL } from "@/lib/format";

/**
 * 数据值展示：null/undefined/空数组 → “暂无可核实数据”（禁止用占位数字填充）。
 */
export function DataValue({
  value,
  render,
  className = "",
  mono = true,
}: {
  value: ReactNode | null | undefined;
  render?: (v: NonNullable<ReactNode>) => ReactNode;
  className?: string;
  mono?: boolean;
}) {
  const empty =
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    value === NO_DATA_LABEL;
  if (empty) {
    return <span className={`no-data ${className}`}>{NO_DATA_LABEL}</span>;
  }
  return <span className={`${mono ? "tnum" : ""} ${className}`}>{render ? render(value as NonNullable<ReactNode>) : value}</span>;
}

export function NoData({ className = "" }: { className?: string }) {
  return <span className={`no-data ${className}`}>{NO_DATA_LABEL}</span>;
}
