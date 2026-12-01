/**
 * 内容校验的护栏（scripts/validate-content.ts）：
 *  1. 实测口径暂停期间，文章不能再把本站自己的测速写成正在进行（2026-11-18 审计 CB-04）。
 *     2026-11-24 复核 R2-03 后改成按“主语 + 肯定的现在时谓语”判断：复核列出的准确句子不能误报，换个说法的过时句子要拦下，
 *     页面上显示的资料来源说明、搜索意图、标签等 frontmatter 文字也要检查。
 *  2. 一次性流量包的有效期说法要和数据对得上（复核 R2-02）：/compare/ 不能再说流量包要在有效期内用完。
 * 只测导出的纯函数，再把站内现有的文章与 /compare/ 页面代码交给它们查一遍；导入脚本时它会照常读一遍数据做校验，但不打印、不退出。
 * 运行：npx tsx --test tests/validate-guards.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import matter from "gray-matter";

import brandsJson from "../data/brands.json";
import plansJson from "../data/plans.json";
import { articleFrontmatterSchema, normalizeFrontmatterDates } from "../lib/schemas";
import type { Brand, Plan } from "../lib/types";
import {
  findPausedSiteTestClaims,
  PACK_CLAIM_PAGE_FILES,
  packExpiryClaimErrors,
  PAUSED_SITE_TEST_CLAIMS,
  pausedSiteTestClaimErrors,
} from "../scripts/validate-content";

const PAUSED = { paused: true, statement: "本站暂不提供实测截图" };
const RESUMED = { paused: false, statement: "本站暂不提供实测截图" };

type ArticleInput = Parameters<typeof pausedSiteTestClaimErrors>[0][number];

/** 一篇最简的文章；传入的字段覆盖默认值 */
function article(over: { file?: string; content?: string; status?: ArticleInput["fm"]["status"]; fm?: Partial<ArticleInput["fm"]> } = {}): ArticleInput {
  return {
    file: over.file ?? "example.mdx",
    content: over.content ?? "## 小节\n\n正文。",
    fm: {
      status: over.status ?? "published",
      title: "示例文章",
      description: "示例摘要。",
      faq: [],
      ...over.fm,
    },
  };
}

describe("findPausedSiteTestClaims：过时的本站实测自述", () => {
  // 2026-11-18 审计（CB-04）找出的原句，改写前分别在 6 篇指南里
  const OLD_SENTENCES: [string, string[]][] = [
    ["本站的[节点测速专区](/speedtests/)对每条记录公开这些字段，并在详情页展示凭证类型。", ["对每条记录公开这些字段"]],
    ["本站的测速来自有限的测试网络，只能代表该运营商与城市的国际出口状况。", ["本站的测速来自"]],
    ["平均值会掩盖问题，所以本站的测速记录逐条公开，而不是只给平均值。", ["本站的测速记录"]],
    ["本站的每条测速记录都注明测试网络、工具、客户端、协议、日期、时段与凭证类型。", ["本站的每条测速记录"]],
    ["不同运营商的出口差异很大。本站的每条测速记录都包含运营商与带宽信息。", ["本站的每条测速记录"]],
    ["以晚高峰实测为准。本站的测速记录与品牌页会标注已核实的线路信息。", ["本站的测速记录"]],
    ["本站用**晚高峰保留率**（晚高峰下载速度 ÷ 非高峰下载速度）衡量这一点。", ["本站用晚高峰保留率衡量"]],
  ];

  for (const [sentence, expected] of OLD_SENTENCES) {
    it(`命中：${sentence.slice(0, 18)}…`, () => {
      assert.deepEqual(findPausedSiteTestClaims(sentence), expected);
    });
  }

  // 复核 R2-03：换个说法的同类过时句子，旧的关键词写法放过了它们
  const REWORDED: [string, string[]][] = [
    ["本站每条测速记录都注明测试网络、工具与时段", ["本站的每条测速记录"]],
    ["本站所有测速记录都包含运营商与带宽信息", ["本站的每条测速记录"]],
    ["本站测速使用有限的测试网络", ["本站的测速使用"]],
  ];

  for (const [sentence, expected] of REWORDED) {
    it(`换个说法也命中（复核 R2-03）：${sentence}`, () => {
      assert.deepEqual(findPausedSiteTestClaims(sentence), expected);
    });
  }

  it("宣称已有实测结果的说法也要拦下", () => {
    assert.deepEqual(findPausedSiteTestClaims("本站实测记录显示，这家晚高峰几乎不降速。"), ["本站实测记录显示"]);
    assert.deepEqual(findPausedSiteTestClaims("本站的测速结果表明香港节点更稳。"), ["本站实测记录显示"]);
    assert.deepEqual(findPausedSiteTestClaims("本站的实测数据来自上海电信。"), ["本站的测速来自"]);
  });

  it("说本站在定期测速、测速覆盖哪些地区，同样是现在时的自述", () => {
    assert.deepEqual(findPausedSiteTestClaims("本站定期在晚高峰测速。"), ["本站定期测速"]);
    assert.deepEqual(findPausedSiteTestClaims("本站每月复测一次。"), ["本站定期测速"]);
    assert.deepEqual(findPausedSiteTestClaims("本站的测速覆盖 2 个地区。"), ["本站的测速记录"]);
  });

  it("Markdown 强调、链接与组件标签不影响判断", () => {
    assert.deepEqual(findPausedSiteTestClaims("**本站的测速记录**逐条公开。"), ["本站的测速记录"]);
    assert.deepEqual(findPausedSiteTestClaims('<Callout type="info">本站的每条测速记录都注明时段。</Callout>'), ["本站的每条测速记录"]);
  });

  it("同一段里另一句不是写恢复以后的做法时，照样命中", () => {
    assert.deepEqual(findPausedSiteTestClaims("恢复公开实测后，每条记录将注明时段；本站的测速记录都附凭证。"), ["本站的测速记录"]);
  });

  it("同一段里命中多条时，按说法表的顺序各列一次", () => {
    const text = "本站的测速来自有限的测试网络。本站的每条测速记录都注明时段。本站的每条测速记录都附凭证。";
    assert.deepEqual(findPausedSiteTestClaims(text), ["本站的每条测速记录", "本站的测速来自"]);
    const order = PAUSED_SITE_TEST_CLAIMS.map((c) => c.phrase);
    assert.ok(order.indexOf("本站的每条测速记录") < order.indexOf("本站的测速来自"));
  });

  it("导出的说法表不带 g 标志，调用方用 test() 不会受 lastIndex 影响", () => {
    for (const { phrase, pattern } of PAUSED_SITE_TEST_CLAIMS) assert.equal(pattern.global, false, phrase);
  });
});

