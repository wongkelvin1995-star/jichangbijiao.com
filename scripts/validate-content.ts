/**
 * 内容与数据校验（构建前执行；失败则阻止构建）。
 *  1. Zod 校验所有 JSON 数据与 MDX frontmatter
 *  2. 引用完整性：brandId / sourceIds / related / relatedBrands / comparison.contentFile
 *  3. 唯一性：id、slug
 *  4. 发布规则：published 的对比必须有 published 文章；published 文章 description 长度合规
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

import { countArticleChars, splitBrandArticle } from "../lib/brand-article-slots";
import { fieldTestSlug } from "../lib/field-tests";
import { computePlanEconomics } from "../lib/pricing";
import {
  articleFrontmatterSchema,
  brandArticleFrontmatterSchema,
  brandCardSchema,
  brandHistorySchema,
  brandIconSchema,
  brandSchema,
  changeLogSchema,
  comparisonSchema,
  fieldTestSchema,
  normalizeFrontmatterDates,
  planSchema,
  reviewSchema,
  sourceSchema,
  speedTestSchema,
} from "../lib/schemas";
import { SCENARIOS } from "../lib/scenarios";
import { FIELD_TEST_POLICY, type FieldTestPolicy } from "../lib/scoring";
import { brandDataErrors, brandDataWarnings, readArticleDocs } from "./checks/brand-data";
import { budgetFigureErrors, deviceClaimErrors, longCycleRatioErrors } from "./guards/article-numbers";

const root = process.cwd();
const errors: string[] = [];
const warnings: string[] = [];

function readJson(rel: string): unknown[] {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    errors.push(`缺少文件 ${rel}`);
    return [];
  }
  try {
    const data = JSON.parse(fs.readFileSync(full, "utf8"));
    if (!Array.isArray(data)) {
      errors.push(`${rel} 必须是数组`);
      return [];
    }
    return data;
  } catch (e) {
    errors.push(`${rel} 不是合法 JSON：${(e as Error).message}`);
    return [];
  }
}

function validateAll<T>(rel: string, schema: { safeParse: (v: unknown) => { success: boolean; data?: T; error?: { issues: { path: PropertyKey[]; message: string }[] } } }): T[] {
  const rows = readJson(rel);
  const out: T[] = [];
  rows.forEach((row, i) => {
    const r = schema.safeParse(row);
    if (r.success && r.data !== undefined) out.push(r.data);
    else {
      for (const issue of r.error?.issues ?? []) {
        errors.push(`${rel}[${i}] ${issue.path.join(".")}: ${issue.message}`);
      }
    }
  });
  return out;
}

function unique(label: string, values: string[]) {
  const seen = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) errors.push(`${label} 重复：${v}`);
    seen.add(v);
  }
}

type Brand = ReturnType<typeof brandSchema.parse>;
type Plan = ReturnType<typeof planSchema.parse>;
type SpeedTest = ReturnType<typeof speedTestSchema.parse>;
type Source = ReturnType<typeof sourceSchema.parse>;
type Comparison = ReturnType<typeof comparisonSchema.parse>;
type Fm = ReturnType<typeof articleFrontmatterSchema.parse>;
type ChangeLogEntry = ReturnType<typeof changeLogSchema.parse>;

const brands = [...validateAll<Brand>("data/brands.json", brandSchema), ...validateAll<Brand>("data/examples/brands.json", brandSchema)];
const plans = [...validateAll<Plan>("data/plans.json", planSchema), ...validateAll<Plan>("data/examples/plans.json", planSchema)];
const tests = [...validateAll<SpeedTest>("data/speedtests.json", speedTestSchema), ...validateAll<SpeedTest>("data/examples/speedtests.json", speedTestSchema)];
const sources = [...validateAll<Source>("data/sources.json", sourceSchema), ...validateAll<Source>("data/examples/sources.json", sourceSchema)];
const comparisons = validateAll<Comparison>("data/comparisons.json", comparisonSchema);
validateAll("data/reviews.json", reviewSchema);
const changelogRows = validateAll<ChangeLogEntry>("data/changelog.json", changeLogSchema);

// 演示数据必须带 isExample
for (const b of validateAll<Brand>("data/examples/brands.json", brandSchema)) if (!b.isExample) errors.push(`examples/brands.json 中 ${b.id} 缺少 isExample:true`);
for (const b of validateAll<Brand>("data/brands.json", brandSchema)) if (b.isExample) errors.push(`brands.json 中 ${b.id} 不应标记 isExample`);

unique("brand.id", brands.map((b) => b.id));
unique("brand.slug", brands.map((b) => b.slug));
unique("plan.id", plans.map((p) => p.id));
unique("speedtest.id", tests.map((t) => t.id));
unique("speedtest.slug", tests.map((t) => t.slug));
unique("source.id", sources.map((s) => s.id));
unique("comparison.id", comparisons.map((c) => c.id));
unique("comparison.slug", comparisons.map((c) => c.slug));
// npm run indexnow -- --changelog <id> 按 id 找记录，更新记录的 id 不能重复
unique("changelog.id", changelogRows.map((e) => e.id));

const brandIds = new Set(brands.map((b) => b.id));
const sourceIds = new Set(sources.map((s) => s.id));

for (const b of brands) {
  for (const s of b.sourceIds) if (!sourceIds.has(s)) errors.push(`品牌 ${b.id} 引用了不存在的来源 ${s}`);
  for (const key of ["clients", "support"] as const) {
    const a = b.assessments?.[key];
    if (a) for (const s of a.sourceIds) if (!sourceIds.has(s)) errors.push(`品牌 ${b.id} 的 ${key} 评估引用了不存在的来源 ${s}`);
  }
}
// 线路类别（IEPL / IPLC / BGP 等）与代理协议（VLESS / Shadowsocks 等）是两回事，不能填错栏位
const PROTOCOL_WORDS = /VLESS|VMess|Shadowsocks|Trojan|Hysteria|TUIC|WireGuard|\bSSR?\b/i;
const LINE_WORDS = /IEPL|IPLC|BGP|专线|中转|直连/i;
for (const b of brands) {
  for (const p of b.protocols ?? []) if (LINE_WORDS.test(p)) errors.push(`品牌 ${b.id} 的协议栏里出现了线路类别“${p}”：线路请填在 lineTypes`);
  for (const l of b.lineTypes ?? []) if (PROTOCOL_WORDS.test(l)) errors.push(`品牌 ${b.id} 的线路栏里出现了代理协议“${l}”：协议请填在 protocols`);
}

for (const p of plans) {
  // 一次性套餐的流量是总量，不能按“每月重置”记录，否则会被当成每月流量来折算
  if (p.billingCycle === "one_time" && p.trafficPeriod === "monthly") {
    errors.push(`套餐 ${p.id} 是一次性套餐，trafficPeriod 不能是 monthly（一次性总流量不是每月流量）`);
  }
  if (!brandIds.has(p.brandId)) errors.push(`套餐 ${p.id} 引用了不存在的品牌 ${p.brandId}`);
  for (const s of p.sourceIds) if (!sourceIds.has(s)) errors.push(`套餐 ${p.id} 引用了不存在的来源 ${s}`);
  const brand = brands.find((b) => b.id === p.brandId);
  if (brand?.isExample && !p.isExample) errors.push(`套餐 ${p.id} 属于演示品牌但缺少 isExample`);
}
for (const t of tests) {
  if (!brandIds.has(t.brandId)) errors.push(`测速 ${t.id} 引用了不存在的品牌 ${t.brandId}`);
  const brand = brands.find((b) => b.id === t.brandId);
  if (brand?.isExample && !t.isExample) errors.push(`测速 ${t.id} 属于演示品牌但缺少 isExample`);
}

// ---------- 速度测试以外的实测记录 ----------
type FieldTest = ReturnType<typeof fieldTestSchema.parse>;
const realFieldTests = validateAll<FieldTest>("data/field-tests.json", fieldTestSchema);
const exampleFieldTests = validateAll<FieldTest>("data/examples/field-tests.json", fieldTestSchema);
const fieldTests = [...realFieldTests, ...exampleFieldTests];
unique("field-test.id", fieldTests.map((t) => t.id));
for (const t of realFieldTests) if (t.isExample) errors.push(`field-tests.json 中 ${t.id} 不应标记 isExample`);
for (const t of exampleFieldTests) if (!t.isExample) errors.push(`examples/field-tests.json 中 ${t.id} 缺少 isExample:true`);
// 已公开的记录要有本站收录日期：记录页的 datePublished、sitemap lastmod 与页面上的「本站收录」都读它（审计 TS-05）
for (const t of realFieldTests) {
  if (t.status === "published" && !t.publishedAt) errors.push(`实测记录 ${t.id} 为 published 但没有 publishedAt（本站收录日期，由导入脚本按收录它的更新记录写入）`);
}
for (const t of fieldTests) {
  const brand = brands.find((b) => b.id === t.brandId);
  if (!brand) errors.push(`实测记录 ${t.id} 引用了不存在的品牌 ${t.brandId}`);
  else if (!!brand.isExample !== !!t.isExample) errors.push(`实测记录 ${t.id} 与品牌 ${t.brandId} 的演示标记不一致`);
  if ("nodes" in t) unique(`实测记录 ${t.id} 的节点名称`, t.nodes.map((n) => n.name));
}

// ---------- 实测口径与数据要对得上 ----------
// lib/scoring.ts 的 FIELD_TEST_POLICY.paused 为 true 时，各页面都写着「本站暂不提供实测截图」、排行榜排的是资料面排名。
// 这时如果又发布了本站自己的测速或实测记录，页面会一边说「暂不提供」一边列出记录，所以这里直接拦下来：
// 要么先把开关改回 false，要么把记录留在草稿状态。品牌方提供的记录不受影响。
if (FIELD_TEST_POLICY.paused) {
  const liveSiteSpeedTests = tests.filter((t) => !t.isExample && t.status === "published");
  const liveSiteFieldTests = realFieldTests.filter((t) => t.status === "published" && t.conductedBy === "site");
  if (liveSiteSpeedTests.length || liveSiteFieldTests.length) {
    errors.push(
      `实测口径仍是「${FIELD_TEST_POLICY.statement}」（lib/scoring.ts 的 FIELD_TEST_POLICY.paused 为 true），但已发布了本站实测记录：` +
        `${[...liveSiteSpeedTests.map((t) => t.id), ...liveSiteFieldTests.map((t) => t.id)].join("、")}。请先把 paused 改为 false，或把这些记录留在草稿状态。`,
    );
  }
}

// ---------- 品牌卡四行说明 ----------
type BrandCard = ReturnType<typeof brandCardSchema.parse>;
const brandCards = validateAll<BrandCard>("data/brand-cards.json", brandCardSchema);
unique("brand-card.brandId", brandCards.map((c) => c.brandId));
for (const c of brandCards) if (!brandIds.has(c.brandId)) errors.push(`品牌卡说明引用了不存在的品牌 ${c.brandId}`);
for (const b of brands) {
  if (!b.isExample && b.status === "published" && !brandCards.some((c) => c.brandId === b.id)) {
    warnings.push(`品牌 ${b.id} 没有品牌卡说明（data/brand-cards.json），卡片上不会显示“线路 / 优势 / 使用 / 注意”`);
  }
}

// ---------- 文章 ----------
function loadArticles(dir: string): { fm: Fm; file: string; content: string }[] {
  const full = path.join(root, "content", dir);
  if (!fs.existsSync(full)) return [];
  const out: { fm: Fm; file: string; content: string }[] = [];
  for (const file of fs.readdirSync(full).filter((f) => /\.mdx?$/.test(f))) {
    const raw = fs.readFileSync(path.join(full, file), "utf8");
    const { data, content } = matter(raw);
    const r = articleFrontmatterSchema.safeParse(normalizeFrontmatterDates(data));
    if (!r.success) {
      for (const issue of r.error.issues) errors.push(`content/${dir}/${file} frontmatter ${issue.path.join(".")}: ${issue.message}`);
      continue;
    }
    const fm = r.data;
    if (fm.slug !== file.replace(/\.mdx?$/, "")) errors.push(`content/${dir}/${file}：slug (${fm.slug}) 必须与文件名一致`);
    if (fm.updatedAt < fm.publishedAt) errors.push(`content/${dir}/${file}：updatedAt 早于 publishedAt`);
    if (!/^#{2}\s/m.test(content)) warnings.push(`content/${dir}/${file}：没有 H2 标题，目录为空`);
    if (/^#\s/m.test(content)) errors.push(`content/${dir}/${file}：正文不应包含 H1（页面 H1 由标题生成）`);
    if (fm.status === "published") {
      if (!fm.reviewedAt) errors.push(`content/${dir}/${file}：已发布文章必须有 reviewedAt`);
      if (/【待核实后填写】/.test(content)) errors.push(`content/${dir}/${file}：已发布文章仍含“待核实后填写”占位`);
    }
    out.push({ fm, file, content });
  }
  return out;
}

const guides = loadArticles("guides");
const comparisonArticles = loadArticles("comparisons");
const allSlugs = new Set([...guides.map((g) => g.fm.slug), ...comparisonArticles.map((c) => c.fm.slug)]);
unique("article.slug", [...guides.map((g) => g.fm.slug), ...comparisonArticles.map((c) => c.fm.slug)]);

for (const { fm, file } of [...guides, ...comparisonArticles]) {
  for (const r of fm.related) if (!allSlugs.has(r)) errors.push(`${file}：related 引用了不存在的文章 ${r}`);
  for (const b of fm.relatedBrands) if (!brandIds.has(b)) errors.push(`${file}：relatedBrands 引用了不存在的品牌 ${b}`);
  if (fm.category === "scenario") {
    if (!fm.scenario) errors.push(`${file}：场景文章必须设置 scenario`);
    else if (!SCENARIOS.some((s) => s.id === fm.scenario)) errors.push(`${file}：scenario ${fm.scenario} 不在 lib/scenarios.ts 中`);
    else {
      const sc = SCENARIOS.find((s) => s.id === fm.scenario)!;
      if (sc.slug !== fm.slug) errors.push(`${file}：场景 ${sc.id} 在 lib/scenarios.ts 中的 slug 为 ${sc.slug}，与文章 slug 不一致`);
    }
  }
  if (fm.category === "comparison" && !comparisonArticles.some((c) => c.file === file)) errors.push(`${file}：comparison 类别文章应放在 content/comparisons/`);
}
for (const s of SCENARIOS) {
  if (!guides.some((g) => g.fm.scenario === s.id)) warnings.push(`场景 ${s.id} 没有对应的内容页（首页导航将显示“专题整理中”）`);
}

// 反向护栏：实测口径恢复（paused 改回 false）以后，文章里还写着「暂不提供实测截图」「资料面排名」的地方就过时了。
// 页面代码会跟着开关自动切换，但写进 MDX 的文字不会，所以在这里拦下来，提醒同步改文章。
if (!FIELD_TEST_POLICY.paused) {
  for (const { fm, file, content } of [...guides, ...comparisonArticles]) {
    if (fm.status !== "published") continue;
    const text = `${content}\n${fm.faq.map((f) => `${f.q}\n${f.a}`).join("\n")}`;
    if (text.includes(FIELD_TEST_POLICY.statement) || text.includes("资料面排名")) {
      errors.push(`${file}：实测口径已恢复（FIELD_TEST_POLICY.paused 为 false），但正文或 FAQ 仍写着「${FIELD_TEST_POLICY.statement}」或「资料面排名」，请同步改写`);
    }
  }
}

/**
 * 正向护栏用的说法表：实测口径暂停期间，这些说法等于宣称本站自己的测速正在进行、或已经有了结果。
 * 来源是 2026-11-18 审计（CB-04）找出的过时句子，以及 2026-11-24 复核（R2-03）补充的换个说法的同类句子。
 *
 * 按“主语 + 肯定的现在时谓语”判断，不按关键词（复核 R2-03：关键词写法会误报准确的句子，换个说法又漏报）：
 *  - 主语是「本站（的）（每条 / 所有）测速 / 实测（记录 / 数据 / 结果）」，谓语紧跟在主语后面，
 *    中间只能隔「都、均、也、会、逐条」这类副词，或「与品牌页」这样的并列主语；
 *  - 主语在宾语位置时后面没有谓语，不算：「目前还没有公开本站的测速记录」「站内尚未发布本站的实测记录」；
 *  - 说明现状、评分规则的谓语不在表里，不算：「本站的测速记录目前为 0 条」「本站用晚高峰保留率作为稳定性评分的一项」；
 *  - 同一小句里主语前面有否定，不算：「没有本站实测数据表明哪家更快」；
 *  - 写明数据来自品牌方、第三方的，不算：「本站的测速数据来自品牌方提供的截图，本站未复测」；
 *  - 写恢复公开实测以后的做法，不算：整句在「恢复公开实测后」之下，或用「将」这类将来时（谓语前出现「将」就接不上了）。
 * 匹配前先去掉 Markdown 的链接网址、强调符号与组件标签，句子按「。！？；」、换行和表格竖线切开。
 */
