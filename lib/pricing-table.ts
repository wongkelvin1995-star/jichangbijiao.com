/**
 * 套餐价格表的精简数据（审计 PF-01）：服务端把 PlanView[] 编码成「品牌表 + 备注表 + 每个套餐一个定长元组」，
 * 客户端解码一次；筛选、排序和单元格文案也放在这里，/pricing/、品牌页的套餐表与首页的价格预览共用同一份。
 * 纯模块：不读文件、不依赖服务端，客户端组件与测试都可以直接使用。
 * 数值原样取自 PlanView，不重新计算：billingLabel、months 用 lib/format.ts 的同一张表按计费周期取回，与 toPlanView 一致。
 */
import { BILLING_CYCLE_LABEL, BILLING_CYCLE_MONTHS, BILLING_CYCLE_ORDER, formatGB, NO_DATA_LABEL, validityLabel } from "./format";
import { TRAFFIC_PENDING_TAG, trafficPendingOf } from "./traffic-pending";
import type { BillingCycle, Currency, Plan, VerificationStatus } from "./types";
import type { PlanView } from "./view-models";

/**
 * 价格表分批显示的行数。分批只在卡片排版里生效，表格排版始终显示全部行（服务端 HTML 里也是全部行，没有 hidden）：
 *  - initial：卡片排版先显示的个数；step：每点一次「再显示」多显示的个数；
 *  - threshold：结果不超过这个数时不分批，全部显示；compact：首页精简版固定显示的行数。
 */
export const PRICING_TABLE_ROWS = { initial: 20, step: 40, threshold: 40, compact: 8 } as const;

/** 品牌页「全部套餐」：套餐多于 threshold 个时，卡片排版先显示 initial 个，其余用「再显示 / 显示全部」展开 */
export const BRAND_PLAN_ROWS = { initial: 10, threshold: 12 } as const;

/** 套餐备注里品牌对速度、稳定性的说法（审计 CD-04）：出现时价格表下方要注明这是品牌自述、本站未实测 */
export const CLAIM_NOTE_PATTERN = /不限速|不降速|高峰|稳定|Mbps|Gbps/;

/**
 * CLAIM_NOTE_PATTERN 命中时，价格表下方的说明（表格、卡片两种排版都显示）。
 * 用页面上的字段名「说明」（表头与卡片的「说明：」），不写数据字段名「备注」（审计 C-R2-09）。
 * 举的两个例子必须是现有套餐说明里真的有的写法：2026-11-26 删掉「晚高峰不限速」「高峰不降速」以后改成现在这两个（审计 CD-04，tests/brand-data-checks.test.ts 核对）
 */
export const CLAIM_NOTES_DISCLAIMER = "说明里的速度与稳定性说法（例如“不限速”“最大带宽 1000 Mbps”）来自品牌方的套餐说明，属于品牌自述，本站未实测。";

export type PlanTier = NonNullable<Plan["tier"]>;

/** 一个套餐一个定长元组；位置改了要同步改 encode / decode 和 tests/pricing-table.test.ts */
export type PricingRowTuple = [
  brand: number,
  name: string,
  billingCycle: BillingCycle,
  price: number,
  currency: Currency,
  trafficGB: number | null,
  trafficPeriod: Plan["trafficPeriod"],
  deviceLimit: number | "unlimited" | null,
  validityDays: number | "never" | null,
  tier: Plan["tier"],
  note: number | null,
  dataStatus: VerificationStatus,
  verifiedAt: string | null,
  monthlyEquivalent: number | null,
  trafficSort: number | null,
  costPerGB: number | null,
  isExample: 0 | 1,
];

export interface PricingTableData {
  v: 1;
  /** [id, 名称, slug]，已按品牌下拉的顺序排好：displayOrder，没有的排最后，再按名称 */
  brands: [id: string, name: string, slug: string][];
  /** 去重后的套餐备注，元组里存下标 */
  notes: string[];
  /** 与传入的 PlanView[] 同序；排序是稳定排序，并列时靠这个顺序 */
  rows: PricingRowTuple[];
  /** 是否有备注写了品牌对速度、稳定性的说法（CLAIM_NOTE_PATTERN） */
  claimNotes: boolean;
}

export interface PricingRow {
  /** 在原始数据里的下标，也用作 React key */
  i: number;
  brandId: string;
  brandName: string;
  brandSlug: string;
  name: string;
  billingCycle: BillingCycle;
  billingLabel: string;
  months: number | null;
  price: number;
  currency: Currency;
  trafficGB: number | null;
  trafficPeriod: Plan["trafficPeriod"];
  deviceLimit: number | "unlimited" | null;
  validityDays: number | "never" | null;
  tier: Plan["tier"];
  note: string | null;
  dataStatus: VerificationStatus;
  verifiedAt: string | null;
  monthlyEquivalent: number | null;
  /** 「流量 多→少」排序用：每月流量，没有时用周期总流量（与改版前相同） */
  trafficSort: number | null;
  costPerGB: number | null;
  isExample: boolean;
}