describe("findPausedSiteTestClaims：正确的说法不误报", () => {
  const OK_SENTENCES = [
    // 口径声明与外部数据标注
    "本站暂不提供实测截图，这一项暂不计分。",
    "品牌方提供 · 本站未复测",
    "第三方测速 · 本站未复测",
    // 站内已发布文章里的现有说法
    "品牌方提供的测速图放在节点测速专区和品牌页的“外部测速数据”里，与本站实测记录分开。",
    "这些数据不计入本站的实测统计，也不参与评分。",
    "两家都没有本站自测的测速记录，本文不对速度与稳定性下结论。",
    "这篇对比有本站的实测测速数据吗？",
    "| 本站实测记录 | 无（品牌方两份） | 无 |",
    "截至本文更新日，本站还没有发布自己做的节点速度测试。",
    // node-speedtest-guide-2026 的资料来源说明（sources[].note），资料来源说明纳入检查后它不能误报
    "本站实测记录与外部测速数据分开展示，外部测速数据标注“本站未复测”",
    // 页面代码里已有的否定说法，写进文章也不该误报
    "这份数据本站没有复测，只能当作参考，不计入本站的实测记录，也不参与评分。",
    "所以这里没有本站的实测记录，也不对速度和稳定性下结论。",
    "目前暂无本站的测速记录。",
    "没有本站实测数据表明哪家更快。",
    // 2026-11-19 改写后的句子
    "本站暂不提供实测截图。站内现有的测速记录都标注“本站未复测”（目前均为品牌方提供），不计入评分。",
    "恢复公开实测后，每条记录将注明测试网络、工具、客户端、协议、日期、时段与凭证类型。",
    "本站收录的测速记录都附凭证，但目前都是品牌方提供、本站未复测的外部测速数据。",
    "本站稳定性评分的门槛是最近 90 天内至少 6 条晚高峰记录并覆盖 2 个地区（本站暂不提供实测截图，这一项暂不计分）。",
    "所以测速结果要逐条保留、逐条公开，而不是只给平均值；本站恢复公开实测后也按这个做法记录。",
    "**晚高峰保留率**（晚高峰下载速度 ÷ 非高峰下载速度）可以衡量这一点。本站暂不提供实测截图，这个数要你自己在晚高峰测。",
  ];

  for (const sentence of OK_SENTENCES) {
    it(`不命中：${sentence.slice(0, 18)}…`, () => {
      assert.deepEqual(findPausedSiteTestClaims(sentence), []);
    });
  }

  // 复核 R2-03 列出的准确句子（说现状、否定、将来时、评分规则、外部来源），旧的关键词写法会让它们挡住构建
  const R2_03_ACCURATE = [
    "本站的测速记录目前为 0 条。",
    "目前还没有公开本站的测速记录。",
    "站内尚未发布本站的实测记录",
    "没有引用任何本站的测速记录",
    "目前不存在本站的测速记录。",
    "恢复公开实测后，本站的每条测速记录将注明…",
    "恢复公开实测后，本站会对每条记录公开这些字段",
    "本站用晚高峰保留率作为稳定性评分的一项（…暂不计分）",
    "本站的测速数据来自品牌方提供的截图，本站未复测",
  ];

  for (const sentence of R2_03_ACCURATE) {
    it(`准确的句子不误报（复核 R2-03）：${sentence}`, () => {
      assert.deepEqual(findPausedSiteTestClaims(sentence), []);
    });
  }

  it("将来时、写明分开展示的说法也不算", () => {
    assert.deepEqual(findPausedSiteTestClaims("本站的测速记录将在恢复公开实测后注明时段。"), []);
    assert.deepEqual(findPausedSiteTestClaims("本站的测速记录与外部数据分别列出。"), []);
  });

  it("空文本没有命中", () => {
    assert.deepEqual(findPausedSiteTestClaims(""), []);
  });
});

