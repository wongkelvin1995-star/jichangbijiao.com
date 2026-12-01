/**
 * 文章里放不进数据组件的数字与全站性说法，按数据核对（复核 R2-10、审计 CB-13、CC-07）。
 * 正文里的低价档位、折扣统计与设备资料已经改用数据组件（components/article/ArticleDataBlocks.tsx）现算；
 * frontmatter（标题、摘要、FAQ）与 lib/scenarios.ts 的摘要里放不了组件，这里在 npm run validate 时逐项核对，对不上就报错：
 *  - budgetFigureErrors：scenario-low-budget 的 frontmatter 与低预算场景摘要里的金额、流量，以及「没有 10 元左右的月付」这类说法；
 *  - deviceClaimErrors：「周期套餐资料都写明不限设备」「流量包限 1–3 台」这类全站性说法；
 *  - longCycleRatioErrors：对比文章与品牌档案里长周期价占连续月付的百分比（或省下的百分比）。
 * 纯函数：只做计算、返回错误文字，由 scripts/validate-content.ts 调用；所有数字都由 lib/article-data.ts 现算。
 */
import {
  articleFigures,
  budgetFacts,
  deviceRouterFacts,
  sameNameCyclePairs,
  usageCostExample,
  yuan,
} from "../../lib/article-data";
import { BILLING_CYCLE_LABEL, NO_DATA_LABEL } from "../../lib/format";
import type { Brand, Plan } from "../../lib/types";

const DATA_FILE = "data/plans.json";

/** 「10 元左右 / 上下」的上限：超过 12 元就不算 */
const AROUND_TEN_MAX = 12;

function unique<T>(list: readonly T[]): T[] {
  return [...new Set(list)];
}

function moneyOrNone(v: number | null): string {
  return v === null ? NO_DATA_LABEL : yuan(v);
}

// ---------- 低预算的金额、流量与说法（复核 R2-10） ----------

export interface BudgetFigureSources {
  /**
   * content/guides/scenario-low-budget.mdx：frontmatterText 是标题、摘要与 FAQ 拼成的文字（放不进组件的部分，逐个核对金额与流量），
   * body 是正文（只核对说法；正文里的数字由数据组件现算）
   */
  lowBudget: { file: string; frontmatterText: string; body: string } | null;
  /** lib/scenarios.ts 里低预算场景的标签与摘要 */
  scenarioSummary: { file: string; text: string } | null;
}

/** ¥19、¥19–¥20 这类金额 */
const MONEY_TOKEN = /¥\d+(?:\.\d+)?(?:–¥\d+(?:\.\d+)?)?/g;
/** 100 GB、100–150 GB、100–150GB 这类流量 */
const GB_TOKEN = /\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?\s?GB/g;

/** 区间本身与两个端点：¥19–¥20 → ¥19–¥20、¥19、¥20；100–150 GB → 100–150 GB、100 GB、150 GB */
function withEndpoints(range: string): string[] {
  if (range === NO_DATA_LABEL) return [];
  const unit = range.endsWith(" GB") ? " GB" : "";
  const core = unit ? range.slice(0, -unit.length) : range;
  return [range, ...core.split("–").map((p) => `${p}${unit}`)];
}

