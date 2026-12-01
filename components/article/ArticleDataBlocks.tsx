import type { ReactNode } from "react";

import {
  articleFigures,
  BRAND_PROFILE_COLUMNS,
  brandProfileText,
  budgetFacts,
  cycleDiscountStats,
  deviceRouterFacts,
  gbRange,
  isArticleFigureName,
  MONTHLY_FLOOR_BAND_YUAN,
  monthlyPlanPicks,
  parseProfileColumns,
  percent1,
  usageCostExample,
  yuan,
  yuanRange,
  type ArticleFigureName,
  type LivePlan,
  type UsageCostRow,
} from "@/lib/article-data";
import { joinCjk } from "@/lib/cjk-spacing";
import { getBrands, getPlans } from "@/lib/data";
import { NO_DATA_LABEL } from "@/lib/format";
import { formatCostPerGB } from "@/lib/pricing";
import { externalRecordLinks } from "@/lib/record-links";
import { TRAFFIC_PENDING_TAG, trafficPendingOf } from "@/lib/traffic-pending";
import type { Brand, Plan } from "@/lib/types";

// 审计 PF-02：正文表格里的站内链接只在悬停、聚焦或触摸时预取
import { IntentLink } from "../layout/IntentLink";

/**
 * 指南正文里的数据组件（服务端组件；审计 CB-05、CB-12、CB-13、CA-06、CB-17，复核 R2-10）。
 * 数字直接读已核实的品牌与套餐数据，资料更新后跟着变，正文里不再手写这些数字；计算都在 lib/article-data.ts。
 * 表格的写法与 DataBlocks.tsx 相同：横向滚动容器、读屏标题、小屏滑动提示、表格下方的说明；
 * 缺失值一律显示「暂无可核实数据」，不显示 0 或 NaN。在 mdx-components.tsx 里登记后 MDX 才能用。
 */

const CAPTION_CLASS = "mt-2 text-xs leading-6 text-muted";
/** 表格宽度超过手机屏幕，小屏给出横向滚动提示 */
const SCROLL_HINT_CLASS = "mt-2 text-xs leading-6 text-muted md:hidden";

// ---------- 数据：一次构建里不会变，每个模块只读一次 ----------

let dataCache: { brands: Brand[]; plans: Plan[] } | null = null;
let figuresCache: Record<ArticleFigureName, string> | null = null;

/** 已发布、非演示的品牌（按收录顺序）与全部套餐；套餐在 lib/article-data.ts 的 livePlans 里再按核实状态与币种筛选 */
function data(): { brands: Brand[]; plans: Plan[] } {
  if (!dataCache) dataCache = { brands: getBrands({ includeExamples: false }), plans: getPlans() };
  return dataCache;
}

function figures(): Record<ArticleFigureName, string> {
  if (!figuresCache) figuresCache = articleFigures(data().brands, data().plans);
  return figuresCache;
}

// ---------- 共用的小部件 ----------

function NoData() {
  return <span className="no-data">{NO_DATA_LABEL}</span>;
}

function EmptyBlock() {
  return (
    <p className="my-6 text-[15px]">
      <NoData />
    </p>
  );
}

function BrandLink({ brand }: { brand: Pick<Brand, "slug" | "name"> }) {
  return <IntentLink href={`/brands/${brand.slug}/`}>{brand.name}</IntentLink>;
}

/** 流量换算待确认的套餐（审计 CD-13）：凡是显示它的流量、或由它算出的每 GB 成本，都跟一个「（换算待确认）」 */
function pendingTag(plan: Pick<Plan, "notes">): string {
  return trafficPendingOf(plan.notes) ? `（${TRAFFIC_PENDING_TAG}）` : "";
}

function gb(value: number): string {
  return gbRange(value, value);
}

/** 表格外壳：横向滚动容器、读屏标题、小屏滑动提示与表格下方的说明 */
function TableFigure({ caption, note, children }: { caption: string; note: ReactNode; children: ReactNode }) {
  return (
    <figure className="my-6">
      <div className="table-wrap">
        <table className="data-table">
          <caption className="sr-only">{caption}</caption>
          {children}
        </table>
      </div>
      <p className={SCROLL_HINT_CLASS}>可左右滑动查看全部列</p>
      <figcaption className={CAPTION_CLASS}>{note}</figcaption>
    </figure>
  );
}