describe("pausedSiteTestClaimErrors：逐篇检查已发布文章", () => {
  it("口径暂停时，正文里的过时自述按文件报错，并写出命中的说法", () => {
    const errors = pausedSiteTestClaimErrors([article({ file: "iepl.mdx", content: "本站的每条测速记录都包含运营商与带宽信息。" })], PAUSED);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^iepl\.mdx：/);
    assert.match(errors[0], /「本站的每条测速记录」/);
    assert.match(errors[0], /本站暂不提供实测截图/);
  });

  it("FAQ 与摘要同样检查", () => {
    const inFaq = article({ file: "glossary.mdx", fm: { faq: [{ q: "服务商不写线路类型怎么办？", a: "本站的测速记录与品牌页会标注已核实的线路信息。" }] } });
    const inDescription = article({ file: "desc.mdx", fm: { description: "本站实测记录显示晚高峰几乎不降速。" } });
    const errors = pausedSiteTestClaimErrors([inFaq, inDescription], PAUSED);
    assert.equal(errors.length, 2);
    assert.match(errors[0], /^glossary\.mdx：.*「本站的测速记录」/);
    assert.match(errors[1], /^desc\.mdx：.*「本站实测记录显示」/);
  });

  it("页面上显示的其他 frontmatter 文字也检查：资料来源说明与标题、搜索意图、标签、SEO 标题（复核 R2-03）", () => {
    const cases: [string, Partial<ArticleInput["fm"]>][] = [
      ["source-note.mdx", { sources: [{ title: "测速方法", url: "/methodology/", note: "本站每条测速记录都注明测试网络与时段" }] }],
      ["source-title.mdx", { sources: [{ title: "本站的测速记录逐条公开", url: null, note: null }] }],
      ["intent.mdx", { intent: "想知道本站的测速来自哪些网络" }],
      ["tags.mdx", { tags: ["测速", "本站定期测速"] }],
      ["seo-title.mdx", { seoTitle: "本站实测记录显示哪家最快" }],
    ];
    const errors = pausedSiteTestClaimErrors(
      cases.map(([file, fm]) => article({ file, fm })),
      PAUSED,
    );
    assert.deepEqual(
      errors.map((e) => e.slice(0, e.indexOf("："))),
      cases.map(([file]) => file),
    );
  });

  it("资料来源说明写的是准确的现状时不报错", () => {
    const fm = { sources: [{ title: "外部测速数据", url: "/speedtests/", note: "本站实测记录与外部测速数据分开展示，外部测速数据标注“本站未复测”" }], intent: "想看懂测速记录" };
    assert.deepEqual(pausedSiteTestClaimErrors([article({ fm })], PAUSED), []);
  });

  it("草稿、审核中、已下线的文章不检查", () => {
    const content = "本站的测速来自有限的测试网络。";
    const errors = pausedSiteTestClaimErrors(
      [article({ status: "draft", content }), article({ status: "in_review", content }), article({ status: "archived", content })],
      PAUSED,
    );
    assert.deepEqual(errors, []);
  });

  it("口径恢复（paused 为 false）后不再检查，由反向护栏接手", () => {
    assert.deepEqual(pausedSiteTestClaimErrors([article({ content: "本站的每条测速记录都注明时段。" })], RESUMED), []);
  });

  it("写明暂不提供实测截图、记录未复测的文章不报错", () => {
    const content = "本站暂不提供实测截图。站内现有的测速记录都标注“本站未复测”。恢复公开实测后，每条记录将注明测试网络与时段。";
    assert.deepEqual(pausedSiteTestClaimErrors([article({ content })], PAUSED), []);
  });

  it("站内现有的已发布指南与对比文章没有命中（含资料来源说明、搜索意图等字段）", () => {
    const articles: ArticleInput[] = [];
    for (const dir of ["guides", "comparisons"]) {
      const full = path.join(process.cwd(), "content", dir);
      for (const file of fs.readdirSync(full).filter((f) => /\.mdx?$/.test(f))) {
        const { data, content } = matter(fs.readFileSync(path.join(full, file), "utf8"));
        const fm = articleFrontmatterSchema.parse(normalizeFrontmatterDates(data));
        articles.push({ file: `${dir}/${file}`, content, fm });
      }
    }
    assert.ok(articles.some((a) => a.fm.status === "published"));
    assert.deepEqual(pausedSiteTestClaimErrors(articles, PAUSED), []);
  });
});