export function budgetFigureErrors(sources: BudgetFigureSources, brands: readonly Brand[], plans: readonly Plan[]): string[] {
  const fig = articleFigures(brands, plans);
  const facts = budgetFacts(brands, plans);
  const out: string[] = [];

  // 1. frontmatter 与场景摘要里的每个金额、流量，都要等于现算的区间或区间的一端
  const moneyAllowed = new Set([fig.monthlyFloorRange, fig.annualLiteRange, fig.annualLiteMonthlyRange, fig.packMinPrice].flatMap(withEndpoints));
  const gbAllowed = new Set([fig.monthlyFloorTraffic, fig.annualLiteTraffic].flatMap(withEndpoints));
  const moneyNow = `常规月付最低一档 ${fig.monthlyFloorRange}、年付小包一年一次 ${fig.annualLiteRange}（折合每月 ${fig.annualLiteMonthlyRange}）、流量包一次 ${fig.packMinPrice} 起`;
  const gbNow = `常规月付最低一档每月 ${fig.monthlyFloorTraffic}、年付小包每月 ${fig.annualLiteTraffic}`;

  const tokenTexts: { file: string; text: string }[] = [];
  if (sources.lowBudget) tokenTexts.push({ file: sources.lowBudget.file, text: sources.lowBudget.frontmatterText });
  if (sources.scenarioSummary) tokenTexts.push(sources.scenarioSummary);
  for (const { file, text } of tokenTexts) {
    for (const tok of unique(text.match(MONEY_TOKEN) ?? [])) {
      if (!moneyAllowed.has(tok)) out.push(`${file}：金额「${tok}」与数据不一致（按 ${DATA_FILE} 现算为 ${moneyNow}），请改写`);
    }
    for (const tok of unique((text.match(GB_TOKEN) ?? []).map((t) => t.replace(/\s?GB$/, " GB")))) {
      if (!gbAllowed.has(tok)) out.push(`${file}：流量「${tok}」与数据不一致（按 ${DATA_FILE} 现算为 ${gbNow}），请改写`);
    }
  }

  // 2. 「没有 10 元左右的月付」「折合 10 元上下的只有年付小包」「月付 20 元档」：frontmatter、正文与场景摘要都核对
  const claimTexts: { file: string; text: string }[] = [];
  if (sources.lowBudget) claimTexts.push({ file: sources.lowBudget.file, text: `${sources.lowBudget.frontmatterText}\n${sources.lowBudget.body}` });
  if (sources.scenarioSummary) claimTexts.push(sources.scenarioSummary);
  const floor = facts.monthlyFloor;
  const lite = facts.annualLite;
  for (const { file, text } of claimTexts) {
    if (/没有\s*10\s*元(?:左右|上下)的(?:常规)?月付/.test(text) && !(facts.cheapestMonthlyAnyPrice !== null && facts.cheapestMonthlyAnyPrice > AROUND_TEN_MAX)) {
      out.push(`${file}：“没有 10 元左右的月付”与数据不一致（按 ${DATA_FILE} 现算为 价签最低的月付 ${moneyOrNone(facts.cheapestMonthlyAnyPrice)}，含限时活动档），请改写`);
    }
    if (/折合\s*10\s*元(?:左右|上下)的?只有年付小包/.test(text)) {
      const liteOk = !!lite && lite.monthlyMax !== null && lite.monthlyMax <= AROUND_TEN_MAX;
      const periodOk = facts.lowestPeriodMonthlyEquivalent === null || facts.lowestPeriodMonthlyEquivalent > AROUND_TEN_MAX;
      if (!liteOk || !periodOk) {
        out.push(
          `${file}：“折合 10 元上下的只有年付小包”与数据不一致（按 ${DATA_FILE} 现算为 年付小包折合每月 ${fig.annualLiteMonthlyRange}、周期套餐最低折算月价 ${moneyOrNone(facts.lowestPeriodMonthlyEquivalent)}），请改写`,
        );
      }
    }
    if (/月付\s*20\s*元档/.test(text) && !(floor && Math.round(floor.max) === 20)) {
      out.push(`${file}：“月付 20 元档”与数据不一致（按 ${DATA_FILE} 现算为 常规月付最低一档 ${fig.monthlyFloorRange}），请改写`);
    }
  }

  // 3. 正文里点名的套餐与花费的高低顺序
  const body = sources.lowBudget;
  if (body) {
    if (body.body.includes("学生版") && !(lite?.plans ?? []).some((lp) => lp.plan.name.includes("学生版"))) {
      out.push(`${body.file}：正文提到年付小包「学生版」，与数据不一致（按 ${DATA_FILE} 现算，已核实的年付小包里没有名称含“学生版”的套餐），请改写`);
    }
    if (body.body.includes("年付小包最低、流量包最高")) {
      const { rows } = usageCostExample(brands, plans, 50);
      const liteRow = rows.find((r) => r.kind === "annual_lite");
      const monthlyRow = rows.find((r) => r.kind === "monthly");
      const packRow = rows.find((r) => r.kind === "pack");
      const ordered = !!liteRow && !!monthlyRow && !!packRow && liteRow.monthlyCost < monthlyRow.monthlyCost && monthlyRow.monthlyCost < packRow.monthlyCost;
      if (!ordered) {
        const now = [liteRow && `年付小包 ${yuan(liteRow.monthlyCost)}`, monthlyRow && `常规月付 ${yuan(monthlyRow.monthlyCost)}`, packRow && `流量包约 ${yuan(packRow.monthlyCost)}`]
          .filter(Boolean)
          .join("、");
        out.push(`${body.file}：“年付小包最低、流量包最高”与数据不一致（按 ${DATA_FILE} 现算，每月用 50 GB 时折合每月为 ${now || NO_DATA_LABEL}），请改写`);
      }
    }
  }

  return out;
}

// ---------- 设备台数的全站性说法（审计 CB-13） ----------

// 折行的句子先收成一个空格再匹配，所以词与词之间允许空白
const ALL_PERIOD_UNLIMITED_CLAIM = /周期套餐\s*(?:的)?\s*(?:资料)?\s*都\s*写明了?\s*不限设备/;
/** 「流量包限 1–3 台」：两个数字都按数据核对（只在 matchAll 里用，带 g） */
const PACK_DEVICE_LIMIT_CLAIM = /流量包\s*限\s*(\d+)\s*[–-]\s*(\d+)\s*台/g;