export const PAUSED_SITE_TEST_CLAIMS: readonly { phrase: string; pattern: RegExp }[] = (() => {
  /** 主语前半：本站（的） */
  const SITE = "本站的?";
  /** 测速、实测 */
  const TEST = "(?:测速|实测)";
  /** 记录、数据、结果 */
  const KIND = "(?:记录|数据|结果)";
  /**
   * 主语和谓语之间允许的并列主语，例如「与品牌页」。并列部分不能越过「分开、分别、单独、区分」：
   * 「本站实测记录与外部测速数据分开展示」说的是两类数据怎么摆放，不是本站已经有了实测记录
   */
  const WITH = "(?:[与和及](?:(?!分开|分别|单独|区分)[^，,。；;！？!?\\n]){1,8}?)?";
  /** 主语和谓语之间允许的副词；「将、以后、目前、没有」这类都不在里面 */
  const ADV = "(?:都|均|也|还|会|全部|一律|逐条|一一|同时)*";
  /** 记录本身怎样：注明、包含、公开…（不收「记录」：主语里的「记录」可以省略，收了它「本站的测速记录」四个字自己就会命中） */
  const RECORD_VERB = "(?:注明|写明|标明|标注|包含|包括|附有?|附带|带有|公开|列出|覆盖|展示)";
  /** 来源是品牌方、第三方这类外部方时不算本站自己的测速 */
  const NOT_EXTERNAL = "(?!品牌|第三方|外部|服务商|官方|用户|读者|网友)";
  const re = (source: string) => new RegExp(source);
  return [
    { phrase: "本站的每条测速记录", pattern: re(`${SITE}(?:每一?条|所有|全部)的?${TEST}${KIND}?${WITH}${ADV}${RECORD_VERB}`) },
    { phrase: "本站的测速记录", pattern: re(`${SITE}${TEST}${KIND}?${WITH}${ADV}${RECORD_VERB}`) },
    { phrase: "本站的测速来自", pattern: re(`${SITE}${TEST}${KIND}?${ADV}(?:来自|取自|出自)${NOT_EXTERNAL}`) },
    { phrase: "本站的测速使用", pattern: re(`${SITE}${TEST}${KIND}?${ADV}(?:使用|采用|基于|用的是)${NOT_EXTERNAL}`) },
    { phrase: "本站实测记录显示", pattern: re(`${SITE}${TEST}${KIND}?${ADV}(?:显示|表明|证明|发现|反映)`) },
    { phrase: "对每条记录公开这些字段", pattern: re(`[对为]每一?条${TEST}?记录(?:都|均)?公开`) },
    { phrase: "本站用晚高峰保留率衡量", pattern: re("本站(?:用|以|通过|拿)晚高峰保留率(?:（[^）]*）|\\([^)]*\\))?来?(?:衡量|测量|评估|判断|检验|反映)") },
    { phrase: "本站定期测速", pattern: re(`本站会?(?:定期|每月|每周|每天|每日|按月|按周|持续|长期|一直|坚持)(?:在[^，,。；;\\n]{1,10}?)?(?:测速|实测|复测|测量|检测)`) },
  ];
})();

