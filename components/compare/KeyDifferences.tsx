import type { CompareBrand } from "@/lib/compare-brand";
import { buildKeyDifferences, DIFF_STATE_LABEL, type DiffState } from "@/lib/compare-insights";
import { NO_DATA_LABEL } from "@/lib/format";

/** 三种状态各自的徽标样式；颜色只是辅助，状态一律写成文字 */
const STATE_BADGE: Record<DiffState, string> = {
  same: "badge-neutral",
  different: "badge-primary",
  insufficient: "badge-warning",
};

/** 整格缺数据时套 no-data 样式；句子里夹着“暂无可核实数据”的按原文显示 */
function Value({ text }: { text: string }) {
  return text === NO_DATA_LABEL ? <span className="no-data">{text}</span> : <>{text}</>;
}

/**
 * 核心差异速览：价格、月流量、设备数量、线路覆盖、套餐类型、客户端兼容六项。
 * 文字与状态全部来自 buildKeyDifferences，这里不做任何判断，也不排名。
 */
export function KeyDifferences({ a, b }: { a: CompareBrand; b: CompareBrand }) {
  const items = buildKeyDifferences(a, b);

  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <li key={item.id} className="card flex h-full flex-col p-5">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <h3 className="text-base font-semibold text-text">{item.label}</h3>
            <span className={STATE_BADGE[item.state]}>{DIFF_STATE_LABEL[item.state]}</span>
          </div>
          <dl className="mt-3 flex-1 space-y-3 text-sm leading-6">
            <div>
              <dt className="text-xs text-muted">{a.name}</dt>
              <dd className="mt-0.5 break-words text-text">
                <Value text={item.a} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{b.name}</dt>
              <dd className="mt-0.5 break-words text-text">
                <Value text={item.b} />
              </dd>
            </div>
          </dl>
          <p className="mt-3 border-t border-border/70 pt-3 text-xs leading-5 text-muted">{item.note}</p>
        </li>
      ))}
    </ul>
  );
}
