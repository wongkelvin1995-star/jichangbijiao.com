/**
 * 两个品牌对比页用的文字整理：价格拆解、关键差异、选择参考、逐项对照。
 *
 * 全部内容由 CompareBrand / ComparePlan（lib/compare-brand.ts，是 BrandSummary / PlanView 的子集）里的结构化数据推导，
 * 纯函数，不读文件、不依赖服务端，客户端组件与测试都可以直接使用；传入完整的 BrandSummary 结果相同。
 *
 * 三条规则：
 *  1. 只陈述资料上的差异，不对速度、延迟、稳定性下结论，也不判断哪一家更值得选。
 *  2. 任何一方缺数据时给出“数据不足”，缺失的一方显示 暂无可核实数据，不用猜测值补位，缺失值不当成 0。
 *  3. 不同计费类别的套餐不合并比较；长周期套餐的折算月均只是换算值，始终和一次付款金额一起出现。
 */
import { BRAND_TAG_LABEL } from "./brand-tags";
import {
  CLIENT_PLATFORM_LABEL,
  NO_DATA_LABEL,
  TEST_CONDUCTOR_LABEL,
  VERIFICATION_LABEL,
  deviceLimitLabel,
  formatDate,
  formatGB,
  nodeCountLabel,
} from "./format";
import { PLAN_KIND_LABEL, PLAN_KIND_ORDER, isOneOffKind } from "./price-board";
import { formatCostPerGB, round2 } from "./pricing";
import { regionLabel } from "./regions";
import { FIELD_TEST_POLICY } from "./scoring";
import type { Currency, PlanKind } from "./types";
import type { CompareBrand, ComparePlan } from "./compare-brand";

/* ------------------------------------------------------------------ */
/* 通用小工具                                                           */
/* ------------------------------------------------------------------ */