/** 同一张说法表的全局匹配版本，逐个找出命中位置用（导出的表不带 g，免得调用方用 test() 时被 lastIndex 影响） */
const PAUSED_SITE_TEST_CLAIMS_GLOBAL = PAUSED_SITE_TEST_CLAIMS.map((c) => ({ phrase: c.phrase, pattern: new RegExp(c.pattern.source, "g") }));

/** 整句写的是恢复公开实测以后的做法 */
const RESUMED_FUTURE = /恢复[^，,。；;\n]{0,6}?(?:以?后|之后|时)|口径恢复|今后|将来|届时|日后/;
/** 主语前面的否定：没有本站实测数据表明…、不计入本站的实测记录… */
const NEGATION_BEFORE = /没|无(?!忧|论)|未|并非|不是|不存在|不计入|不属于|不含|不包括|不算/;

/** 先把 Markdown 链接换成链接文字，去掉强调符号；组件与 HTML 标签当作句子边界 */
function plainClaimText(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<\/?[A-Za-z][^>]*>/g, "\n")
    .replace(/[*`~]/g, "");
}

/** 文本里出现的过时自述，按说法表的顺序各列一次；没有命中返回空数组 */
export function findPausedSiteTestClaims(text: string): string[] {
  const hits = new Set<string>();
  for (const sentence of plainClaimText(text).split(/[。！？!?；;\n|]/)) {
    if (!sentence.trim() || RESUMED_FUTURE.test(sentence)) continue;
    for (const { phrase, pattern } of PAUSED_SITE_TEST_CLAIMS_GLOBAL) {
      if (hits.has(phrase)) continue;
      for (const m of sentence.matchAll(pattern)) {
        // 同一小句（逗号、冒号之后）里，主语前面有否定的不算
        const clauseStart = Math.max(...["，", ",", "：", ":"].map((sep) => sentence.lastIndexOf(sep, m.index - 1))) + 1;
        if (!NEGATION_BEFORE.test(sentence.slice(clauseStart, m.index))) {
          hits.add(phrase);
          break;
        }
      }
    }
  }
  return PAUSED_SITE_TEST_CLAIMS.map((c) => c.phrase).filter((p) => hits.has(p));
}

/** 正向护栏要检查的文章字段：页面上会显示的文字都在里面（标题、SEO 标题、摘要、搜索意图、标签、资料来源、正文、FAQ） */
type ClaimCheckedFm = Pick<Fm, "status" | "title" | "description" | "faq"> & Partial<Pick<Fm, "seoTitle" | "intent" | "tags" | "sources">>;

/** 一篇文章在页面上显示的全部文字，按行拼起来 */
export function renderedArticleText(fm: Omit<ClaimCheckedFm, "status">, content: string): string {
  return [
    fm.title,
    fm.seoTitle ?? "",
    fm.description,
    fm.intent ?? "",
    ...(fm.tags ?? []),
    ...(fm.sources ?? []).flatMap((s) => [s.title, s.note ?? ""]),
    content,
    ...fm.faq.flatMap((f) => [f.q, f.a]),
  ].join("\n");
}

/**
 * 正向护栏：实测口径暂停期间（paused 为 true），站内没有公开的本站实测，方法页也这样写。
 * 已发布文章页面上显示的文字（标题、摘要、搜索意图、标签、资料来源说明、正文或 FAQ）如果还写着「本站的每条测速记录都注明…」
 * 这类现在时的自述，就和方法页互相矛盾，这里逐篇列出来。口径恢复（paused 为 false）后这条不检查，改由上面的反向护栏接手。
 */
export function pausedSiteTestClaimErrors(
  articles: { fm: ClaimCheckedFm; file: string; content: string }[],
  policy: Pick<FieldTestPolicy, "paused" | "statement">,
): string[] {
  if (!policy.paused) return [];
  const out: string[] = [];
  for (const { fm, file, content } of articles) {
    if (fm.status !== "published") continue;
    const hits = findPausedSiteTestClaims(renderedArticleText(fm, content));
    if (hits.length) {
      out.push(
        `${file}：实测口径是「${policy.statement}」（FIELD_TEST_POLICY.paused 为 true），但页面上的文字（标题、摘要、搜索意图、标签、资料来源说明、正文或 FAQ）仍把本站自己的测速写成正在进行：` +
          `${hits.map((h) => `「${h}」`).join("、")}。请改写为现状（站内现有记录都是外部提供、本站未复测），以后的做法写成「恢复公开实测后，每条记录将…」`,
      );
    }
  }
  return out;
}
errors.push(...pausedSiteTestClaimErrors([...guides, ...comparisonArticles], FIELD_TEST_POLICY));

/**
 * 一次性流量包的有效期说法要和数据对得上（复核 R2-02）。
 * 本站收录的流量包现在都写明流量不过期（validityDays 为 "never"），/compare/ 和几篇指南都这样写。
 *  - 以后收录了带有效期、或有效期没写明的流量包，「流量包资料都写明不过期」就不成立了，这里拦下来提醒改文字；
 *  - 反过来，流量包都不过期时，把一次性流量包写成「在有效期内用完」也不对（/compare/ 改写前的旧句）。
 * 只认这两种写法；「一次性（有有效期）」这类泛指计费类别的说明不受影响。
 */
export const ALL_PACKS_NEVER_EXPIRE_CLAIM = /流量包的?(?:资料)?都(?:写明|注明|标注|说明)了?(?:流量)?不过期/;
export const PACKS_EXPIRE_CLAIM = /一次性流量包[^。；;，,\n]{0,12}?有效期内用完/;

export function packExpiryClaimErrors(
  texts: { file: string; text: string }[],
  packs: { id: string; validityDays?: number | "never" | null }[],
): string[] {
  const notNever = packs.filter((p) => p.validityDays !== "never");
  const allNever = packs.length > 0 && notNever.length === 0;
  const out: string[] = [];
  for (const { file, text } of texts) {
    // JSX 里一句话可能折行，先把换行与缩进收成一个空格
    const flat = text.replace(/\s*\n\s*/g, " ");
    if (!allNever && ALL_PACKS_NEVER_EXPIRE_CLAIM.test(flat)) {
      out.push(
        packs.length
          ? `${file}：写着本站收录的流量包都写明流量不过期，但 ${notNever.map((p) => p.id).join("、")} 的有效期不是「不过期」（validityDays 为数字或未写明），请改写`
          : `${file}：写着本站收录的流量包都写明流量不过期，但已发布品牌目前没有一次性流量包，请改写`,
      );
    }
    if (allNever && PACKS_EXPIRE_CLAIM.test(flat)) {
      out.push(`${file}：把一次性流量包写成要在有效期内用完，但本站收录的 ${packs.length} 个一次性流量包都写明流量不过期，请改写`);
    }
  }
  return out;
}

/** 写到「本站收录的流量包」有效期的页面代码（文章之外） */
export const PACK_CLAIM_PAGE_FILES = ["app/compare/page.tsx"];
{
  const liveBrandIds = new Set(brands.filter((b) => !b.isExample && b.status === "published").map((b) => b.id));
  const livePacks = plans.filter((p) => !p.isExample && p.billingCycle === "one_time" && liveBrandIds.has(p.brandId));
  const texts = [
    ...[...guides, ...comparisonArticles]
      .filter((a) => a.fm.status === "published")
      .map((a) => ({ file: a.file, text: renderedArticleText(a.fm, a.content) })),
    ...PACK_CLAIM_PAGE_FILES.filter((rel) => fs.existsSync(path.join(root, rel))).map((rel) => ({ file: rel, text: fs.readFileSync(path.join(root, rel), "utf8") })),
  ];
  errors.push(...packExpiryClaimErrors(texts, livePacks));
}

// 文章数字护栏的取数范围（复核 R2-10、审计 CB-13、CC-07）：已发布、非演示的品牌与它们的非演示套餐；
// lib/article-data.ts 再按核实状态与币种筛选，与正文里的数据组件同一套口径
const liveBrands = brands.filter((b) => !b.isExample && b.status === "published");
const liveBrandIdSet = new Set(liveBrands.map((b) => b.id));
const livePlans = plans.filter((p) => !p.isExample && liveBrandIdSet.has(p.brandId));

// 低预算的金额、流量与说法（复核 R2-10）：scenario-low-budget 的标题、摘要与 FAQ，以及 lib/scenarios.ts 的低预算摘要放不进数据组件，按数据核对
{
  const lowBudget = guides.find((g) => g.fm.slug === "scenario-low-budget" && g.fm.status === "published");
  const summary = SCENARIOS.find((s) => s.id === "low-budget");
  errors.push(
    ...budgetFigureErrors(
      {
        lowBudget: lowBudget
          ? {
              file: `content/guides/${lowBudget.file}`,
              frontmatterText: [lowBudget.fm.title, lowBudget.fm.description, ...lowBudget.fm.faq.flatMap((f) => [f.q, f.a])].join("\n"),
              body: lowBudget.content,
            }
          : null,
        scenarioSummary: summary ? { file: "lib/scenarios.ts", text: `${summary.label}\n${summary.summary}` } : null,
      },
      liveBrands,
      livePlans,
    ),
  );
}

for (const c of comparisons) {
  for (const b of c.brandIds) if (!brandIds.has(b)) errors.push(`对比 ${c.id} 引用了不存在的品牌 ${b}`);
  const article = comparisonArticles.find((a) => a.file === c.contentFile);
  if (!article) errors.push(`对比 ${c.id} 的 contentFile ${c.contentFile} 不存在`);
  else {
    if (article.fm.slug !== c.slug) errors.push(`对比 ${c.id} 的 slug 与文章 slug 不一致`);
    if (c.status === "published" && article.fm.status !== "published") errors.push(`对比 ${c.id} 已发布但文章仍为 ${article.fm.status}`);
    if (c.status === "published") {
      const hasData = c.brandIds.every((id) => brands.find((b) => b.id === id)?.dataStatus === "verified");
      if (!hasData) errors.push(`对比 ${c.id} 已发布，但品牌资料尚未全部核实（禁止发布无依据的品牌比较）`);
      // 已下线或还是草稿的品牌，品牌页返回 404；已发布的对比文章不能指向这样的品牌
      for (const id of c.brandIds) {
        const b = brands.find((x) => x.id === id);
        if (b && b.status !== "published") errors.push(`对比 ${c.id} 已发布，但品牌 ${id} 不是公开状态（${b.status}），文章里的品牌链接会指向 404`);
      }
    }
  }
}

// ---------- 品牌图标 ----------
type BrandIcon = ReturnType<typeof brandIconSchema.parse>;
const brandIcons = validateAll<BrandIcon>("data/brand-icons.json", brandIconSchema);
unique("brand-icon.brandId", brandIcons.map((i) => i.brandId));
for (const icon of brandIcons) {
  if (!brandIds.has(icon.brandId)) errors.push(`品牌图标引用了不存在的品牌 ${icon.brandId}`);
  if (!fs.existsSync(path.join(root, "public", icon.src))) errors.push(`品牌图标文件不存在：public${icon.src}`);
}
for (const b of brands) {
  if (!b.isExample && b.status === "published" && !brandIcons.some((i) => i.brandId === b.id)) {
    warnings.push(`品牌 ${b.id} 没有图标（data/brand-icons.json），页面会显示名称首字`);
  }
}

// ---------- 品牌发展记录 ----------
type BrandHistory = ReturnType<typeof brandHistorySchema.parse>;
const brandHistory = validateAll<BrandHistory>("data/brand-history.json", brandHistorySchema);
unique("brand-history.brandId", brandHistory.map((h) => h.brandId));
for (const h of brandHistory) {
  if (!brandIds.has(h.brandId)) errors.push(`发展记录引用了不存在的品牌 ${h.brandId}`);
  for (const e of h.events) for (const s of e.sourceIds) if (!sourceIds.has(s)) errors.push(`品牌 ${h.brandId} 的发展记录“${e.title}”引用了不存在的来源 ${s}`);
}

// ---------- 实测记录的 URL 片段不能与测速记录冲突 ----------
unique("speedtests 路由 slug（测速记录 + 实测记录）", [...tests.map((t) => t.slug), ...fieldTests.map((t) => fieldTestSlug(t.id))]);

/**
 * 事实核对提示（只产生警告，供人工逐项核对）：
 * 文章里出现的金额与流量，应能在相关品牌的套餐数据里找到对应值（一次付款金额、折算月价、每 GB 成本、流量额度）。
 * 找不到的数字不一定是错的（例如差价、省下的金额），但每一个都要有人确认过来源。
 */
function factLint(label: string, text: string, relatedBrandIds: string[]) {
  const related = plans.filter((p) => relatedBrandIds.includes(p.brandId));
  if (!related.length) return;
  const names = relatedBrandIds.map((id) => brands.find((b) => b.id === id)?.name ?? id).join("、");
  const allowedMoney: number[] = [];
  const allowedGB: number[] = [];
  for (const p of related) {
    const eco = computePlanEconomics(p as Parameters<typeof computePlanEconomics>[0]);
    allowedMoney.push(p.price);
    if (eco.monthlyEquivalent !== null) allowedMoney.push(eco.monthlyEquivalent, Math.round(eco.monthlyEquivalent * 10) / 10, Math.round(eco.monthlyEquivalent));
    if (eco.costPerGB !== null) allowedMoney.push(eco.costPerGB, Math.round(eco.costPerGB * 1000) / 1000, Math.round(eco.costPerGB * 100) / 100);
    if (p.trafficGB !== null) allowedGB.push(p.trafficGB);
    if (eco.totalTrafficGB !== null) allowedGB.push(eco.totalTrafficGB);
    if (eco.monthlyTrafficGB !== null) allowedGB.push(eco.monthlyTrafficGB);
  }
  const near = (list: number[], v: number) => list.some((a) => Math.abs(a - v) < 0.0006);
  // 套餐备注、支付方式、品牌自述里写到的数字也算有依据（例如“用完可付费重置（¥612）”“付款 ¥500 及以上需联系客服”）
  const dataText = JSON.stringify(related) + JSON.stringify(brands.filter((b) => relatedBrandIds.includes(b.id)));
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const inNotes = (source: string) => new RegExp(`(?<![0-9.])${source}(?![0-9])`).test(dataText);

  const oddMoney = [...new Set([...text.matchAll(/¥\s?(\d+(?:\.\d+)?)/g)].map((m) => m[1]))].filter((v) => !near(allowedMoney, Number(v)) && !inNotes(esc(v)));
  const oddGB = [...new Set([...text.matchAll(/(\d+(?:\.\d+)?)\s?(GB|TB)/g)].map((m) => `${m[1]} ${m[2]}`))].filter((v) => {
    const [n, unit] = v.split(" ");
    if (near(allowedGB, unit === "TB" ? Number(n) * 1024 : Number(n))) return false;
    return !inNotes(`${esc(n)}\\s?${unit}`);
  });
  if (oddMoney.length) warnings.push(`${label}：以下金额在 ${names} 的套餐数据里找不到对应值，请人工核对：${oddMoney.map((v) => `¥${v}`).join("、")}`);
  if (oddGB.length) warnings.push(`${label}：以下流量在 ${names} 的套餐数据里找不到对应值，请人工核对：${oddGB.join("、")}`);
}

// 对比文章同样做事实核对提示：金额与流量要能在两个品牌的套餐数据里找到
for (const c of comparisons) {
  const article = comparisonArticles.find((a) => a.file === c.contentFile);
  if (article) factLint(`content/comparisons/${article.file}`, [article.content, article.fm.description, ...article.fm.faq.flatMap((f) => [f.q, f.a])].join("\n"), [...c.brandIds]);
}

// ---------- 品牌档案文章（content/brands/） ----------
type BrandFm = ReturnType<typeof brandArticleFrontmatterSchema.parse>;
const brandArticles: { fm: BrandFm; file: string; chars: number }[] = [];

/** 品牌档案在品牌页上显示的全部文字，按行拼起来：标题、摘要、一句话结论、特点、适合与不适合、资料来源、正文与 FAQ */
export function renderedBrandArticleText(
  fm: Pick<BrandFm, "title" | "description" | "verdict" | "highlights" | "fit" | "notFit" | "sources" | "faq">,
  content: string,
): string {
  return [
    fm.title,
    fm.description,
    fm.verdict ?? "",
    ...fm.highlights,
    ...fm.fit,
    ...fm.notFit,
    ...fm.sources.flatMap((s) => [s.title, s.note ?? ""]),
    content,
    ...fm.faq.flatMap((f) => [f.q, f.a]),
  ].join("\n");
}

// 已发布品牌档案交给文章护栏的输入（审计 CB-04、CB-13、CC-07）：实测口径、设备台数说法与长周期百分比，与指南、对比文章同一套检查
const brandClaimInputs: { fm: ClaimCheckedFm; file: string; content: string }[] = [];
const brandRenderedTexts: { file: string; text: string; brandIds: string[] }[] = [];
const brandsDir = path.join(root, "content", "brands");
if (fs.existsSync(brandsDir)) {
  for (const file of fs.readdirSync(brandsDir).filter((f) => /\.mdx?$/.test(f))) {
    const label = `content/brands/${file}`;
    const { data, content } = matter(fs.readFileSync(path.join(brandsDir, file), "utf8"));
    const r = brandArticleFrontmatterSchema.safeParse(normalizeFrontmatterDates(data));
    if (!r.success) {
      for (const issue of r.error.issues) errors.push(`${label} frontmatter ${issue.path.join(".")}: ${issue.message}`);
      continue;
    }
    const fm = r.data;
    const brand = brands.find((b) => b.id === fm.brandId);
    if (!brand) {
      errors.push(`${label}：brandId ${fm.brandId} 不存在`);
      continue;
    }
    if (fm.slug !== file.replace(/\.mdx?$/, "")) errors.push(`${label}：slug (${fm.slug}) 必须与文件名一致`);
    if (fm.slug !== brand.slug) errors.push(`${label}：slug (${fm.slug}) 必须与品牌 slug (${brand.slug}) 一致`);
    if (!fm.title.includes(brand.name)) errors.push(`${label}：title 必须包含品牌名称“${brand.name}”`);
    if (fm.updatedAt < fm.publishedAt) errors.push(`${label}：updatedAt 早于 publishedAt`);
    if (/^#\s/m.test(content)) errors.push(`${label}：正文不应包含 H1`);
    const split = splitBrandArticle(content);
    for (const h of split.unknownHeadings) errors.push(`${label}：二级标题“${h}”不在固定分节列表里（见 lib/schemas.ts 的 BRAND_ARTICLE_SLOTS）`);
    for (const h of split.duplicateHeadings) errors.push(`${label}：二级标题“${h}”重复出现`);
    for (const h of split.missingRequired) errors.push(`${label}：缺少必填分节“${h}”`);
    if (split.hasPreamble) errors.push(`${label}：第一个二级标题之前不应有正文`);
    for (const s of fm.related) if (!allSlugs.has(s)) errors.push(`${label}：related 引用了不存在的文章 ${s}`);
    for (const id of fm.similarBrands) {
      if (!brandIds.has(id)) errors.push(`${label}：similarBrands 引用了不存在的品牌 ${id}`);
      if (id === fm.brandId) errors.push(`${label}：similarBrands 不应包含品牌自己`);
    }
    const chars = countArticleChars(content);
    if (fm.status === "published") {
      if (!fm.reviewedAt) errors.push(`${label}：已发布文章必须有 reviewedAt`);
      if (brand.dataStatus !== "verified") errors.push(`${label}：品牌资料尚未核实，文章不能发布`);
      if (/【待核实后填写】/.test(content)) errors.push(`${label}：已发布文章仍含“待核实后填写”占位`);
      if (chars < 800) warnings.push(`${label}：正文约 ${chars} 字，少于 800 字，品牌页不会进入 sitemap`);
    }

    // 事实核对提示：文章里出现的金额与流量，应能在该品牌的套餐数据里找到对应值
    factLint(label, [content, fm.description, fm.verdict ?? "", ...fm.highlights, ...fm.fit, ...fm.notFit, ...fm.faq.flatMap((f) => [f.q, f.a])].join("\n"), [brand.id]);

    if (fm.status === "published") {
      // 一句话结论、特点、适合与不适合放进正文一起检查，页面上显示的文字都在里面
      brandClaimInputs.push({
        fm: { status: fm.status, title: fm.title, description: fm.description, faq: fm.faq, sources: fm.sources },
        file: label,
        content: [fm.verdict ?? "", ...fm.highlights, ...fm.fit, ...fm.notFit, content].join("\n"),
      });
      const text = renderedBrandArticleText(fm, content);
      brandRenderedTexts.push({ file: label, text, brandIds: [brand.id] });
      // 反向护栏（与上面文章的那条相同）：实测口径恢复以后，品牌档案里还写着「暂不提供实测截图」「资料面排名」就过时了
      if (!FIELD_TEST_POLICY.paused && (text.includes(FIELD_TEST_POLICY.statement) || text.includes("资料面排名"))) {
        errors.push(`${label}：实测口径已恢复（FIELD_TEST_POLICY.paused 为 false），但品牌档案仍写着「${FIELD_TEST_POLICY.statement}」或「资料面排名」，请同步改写`);
      }
    }

    brandArticles.push({ fm, file, chars });
  }
}
unique("brand-article.brandId", brandArticles.map((a) => a.fm.brandId));
for (const b of brands) {
  if (!b.isExample && b.status === "published" && !brandArticles.some((a) => a.fm.brandId === b.id && a.fm.status === "published")) {
    warnings.push(`品牌 ${b.id} 没有已发布的档案文章（content/brands/${b.slug}.mdx），品牌页只显示数据区块，不进入 sitemap`);
  }
}

// ---------- 文章与品牌档案的全站性说法（审计 CB-04、CB-13、CC-07） ----------
// 品牌档案同样不能把本站自己的测速写成正在进行（指南与对比文章在上面已经检查过）
errors.push(...pausedSiteTestClaimErrors(brandClaimInputs, FIELD_TEST_POLICY));
{
  const publishedArticles = [...guides, ...comparisonArticles].filter((a) => a.fm.status === "published");
  // 「周期套餐资料都写明不限设备」「流量包限 1–3 台」：已发布的指南、对比文章与品牌档案都按数据核对
  errors.push(
    ...deviceClaimErrors(
      [...publishedArticles.map((a) => ({ file: a.file, text: renderedArticleText(a.fm, a.content) })), ...brandRenderedTexts.map(({ file, text }) => ({ file, text }))],
      liveBrands,
      livePlans,
    ),
  );
  // 长周期价占连续月付的百分比：对比文章按 data/comparisons.json 的两个品牌，品牌档案按自己的品牌
  const comparisonRatioInputs = comparisons.flatMap((c) => {
    const article = comparisonArticles.find((a) => a.file === c.contentFile && a.fm.status === "published");
    return article ? [{ file: `content/comparisons/${article.file}`, text: renderedArticleText(article.fm, article.content), brandIds: [...c.brandIds] }] : [];
  });
  errors.push(...longCycleRatioErrors([...brandRenderedTexts, ...comparisonRatioInputs], liveBrands, livePlans));
}

// ---------- 品牌资料与正文的数字核对（审计 CD-04、CE-05、CE-07、KW-03；站长 2026-11-26 决定） ----------
{
  const brandDocs = readArticleDocs(root, "brands");
  errors.push(
    ...brandDataErrors({
      brands,
      plans,
      fieldTests: realFieldTests,
      brandArticles: brandDocs,
      otherArticles: [...readArticleDocs(root, "guides"), ...readArticleDocs(root, "comparisons")],
      paused: FIELD_TEST_POLICY.paused,
    }),
  );
  warnings.push(...brandDataWarnings({ brandArticles: brandDocs }));
}

// ---------- 输出 ----------
// 测试（tests/validate-guards.test.ts）会导入上面导出的纯函数，这时只做计算，不打印、不退出；
// 直接运行脚本（npm run validate、prebuild）照常输出。没有 require（按 ESM 加载）时一律当作直接运行，免得校验静默通过。
const runAsScript = typeof require === "undefined" || require.main === module;
if (runAsScript) {
  for (const w of warnings) console.warn(`⚠ ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`✘ ${e}`);
    console.error(`\n内容校验失败：${errors.length} 个错误`);
    process.exit(1);
  }
  console.log(
    `✔ 内容校验通过：品牌 ${brands.length}、品牌卡说明 ${brandCards.length}、品牌图标 ${brandIcons.length}、品牌档案文章 ${brandArticles.length}（已发布 ${brandArticles.filter((a) => a.fm.status === "published").length}）、套餐 ${plans.length}、测速 ${tests.length}、其他实测记录 ${fieldTests.length}（公开 ${fieldTests.filter((t) => t.status === "published").length}）、来源 ${sources.length}、对比 ${comparisons.length}、指南 ${guides.length}、对比文章 ${comparisonArticles.length}（警告 ${warnings.length}）`,
  );
}
