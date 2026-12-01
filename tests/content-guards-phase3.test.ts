/**
 * 文章数字护栏（scripts/guards/article-numbers.ts；复核 R2-10、审计 CB-13、CC-07）与品牌档案的实测口径护栏。
 *  - budgetFigureErrors：scenario-low-budget 的 frontmatter 与 lib/scenarios.ts 低预算摘要里的金额、流量与说法按数据核对；
 *  - deviceClaimErrors：「周期套餐资料都写明不限设备」「流量包限 1–3 台」按数据核对；
 *  - longCycleRatioErrors：说到长周期的句子里的百分比，要等于同名对照组算出的比例（或省下的比例）；
 *  - 品牌档案（content/brands/*.mdx）按品牌档案的字段拼成的文字，同样不能把本站自己的测速写成正在进行。
 * 现有内容一律通过；夹具里故意写错的一律报错。
 * 运行：npx tsx --test tests/content-guards-phase3.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import matter from "gray-matter";

import brandsJson from "../data/brands.json";
import comparisonsJson from "../data/comparisons.json";
import plansJson from "../data/plans.json";
import { deviceRouterFacts } from "../lib/article-data";
import { SCENARIOS } from "../lib/scenarios";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import type { Brand, Plan } from "../lib/types";
import { budgetFigureErrors, deviceClaimErrors, longCycleRatioErrors, type BudgetFigureSources } from "../scripts/guards/article-numbers";
import { pausedSiteTestClaimErrors, renderedArticleText, renderedBrandArticleText } from "../scripts/validate-content";

const ROOT = process.cwd();
const BRANDS = (brandsJson as unknown as Brand[]).filter((b) => b.status === "published" && !b.isExample);
const IDS = new Set(BRANDS.map((b) => b.id));
const PLANS = (plansJson as unknown as Plan[]).filter((p) => IDS.has(p.brandId) && !p.isExample);
/** 已核实的周期套餐是否全部写明不限设备（按数据现算，与 deviceClaimErrors 同一个取数函数） */
const ALL_PERIOD_UNLIMITED = (() => {
  const f = deviceRouterFacts(BRANDS, PLANS);
  return f.periodTotal > 0 && f.periodUnlimited === f.periodTotal;
})();

type Faq = { q: string; a: string };

/** scenario-low-budget：frontmatter 里页面会显示的文字（标题、摘要、FAQ）与正文 */
function lowBudgetSource(): NonNullable<BudgetFigureSources["lowBudget"]> {
  const file = path.join(ROOT, "content", "guides", "scenario-low-budget.mdx");
  const { data, content } = matter(fs.readFileSync(file, "utf8"));
  const faq = (data.faq ?? []) as Faq[];
  return { file: "scenario-low-budget.mdx", frontmatterText: [data.title, data.description, ...faq.flatMap((f) => [f.q, f.a])].join("\n"), body: content };
}

function scenarioSummary(): NonNullable<BudgetFigureSources["scenarioSummary"]> {
  const s = SCENARIOS.find((x) => x.id === "low-budget");
  assert.ok(s, "lib/scenarios.ts 里没有低预算场景");
  return { file: "lib/scenarios.ts", text: `${s.label}\n${s.summary}` };
}

/* ---------- 夹具 ---------- */

function brand(id: string, displayOrder: number): Brand {
  return { id, slug: id, name: `品牌${id}`, status: "published", dataStatus: "verified", summary: "", sourceIds: [], createdAt: "2026-11-01", updatedAt: "2026-11-01", displayOrder };
}
function plan(id: string, brandId: string, billingCycle: Plan["billingCycle"], price: number, over: Partial<Plan> = {}): Plan {
  return {
    id,
    brandId,
    name: id,
    billingCycle,
    price,
    currency: "CNY",
    trafficGB: 100,
    trafficPeriod: billingCycle === "one_time" ? "total" : "monthly",
    deviceLimit: "unlimited",
    validityDays: billingCycle === "one_time" ? "never" : null,
    tier: billingCycle === "one_time" ? "one_time" : "period",
    notes: null,
    dataStatus: "verified",
    sourceIds: [],
    updatedAt: "2026-11-01",
    ...over,
  };
}

/* ---------- 低预算 ---------- */