// ---------- <DataFigure name="…" />：正文句子里的单个数字 ----------

/** 正文里的单个全站性数字，例如「本站收录的 <DataFigure name="publishedBrandCount" /> 个品牌」；名称写错直接报错，构建时就能发现 */
export function DataFigure({ name }: { name: string }) {
  if (!isArticleFigureName(name)) throw new Error(`未知的数据数字：${name}`);
  const value = figures()[name];
  return value === NO_DATA_LABEL ? <NoData /> : <span className="tnum">{value}</span>;
}

// ---------- <MonthlyPlanPicks minMonthlyGB={500} />：每个品牌一档大流量月付 ----------

function boundText(minMonthlyGB?: number, maxMonthlyGB?: number): string {
  if (minMonthlyGB !== undefined && maxMonthlyGB !== undefined) return `在 ${minMonthlyGB}–${maxMonthlyGB} GB 之间`;
  if (minMonthlyGB !== undefined) return `不低于 ${minMonthlyGB} GB`;
  if (maxMonthlyGB !== undefined) return `不超过 ${maxMonthlyGB} GB`;
  return "";
}

export function MonthlyPlanPicks({ minMonthlyGB, maxMonthlyGB }: { minMonthlyGB?: number; maxMonthlyGB?: number }) {
  const { brands, plans } = data();
  const { rows, brandsWithout } = monthlyPlanPicks(brands, plans, { minMonthlyGB, maxMonthlyGB });
  if (!rows.length) return <EmptyBlock />;
  const bound = boundText(minMonthlyGB, maxMonthlyGB);
  // 「不低于 500 GB 的常规月付」：GB 与后面的汉字之间按站内写法留空格
  const scope = bound ? joinCjk(`每月流量${bound}`, "的常规月付") : "常规月付";

  return (
    <TableFigure
      caption={`每个品牌${scope}里最便宜的一档`}
      note={
        `每个品牌只列${scope}里最便宜的一档；只含已核实的周期套餐，不含标注限时开放的活动档与独享 / 定制；数值随资料更新。` +
        (brandsWithout.length ? `没有这类月付档的品牌：${brandsWithout.map((b) => b.name).join("、")}。` : "")
      }
    >
      <thead>
        <tr>
          <th scope="col">品牌</th>
          <th scope="col">套餐</th>
          <th scope="col" className="num">月付价</th>
          <th scope="col" className="num">每月流量</th>
          <th scope="col" className="num">每 GB（月付）</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((lp) => (
          <tr key={lp.plan.id}>
            <td className="whitespace-nowrap">
              <BrandLink brand={lp.brand} />
            </td>
            <td>{lp.plan.name}</td>
            <td className="num">{yuan(lp.plan.price)}</td>
            <td className="num">{lp.monthlyTrafficGB === null ? <NoData /> : `${gb(lp.monthlyTrafficGB)}${pendingTag(lp.plan)}`}</td>
            <td className="num">{lp.costPerGB === null ? <NoData /> : `${formatCostPerGB(lp.costPerGB)}${pendingTag(lp.plan)}`}</td>
          </tr>
        ))}
      </tbody>
    </TableFigure>
  );
}

// ---------- <LowBudgetTiers />：三类低价档位 ----------

/** 一组套餐里只要有一条流量换算待确认，区间后面就跟一个标注 */
function bandPendingTag(list: readonly LivePlan[]): string {
  return list.some((lp) => trafficPendingOf(lp.plan.notes)) ? `（${TRAFFIC_PENDING_TAG}）` : "";
}

function maxCostPerGB(list: readonly LivePlan[]): number | null {
  const values = list.map((lp) => lp.costPerGB).filter((v): v is number => v !== null);
  return values.length ? Math.max(...values) : null;
}