export function deviceClaimErrors(texts: readonly { file: string; text: string }[], brands: readonly Brand[], plans: readonly Plan[]): string[] {
  const f = deviceRouterFacts(brands, plans);
  const allUnlimited = f.periodTotal > 0 && f.periodUnlimited === f.periodTotal;
  const limitedNow = f.limitedPlans.length
    ? `写了台数上限的套餐 ${f.limitedPlans.length} 个，${f.limitMin === f.limitMax ? `${f.limitMin}` : `${f.limitMin}–${f.limitMax}`} 台，${f.limitedAllOneTime ? "都是一次性流量包" : "不都是一次性流量包"}`
    : "没有写了台数上限的套餐";
  const out: string[] = [];
  for (const { file, text } of texts) {
    // JSX 与 Markdown 里一句话可能折行，先把换行与缩进收成一个空格
    const flat = text.replace(/\s*\n\s*/g, " ");
    if (ALL_PERIOD_UNLIMITED_CLAIM.test(flat) && !allUnlimited) {
      out.push(`${file}：“周期套餐资料都写明不限设备”与数据不一致（按 ${DATA_FILE} 现算为 周期套餐 ${f.periodTotal} 个，其中写明不限设备的 ${f.periodUnlimited} 个），请改写`);
    }
    for (const m of flat.matchAll(PACK_DEVICE_LIMIT_CLAIM)) {
      const ok = f.limitedAllOneTime && f.limitMin === Number(m[1]) && f.limitMax === Number(m[2]);
      if (!ok) out.push(`${file}：“${m[0]}”与数据不一致（按 ${DATA_FILE} 现算为 ${limitedNow}），请改写`);
    }
  }
  return out;
}

// ---------- 长周期价占连续月付的百分比（审计 CC-07） ----------

/** 说到长周期的句子才核对百分比 */
const CYCLE_SENTENCE = /季付|半年付|年付|两年付|三年付|月付十二次|月价×12/;
/** 这些百分比说的是别的东西，整句跳过 */
const OTHER_PERCENT_SENTENCE = /保留率|丢包|倍率|权重|覆盖|成功率/;
const PERCENT = /(\d{1,3}(?:\.\d+)?)\s?%/g;

/** 一个比例允许的几种写法：保留 1 位（95.3）、取整（95）、去掉末尾 0（80.0 → 80） */
function ratioForms(r: number): string[] {
  return [r.toFixed(1), String(Math.round(r)), String(Number(r.toFixed(1)))];
}

/**
 * 对比文章与品牌档案里，说到长周期的句子中的百分比，必须等于这篇文章涉及品牌的某个同名对照组算出的比例：
 * 长周期一次付款 ÷（月付价 × 月数）（例如季付只有连续月付的 95.3%），或省下的比例（100% 减去它）。
 * 同名对照组 = 同一品牌、同名、流量相同的长周期套餐与月付套餐（季付、半年付、年付、两年付、三年付）。
 */
export function longCycleRatioErrors(
  articles: readonly { file: string; text: string; brandIds: readonly string[] }[],
  brands: readonly Brand[],
  plans: readonly Plan[],
): string[] {
  const out: string[] = [];
  for (const { file, text, brandIds } of articles) {
    const own = plans.filter((p) => brandIds.includes(p.brandId) && !p.isExample);
    const pairs = sameNameCyclePairs(own, { regularOnly: false });
    const allowed = new Set(pairs.flatMap((p) => [...ratioForms(p.ratio * 100), ...ratioForms(100 - p.ratio * 100)]));
    const names = brandIds.map((id) => brands.find((b) => b.id === id)?.name ?? id).join("、");
    const now = () => {
      const byCycle = new Map<string, string[]>();
      for (const p of pairs) {
        const label = BILLING_CYCLE_LABEL[p.long.billingCycle];
        byCycle.set(label, unique([...(byCycle.get(label) ?? []), `${(p.ratio * 100).toFixed(1)}%`]));
      }
      return byCycle.size ? [...byCycle].map(([label, list]) => `${label} ${list.join("、")}`).join("；") : "没有同名对照组";
    };
    for (const raw of text.split(/[。！？；\n]/)) {
      const sentence = raw.trim();
      if (!CYCLE_SENTENCE.test(sentence) || OTHER_PERCENT_SENTENCE.test(sentence)) continue;
      for (const m of sentence.matchAll(PERCENT)) {
        if (allowed.has(m[1])) continue;
        out.push(`${file}：「${sentence}」里的 ${m[1]}% 与数据不一致（按 ${DATA_FILE} 现算，${names}同名套餐的长周期价占连续月付的比例为 ${now()}），请改写`);
      }
    }
  }
  return out;
}