describe("budgetFigureErrors（复核 R2-10）", () => {
  it("现有的 scenario-low-budget 与 lib/scenarios.ts 低预算摘要通过", () => {
    assert.deepEqual(budgetFigureErrors({ lowBudget: lowBudgetSource(), scenarioSummary: scenarioSummary() }, BRANDS, PLANS), []);
  });

  it("frontmatter 里的金额对不上（摘要写成 ¥18–¥20）就报错，说明按数据现算的值", () => {
    const lb = lowBudgetSource();
    assert.ok(lb.frontmatterText.includes("¥19–¥20"), "现有摘要里应有 ¥19–¥20，否则这条夹具需要更新");
    const errors = budgetFigureErrors({ lowBudget: { ...lb, frontmatterText: lb.frontmatterText.replace("¥19–¥20", "¥18–¥20") }, scenarioSummary: null }, BRANDS, PLANS);
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /^scenario-low-budget\.mdx：金额「¥18–¥20」与数据不一致（按 data\/plans\.json 现算为 常规月付最低一档 ¥\d/);
    assert.match(errors[0], /请改写$/);
  });

  it("流量对不上也报错；区间的一端可以单独写", () => {
    const errors = budgetFigureErrors(
      { lowBudget: null, scenarioSummary: { file: "lib/scenarios.ts", text: "年付小包每月 40 GB 起，常规月付每月 100–160GB" } },
      BRANDS,
      PLANS,
    );
    assert.deepEqual(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /^lib\/scenarios\.ts：流量「100–160 GB」与数据不一致/);
  });

  it("「月付 20 元档」：常规月付最低一档到 ¥25 时报错", () => {
    const brands = [brand("a", 1)];
    const plans = [plan("m24", "a", "monthly", 24), plan("m25", "a", "monthly", 25), plan("lite", "a", "annual", 96, { tier: "annual_lite", trafficGB: 60 })];
    const errors = budgetFigureErrors({ lowBudget: null, scenarioSummary: { file: "lib/scenarios.ts", text: "月付 20 元档与年付小包怎么取舍" } }, brands, plans);
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /^lib\/scenarios\.ts：“月付 20 元档”与数据不一致（按 data\/plans\.json 现算为 常规月付最低一档 ¥24–¥25）/);
  });

  it("「没有 10 元左右的月付」：有 ¥9.9 的月付（限时活动档也算）时报错；「折合 10 元上下的只有年付小包」：周期套餐折算月价也到 10 元时报错", () => {
    const brands = [brand("a", 1)];
    const plans = [
      plan("m19", "a", "monthly", 19),
      plan("promo", "a", "monthly", 9.9, { notes: "节假日限时开放" }),
      plan("y120", "a", "annual", 120),
      plan("lite", "a", "annual", 96, { tier: "annual_lite", trafficGB: 60 }),
    ];
    const errors = budgetFigureErrors(
      { lowBudget: null, scenarioSummary: { file: "lib/scenarios.ts", text: "没有 10 元左右的月付；每月折合 10 元上下的只有年付小包" } },
      brands,
      plans,
    );
    assert.equal(errors.length, 2, errors.join("\n"));
    assert.match(errors[0], /“没有 10 元左右的月付”与数据不一致（按 data\/plans\.json 现算为 价签最低的月付 ¥9\.9/);
    // 限时活动档也是周期套餐，¥9.9 的月付同样把周期套餐最低的折算月价拉到 10 元以下
    assert.match(errors[1], /“折合 10 元上下的只有年付小包”与数据不一致.*周期套餐最低折算月价 ¥9\.9/);
  });

  it("正文点名「学生版」、写「年付小包最低、流量包最高」，数据对不上时报错", () => {
    const brands = [brand("a", 1)];
    const plans = [plan("lite", "a", "annual", 600, { tier: "annual_lite", trafficGB: 60 }), plan("m19", "a", "monthly", 19), plan("pack", "a", "one_time", 99, { trafficGB: 500 })];
    const errors = budgetFigureErrors(
      { lowBudget: { file: "x.mdx", frontmatterText: "", body: "飞猫云「学生版」……只看每月花费，年付小包最低、流量包最高。" }, scenarioSummary: null },
      brands,
      plans,
    );
    assert.equal(errors.length, 2, errors.join("\n"));
    assert.match(errors[0], /^x\.mdx：正文提到年付小包「学生版」/);
    assert.match(errors[1], /^x\.mdx：“年付小包最低、流量包最高”与数据不一致（按 data\/plans\.json 现算，每月用 50 GB 时折合每月为 年付小包 ¥50、常规月付 ¥19、流量包约 ¥9\.9）/);
  });
});

