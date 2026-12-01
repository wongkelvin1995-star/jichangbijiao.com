import { formatMoney, NO_DATA_LABEL, PLAN_TIER_LABEL } from "@/lib/format";
import { isOneOffKind, PLAN_KIND_LABEL, PLAN_KIND_ORDER } from "@/lib/price-board";
import { formatCostPerGB, round2 } from "@/lib/pricing";
import type { Currency, PlanKind } from "@/lib/types";
import { getAllPlanViews, getBrandSummaries, type PlanView } from "@/lib/view-models";

// 审计 PF-02：正文数据表里的站内链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "../layout/IntentLink";

/**
 * 文章正文里的数据表（服务端组件）：直接读取已核实的品牌与套餐数据，
 * 资料更新后表格随之变化，不把数字写死在正文里。
 * 没有输入的统计一律显示“暂无可核实数据”，不显示 0 或 NaN。
 */

const CAPTION_CLASS = "mt-2 text-xs leading-6 text-muted";
/** 表格宽度超过手机屏幕，小屏给出横向滚动提示 */
const SCROLL_HINT_CLASS = "mt-2 text-xs leading-6 text-muted md:hidden";

/** 缺失值统一显示为“暂无可核实数据” */
function NoData() {
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

function EmptyBlock() {
  return <p className="my-6 text-[15px]"><NoData /></p>;
}

/** 各品牌的订阅链接政策、可导入的第三方客户端与协议：每个已发布的真实品牌一行，按平台收录顺序 */
export function BrandSubscriptionTable() {
  // getBrandSummaries 已按收录顺序（displayOrder）排列；演示品牌不进入正文表格
  const brands = getBrandSummaries().filter((b) => !b.isExample);
  if (!brands.length) return <EmptyBlock />;

  return (
    <figure className="my-6">
      <div className="table-wrap">
        <table className="data-table">
          <caption className="sr-only">各品牌的订阅链接政策、可导入的第三方客户端与协议</caption>
          <thead>
            <tr>
              <th scope="col">品牌</th>
              <th scope="col">订阅链接政策</th>
              <th scope="col">可导入的第三方客户端</th>
              <th scope="col">协议</th>
            </tr>
          </thead>
          <tbody>
            {brands.map((b) => {
              const formats = b.subscriptionFormats?.length ? b.subscriptionFormats.join("、") : null;
              // 正常提供且列明了格式时，lib 的展示文案就是格式列表本身；格式已在下一栏列出，这一栏改写成政策说明
              const policy = b.subscriptionLabel === null ? null : b.subscriptionLabel === formats ? "提供订阅链接" : b.subscriptionLabel;
              // 空数组表示资料里没有列出格式（未列明）；null 表示这一项还没有可核实的资料
              const formatCell = formats ?? (b.subscriptionFormats ? "未列明" : null);
              return (
                <tr key={b.id}>
                  <td className="whitespace-nowrap">
                    <Link href={`/brands/${b.slug}/`}>{b.name}</Link>
                  </td>
                  <td>{policy ?? <NoData />}</td>
                  <td>{formatCell ?? <NoData />}</td>
                  <td>{b.protocols?.length ? b.protocols.join("、") : <NoData />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={SCROLL_HINT_CLASS}>可左右滑动查看全部列</p>
      <figcaption className={CAPTION_CLASS}>数据来自各品牌档案，核实日期见品牌页</figcaption>
    </figure>
  );
}

/** 只保留有限数字；null、undefined、NaN 都不算读数 */
function finite(values: (number | null | undefined)[]): number[] {
  return values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
}

/** 中位数；没有输入时返回 null（不当成 0） */
function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const CURRENCY_ORDER: Currency[] = ["CNY", "USD"];
/** 非人民币计价的类别在标签上注明币种；新增币种时这里会直接类型报错，不会静默标错 */
const CURRENCY_NOTE: Record<Currency, string | null> = { CNY: null, USD: "美元计价" };

/** 数据里实际出现的币种，按 CURRENCY_ORDER 排序；未列入顺序的币种排在后面，不会被丢掉 */
function currenciesIn(plans: PlanView[]): Currency[] {
  const rank = (c: Currency) => {
    const i = CURRENCY_ORDER.indexOf(c);
    return i < 0 ? CURRENCY_ORDER.length : i;
  };
  return [...new Set(plans.map((p) => p.currency))].sort((a, b) => rank(a) - rank(b));
}

export interface PriceStatRow {
  key: string;
  label: string;
  /** 独享 / 定制套餐（tier 为 custom）单列的行 */
  custom: boolean;
  count: number;
  min: string;
  mid: string;
  max: string;
  monthly: string;
  perGB: string;
}

/** 独享 / 定制套餐（tier 为 custom）：不和同一计费类别的常规套餐放进同一组统计 */
function isCustomTier(p: Pick<PlanView, "tier">): boolean {
  return p.tier === "custom";
}

/** 行标签：常规行是计费类别，例如「月付」；独享 / 定制行写成「独享 / 定制（月付）」。非人民币计价的注明币种 */
function statRowLabel(kind: PlanKind, currency: Currency, custom: boolean): string {
  const note = CURRENCY_NOTE[currency] ?? null;
  if (custom) return `${PLAN_TIER_LABEL.custom}（${[PLAN_KIND_LABEL[kind], note].filter(Boolean).join("，")}）`;
  return note ? `${PLAN_KIND_LABEL[kind]}（${note}）` : PLAN_KIND_LABEL[kind];
}

/** 统计格子：没有可用输入的一律带 no-data 样式 */
function statCell(value: string) {
  return value === NO_DATA_LABEL ? <NoData /> : value;
}

function costPerGBText(value: number | null, currency: Currency): string {
  if (value === null) return NO_DATA_LABEL;
  // 只在显示时取一次整：先取 4 位再取 3 位会两次进位（0.11548 → 0.1155 → 0.116，正确是 0.115）
  return currency === "CNY" ? formatCostPerGB(value) : `${formatMoney(value, currency, 3)}/GB`;
}

/**
 * 按计费类别分行统计，不同币种也分开成行。
 * 独享 / 定制套餐（tier 为 custom）不进各计费类别的常规行：按 2026-11-24 的资料，10 个定制档月付 ¥550–¥999，
 * 混进去会把月付行的中位数从 ¥50 抬到 ¥71.50、最高价抬到常规月付里没有的 ¥999（审计 CA-15、复核 R2-09）。
 * 它们按计费类别单独成行，排在全部常规行之后；资料面排名同样不计入定制套餐。
 */
export function buildPriceStatRows(plans: PlanView[]): PriceStatRow[] {
  const rows: PriceStatRow[] = [];
  const currencies = currenciesIn(plans);
  for (const custom of [false, true]) {
    for (const kind of PLAN_KIND_ORDER) {
      for (const currency of currencies) {
        const group = plans.filter((p) => p.kind === kind && p.currency === currency && isCustomTier(p) === custom);
        if (!group.length) continue;

        const prices = finite(group.map((p) => p.price));
        const priceMedian = median(prices);
        const monthlyMedian = median(finite(group.map((p) => p.monthlyEquivalent)));
        const perGBMedian = median(finite(group.map((p) => p.costPerGB)));

        rows.push({
          key: `${custom ? "custom-" : ""}${kind}-${currency}`,
          label: statRowLabel(kind, currency, custom),
          custom,
          count: group.length,
          min: prices.length ? formatMoney(Math.min(...prices), currency) : NO_DATA_LABEL,
          mid: priceMedian === null ? NO_DATA_LABEL : formatMoney(round2(priceMedian), currency),
          max: prices.length ? formatMoney(Math.max(...prices), currency) : NO_DATA_LABEL,
          // 一次性类别没有月数，不存在折算月价，显示为“不适用”而不是 0
          monthly: isOneOffKind(kind) ? "不适用" : monthlyMedian === null ? NO_DATA_LABEL : formatMoney(round2(monthlyMedian), currency),
          perGB: costPerGBText(perGBMedian, currency),
        });
      }
    }
  }
  return rows;
}

/** 表格下方的说明；有独享 / 定制行时写明它们不在常规行里 */
export function planPriceStatsCaption(rows: Pick<PriceStatRow, "custom">[]): string {
  const base = "统计只包含已核实的套餐，数值随资料更新自动变化";
  return rows.some((r) => r.custom)
    ? `${base}。月付等各计费类别的行不含独享 / 定制套餐，这类套餐单列在表格最后，不和常规套餐一起算中位数与最高价`
    : base;
}

/** 站内已核实套餐的价格分布：每个有套餐的类别一行，类别之间不合并统计；独享 / 定制套餐单独成行 */
export function PlanPriceStats() {
  const plans = getAllPlanViews().filter((p) => !p.isExample && p.dataStatus === "verified");
  const rows = buildPriceStatRows(plans);
  if (!rows.length) return <EmptyBlock />;

  return (
    <figure className="my-6">
      <div className="table-wrap">
        <table className="data-table">
          <caption className="sr-only">
            本站已核实套餐按计费类别的价格分布{rows.some((r) => r.custom) ? "，独享 / 定制套餐单列在最后" : ""}
          </caption>
          <thead>
            <tr>
              <th scope="col">套餐类别</th>
              <th scope="col" className="num">已核实套餐数</th>
              <th scope="col" className="num">实际付款金额 最低</th>
              <th scope="col" className="num">实际付款金额 中位数</th>
              <th scope="col" className="num">实际付款金额 最高</th>
              <th scope="col" className="num">折算月价中位数</th>
              <th scope="col" className="num">每 GB 成本中位数</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="whitespace-nowrap">{r.label}</td>
                <td className="num">{r.count}</td>
                <td className="num">{statCell(r.min)}</td>
                <td className="num">{statCell(r.mid)}</td>
                <td className="num">{statCell(r.max)}</td>
                <td className="num">{statCell(r.monthly)}</td>
                <td className="num">{statCell(r.perGB)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={SCROLL_HINT_CLASS}>可左右滑动查看全部列</p>
      <figcaption className={CAPTION_CLASS}>{planPriceStatsCaption(rows)}</figcaption>
    </figure>
  );
}