/** 只有有限数字才算有读数；null、undefined、NaN 都按“暂无数据”处理 */
function known(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** 去掉空白项与重复项；缺失或清理后为空的列表返回 null（按暂无可核实数据处理） */
function clean<T extends string>(values: readonly T[] | null | undefined): T[] | null {
  if (!Array.isArray(values)) return null;
  const out = [...new Set(values.map((v) => v.trim() as T).filter((v) => v !== ""))];
  return out.length ? out : null;
}

function onlyIn<T>(xs: readonly T[], ys: readonly T[]): T[] {
  const set = new Set(ys);
  return xs.filter((x) => !set.has(x));
}

function sameSet<T>(xs: readonly T[], ys: readonly T[]): boolean {
  return xs.length === ys.length && onlyIn(xs, ys).length === 0;
}

const LIST_SEP = "、";

/** 金额：不带多余的尾零（¥20、¥8.25） */
export function compactMoney(value: number, currency: Currency = "CNY"): string {
  const symbol = currency === "USD" ? "US$" : "¥";
  return `${symbol}${String(round2(value))}`;
}

function planCurrency(brand: CompareBrand, planId: string): Currency {
  return brand.plans.find((p) => p.id === planId)?.currency ?? "CNY";
}

/** 缺数据的是哪一方：两家都缺时写“两家” */
function whoLacks(a: CompareBrand, b: CompareBrand, aMissing: boolean, bMissing: boolean): string {
  if (aMissing && bMissing) return "两家";
  return aMissing ? a.name : b.name;
}

/** 段落收尾：没有句末标点时补一个句号 */
function para(text: string): string {
  const t = text.trim();
  return /[。！？]$/.test(t) ? t : `${t}。`;
}

function trafficRangeText(range: { min: number; max: number }): string {
  return range.min === range.max ? formatGB(range.min) : `${formatGB(range.min)} – ${formatGB(range.max)}`;
}

function regionNames(codes: readonly string[]): string {
  return codes.map((c) => regionLabel(c)).join(LIST_SEP);
}

function platformNames(platforms: readonly (keyof typeof CLIENT_PLATFORM_LABEL)[]): string {
  return platforms.map((p) => CLIENT_PLATFORM_LABEL[p] ?? p).join(LIST_SEP);
}

function kindNames(kinds: readonly PlanKind[]): string {
  return kinds.map((k) => PLAN_KIND_LABEL[k] ?? k).join(LIST_SEP);
}

/** “A 另有：x、y；B 另有：z”；两边都没有独有项时返回 null */
function uniqueNote(a: CompareBrand, b: CompareBrand, onlyA: string, onlyB: string): string | null {
  const parts: string[] = [];
  if (onlyA) parts.push(`${a.name} 另有：${onlyA}`);
  if (onlyB) parts.push(`${b.name} 另有：${onlyB}`);
  return parts.length ? parts.join("；") : null;
}

/* ------------------------------------------------------------------ */
/* 价格拆解                                                             */
/* ------------------------------------------------------------------ */

export interface PriceBreakdown {
  planId: string;
  planName: string;
  kind: PlanKind;
  kindLabel: string;
  /** 月付、年付… */
  cycleLabel: string;
  /** 计费周期月数；一次性类别为 null */
  months: number | null;
  /** 一次性实际付款金额 */
  payOnce: number;
  currency: Currency;
  /** 每月实际付款金额：只有月付套餐才有 */
  monthlyActual: number | null;
  /** 折算月均，仅周期套餐；一次性类别为 null */
  monthlyEquivalent: number | null;
  trafficRule: "monthly_reset" | "one_off_total" | "unknown";
  monthlyTrafficGB: number | null;
  totalTrafficGB: number | null;
  costPerGB: number | null;
  /** 每 GB 成本的算式，与数值的计算方式一致；没有数值时为 null */
  costPerGBFormula: string | null;
  /** 一句话说明这个套餐怎么付款 */
  sentence: string;
}

function trafficRuleOf(p: ComparePlan): PriceBreakdown["trafficRule"] {
  if (known(p.trafficGB) === null) return "unknown";
  // per_cycle：整个周期共用一份流量，按一次性总量处理
  return p.trafficPeriod === "monthly" ? "monthly_reset" : "one_off_total";
}

function costFormulaOf(p: ComparePlan, months: number | null, totalTrafficGB: number | null, costPerGB: number | null): string | null {
  if (costPerGB === null || totalTrafficGB === null) return null;
  const pay = compactMoney(p.price, p.currency);
  const perMonth = known(p.trafficGB);
  if (p.trafficPeriod === "monthly" && perMonth !== null && months !== null && months > 1) {
    return `${pay} ÷（${perMonth} GB × ${months} 个月）`;
  }
  return `${pay} ÷ ${totalTrafficGB} GB`;
}

function sentenceOf(p: ComparePlan, monthlyEquivalent: number | null, totalTrafficGB: number | null): string {
  const pay = compactMoney(p.price, p.currency);
  if (isOneOffKind(p.kind)) {
    const traffic = totalTrafficGB ?? known(p.trafficGB);
    const head = `一次付款 ${pay}，${traffic !== null ? `流量 ${formatGB(traffic)}` : `流量${NO_DATA_LABEL}`}`;
    if (p.kind === "non_expiring") return `${head}，官方说明流量不过期`;
    if (typeof p.validityDays === "number") return `${head}，有效期 ${p.validityDays} 天`;
    return `${head}，有效期${NO_DATA_LABEL}`;
  }
  if (p.kind === "monthly") return `月付，每月付款 ${pay}`;
  const converted = monthlyEquivalent !== null ? `，折算 ${compactMoney(monthlyEquivalent, p.currency)}/月` : "";
  return `${p.billingLabel}，一次付款 ${pay}${converted}，不能按月单买`;
}

/** 把一个套餐拆成“实际付多少、折算多少、流量怎么算、每 GB 多少钱”。数值直接取自 ComparePlan，不重新估算 */
export function breakdownPlan(p: ComparePlan): PriceBreakdown {
  const oneOff = isOneOffKind(p.kind);
  const months = oneOff ? null : known(p.months);
  const monthlyEquivalent = oneOff ? null : known(p.monthlyEquivalent);
  const totalTrafficGB = known(p.totalTrafficGB);
  const costPerGB = known(p.costPerGB);
  return {
    planId: p.id,
    planName: p.name,
    kind: p.kind,
    kindLabel: PLAN_KIND_LABEL[p.kind],
    cycleLabel: p.billingLabel,
    months,
    payOnce: p.price,
    currency: p.currency,
    monthlyActual: p.kind === "monthly" ? p.price : null,
    monthlyEquivalent,
    trafficRule: trafficRuleOf(p),
    monthlyTrafficGB: known(p.monthlyTrafficGB),
    totalTrafficGB,
    costPerGB,
    costPerGBFormula: costFormulaOf(p, months, totalTrafficGB, costPerGB),
    sentence: sentenceOf(p, monthlyEquivalent, totalTrafficGB),
  };
}

export interface KindComparison {
  kind: PlanKind;
  label: string;
  a: PriceBreakdown[];
  b: PriceBreakdown[];
  aLowest: PriceBreakdown | null;
  bLowest: PriceBreakdown | null;
}

function breakdownsOfKind(brand: CompareBrand, kind: PlanKind): PriceBreakdown[] {
  return brand.plans
    .filter((p) => p.kind === kind)
    .map(breakdownPlan)
    .sort((x, y) => x.payOnce - y.payOnce || x.planName.localeCompare(y.planName, "zh-CN"));
}

/**
 * 按套餐类别并排列出两家的套餐：两家至少有一家有的类别各占一项，顺序同 PLAN_KIND_ORDER。
 * 每个类别内按一次付款金额从低到高排列；不同类别从不合并。
 */
export function comparePlansByKind(a: CompareBrand, b: CompareBrand): KindComparison[] {
  const out: KindComparison[] = [];
  for (const kind of PLAN_KIND_ORDER) {
    const listA = breakdownsOfKind(a, kind);
    const listB = breakdownsOfKind(b, kind);
    if (!listA.length && !listB.length) continue;
    out.push({ kind, label: PLAN_KIND_LABEL[kind], a: listA, b: listB, aLowest: listA[0] ?? null, bLowest: listB[0] ?? null });
  }
  return out;
}

export type PlanSort = "price-asc" | "price-desc" | "traffic-desc" | "traffic-asc";

export const PLAN_SORT_LABEL: Record<PlanSort, string> = {
  "price-asc": "实际付款 从低到高",
  "price-desc": "实际付款 从高到低",
  "traffic-desc": "流量 从多到少",
  "traffic-asc": "流量 从少到多",
};

/** 流量排序用的值：一次性类别看总流量，周期套餐看每月流量；缺失为 null */
function trafficMetric(x: PriceBreakdown): number | null {
  return known(isOneOffKind(x.kind) ? x.totalTrafficGB : x.monthlyTrafficGB);
}

/** 排序后的新数组，不改动传入的数组。流量缺失的套餐在两个方向上都排在最后；值相同的保持传入顺序 */
export function sortBreakdowns(list: PriceBreakdown[], sort: PlanSort): PriceBreakdown[] {
  const copy = [...list];
  if (sort === "price-asc") return copy.sort((x, y) => x.payOnce - y.payOnce);
  if (sort === "price-desc") return copy.sort((x, y) => y.payOnce - x.payOnce);
  const direction = sort === "traffic-desc" ? -1 : 1;
  return copy.sort((x, y) => {
    const mx = trafficMetric(x);
    const my = trafficMetric(y);
    if (mx === null && my === null) return 0;
    if (mx === null) return 1;
    if (my === null) return -1;
    return direction * (mx - my);
  });
}

/* ------------------------------------------------------------------ */
/* 关键差异                                                             */
/* ------------------------------------------------------------------ */

export type DiffState = "same" | "different" | "insufficient";

export interface DiffItem {
  id: "price" | "traffic" | "devices" | "regions" | "plan_kinds" | "clients";
  label: string;
  state: DiffState;
  a: string;
  b: string;
  note: string;
}

export const DIFF_STATE_LABEL: Record<DiffState, string> = {
  same: "相同",
  different: "有差异",
  insufficient: "数据不足",
};

function monthlyPriceText(brand: CompareBrand): string {
  const plan = brand.lowestMonthlyPlan;
  if (plan) return `月付 ${compactMoney(plan.price, planCurrency(brand, plan.planId))} 起（${plan.planName}）`;
  return brand.planCount > 0 || brand.plans.length > 0 ? "暂无月付套餐" : NO_DATA_LABEL;
}

function convertedMonthlyText(brand: CompareBrand): string | null {
  const lowest = brand.lowestMonthly;
  if (!lowest) return null;
  return `${compactMoney(lowest.value, planCurrency(brand, lowest.planId))}（${lowest.billingLabel}）`;
}

function priceDiff(a: CompareBrand, b: CompareBrand): DiffItem {
  const pa = a.lowestMonthlyPlan;
  const pb = b.lowestMonthlyPlan;
  const base = { id: "price" as const, label: "价格差异", a: monthlyPriceText(a), b: monthlyPriceText(b) };

  if (pa && pb) {
    const ca = planCurrency(a, pa.planId);
    const cb = planCurrency(b, pb.planId);
    if (ca !== cb) return { ...base, state: "different", note: "两家标价的货币不同，金额不能直接相减" };
    if (pa.price === pb.price) return { ...base, state: "same", note: "月付起步价相同" };
    return { ...base, state: "different", note: `月付起步价相差 ${compactMoney(Math.abs(pa.price - pb.price), ca)}` };
  }

  const head = !pa && !pb ? "两家都没有月付套餐，不能比较月付价格" : "有一方没有月付套餐，不能直接比较月付价格";
  const ea = convertedMonthlyText(a);
  const eb = convertedMonthlyText(b);
  const tail =
    ea && eb ? `。折算月均的起步价分别为 ${ea}与 ${eb}，长周期的数字是换算值，需要一次付清整个周期` : "";
  return { ...base, state: "insufficient", note: `${head}${tail}` };
}

function trafficDiff(a: CompareBrand, b: CompareBrand): DiffItem {
  const ra = a.monthlyTrafficRange;
  const rb = b.monthlyTrafficRange;
  const base = {
    id: "traffic" as const,
    label: "月流量差异",
    a: ra ? trafficRangeText(ra) : NO_DATA_LABEL,
    b: rb ? trafficRangeText(rb) : NO_DATA_LABEL,
  };
  if (!ra || !rb) {
    return { ...base, state: "insufficient", note: `${whoLacks(a, b, !ra, !rb)}没有可按月换算的流量数据，不能比较每月流量` };
  }
  const hasOneOff = [...a.planKinds, ...b.planKinds].some(isOneOffKind);
  const tail = hasOneOff ? "。一次性流量包按总量计算，不在这个范围内" : "";
  if (ra.min === rb.min && ra.max === rb.max) {
    return { ...base, state: "same", note: `两家可选的每月流量范围相同${tail}` };
  }
  const maxGap = round2(Math.abs(ra.max - rb.max));
  const minGap = round2(Math.abs(ra.min - rb.min));
  const upper = maxGap > 0 ? `每月流量的上限相差 ${formatGB(maxGap)}` : "每月流量的上限相同";
  const lower = minGap > 0 ? `下限相差 ${formatGB(minGap)}` : "下限相同";
  return { ...base, state: "different", note: `${upper}，${lower}${tail}` };
}

function devicesDiff(a: CompareBrand, b: CompareBrand): DiffItem {
  const da = a.deviceLimit;
  const db = b.deviceLimit;
  const base = { id: "devices" as const, label: "设备数量差异", a: deviceLimitLabel(da), b: deviceLimitLabel(db) };
  if (da === null || db === null) {
    return { ...base, state: "insufficient", note: `${whoLacks(a, b, da === null, db === null)}的设备数量${NO_DATA_LABEL}，不能比较` };
  }
  if (da === db) return { ...base, state: "same", note: "两家的同时连接设备数量相同" };
  if (typeof da === "number" && typeof db === "number") {
    return { ...base, state: "different", note: `同时连接设备数量相差 ${Math.abs(da - db)} 台` };
  }
  const [open, capped, cap] = da === "unlimited" ? [a, b, db] : [b, a, da];
  return { ...base, state: "different", note: `${open.name}官方说明不限设备数量，${capped.name}为 ${cap} 台` };
}

function regionsSideText(regions: string[] | null, lines: string[] | null): string {
  if (!regions && !lines) return NO_DATA_LABEL;
  const regionPart = regions ? `${regions.length} 个地区：${regionNames(regions)}` : `节点地区${NO_DATA_LABEL}`;
  return `${regionPart}；线路类型：${lines ? lines.join(LIST_SEP) : NO_DATA_LABEL}`;
}

function regionsDiff(a: CompareBrand, b: CompareBrand): DiffItem {
  const ra = clean(a.regions);
  const rb = clean(b.regions);
  const la = clean(a.lineTypes);
  const lb = clean(b.lineTypes);
  const base = { id: "regions" as const, label: "线路覆盖差异", a: regionsSideText(ra, la), b: regionsSideText(rb, lb) };

  const notes: string[] = [];
  let regionsSame = false;
  if (ra && rb) {
    regionsSame = sameSet(ra, rb);
    if (regionsSame) {
      notes.push("两家列出的节点地区相同");
    } else {
      const unique = uniqueNote(a, b, regionNames(onlyIn(ra, rb)), regionNames(onlyIn(rb, ra)));
      notes.push(`列出的节点地区分别为 ${ra.length} 个与 ${rb.length} 个${unique ? `；${unique}` : ""}`);
    }
  } else {
    notes.push(`${whoLacks(a, b, !ra, !rb)}的节点地区${NO_DATA_LABEL}，不能比较覆盖范围`);
  }

  let linesSame = false;
  if (la && lb) {
    linesSame = sameSet(la, lb);
    notes.push(linesSame ? "线路类型的记载相同" : "线路类型的记载不同");
  } else {
    notes.push(`${whoLacks(a, b, !la, !lb)}的线路类型${NO_DATA_LABEL}`);
  }

  const state: DiffState = !ra || !rb || !la || !lb ? "insufficient" : regionsSame && linesSame ? "same" : "different";
  return { ...base, state, note: notes.join("。") };
}

function planKindsDiff(a: CompareBrand, b: CompareBrand): DiffItem {
  const ka = a.planKinds.length ? a.planKinds : null;
  const kb = b.planKinds.length ? b.planKinds : null;
  const base = {
    id: "plan_kinds" as const,
    label: "套餐类型差异",
    a: ka ? kindNames(ka) : NO_DATA_LABEL,
    b: kb ? kindNames(kb) : NO_DATA_LABEL,
  };
  if (!ka || !kb) {
    return { ...base, state: "insufficient", note: `${whoLacks(a, b, !ka, !kb)}没有已收录的套餐资料，不能比较套餐类型` };
  }
  const unique = uniqueNote(a, b, kindNames(onlyIn(ka, kb)), kindNames(onlyIn(kb, ka)));
  if (!unique) return { ...base, state: "same", note: "两家的套餐类型相同" };
  return { ...base, state: "different", note: unique };
}

function clientsSideText(platforms: CompareBrand["clientPlatforms"], subscription: string | null): string {
  if (!platforms && !subscription) return NO_DATA_LABEL;
  return `支持的系统：${platforms ? platformNames(platforms) : NO_DATA_LABEL}；订阅链接：${subscription ?? NO_DATA_LABEL}`;
}

function clientsDiff(a: CompareBrand, b: CompareBrand): DiffItem {
  const pa = clean(a.clientPlatforms);
  const pb = clean(b.clientPlatforms);
  const sa = a.subscriptionLabel?.trim() || null;
  const sb = b.subscriptionLabel?.trim() || null;
  const base = { id: "clients" as const, label: "客户端兼容差异", a: clientsSideText(pa, sa), b: clientsSideText(pb, sb) };

  const notes: string[] = [];
  let platformsSame = false;
  if (pa && pb) {
    const unique = uniqueNote(a, b, platformNames(onlyIn(pa, pb)), platformNames(onlyIn(pb, pa)));
    platformsSame = unique === null;
    notes.push(unique ?? "两家支持的系统相同");
  } else {
    notes.push(`${whoLacks(a, b, !pa, !pb)}支持的系统${NO_DATA_LABEL}`);
  }

  let subscriptionSame = false;
  if (sa && sb) {
    subscriptionSame = sa === sb;
    notes.push(subscriptionSame ? "订阅链接政策相同" : "订阅链接政策不同");
  } else {
    notes.push(`${whoLacks(a, b, !sa, !sb)}的订阅链接政策${NO_DATA_LABEL}`);
  }

  const state: DiffState = !pa || !pb || !sa || !sb ? "insufficient" : platformsSame && subscriptionSame ? "same" : "different";
  return { ...base, state, note: notes.join("。") };
}

/** 固定六项、固定顺序：价格、月流量、设备数量、线路覆盖、套餐类型、客户端兼容 */
export function buildKeyDifferences(a: CompareBrand, b: CompareBrand): DiffItem[] {
  return [priceDiff(a, b), trafficDiff(a, b), devicesDiff(a, b), regionsDiff(a, b), planKindsDiff(a, b), clientsDiff(a, b)];
}

/* ------------------------------------------------------------------ */
/* 选择参考                                                             */
/* ------------------------------------------------------------------ */

export interface GuideSection {
  id: "positioning" | "plan_structure" | "cycles" | "lines_devices" | "scenarios" | "gaps";
  title: string;
  paragraphs: string[];
}

/** 长周期折算月均的固定提醒 */
export const CONVERTED_MONTHLY_REMINDER =
  "季付、年付这类长周期套餐的折算月均只是换算值，购买时需要一次付清整个周期的费用，不能按月单买。";

/** 使用场景一节的固定说明 */
export const SCENARIO_INTRO = "以下依据套餐与资料条件整理，不是实测结论。";

function positioningParagraphs(brand: CompareBrand): string[] {
  const out: string[] = [];
  const summary = brand.summary.trim();
  out.push(summary ? para(`${brand.name}：${summary}`) : `${brand.name}的平台简介${NO_DATA_LABEL}。`);
  const claim = brand.positioning?.trim();
  if (claim) out.push(para(`品牌自述：${brand.name}称“${claim}”`));
  return out;
}

function monthlyTrafficNote(p: ComparePlan): string {
  const monthly = known(p.monthlyTrafficGB);
  if (monthly !== null) return `每月 ${formatGB(monthly)}`;
  const total = known(p.totalTrafficGB);
  return total !== null ? `共 ${formatGB(total)}` : `流量${NO_DATA_LABEL}`;
}

function planStructureParagraph(brand: CompareBrand): string {
  if (!brand.planCount && !brand.plans.length) return `${brand.name}的套餐资料${NO_DATA_LABEL}。`;
  const parts: string[] = [`${brand.name}收录 ${brand.planCount} 个套餐，其中 ${brand.verifiedPlanCount} 个已核验`];

  const monthly = brand.plans.filter((p) => p.kind === "monthly").sort((x, y) => x.price - y.price);
  if (!monthly.length) {
    parts.push("没有月付套餐");
  } else if (monthly.length === 1) {
    const only = monthly[0];
    parts.push(`月付套餐有一档，${compactMoney(only.price, only.currency)}，${monthlyTrafficNote(only)}`);
  } else {
    const low = monthly[0];
    const high = monthly[monthly.length - 1];
    parts.push(
      `月付套餐共 ${monthly.length} 档，价格从 ${compactMoney(low.price, low.currency)}（${monthlyTrafficNote(low)}）到 ${compactMoney(high.price, high.currency)}（${monthlyTrafficNote(high)}）`,
    );
  }

  const nonExpiring = brand.plans.filter((p) => p.kind === "non_expiring").length;
  const fixedTerm = brand.plans.filter((p) => p.kind === "one_time").length;
  if (!nonExpiring && !fixedTerm) {
    parts.push("没有一次性流量包");
  } else {
    if (nonExpiring) parts.push(`有 ${nonExpiring} 个官方说明流量不过期的流量包`);
    if (fixedTerm) parts.push(`有 ${fixedTerm} 个带有效期的一次性套餐`);
  }

  parts.push(
    brand.lowestCostPerGB
      ? `每 GB 成本最低的套餐是${brand.lowestCostPerGB.planName}${lowestCostPlan(brand) ? `（${lowestCostPlan(brand)?.billingLabel}）` : ""}，${formatCostPerGB(brand.lowestCostPerGB.value)}`
      : `每 GB 成本${NO_DATA_LABEL}`,
  );
  return `${parts.join("。")}。`;
}

function planStructureContrast(a: CompareBrand, b: CompareBrand): string {
  const aEmpty = !a.planCount && !a.plans.length;
  const bEmpty = !b.planCount && !b.plans.length;
  if (aEmpty || bEmpty) return `${whoLacks(a, b, aEmpty, bEmpty)}的套餐资料${NO_DATA_LABEL}，无法对照套餐结构。`;

  const head = `对照来看，${a.name}收录 ${a.planCount} 个套餐，${b.name}收录 ${b.planCount} 个`;
  const pa = a.lowestMonthlyPlan;
  const pb = b.lowestMonthlyPlan;
  if (pa && pb) {
    const ta = compactMoney(pa.price, planCurrency(a, pa.planId));
    const tb = compactMoney(pb.price, planCurrency(b, pb.planId));
    return ta === tb ? `${head}；两家都有月付套餐，起步价同为 ${ta}。` : `${head}；两家都有月付套餐，起步价分别为 ${ta} 与 ${tb}。`;
  }
  if (!pa && !pb) return `${head}；两家都没有月付套餐。`;
  const [has, lacks] = pa ? [a, b] : [b, a];
  return `${head}；只有${has.name}有月付套餐，${lacks.name}的套餐需要一次付清整个周期或一次性购买。`;
}

function linesDevicesParagraph(brand: CompareBrand): string {
  const lines = clean(brand.lineTypes);
  const regions = clean(brand.regions);
  const platforms = clean(brand.clientPlatforms);
  const protocols = clean(brand.protocols);
  const subscription = brand.subscriptionLabel?.trim() || null;
  const parts = [
    lines ? `线路类型为 ${lines.join(LIST_SEP)}` : `线路类型${NO_DATA_LABEL}`,
    regions ? `列出 ${regions.length} 个节点地区，分别是${regionNames(regions)}` : `节点地区${NO_DATA_LABEL}`,
    brand.deviceLimit !== null ? `同时连接设备为${deviceLimitLabel(brand.deviceLimit)}` : `同时连接设备数量${NO_DATA_LABEL}`,
    platforms ? `支持的系统有 ${platformNames(platforms)}` : `支持的系统${NO_DATA_LABEL}`,
    subscription ? `订阅链接政策为${subscription}` : `订阅链接政策${NO_DATA_LABEL}`,
    protocols ? `协议为 ${protocols.join(LIST_SEP)}` : `协议${NO_DATA_LABEL}`,
  ];
  return `${brand.name}的资料：${parts.join("；")}。`;
}

function scenarioParagraphs(brand: CompareBrand): string[] {
  if (!brand.review) return [`${brand.name}的品牌档案文章尚未发布，这里不给出使用场景的说明。`];
  const fit = clean(brand.review.fit);
  const notFit = clean(brand.review.notFit);
  if (!fit && !notFit) return [`${brand.name}的品牌档案文章没有列出适用情况，这里不给出使用场景的说明。`];
  const out: string[] = [];
  if (fit) out.push(para(`${brand.name}的资料更贴合：${fit.join("；")}`));
  if (notFit) out.push(para(`${brand.name}需要先确认：${notFit.join("；")}`));
  return out;
}

function gapParagraphs(brand: CompareBrand): string[] {
  const out: string[] = [];
  if (brand.speed.count === 0) {
    out.push(
      brand.fieldTests.site > 0
        ? `本站还没有公开${brand.name}的测速记录，目前只有 ${brand.fieldTests.site} 份其他类型的本站实测记录，不对速度和稳定性下结论。`
        : brand.statuses.speed.paused
          ? // 因站点口径没有记录：写口径，不写「还没有公开」——那读起来像是这家还欠着一项
            `${FIELD_TEST_POLICY.statement}，这里不对${brand.name}的速度和稳定性下结论。`
          : `本站还没有公开${brand.name}的实测记录，不对速度和稳定性下结论。`,
    );
  }
  const missing = clean(brand.statuses.profile.missing);
  if (missing) out.push(`${brand.name}的品牌资料还缺这些项目：${missing.join(LIST_SEP)}。`);
  if (!brand.planCount && !brand.plans.length) {
    out.push(`${brand.name}没有已收录的套餐资料。`);
  } else {
    const unverified = brand.planCount - brand.verifiedPlanCount;
    if (unverified > 0) out.push(`${brand.name}有 ${unverified} 个套餐尚未核验，价格与流量以官网当前页面为准。`);
  }
  if (brand.statuses.score.state !== "qualified") {
    out.push(
      brand.statuses.score.pausedDimensions > 0
        ? `实测维度暂不计分，${brand.name}的综合分暂不计算。`
        : `${brand.name}的综合评分还没有达到出分条件，暂不显示分数。`,
    );
  }
  const caution = brand.card?.caution?.trim();
  if (caution) out.push(para(`注意：${brand.name}方面，${caution}`));
  return out;
}

function externalDataParagraph(a: CompareBrand, b: CompareBrand): string | null {
  const ea = a.fieldTests.external > 0;
  const eb = b.fieldTests.external > 0;
  if (!ea && !eb) return null;
  if (ea && eb) return "两家都有品牌方提供的测速数据，本站未复测，不计入本站的测量与评分。";
  const owner = ea ? a : b;
  return `只有${owner.name}有品牌方提供的测速数据，这不代表另一方表现更差。这些数据本站未复测，不计入本站的测量与评分。`;
}

/**
 * 选择参考：固定六节。每一段都是对资料的陈述，不判断哪一家更值得选；
 * 使用场景只来自品牌档案文章的 fit / notFit，没有文章的品牌不给场景说明。
 */
export function buildSelectionGuide(a: CompareBrand, b: CompareBrand): GuideSection[] {
  const diffs = buildKeyDifferences(a, b);
  const noteOf = (id: DiffItem["id"]): string => para(diffs.find((d) => d.id === id)?.note ?? "");

  const scenarioBodies = [...scenarioParagraphs(a), ...scenarioParagraphs(b)];
  const hasScenarioAdvice = [a, b].some((x) => x.review && (clean(x.review.fit) || clean(x.review.notFit)));

  const gaps = [...gapParagraphs(a), ...gapParagraphs(b)];
  const external = externalDataParagraph(a, b);
  if (external) gaps.push(external);
  if (!gaps.length) gaps.push("按现有资料，两家在上面几项里没有缺失或待核验的项目，购买前仍以官网当前页面为准。");

  return [
    { id: "positioning", title: "两家的核心定位", paragraphs: [...positioningParagraphs(a), ...positioningParagraphs(b)] },
    {
      id: "plan_structure",
      title: "套餐结构差异",
      paragraphs: [planStructureParagraph(a), planStructureParagraph(b), planStructureContrast(a, b)],
    },
    {
      id: "cycles",
      title: "付款周期差异",
      paragraphs: [
        a.planKinds.length ? `${a.name}的套餐类型有：${kindNames(a.planKinds)}。` : `${a.name}的套餐类型${NO_DATA_LABEL}。`,
        b.planKinds.length ? `${b.name}的套餐类型有：${kindNames(b.planKinds)}。` : `${b.name}的套餐类型${NO_DATA_LABEL}。`,
        noteOf("plan_kinds"),
        CONVERTED_MONTHLY_REMINDER,
      ],
    },
    {
      id: "lines_devices",
      title: "线路与设备支持差异",
      paragraphs: [linesDevicesParagraph(a), linesDevicesParagraph(b), noteOf("regions"), noteOf("devices"), noteOf("clients")],
    },
    {
      id: "scenarios",
      title: "适合考虑的使用场景",
      paragraphs: hasScenarioAdvice ? [SCENARIO_INTRO, ...scenarioBodies] : scenarioBodies,
    },
    { id: "gaps", title: "信息不足的项目与注意事项", paragraphs: gaps },
  ];
}

/* ------------------------------------------------------------------ */
/* 逐项对照                                                             */
/* ------------------------------------------------------------------ */

export type CompareGroupId = "basics" | "pricing" | "network" | "clients" | "streaming" | "performance" | "support" | "sources";

export interface ComparedField {
  group: CompareGroupId;
  id: string;
  label: string;
  /** 可直接显示的文字；null 表示暂无可核实数据 */
  a: string | null;
  b: string | null;
  state: DiffState;
  note?: string;
}

export const COMPARE_GROUPS: { id: CompareGroupId; label: string }[] = [
  { id: "basics", label: "基础资料" },
  { id: "pricing", label: "套餐与价格" },
  { id: "network", label: "节点地区与线路" },
  { id: "clients", label: "设备与客户端" },
  { id: "streaming", label: "AI与流媒体" },
  { id: "performance", label: "测速与性能" },
  { id: "support", label: "服务支持" },
  { id: "sources", label: "数据来源" },
];

const CLAIM_PREFIX = "品牌自述：";
const EXTERNAL_NOTE = "品牌方提供的数据本站未复测，不计入本站的测量与评分";
const CONVERTED_NOTE = "长周期的折算月均是换算值，需要一次付清整个周期";

/** 每 GB 成本最低的那一档：按 planId 查出套餐，好把付款方式一起写出来；查不到就只写套餐名，不猜 */
function lowestCostPlan(x: CompareBrand): ComparePlan | undefined {
  return x.lowestCostPerGB ? x.plans.find((p) => p.id === x.lowestCostPerGB?.planId) : undefined;
}

/**
 * 「每 GB 成本最低」的括号说明，格式同折算月均那一行：最低单价往往要年付、多年付或买流量包才拿得到，
 * 写出付款方式和一次要付多少，免得读成按月付款也是这个单价。
 */
function lowestCostDetail(x: CompareBrand): string {
  const name = x.lowestCostPerGB?.planName ?? "";
  const p = lowestCostPlan(x);
  if (!p) return name;
  return p.months === null || p.months > 1 ? `${p.billingLabel}，一次付款 ${compactMoney(p.price, p.currency)}，${name}` : `${p.billingLabel}，${name}`;
}

/**
 * 实测项目在「数据不足」之外再说清原因：因为站点口径暂停而没有本站记录，不是这个品牌的资料没补齐。
 * 只要有一方是口径暂停就加这句；两边都有本站记录时不加。
 */
function pausedFieldTestNote(a: CompareBrand, b: CompareBrand): string | undefined {
  return a.statuses.speed.paused || b.statuses.speed.paused ? `${FIELD_TEST_POLICY.statement}，这一项暂不比较` : undefined;
}

function joined(values: readonly string[] | null | undefined): string | null {
  const list = clean(values);
  return list ? list.join(LIST_SEP) : null;
}

function withUnit(value: number | null | undefined, unit: string): string | null {
  const v = known(value);
  return v === null ? null : `${v}${unit}`;
}

function hasPlans(brand: CompareBrand): boolean {
  return brand.planCount > 0 || brand.plans.length > 0;
}

type FieldValue = (brand: CompareBrand) => string | null;

const FIELD_SPECS: { group: CompareGroupId; id: string; label: string; value: FieldValue; note?: (a: CompareBrand, b: CompareBrand) => string | undefined }[] = [
  // 基础资料
  { group: "basics", id: "founded", label: "成立时间", value: (x) => (x.founded?.trim() ? `品牌资料记载：${x.founded.trim()}` : null) },
  {
    group: "basics",
    id: "verification",
    label: "数据核实状态",
    value: (x) => (x.verifiedAt ? `${VERIFICATION_LABEL[x.dataStatus]}，核实日期 ${formatDate(x.verifiedAt)}` : VERIFICATION_LABEL[x.dataStatus]),
  },
  {
    group: "basics",
    id: "tags",
    label: "品牌分类",
    value: (x) => (x.tags.length ? x.tags.map((t) => BRAND_TAG_LABEL[t] ?? t).join(LIST_SEP) : null),
  },

  // 套餐与价格
  {
    group: "pricing",
    id: "monthly_price",
    label: "最低月付价格",
    value: (x) => {
      const plan = x.lowestMonthlyPlan;
      if (!plan) return hasPlans(x) ? "没有月付套餐" : null;
      const traffic = known(plan.trafficGB);
      const detail = traffic !== null ? `${plan.planName}，${formatGB(traffic)}` : plan.planName;
      return `${compactMoney(plan.price, planCurrency(x, plan.planId))}/月（${detail}）`;
    },
  },
  {
    group: "pricing",
    id: "monthly_equivalent",
    label: "折算月均最低",
    value: (x) => {
      const lowest = x.lowestMonthly;
      if (!lowest) return hasPlans(x) ? "没有可折算月均的周期套餐" : null;
      const currency = planCurrency(x, lowest.planId);
      const perMonth = `${compactMoney(lowest.value, currency)}/月`;
      return lowest.months > 1
        ? `${perMonth}（${lowest.billingLabel}，一次付款 ${compactMoney(lowest.price, currency)}，${lowest.planName}）`
        : `${perMonth}（${lowest.billingLabel}，${lowest.planName}）`;
    },
    note: (a, b) => ([a, b].some((x) => (x.lowestMonthly?.months ?? 1) > 1) ? CONVERTED_NOTE : undefined),
  },
  {
    group: "pricing",
    id: "cost_per_gb",
    label: "每 GB 成本最低",
    value: (x) => (x.lowestCostPerGB ? `${formatCostPerGB(x.lowestCostPerGB.value)}（${lowestCostDetail(x)}）` : null),
  },
  {
    group: "pricing",
    id: "monthly_traffic",
    label: "可选月流量",
    value: (x) => {
      if (x.monthlyTrafficRange) return trafficRangeText(x.monthlyTrafficRange);
      return x.plans.length > 0 && x.plans.every((p) => isOneOffKind(p.kind)) ? "只有一次性流量包，不按月计算" : null;
    },
  },
  {
    group: "pricing",
    id: "plan_count",
    label: "套餐数量与核验",
    value: (x) => (hasPlans(x) ? `${x.planCount} 个套餐，${x.verifiedPlanCount} 个已核验` : null),
  },
  { group: "pricing", id: "plan_kinds", label: "套餐类型", value: (x) => (x.planKinds.length ? kindNames(x.planKinds) : null) },

  // 节点地区与线路
  {
    group: "network",
    id: "regions",
    label: "节点地区",
    value: (x) => {
      const regions = clean(x.regions);
      return regions ? `${regions.length} 个：${regionNames(regions)}` : null;
    },
  },
  {
    group: "network",
    id: "node_count",
    label: "节点数量",
    value: (x) => (known(x.nodeCount) === null ? null : nodeCountLabel(x.nodeCount, x.nodeCountPlus)),
  },
  { group: "network", id: "line_types", label: "线路类型", value: (x) => joined(x.lineTypes) },
  { group: "network", id: "protocols", label: "协议", value: (x) => joined(x.protocols) },

  // 设备与客户端
  { group: "clients", id: "devices", label: "同时连接设备", value: (x) => (x.deviceLimit === null ? null : deviceLimitLabel(x.deviceLimit)) },
  {
    group: "clients",
    id: "platforms",
    label: "支持的系统",
    value: (x) => {
      const platforms = clean(x.clientPlatforms);
      return platforms ? platformNames(platforms) : null;
    },
  },
  { group: "clients", id: "subscription", label: "订阅链接政策", value: (x) => x.subscriptionLabel?.trim() || null },

  // AI 与流媒体
  {
    group: "streaming",
    id: "claimed_streaming",
    label: "流媒体（品牌自述）",
    value: (x) => {
      const list = joined(x.claimedStreaming);
      return list ? `${CLAIM_PREFIX}${list}` : null;
    },
  },
  {
    group: "streaming",
    id: "claimed_ai",
    label: "AI 工具（品牌自述）",
    value: (x) => {
      const list = joined(x.claimedAi);
      return list ? `${CLAIM_PREFIX}${list}` : null;
    },
  },
  {
    group: "streaming",
    id: "site_verification",
    label: "本站验证状态",
    value: (x) => (x.speed.count > 0 || x.fieldTests.site > 0 ? "见品牌页的检测记录" : "未测试"),
  },

  // 测速与性能
  {
    group: "performance",
    id: "site_tests",
    label: "本站实测记录数",
    value: (x) => {
      const parts: string[] = [];
      if (x.speed.count > 0) parts.push(`测速 ${x.speed.count} 条`);
      if (x.fieldTests.site > 0) parts.push(`其他实测 ${x.fieldTests.site} 份`);
      // 因站点口径没有记录：照实写口径，不写成这家「没有记录」
      return parts.length ? parts.join("，") : x.statuses.speed.paused ? "实测暂不提供" : "没有公开记录";
    },
  },
  { group: "performance", id: "avg_latency", label: "实测平均延迟", value: (x) => withUnit(x.speed.avgLatencyMs, " ms"), note: pausedFieldTestNote },
  { group: "performance", id: "avg_download", label: "实测平均下载", value: (x) => withUnit(x.speed.avgDownloadMbps, " Mbps"), note: pausedFieldTestNote },
  { group: "performance", id: "avg_packet_loss", label: "实测平均丢包率", value: (x) => withUnit(x.speed.avgPacketLossPct, "%"), note: pausedFieldTestNote },
  { group: "performance", id: "peak_retention", label: "晚高峰保留率", value: (x) => withUnit(x.speed.peakRetentionPct, "%"), note: pausedFieldTestNote },
  {
    group: "performance",
    id: "external_tests",
    label: "外部测速数据",
    value: (x) => (x.fieldTests.external > 0 ? `${x.fieldTests.external} 份，${TEST_CONDUCTOR_LABEL.brand}` : "没有"),
    note: (a, b) => (a.fieldTests.external > 0 || b.fieldTests.external > 0 ? EXTERNAL_NOTE : undefined),
  },

  // 服务支持
  { group: "support", id: "support_channels", label: "客服渠道", value: (x) => joined(x.supportChannels) },
  { group: "support", id: "refund", label: "退款说明", value: (x) => x.refundNote?.trim() || null },
  { group: "support", id: "payment", label: "支付方式", value: (x) => joined(x.paymentMethods) },
  {
    group: "support",
    id: "promo",
    label: "优惠码",
    value: (x) => (x.promoCode?.trim() ? `推广信息：${x.promoCode.trim()}` : "没有收录优惠码"),
  },

  // 数据来源
  { group: "sources", id: "source_count", label: "来源条数", value: (x) => (x.sourceCount > 0 ? `${x.sourceCount} 条` : null) },
  { group: "sources", id: "updated_at", label: "资料更新日期", value: (x) => (x.updatedAt ? formatDate(x.updatedAt) : null) },
  { group: "sources", id: "review", label: "深度评测", value: (x) => x.review?.title?.trim() || null },
];

/**
 * 逐项对照的文字行，按 COMPARE_GROUPS 的分组顺序排列。
 * state：任何一方为 null 是“数据不足”；两边文字相同是“相同”；否则是“有差异”。
 */
export function buildComparedFields(a: CompareBrand, b: CompareBrand): ComparedField[] {
  return FIELD_SPECS.map((spec) => {
    const va = spec.value(a);
    const vb = spec.value(b);
    const state: DiffState = va === null || vb === null ? "insufficient" : va === vb ? "same" : "different";
    const note = spec.note?.(a, b);
    const field: ComparedField = { group: spec.group, id: spec.id, label: spec.label, a: va, b: vb, state };
    if (note) field.note = note;
    return field;
  });
}

export type ComparedFieldFilter = "all" | "different" | "insufficient";

export const COMPARED_FIELD_FILTER_LABEL: Record<ComparedFieldFilter, string> = {
  all: "全部项目",
  different: "只看差异",
  insufficient: "只看数据不足",
};

/** “全部项目 / 只看差异 / 只看数据不足”切换用；返回新数组 */
export function filterComparedFields(fields: ComparedField[], filter: ComparedFieldFilter): ComparedField[] {
  return filter === "all" ? [...fields] : fields.filter((f) => f.state === filter);
}

/** 三种状态各有多少项（这里的 0 是计数，不是缺失值） */
export function countFieldStates(fields: Pick<ComparedField, "state">[]): Record<DiffState, number> {
  const counts: Record<DiffState, number> = { same: 0, different: 0, insufficient: 0 };
  for (const f of fields) counts[f.state] += 1;
  return counts;
}
