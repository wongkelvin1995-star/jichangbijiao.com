/**
 * 价格榜（/ranking/ 的「套餐价格排行榜」）交给客户端的紧凑载荷。
 *
 * 为什么不直接传 PlanView：PriceBoard 是客户端组件，它的 props 会原样写进页面 HTML 里的 RSC 数据。
 * 原来传的是全部套餐的完整 PlanView 对象（约 197.8 KB）：每一行都重复品牌名、slug 和收录顺序，
 * 同样的备注一再出现，还带着价格榜根本不读的字段（套餐 id、brandId、计费周期原值、流量额度、设备数、限速、档位、演示标记）。
 * 这里改成三部分：品牌表（每个品牌一项）、去重后的备注表、每个套餐一行定长元组，约 37 KB。
 *
 * 规则：
 *  - 只换编码，不改数值：折算月价、每月流量、总流量、每 GB 成本与套餐类别都是服务端 toPlanView 算好的原值，
 *    客户端解码后直接显示，不自己推导任何数字；
 *  - 套餐保持传入的顺序；key 是套餐在载荷里的位置，只用作 React key；
 *  - 只有类型导入：客户端组件可以直接引用（lib/view-models.ts 是服务端模块，这里只取它的类型）。
 */
import type { Currency, PlanKind, VerificationStatus } from "./types";
import type { PlanView } from "./view-models";

/** 价格榜一行用到的字段；key 是在载荷里的位置，作 React key */
export interface PriceBoardPlan
  extends Pick<
    PlanView,
    | "brandName"
    | "brandSlug"
    | "brandOrder"
    | "name"
    | "billingLabel"
    | "price"
    | "currency"
    | "validityDays"
    | "notes"
    | "dataStatus"
    | "verifiedAt"
    | "months"
    | "monthlyEquivalent"
    | "monthlyTrafficGB"
    | "totalTrafficGB"
    | "costPerGB"
    | "kind"
  > {
  key: number;
}

/** 列顺序固定；改列要同时改 encode 与 decode（有往返测试） */
export type PriceBoardRow = [
  brand: number,
  name: string,
  billingLabel: string,
  price: number,
  currency: Currency,
  validityDays: PlanView["validityDays"],
  /** 备注在 notes 表里的位置；-1 表示没有备注 */
  note: number,
  dataStatus: VerificationStatus,
  verifiedAt: string | null,
  months: number | null,
  monthlyEquivalent: number | null,
  monthlyTrafficGB: number | null,
  totalTrafficGB: number | null,
  costPerGB: number | null,
  kind: PlanKind,
];

export interface PriceBoardData {
  /** 每个品牌一项：[名称, slug, 收录顺序]，按第一次出现的先后排列 */
  brands: [name: string, slug: string, order: number | null][];
  /** 去重后的备注原文，按第一次出现的先后排列 */
  notes: string[];
  rows: PriceBoardRow[];
}

/** 服务端：把套餐视图编码成价格榜载荷。品牌按 brandId 去重，备注按原文去重，行的顺序与传入顺序一致 */
export function encodePriceBoard(plans: readonly PlanView[]): PriceBoardData {
  const brands: PriceBoardData["brands"] = [];
  const brandIndex = new Map<string, number>();
  const notes: string[] = [];
  const noteIndex = new Map<string, number>();
  const rows: PriceBoardRow[] = [];

  for (const p of plans) {
    let brand = brandIndex.get(p.brandId);
    if (brand === undefined) {
      brand = brands.length;
      brandIndex.set(p.brandId, brand);
      brands.push([p.brandName, p.brandSlug, p.brandOrder]);
    }

    let note = -1;
    if (p.notes !== null) {
      const seen = noteIndex.get(p.notes);
      if (seen === undefined) {
        note = notes.length;
        noteIndex.set(p.notes, note);
        notes.push(p.notes);
      } else {
        note = seen;
      }
    }

    rows.push([
      brand,
      p.name,
      p.billingLabel,
      p.price,
      p.currency,
      p.validityDays,
      note,
      p.dataStatus,
      p.verifiedAt,
      p.months,
      p.monthlyEquivalent,
      p.monthlyTrafficGB,
      p.totalTrafficGB,
      p.costPerGB,
      p.kind,
    ]);
  }

  return { brands, notes, rows };
}

/** 客户端：还原成价格榜逐行渲染用的对象，字段值与编码前的 PlanView 完全相同 */
export function decodePriceBoard(data: PriceBoardData): PriceBoardPlan[] {
  return data.rows.map((row, key) => {
    const [brand, name, billingLabel, price, currency, validityDays, note, dataStatus, verifiedAt, months, monthlyEquivalent, monthlyTrafficGB, totalTrafficGB, costPerGB, kind] =
      row;
    const [brandName, brandSlug, brandOrder] = data.brands[brand];
    return {
      key,
      brandName,
      brandSlug,
      brandOrder,
      name,
      billingLabel,
      price,
      currency,
      validityDays,
      notes: note < 0 ? null : data.notes[note],
      dataStatus,
      verifiedAt,
      months,
      monthlyEquivalent,
      monthlyTrafficGB,
      totalTrafficGB,
      costPerGB,
      kind,
    };
  });
}