export function LowBudgetTiers() {
  const { brands, plans } = data();
  const { monthlyFloor: floor, annualLite: lite, packs } = budgetFacts(brands, plans);
  if (!floor && !lite && !packs) return <EmptyBlock />;

  const missingRow = (label: string) => (
    <tr key={label}>
      <td className="whitespace-nowrap">{label}</td>
      {[0, 1, 2, 3, 4].map((i) => (
        <td key={i}>
          <NoData />
        </td>
      ))}
    </tr>
  );
  const trafficRange = (min: number | null, max: number | null, list: readonly LivePlan[]) =>
    min === null || max === null ? <NoData /> : `${gbRange(min, max)}${bandPendingTag(list)}`;
  // 流量包的每 GB 单价比另外两类的最高单价还高时才写「三种里最高」
  const otherMax = maxCostPerGB([...(floor?.plans ?? []), ...(lite?.plans ?? [])]);
  const packHighest = !!packs && packs.minPerGB !== null && otherMax !== null && packs.minPerGB > otherMax;
  // 「单月花费比年付小包高」只在常规月付最低价确实高于年付小包的最高折算月价时写
  const floorCostsMore = !!floor && !!lite && lite.monthlyMax !== null && floor.min > lite.monthlyMax;

  return (
    <TableFigure
      caption="本站已核实套餐里的三类低价档位：常规月付最低一档、年付小包与不限时流量包"
      note={`常规月付最低一档指价格不超过常规月付最低价加 ¥${MONTHLY_FLOOR_BAND_YUAN} 的月付周期套餐，不含标注限时开放的活动档；只含已核实套餐，数值随资料更新。`}
    >
      <thead>
        <tr>
          <th scope="col">档位</th>
          <th scope="col">实际付款</th>
          <th scope="col">每月流量</th>
          <th scope="col">折算月价</th>
          <th scope="col" className="num">套餐数</th>
          <th scope="col">要注意</th>
        </tr>
      </thead>
      <tbody>
        {floor ? (
          <tr>
            <td className="whitespace-nowrap">常规月付最低一档</td>
            <td className="tnum">每月 {yuanRange(floor.min, floor.max)}</td>
            <td className="tnum">{trafficRange(floor.trafficMin, floor.trafficMax, floor.plans)}</td>
            <td>不用折算，就是每月实付</td>
            <td className="num">{floor.plans.length} 个</td>
            <td>{floorCostsMore ? "随时可以停，但单月花费比年付小包高" : "随时可以停"}</td>
          </tr>
        ) : (
          missingRow("常规月付最低一档")
        )}
        {lite ? (
          <tr>
            <td className="whitespace-nowrap">年付小包</td>
            <td className="tnum">一年一次 {yuanRange(lite.min, lite.max)}</td>
            <td className="tnum">{trafficRange(lite.trafficMin, lite.trafficMax, lite.plans)}</td>
            <td className="tnum">{lite.monthlyMin === null || lite.monthlyMax === null ? <NoData /> : `${yuanRange(lite.monthlyMin, lite.monthlyMax)}，只是换算值`}</td>
            <td className="num">{lite.plans.length} 个</td>
            <td>下单就要付全年，中途不用了能否退款看退款说明</td>
          </tr>
        ) : (
          missingRow("年付小包")
        )}
        {packs ? (
          <tr>
            <td className="whitespace-nowrap">不限时流量包</td>
            <td className="tnum">一次 {yuan(packs.minPrice)} 起</td>
            <td>{packs.allNeverExpire ? "不按月重置，用完为止" : "不按月重置"}</td>
            <td>不适用</td>
            <td className="num">{packs.count} 个</td>
            <td>
              {packs.allNeverExpire ? "资料都写明流量不过期" : "有效期见各品牌页"}
              {packHighest ? "，但每 GB 单价是三种里最高的" : ""}
            </td>
          </tr>
        ) : (
          missingRow("不限时流量包")
        )}
      </tbody>
    </TableFigure>
  );
}

// ---------- <UsageCostExample usageGB={50} />：按每月用量算三类套餐的花费 ----------

function usageTypeLabel(row: UsageCostRow, u: number): string {
  if (row.kind === "annual_lite") return `年付小包（每月额度 ≥ ${u} GB 里最便宜的两档）`;
  if (row.kind === "monthly") return `常规月付（每月额度 ≥ ${u} GB 里最便宜的一档）`;
  return "不限时流量包（每 GB 单价最低的一档）";
}