/* ---------- 设备台数 ---------- */

describe("deviceClaimErrors（审计 CB-13）", () => {
  const CLAIM = "本站收录的周期套餐资料都写明不限设备，个别一次性流量包限 1–3 台。";

  it("按现有数据：「流量包限 1–3 台」成立；「周期套餐资料都写明不限设备」成立与否跟着数据走", () => {
    assert.deepEqual(deviceClaimErrors([{ file: "x.mdx", text: "个别一次性流量包限 1–3 台。" }], BRANDS, PLANS), []);
    // 2026-12-01 梯子云上线后，有的周期套餐资料没有写明设备上限，这句全站性说法不再成立；期望值按数据现算，不写死
    const errors = deviceClaimErrors([{ file: "x.mdx", text: CLAIM }], BRANDS, PLANS);
    assert.equal(errors.length, ALL_PERIOD_UNLIMITED ? 0 : 1, errors.join("\n"));
    if (!ALL_PERIOD_UNLIMITED) assert.match(errors[0], /^x\.mdx：“周期套餐资料都写明不限设备”与数据不一致/);
  });

  it("有一个周期套餐写了 3 台上限时，「周期套餐资料都写明不限设备」报错", () => {
    const brands = [brand("a", 1)];
    const plans = [plan("p1", "a", "monthly", 20), plan("p3", "a", "annual", 200, { deviceLimit: 3 }), plan("pack", "a", "one_time", 99, { deviceLimit: 1 })];
    const errors = deviceClaimErrors([{ file: "x.mdx", text: "本站收录的周期套餐资料都写明不限设备。" }], brands, plans);
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /^x\.mdx：“周期套餐资料都写明不限设备”与数据不一致（按 data\/plans\.json 现算为 周期套餐 2 个，其中写明不限设备的 1 个）/);
  });

  it("「流量包限 1–3 台」：上限变成 1–4 台、或者有周期套餐写了台数时报错；折行的句子也能认出", () => {
    const brands = [brand("a", 1)];
    const ok = [plan("p", "a", "monthly", 20), plan("s", "a", "one_time", 99, { deviceLimit: 1 }), plan("l", "a", "one_time", 199, { deviceLimit: 3 })];
    assert.deepEqual(deviceClaimErrors([{ file: "x.mdx", text: "个别一次性流量包\n限 1–3 台" }], brands, ok), []);
    const four = [...ok, plan("xl", "a", "one_time", 299, { deviceLimit: 4 })];
    assert.match(deviceClaimErrors([{ file: "x.mdx", text: "流量包限 1–3 台" }], brands, four)[0], /^x\.mdx：“流量包限 1–3 台”与数据不一致（按 data\/plans\.json 现算为 写了台数上限的套餐 3 个，1–4 台/);
    assert.equal(deviceClaimErrors([{ file: "x.mdx", text: "个别一次性流量包\n限 1–3 台" }], brands, four).length, 1, "折行的句子也要核对");
    const period = [...ok, plan("pp", "a", "annual", 200, { deviceLimit: 2 })];
    assert.match(deviceClaimErrors([{ file: "x.mdx", text: "流量包限 1-3 台" }], brands, period)[0], /不都是一次性流量包/);
  });
});

/* ---------- 长周期百分比 ---------- */