export function encodePricingTable(plans: readonly PlanView[]): PricingTableData {
  const meta = new Map<string, { name: string; slug: string; order: number | null }>();
  for (const p of plans) if (!meta.has(p.brandId)) meta.set(p.brandId, { name: p.brandName, slug: p.brandSlug, order: p.brandOrder });
  const brands = [...meta.entries()]
    .sort((a, b) => (a[1].order ?? Infinity) - (b[1].order ?? Infinity) || a[1].name.localeCompare(b[1].name, "zh-CN"))
    .map(([id, m]): [string, string, string] => [id, m.name, m.slug]);
  const brandIndex = new Map(brands.map(([id], k) => [id, k]));
  const notes: string[] = [];
  const noteIndex = new Map<string, number>();
  const rows = plans.map((p): PricingRowTuple => {
    let note: number | null = null;
    if (p.notes !== null) {
      note = noteIndex.get(p.notes) ?? notes.push(p.notes) - 1;
      noteIndex.set(p.notes, note);
    }
    return [
      brandIndex.get(p.brandId) as number,
      p.name,
      p.billingCycle,
      p.price,
      p.currency,
      p.trafficGB,
      p.trafficPeriod,
      p.deviceLimit,
      p.validityDays,
      p.tier,
      note,
      p.dataStatus,
      p.verifiedAt,
      p.monthlyEquivalent,
      p.monthlyTrafficGB ?? p.totalTrafficGB,
      p.costPerGB,
      p.isExample ? 1 : 0,
    ];
  });
  return { v: 1, brands, notes, rows, claimNotes: notes.some((n) => CLAIM_NOTE_PATTERN.test(n)) };
}

export function decodePricingTable(d: PricingTableData): PricingRow[] {
  return d.rows.map((t, i) => {
    const [brandId, brandName, brandSlug] = d.brands[t[0]];
    return {
      i,
      brandId,
      brandName,
      brandSlug,
      name: t[1],
      billingCycle: t[2],
      billingLabel: BILLING_CYCLE_LABEL[t[2]],
      months: BILLING_CYCLE_MONTHS[t[2]],
      price: t[3],
      currency: t[4],
      trafficGB: t[5],
      trafficPeriod: t[6],
      deviceLimit: t[7],
      validityDays: t[8],
      tier: t[9],
      note: t[10] === null ? null : d.notes[t[10]],
      dataStatus: t[11],
      verifiedAt: t[12],
      monthlyEquivalent: t[13],
      trafficSort: t[14],
      costPerGB: t[15],
      isExample: t[16] === 1,
    };
  });
}

export type PricingSort = "monthly-asc" | "monthly-desc" | "gb-asc" | "price-asc" | "traffic-desc";

export interface PricingFilters {
  cycle: BillingCycle | "all";
  tier: PlanTier | "all";
  brand: string;
  verifiedOnly: boolean;
  sort: PricingSort;
}

export const DEFAULT_PRICING_FILTERS: PricingFilters = { cycle: "all", tier: "all", brand: "all", verifiedOnly: false, sort: "monthly-asc" };

const inf = (v: number | null, dir: 1 | -1) => (v === null ? (dir === 1 ? Infinity : -Infinity) : v);
const cycleRank = (c: BillingCycle) => BILLING_CYCLE_ORDER.indexOf(c);

/** 与改版前 PricingTable.tsx:64-83 相同的筛选与排序；Array.prototype.sort 是稳定排序，并列时保持数据原顺序 */
export function filterAndSortPricingRows(all: readonly PricingRow[], f: PricingFilters): PricingRow[] {
  const list = all.filter(
    (r) =>
      (f.cycle === "all" || r.billingCycle === f.cycle) &&
      (f.tier === "all" || r.tier === f.tier) &&
      (f.brand === "all" || r.brandId === f.brand) &&
      (!f.verifiedOnly || r.dataStatus === "verified"),
  );
  switch (f.sort) {
    case "monthly-asc":
      return list.sort((a, b) => inf(a.monthlyEquivalent, 1) - inf(b.monthlyEquivalent, 1) || cycleRank(a.billingCycle) - cycleRank(b.billingCycle));
    case "monthly-desc":
      return list.sort((a, b) => inf(b.monthlyEquivalent, -1) - inf(a.monthlyEquivalent, -1));
    case "gb-asc":
      return list.sort((a, b) => inf(a.costPerGB, 1) - inf(b.costPerGB, 1));
    case "price-asc":
      return list.sort((a, b) => a.price - b.price);
    case "traffic-desc":
      return list.sort((a, b) => inf(b.trafficSort, -1) - inf(a.trafficSort, -1));
  }
}

/**
 * 流量：每月重置写「/月」，按周期写「/周期」，一次性流量包写「（一次性）」，不把一次性流量写成每月。
 * 套餐说明写着「官方标注 X TB，按 N GB 录入，…待确认」的，后面再标「（换算待确认）」：数值照录入值显示，换算口径待站长确认（审计 CD-13）
 */
export function trafficLabel(r: Pick<PricingRow, "trafficGB" | "trafficPeriod"> & { note?: string | null }): string {
  if (r.trafficGB === null) return NO_DATA_LABEL;
  const pending = trafficPendingOf(r.note) ? `（${TRAFFIC_PENDING_TAG}）` : "";
  if (r.trafficPeriod === "monthly") return `${formatGB(r.trafficGB)}/月${pending}`;
  if (r.trafficPeriod === "per_cycle") return `${formatGB(r.trafficGB)}/周期${pending}`;
  return `${formatGB(r.trafficGB)}（一次性）${pending}`;
}

/** 实际付款周期，例如「年付 · 12 个月」「一次性 · 流量不过期」 */
export function periodLabel(r: Pick<PricingRow, "billingCycle" | "billingLabel" | "months" | "validityDays">): string {
  if (r.billingCycle === "one_time") return r.validityDays ? `一次性 · ${validityLabel(r.validityDays)}` : "一次性";
  return `${r.billingLabel} · ${r.months} 个月`;
}