export function UsageCostExample({ usageGB }: { usageGB: number }) {
  const { brands, plans } = data();
  const { rows } = usageCostExample(brands, plans, usageGB);
  if (!rows.length) return <EmptyBlock />;
  const u = usageGB;

  return (
    <TableFigure
      caption={`每月实际用 ${u} GB 时，年付小包、常规月付与不限时流量包各花多少钱`}
      note={`按每月实际用 ${u} GB 计算；年付小包与月付按套餐价，流量包按“包价 ÷ 可用月数”折算，可用月数 = 总流量 ÷ 每月用量；只含已核实套餐，不含限时开放的活动档与独享 / 定制。`}
    >
      <thead>
        <tr>
          <th scope="col">类型</th>
          <th scope="col">套餐</th>
          <th scope="col">一次付款</th>
          <th scope="col">可用多久</th>
          {/* 年付小包与流量包的「每月」都是换算值，不是扣款方式（审计：年付价不写成月价） */}
          <th scope="col" className="num">折合每月（换算值）</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const { lp } = row;
          const pack = row.kind === "pack";
          return (
            <tr key={lp.plan.id}>
              <td>{usageTypeLabel(row, u)}</td>
              <td>
                <BrandLink brand={lp.brand} />「{lp.plan.name}」
              </td>
              <td className="tnum">
                {pack && lp.totalTrafficGB !== null
                  ? `一次付 ${yuan(lp.plan.price)}（共 ${gb(lp.totalTrafficGB)}${trafficPendingOf(lp.plan.notes) ? `，${TRAFFIC_PENDING_TAG}` : ""}）`
                  : `一次付 ${yuan(lp.plan.price)}`}
              </td>
              <td className="tnum">{pack ? `按每月 ${u} GB 约 ${row.coverageMonths} 个月` : `${row.coverageMonths} 个月`}</td>
              <td className="num">{pack ? `约 ${yuan(row.monthlyCost)}` : yuan(row.monthlyCost)}</td>
            </tr>
          );
        })}
      </tbody>
    </TableFigure>
  );
}

// ---------- <CycleDiscountStats />：长周期比连续月付省多少 ----------

export function CycleDiscountStats() {
  const { brands, plans } = data();
  const rows = cycleDiscountStats(brands, plans);
  if (!rows.length) return <EmptyBlock />;

  return (
    <TableFigure
      caption="本站同档套餐里，各长周期比连续月付省下的比例"
      note="“省下的比例” = 1 − 长周期一次付款 ÷（月付价 × 月数）；只比较同一品牌、同名、每月流量相同的常规周期套餐，标注限时开放的活动档与独享 / 定制不计入；数值随资料更新。"
    >
      <thead>
        <tr>
          <th scope="col">长周期</th>
          <th scope="col" className="num">对照组数</th>
          <th scope="col" className="num">涉及品牌</th>
          <th scope="col" className="num">最少省</th>
          <th scope="col" className="num">中位数</th>
          <th scope="col" className="num">最多省</th>
          <th scope="col" className="num">省下不到 20% 的组数</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.cycle}>
            <td className="whitespace-nowrap">{r.label}</td>
            <td className="num">{r.pairs}</td>
            <td className="num">{r.brands}</td>
            <td className="num">{percent1(r.min)}</td>
            <td className="num">{percent1(r.median)}</td>
            <td className="num">{percent1(r.max)}</td>
            <td className="num">{r.below20}</td>
          </tr>
        ))}
      </tbody>
    </TableFigure>
  );
}

// ---------- <DeviceRouterFacts />：设备台数与路由器 ----------

/** 「隐形人「小流量包」1 台、「标准流量包」2 台」：同一品牌连着出现时只在第一条前写品牌名 */
function limitedPlanList(list: readonly LivePlan[]): ReactNode[] {
  return list.map((lp, i) => {
    const showBrand = i === 0 || list[i - 1].brand.id !== lp.brand.id;
    return (
      <span key={lp.plan.id}>
        {i > 0 ? "、" : null}
        {showBrand ? <BrandLink brand={lp.brand} /> : null}「{lp.plan.name}」{String(lp.plan.deviceLimit)} 台
      </span>
    );
  });
}