describe("longCycleRatioErrors（审计 CC-07）", () => {
  // 季付 ¥57.2 ÷（¥20 × 3）= 95.33%，省 4.67%
  const brands = [brand("a", 1)];
  const plans = [plan("m", "a", "monthly", 20, { name: "标准" }), plan("q", "a", "quarterly", 57.2, { name: "标准" })];
  const check = (text: string) => longCycleRatioErrors([{ file: "x.mdx", text, brandIds: ["a"] }], brands, plans);

  it("比例或省下的比例与同名对照组一致时通过（1 位小数或取整）", () => {
    assert.deepEqual(check("季付只有月付三次的 95.3%。"), []);
    assert.deepEqual(check("季付省 4.7%，取整是 95%。"), []);
  });

  it("95.4% 对不上：报错并写出现算的比例", () => {
    const errors = check("季付只有 95.4%、比月付略省");
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^x\.mdx：「季付只有 95\.4%、比月付略省」里的 95\.4% 与数据不一致（按 data\/plans\.json 现算，品牌a同名套餐的长周期价占连续月付的比例为 季付 95\.3%），请改写$/);
  });

  it("说保留率、丢包、倍率等的句子，以及不提长周期的句子都不核对", () => {
    assert.deepEqual(check("季付套餐的晚高峰保留率 95.4%。"), []);
    assert.deepEqual(check("月付套餐丢包 2%；全节点 1x 倍率，覆盖 95.4%。"), []);
    assert.deepEqual(check("这家的退款比例是 50%。"), []);
  });

  it("真实数据：大佬云与浪网的季付写成 95.4% 报错，95.3% 通过", () => {
    const pair = [{ file: "dalaoyun-vs-wavenet.mdx", text: "", brandIds: ["dalaoyun", "wavenet"] }];
    assert.equal(longCycleRatioErrors([{ ...pair[0], text: "季付只有 95.4%、95.9%" }], BRANDS, PLANS).length, 1);
    assert.deepEqual(longCycleRatioErrors([{ ...pair[0], text: "季付只有 95.3%、95.9%" }], BRANDS, PLANS), []);
  });
});

/* ---------- 品牌档案（content/brands/*.mdx） ---------- */

interface BrandDoc {
  file: string;
  brandId: string;
  status: "published" | "draft" | "in_review" | "archived";
  title: string;
  description: string;
  verdict: string | null;
  highlights: string[];
  fit: string[];
  notFit: string[];
  faq: Faq[];
  sources: { title: string; url?: string | null; note?: string | null }[];
  content: string;
}

function brandDocs(): BrandDoc[] {
  const dir = path.join(ROOT, "content", "brands");
  return fs
    .readdirSync(dir)
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join(dir, f), "utf8"));
      return {
        file: `content/brands/${f}`,
        brandId: data.brandId,
        status: data.status,
        title: data.title,
        description: data.description,
        verdict: data.verdict ?? null,
        highlights: data.highlights ?? [],
        fit: data.fit ?? [],
        notFit: data.notFit ?? [],
        faq: data.faq ?? [],
        sources: data.sources ?? [],
        content,
      };
    });
}

/** 品牌档案页面上显示的文字：标题、摘要、一句话结论、特点、适合与不适合、资料来源、正文与 FAQ */
function brandText(d: BrandDoc): string {
  return [d.title, d.description, d.verdict ?? "", ...d.highlights, ...d.fit, ...d.notFit, ...d.sources.flatMap((s) => [s.title, s.note ?? ""]), d.content, ...d.faq.flatMap((f) => [f.q, f.a])].join(
    "\n",
  );
}

/** 交给 pausedSiteTestClaimErrors 的品牌档案：一句话结论、特点、适合与不适合放进正文一起检查 */
function claimInput(d: BrandDoc) {
  return {
    fm: { status: d.status, title: d.title, description: d.description, faq: d.faq, sources: d.sources },
    file: d.file,
    content: [d.verdict ?? "", ...d.highlights, ...d.fit, ...d.notFit, d.content].join("\n"),
  };
}

describe("品牌档案：实测口径与数字护栏", () => {
  const docs = brandDocs();
  const published = docs.filter((d) => d.status === "published");

  it("有已发布的品牌档案（否则这组检查没有对象）", () => {
    assert.ok(published.length > 0);
  });

  it("品牌档案形状的输入：「本站的每条测速记录都注明…」写在正文、特点或 FAQ 里都报错", () => {
    const base: BrandDoc = { file: "content/brands/demo.mdx", brandId: "demo", status: "published", title: "示例机场", description: "示例。", verdict: null, highlights: [], fit: [], notFit: [], faq: [], sources: [], content: "## 一句话认识\n\n正文。" };
    const cases: BrandDoc[] = [
      { ...base, file: "body.mdx", content: "## 节点\n\n本站的每条测速记录都注明测试时间与网络。" },
      { ...base, file: "highlight.mdx", highlights: ["本站的每条测速记录都注明测试网络"] },
      { ...base, file: "faq.mdx", faq: [{ q: "速度怎么样？", a: "本站实测记录显示晚高峰不降速。" }] },
    ];
    const errors = pausedSiteTestClaimErrors(cases.map(claimInput), { paused: true, statement: FIELD_TEST_POLICY.statement });
    assert.equal(errors.length, 3, errors.join("\n"));
    assert.match(errors[0], /^body\.mdx：.*「本站的每条测速记录」/);
    assert.match(errors[1], /^highlight\.mdx：.*「本站的每条测速记录」/);
    assert.match(errors[2], /^faq\.mdx：.*「本站实测记录显示」/);
  });

  it("全部已发布的品牌档案：没有把本站测速写成正在进行的说法", () => {
    assert.deepEqual(pausedSiteTestClaimErrors(published.map(claimInput), FIELD_TEST_POLICY), []);
  });

  it("全部已发布的品牌档案：设备台数说法与长周期百分比都与数据一致", () => {
    assert.deepEqual(
      deviceClaimErrors(
        published.map((d) => ({ file: d.file, text: brandText(d) })),
        BRANDS,
        PLANS,
      ),
      [],
    );
    assert.deepEqual(
      longCycleRatioErrors(
        published.map((d) => ({ file: d.file, text: brandText(d), brandIds: [d.brandId] })),
        BRANDS,
        PLANS,
      ),
      [],
    );
  });

  it("scripts/validate-content.ts 的 renderedBrandArticleText 拼出的文字与上面的品牌档案文字相同", () => {
    for (const d of published) assert.equal(renderedBrandArticleText(d, d.content), brandText(d), d.file);
  });
});