describe("packExpiryClaimErrors：一次性流量包的有效期说法与数据一致（复核 R2-02）", () => {
  const NEVER = [
    { id: "a-pack", validityDays: "never" as const },
    { id: "b-pack", validityDays: "never" as const },
  ];
  const OLD_COMPARE_SENTENCE = "周期套餐的流量多数按月重置，一次性流量包是一整份流量在有效期内用完，两种规则不能放在一起比较。";
  const CLAIM = "本站收录的流量包资料都写明流量不过期、用完为止。";

  it("流量包都不过期时，把一次性流量包写成要在有效期内用完会报错（/compare/ 改写前的旧句）", () => {
    const errors = packExpiryClaimErrors([{ file: "app/compare/page.tsx", text: OLD_COMPARE_SENTENCE }], NEVER);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^app\/compare\/page\.tsx：把一次性流量包写成要在有效期内用完，但本站收录的 2 个一次性流量包都写明流量不过期/);
  });

  it("JSX 折行不影响判断", () => {
    const text = "一次性流量包是一整份流量\n            在有效期内用完";
    assert.equal(packExpiryClaimErrors([{ file: "page.tsx", text }], NEVER).length, 1);
  });

  it("流量包都不过期时，写“都写明不过期”没有问题；泛指计费类别的“一次性（有有效期）”说明也不报错", () => {
    const texts = [
      { file: "claim.mdx", text: CLAIM },
      { file: "kinds.mdx", text: "| 一次性（有有效期） | 一次付款买一份流量，在有效期内用完 |" },
      { file: "generic.mdx", text: "一次性流量包：包内流量（设了有效期的，过期没用完的部分作废）。" },
    ];
    assert.deepEqual(packExpiryClaimErrors(texts, NEVER), []);
  });

  it("收录了带有效期或有效期没写明的流量包后，“都写明不过期”报错并点名这些套餐", () => {
    const packs = [...NEVER, { id: "c-pack", validityDays: 90 }, { id: "d-pack", validityDays: null }];
    const errors = packExpiryClaimErrors([{ file: "guide.mdx", text: CLAIM }], packs);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^guide\.mdx：.*c-pack、d-pack/);
    // 这时旧句不再与数据矛盾，不报
    assert.deepEqual(packExpiryClaimErrors([{ file: "app/compare/page.tsx", text: OLD_COMPARE_SENTENCE }], packs), []);
  });

  it("已发布品牌没有一次性流量包时，“都写明不过期”也不成立", () => {
    const errors = packExpiryClaimErrors([{ file: "guide.mdx", text: CLAIM }], []);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /没有一次性流量包/);
  });

  it("现在的 /compare/ 与数据一致：说明流量包不过期，不再说要在有效期内用完", () => {
    const published = new Set((brandsJson as unknown as Brand[]).filter((b) => b.status === "published" && !b.isExample).map((b) => b.id));
    const packs = (plansJson as unknown as Plan[]).filter((p) => p.billingCycle === "one_time" && !p.isExample && published.has(p.brandId));
    assert.ok(packs.length > 0, "已发布品牌应当有一次性流量包");
    assert.ok(PACK_CLAIM_PAGE_FILES.includes("app/compare/page.tsx"));

    const source = fs.readFileSync(path.join(process.cwd(), "app", "compare", "page.tsx"), "utf8");
    assert.deepEqual(packExpiryClaimErrors([{ file: "app/compare/page.tsx", text: source }], packs), []);

    // “机场套餐价格应该如何比较”一节：数据里的流量包都写明不过期时，这一节要这样写，不能写有效期
    const section = source.slice(source.indexOf('aria-labelledby="cmp-price"'), source.indexOf('aria-labelledby="cmp-nodes"'));
    assert.ok(section.length > 0, "找不到 /compare/ 的价格比较一节");
    if (packs.every((p) => p.validityDays === "never")) {
      assert.match(section, /流量包资料都写明流量不过期/);
      assert.doesNotMatch(section, /有效期内用完/);
    }
  });
});