export function DeviceRouterFacts() {
  const { brands, plans } = data();
  const f = deviceRouterFacts(brands, plans);
  if (!f.periodTotal && !f.limitedPlans.length && !brands.length) return <EmptyBlock />;

  let periodItem: ReactNode;
  if (f.periodLimited.length) {
    periodItem = (
      <>
        已核实的周期套餐 {f.periodTotal} 条，其中 {f.periodLimited.length} 条写了台数上限：{limitedPlanList(f.periodLimited)}。
      </>
    );
  } else if (f.periodUnlimited === f.periodTotal) {
    periodItem = <>已核实的周期套餐 {f.periodTotal} 条，资料全部写明不限设备。</>;
  } else {
    // 有的周期套餐资料没写设备限制：不能说「全部写明不限设备」
    periodItem = (
      <>
        已核实的周期套餐 {f.periodTotal} 条，其中 {f.periodUnlimited} 条资料写明不限设备，其余 {f.periodTotal - f.periodUnlimited} 条资料没有写明。
      </>
    );
  }

  return (
    <figure className="my-6">
      <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-7 text-slate-300">
        <li>{periodItem}</li>
        <li>
          {f.limitedPlans.length ? (
            <>
              写了台数上限的套餐：{limitedPlanList(f.limitedPlans)}
              {f.limitedAllOneTime ? "，都是一次性流量包" : ""}。
            </>
          ) : (
            "没有写了台数上限的套餐。"
          )}
        </li>
        <li>
          {f.routerBrands.length ? (
            <>
              品牌资料的平台列表写明支持路由器的：
              {f.routerBrands.map((b, i) => (
                <span key={b.id}>
                  {i > 0 ? "、" : null}
                  <BrandLink brand={b} />
                </span>
              ))}
              （共 {f.routerBrands.length} 家）；其余 {f.otherBrandCount} 家的资料没有写明支持路由器（未列出或待核实），能否使用要先问客服。
            </>
          ) : (
            "品牌资料的平台列表里，目前没有写明支持路由器的品牌。"
          )}
        </li>
      </ul>
      <figcaption className={CAPTION_CLASS}>数据来自已核实的品牌与套餐资料，随资料更新。</figcaption>
    </figure>
  );
}

// ---------- <BrandProfileTable columns="regions,nodes,lineTypes" />：品牌资料对照表 ----------

/** 品牌方提供的 AI 检测：解锁检测里检测了 AI 服务的（只测 AI，或流媒体与 AI 都测）；链接文字带品牌名与日期（复核 KW-09） */
function AiRecordsCell({ brandId }: { brandId: string }) {
  const records = externalRecordLinks(brandId).filter((r) => r.scope === "ai" || r.scope === "mixed");
  if (!records.length) return <>无</>;
  return (
    <>
      {records.map((r, i) => (
        <span key={r.id}>
          {i > 0 ? "、" : null}
          <IntentLink href={r.href}>{r.linkText}</IntentLink>
        </span>
      ))}
    </>
  );
}

export function BrandProfileTable({ columns }: { columns: string }) {
  const cols = parseProfileColumns(columns);
  const { brands } = data();
  if (!brands.length) return <EmptyBlock />;

  return (
    <TableFigure caption={`各品牌的${cols.map((c) => BRAND_PROFILE_COLUMNS[c]).join("、")}`} note="按本站收录的全部品牌自动生成，数据来自各品牌档案，核实日期见品牌页；标“品牌自述”的列本站未核实。">
      <thead>
        <tr>
          <th scope="col">品牌</th>
          {cols.map((c) => (
            <th key={c} scope="col">
              {BRAND_PROFILE_COLUMNS[c]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {brands.map((b) => (
          <tr key={b.id}>
            <td className="whitespace-nowrap">
              <BrandLink brand={b} />
            </td>
            {cols.map((c) => {
              if (c === "aiRecords") {
                return (
                  <td key={c}>
                    <AiRecordsCell brandId={b.id} />
                  </td>
                );
              }
              const value = brandProfileText(b, c);
              return <td key={c}>{value ?? <NoData />}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </TableFigure>
  );
}