/* ---------- 已发布的指南与对比文章 ---------- */

interface ArticleDoc {
  file: string;
  slug: string;
  fm: Parameters<typeof renderedArticleText>[0] & { status: string };
  content: string;
}

function articleDocs(dir: "guides" | "comparisons"): ArticleDoc[] {
  const abs = path.join(ROOT, "content", dir);
  return fs
    .readdirSync(abs)
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join(abs, f), "utf8"));
      return { file: `content/${dir}/${f}`, slug: data.slug, fm: { ...data, faq: data.faq ?? [], sources: data.sources ?? [], tags: data.tags ?? [] } as ArticleDoc["fm"], content };
    })
    .filter((a) => a.fm.status === "published");
}

describe("已发布的指南与对比文章：全站性说法与长周期百分比", () => {
  const guides = articleDocs("guides");
  const comparisons = articleDocs("comparisons");

  it("有已发布的指南与对比文章（否则这组检查没有对象）", () => {
    assert.ok(guides.length > 0 && comparisons.length > 0);
  });

  it("「周期套餐资料都写明不限设备」「流量包限 1–3 台」在所有已发布文章里都与数据一致", () => {
    const texts = [...guides, ...comparisons].map((a) => ({ file: a.file, text: renderedArticleText(a.fm, a.content) }));
    // 周期套餐资料都写明不限设备时，至少一篇文章写了这句全站性说法，否则这条检查没有对象；
    // 数据里有周期套餐没写明设备上限时（2026-12-01 梯子云上线后），文章不该再写这句，改看「流量包限 1–3 台」有没有对象
    if (ALL_PERIOD_UNLIMITED) {
      assert.ok(
        texts.some((t) => /周期套餐(?:的)?(?:资料)?都写明了?不限设备/.test(t.text)),
        "按现在的内容，至少一篇文章写了这句全站性说法，否则这条检查没有对象",
      );
    }
    assert.ok(
      texts.some((t) => /流量包\s*限\s*\d+\s*[–-]\s*\d+\s*台/.test(t.text)),
      "按现在的内容，至少一篇文章写了流量包的台数上限，否则这条检查没有对象",
    );
    assert.deepEqual(deviceClaimErrors(texts, BRANDS, PLANS), []);
  });

  it("对比文章里说到长周期的百分比，都等于这两家同名套餐算出的比例（例如大佬云季付 95.3%）", () => {
    const entries = comparisonsJson as unknown as { slug: string; brandIds: string[] }[];
    const inputs = comparisons.map((a) => {
      const entry = entries.find((e) => e.slug === a.slug);
      assert.ok(entry, `data/comparisons.json 里没有 ${a.slug}`);
      return { file: a.file, text: renderedArticleText(a.fm, a.content), brandIds: entry.brandIds };
    });
    assert.deepEqual(longCycleRatioErrors(inputs, BRANDS, PLANS), []);
    const dw = inputs.find((i) => i.file.endsWith("dalaoyun-vs-wavenet.mdx"));
    assert.ok(dw?.text.includes("季付只有 95.3%、95.9%"), "dalaoyun-vs-wavenet 的季付比例应为 95.3%");
  });
});
