/**
 * 关于页与作者档案（站长 2026-12-01 的「关于我们及作者编辑档案专项升级」）。
 *  - 首屏：H1、副标题与介绍用站长给出的原文；Title、Description 一字不差，Title 不超过显示宽度上限；
 *  - 作者档案：id="author"，H2「关于作者 · 凯文 Kevin」，六项资料与两段简介是站长原文，没有学历、认证、获奖与个人联系方式；头像是 SVG，不是图片；
 *  - 八个研究方向：四列 / 两列 / 单列，每个链接都指向站内真实存在的栏目、已发布的指南或知识库词条；
 *  - 核心关注品牌：写明「编辑指定的展示顺序，不是排名」；点名的 12 家按指定顺序在前，其余按收录顺序；只列已发布的品牌；
 *    价格按 data/plans.json 现算（最低的已核实年付 ÷ 12），写「年付折合月均」并带一次付的年付金额；链接到品牌档案与对比工具；
 *  - 原有说法保留：「本站暂不提供实测截图」的状态、五条编辑原则、商业推广声明与纠错入口；不宣称测速已开放；
 *  - 结构化数据：AboutPage（mainEntity 是本站 Organization）与 Person（只有页面上看得见的内容，没有 sameAs、邮箱）；
 *  - 正文直接在页面 HTML 里：没有 <template> 占位，也不靠脚本搬运。
 * 期望值按原始数据（data/*.json）现算，不调用被测的名单函数。
 * 运行：npx tsx --test tests/about-page.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import type * as AboutPageModule from "../app/about/page";
import brandCardsJson from "../data/brand-cards.json";
import brandsJson from "../data/brands.json";
import plansJson from "../data/plans.json";
import { ABOUT_BRAND_ORDER_LABEL, ABOUT_CORE_BRAND_SLUGS, ANNUAL_MONTHLY_LABEL, buildAboutBrandList, lowestAnnualPlan } from "../lib/about-brands";
import type * as ArticlesModule from "../lib/articles";
import { AUTHOR, AUTHOR_ANCHOR_ID, AUTHOR_PATH, RESEARCH_DIRECTIONS } from "../lib/author";
import { NO_DATA_LABEL } from "../lib/format";
import { GLOSSARY } from "../lib/glossary";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import { aboutPageJsonLd, authorPersonJsonLd, displayWidth, documentTitle, TITLE_MAX_WIDTH } from "../lib/seo";
import { CONTACT_EMAIL, SITE_URL } from "../lib/site";
import type { Brand, BrandCardNotes, Plan } from "../lib/types";

// 关于页经由 lib/data.ts 读数据，它第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const { default: AboutPage, metadata } = localRequire("../app/about/page") as typeof AboutPageModule;
const { getPublishedGuides } = localRequire("../lib/articles") as typeof ArticlesModule;

const ROOT = path.resolve(__dirname, "..");
const BRANDS = brandsJson as unknown as Brand[];
const PLANS = plansJson as unknown as Plan[];
const CARDS = brandCardsJson as unknown as BrandCardNotes[];
const cardOf = (id: string) => CARDS.find((c) => c.brandId === id);
const PUBLISHED = BRANDS.filter((b) => b.status === "published" && !b.isExample);

const html = renderToStaticMarkup(AboutPage());
/** 去掉 JSON-LD 之后的可见部分 */
const body = html.replace(/<script[\s\S]*?<\/script>/g, "");
const text = body.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
const jsonLd = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]) as Record<string, unknown>);
/** 某个 id 的 <section>…</section>（关于页的模块不嵌套 section） */
function section(id: string): string {
  const start = body.indexOf(`<section id="${id}"`);
  assert.ok(start >= 0, `页面上没有 id="${id}" 的模块`);
  return body.slice(start, body.indexOf("</section>", start));
}
const money = (n: number) => `¥${n.toFixed(2)}`;

/** 点名的 12 家里已发布的（按指定顺序），加上其余已发布品牌（按 displayOrder）：按原始数据现算 */
const expectedOrder = [
  ...ABOUT_CORE_BRAND_SLUGS.map((slug) => PUBLISHED.find((b) => b.slug === slug)).filter((b): b is Brand => !!b),
  ...PUBLISHED.filter((b) => !ABOUT_CORE_BRAND_SLUGS.includes(b.slug)).sort((a, b) => (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity)),
];

describe("关于页：首屏与 SEO", () => {
  it("H1、副标题与介绍是站长给出的原文，整页只有一个 H1", () => {
    assert.equal((body.match(/<h1[\s>]/g) ?? []).length, 1);
    assert.match(body, /<h1[^>]*>关于机场比较 · Airport Compare Lab<\/h1>/);
    assert.ok(text.includes("机场品牌横向比较、透明价格分析、网络性能研究与消费者选购指南。"));
    assert.ok(text.includes("机场比较（Airport Compare Lab）是一个面向中文用户的机场套餐比较、品牌研究、节点性能分析、性价比研究与使用指南平台。"));
    assert.ok(text.includes("我们通过结构化品牌资料、价格筛选工具、横向比较系统及实用技术教程，帮助用户根据预算、流量需求、设备环境与服务条件，选择适合自己的网络连接方案。"));
  });

  it("Title 与 Description 一字不差；Title 含站名所以不加后缀，显示宽度不超过上限", () => {
    const title = (metadata.title as { absolute: string }).absolute;
    assert.equal(title, "关于机场比较｜作者凯文、机场价格研究与数据比较实验室");
    assert.equal(documentTitle(title), title);
    assert.ok(displayWidth(title) <= TITLE_MAX_WIDTH, `Title 显示宽度 ${displayWidth(title)}`);
    assert.equal(metadata.description, "了解机场比较Airport Compare Lab及作者凯文的内容理念、机场品牌研究、套餐价格比较、节点性能分析、网络技术教程及消费者选购指南。");
    assert.equal((metadata.alternates as { canonical: string }).canonical, `${SITE_URL}/about/`);
  });

  it("站长列出的九类内容各自是带边框的卡片（「我们做什么」与「相关指南及内容纠错」各拆成并排的两张），顺序固定", () => {
    const ids = [...body.matchAll(/<section id="([^"]+)"[^>]*class="([^"]*)"/g)].map((m) => ({ id: m[1], cls: m[2] }));
    assert.deepEqual(
      ids.map((s) => s.id),
      ["intro", AUTHOR_ANCHOR_ID, "research", "what-we-do", "what-we-do-not", "methods", "principles", "brands", "business", "related", "corrections"],
    );
    for (const s of ids) assert.match(s.cls, /(^| )card( |$)/, s.id);
  });

  it("正文直接在 HTML 里：没有 <template> 占位与 Suspense 标记，可见文字不少于 3000 字", () => {
    assert.doesNotMatch(html, /<template|\$RC\(|<!--\$/);
    assert.ok(text.replace(/\s/g, "").length >= 3000, `可见文字 ${text.replace(/\s/g, "").length} 字`);
    // 没有漏出来的 Markdown 记号
    assert.doesNotMatch(text, /\*\*|^#{1,6} |\]\(\//m);
  });
});

describe("关于页：作者档案", () => {
  const card = section(AUTHOR_ANCHOR_ID);
  const cardText = card.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ");

  it("锚点是 #author，跳转时让出吸顶导航栏；H2 是「关于作者 · 凯文 Kevin」，排在「我们做什么」之前", () => {
    assert.equal(AUTHOR_PATH, "/about/#author");
    assert.match(card, /^<section id="author"[^>]*class="[^"]*scroll-mt-24/);
    assert.match(card, /<h2[^>]*>关于作者 · 凯文 Kevin<\/h2>/);
    assert.ok(body.indexOf('<section id="author"') < body.indexOf('<section id="what-we-do"'));
    assert.ok(body.indexOf('<section id="intro"') < body.indexOf('<section id="author"'));
  });

  it("六项资料与两段简介是站长原文", () => {
    for (const [label, value] of [
      ["姓名", "凯文"],
      ["英文名", "Kevin"],
      ["身份", "机场比较作者与内容编辑"],
      ["地区", "中国广东广州"],
      ["接触机场领域", "2025年"],
      ["所属网站", "jichangbijiao.com"],
    ]) {
      assert.match(card, new RegExp(`<dt[^>]*>${label}</dt><dd[^>]*>${value}</dd>`), label);
    }
    assert.deepEqual(
      [...AUTHOR.bio],
      [
        "凯文来自中国广东广州，于2025年开始接触机场、VPN及网络代理服务，热爱网络技术、机场品牌研究与优质网络资源分享。",
        "主要关注机场价格结构、流量容量、线路特点、节点性能、客户端技术及消费者选购需求，致力于将复杂的网络连接知识转化为新手也能够理解和操作的实用教程。",
      ],
    );
    for (const p of AUTHOR.bio) assert.ok(card.includes(`<p>${p}</p>`), p.slice(0, 12));
  });

  it("分成作者信息、个人简介、研究方向、网站地址四组；头像是内联 SVG，不是图片", () => {
    for (const h of ["个人简介", "研究方向", "网站地址"]) assert.match(card, new RegExp(`<h3[^>]*>${h}</h3>`), h);
    for (const d of RESEARCH_DIRECTIONS) assert.ok(cardText.includes(d.title), d.title);
    assert.match(card, /<svg[^>]*aria-hidden="true"/);
    assert.doesNotMatch(card, /<img\b/);
  });

  it("不写学历、认证、获奖、测试经历与个人联系方式", () => {
    assert.doesNotMatch(cardText, /学历|毕业|学位|认证|证书|资格|获奖|奖项|工程师|年经验|实测过|邮箱|微信|QQ|Telegram|@/i);
    assert.doesNotMatch(card, /mailto:|t\.me|github\.com|twitter\.com|x\.com|weibo/i);
  });
});

describe("关于页：八个研究方向", () => {
  const block = section("research");
  const guideSlugs = new Set(getPublishedGuides().map((g) => g.frontmatter.slug));

  it("正好八项，名称与顺序是站长给出的；桌面四列、平板两列、手机单列", () => {
    assert.deepEqual(
      RESEARCH_DIRECTIONS.map((d) => d.title),
      ["机场品牌横向比较", "套餐价格与预算分析", "节点延迟与网络性能", "流量容量与性价比研究", "网络线路及协议知识", "客户端使用教程", "网络安全检测", "消费者智能选购"],
    );
    assert.match(block, /<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">/);
    const titles = [...block.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((m) => m[1]);
    assert.deepEqual(titles, RESEARCH_DIRECTIONS.map((d) => d.title));
  });

  it("每一项都有介绍，链接指向站内真实存在的栏目、已发布的指南或知识库词条", () => {
    for (const d of RESEARCH_DIRECTIONS) {
      assert.ok(d.intro.length >= 15, d.title);
      assert.ok(block.includes(d.intro), `${d.title} 的介绍没有渲染出来`);
      const [pathname, hash] = d.href.split("#");
      const guide = /^\/guides\/([^/]+)\/$/.exec(pathname);
      if (guide) assert.ok(guideSlugs.has(guide[1]), `${d.title}：指南 ${guide[1]} 没有发布`);
      else assert.ok(fs.existsSync(path.join(ROOT, "app", ...pathname.split("/").filter(Boolean), "page.tsx")), `${d.title}：app 里没有 ${pathname}`);
      if (hash) {
        assert.equal(pathname, "/guides/glossary/", `${d.title}：只有知识库的链接带锚点`);
        assert.ok(GLOSSARY.some((t) => t.id === hash), `${d.title}：知识库里没有 #${hash} 这个词条`);
      }
      // Node 里直接加载的 next/link 不知道 trailingSlash 配置，会去掉结尾斜杠，所以这里两种写法都认
      const [p, h] = d.href.split("#");
      const rendered = new RegExp(`href="${p.replace(/\/$/, "")}/?${h ? `#${h}` : ""}"`);
      assert.match(block, rendered, d.title);
    }
  });

  it("「网络安全检测」写明本站不提供在线检测服务；统计数字按数据现算", () => {
    const security = RESEARCH_DIRECTIONS.find((d) => d.title === "网络安全检测");
    assert.ok(security?.intro.includes("本站不提供在线检测服务"));
    const blockText = block.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ");
    assert.match(blockText, new RegExp(`已发布的品牌档案\\s*${PUBLISHED.length}\\s`));
    const livePlans = PLANS.filter((p) => !p.isExample && p.dataStatus === "verified" && PUBLISHED.some((b) => b.id === p.brandId)).length;
    assert.match(blockText, new RegExp(`已核实的套餐\\s*${livePlans}\\s`));
    assert.match(blockText, new RegExp(`选购指南与教程\\s*${guideSlugs.size}\\s`));
  });
});

describe("关于页：核心关注品牌", () => {
  const block = section("brands");
  const blockText = block.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ");
  const rows = buildAboutBrandList(BRANDS, PLANS, cardOf);

  it("写明是编辑指定的展示顺序、不是排名，并指向排行榜；卡片上没有名次", () => {
    assert.equal(ABOUT_BRAND_ORDER_LABEL, "编辑指定的展示顺序，不是排名");
    assert.ok(blockText.includes(`${ABOUT_BRAND_ORDER_LABEL}。`));
    assert.match(block, /href="\/ranking\/?"/);
    assert.doesNotMatch(blockText, /第\s*\d+\s*名|TOP\s*\d|No\.\s*\d|综合分|性能排名|评分最高/i);
  });

  it("点名的 12 个 slug 都是 data/brands.json 里的品牌，顺序是站长给出的", () => {
    const names = ABOUT_CORE_BRAND_SLUGS.map((slug) => BRANDS.find((b) => b.slug === slug)?.name);
    assert.equal(names.length, 12);
    assert.ok(names.every(Boolean), `有 slug 在 data/brands.json 里找不到：${JSON.stringify(names)}`);
    for (const [i, expected] of ["灵动云", "暮光加速", "微风网络", "飞猫云", "大佬云", "FLYV", "浪网", "隐形人", "梯子云", "无忧连接", "Firefly", "全球云"].entries()) {
      assert.ok(names[i]?.includes(expected), `第 ${i + 1} 位应是 ${expected}，实际是 ${names[i]}`);
    }
  });

  it("页面上品牌的先后：点名的在前（按指定顺序），其余按收录顺序；只列已发布的品牌", () => {
    const shown = [...block.matchAll(/<h4[^>]*><a [^>]*href="\/brands\/([^"/]+)\/?"[^>]*>([^<]+)<\/a><\/h4>/g)].map((m) => m[1]);
    assert.deepEqual(shown, expectedOrder.map((b) => b.slug));
    assert.deepEqual(rows.map((r) => r.slug), expectedOrder.map((b) => b.slug));
    assert.equal(shown.length, PUBLISHED.length);
    for (const b of BRANDS.filter((x) => x.status !== "published")) assert.ok(!shown.includes(b.slug), `${b.name} 没有发布，不应出现`);
  });

  it("价格按套餐数据现算：最低的已核实年付 ÷ 12，写「年付折合月均」并带一次付的年付金额", () => {
    assert.equal(ANNUAL_MONTHLY_LABEL, "年付折合月均");
    assert.equal((block.match(/<dt[^>]*>年付折合月均<\/dt>/g) ?? []).length, PUBLISHED.length);
    assert.doesNotMatch(blockText, /月付\s*¥[\d.]+\s*\/\s*月|每月只需|低至/);
    for (const b of expectedOrder) {
      const row = rows.find((r) => r.id === b.id);
      assert.ok(row);
      const annual = PLANS.filter((p) => p.brandId === b.id && p.billingCycle === "annual" && p.dataStatus === "verified");
      const start = block.indexOf(`href="/brands/${b.slug}`);
      const cardHtml = block.slice(start, block.indexOf("</li>", start));
      const cardText = cardHtml.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
      if (!annual.length) {
        assert.equal(row.annual, null, b.name);
        assert.ok(cardText.includes(`年付折合月均${NO_DATA_LABEL}`), `${b.name} 没有年付套餐，应显示「${NO_DATA_LABEL}」`);
        continue;
      }
      const lowest = Math.min(...annual.map((p) => p.price));
      const plan = annual.find((p) => p.price === lowest) as Plan;
      assert.equal(row.annual?.price, lowest, b.name);
      assert.equal(row.annual?.planId, plan.id, b.name);
      assert.equal(row.annual?.monthlyEquivalent, Math.round((lowest / 12) * 100) / 100, b.name);
      assert.ok(cardText.includes(`年付折合月均${money(Math.round((lowest / 12) * 100) / 100)}`), `${b.name}：${cardText}`);
      assert.ok(cardText.includes(`「${plan.name}」年付，一次付 ${money(lowest)}（12 个月）`), `${b.name}：${cardText}`);
    }
  });

  it("核心特色取品牌卡片资料的「优势」，没有录入时显示「暂无可核实数据」；每家链接到品牌档案与对比工具", () => {
    for (const b of expectedOrder) {
      const row = rows.find((r) => r.id === b.id);
      assert.ok(row);
      assert.equal(row.feature, cardOf(b.id)?.advantage ?? null, b.name);
      assert.ok(blockText.includes(row.feature ?? NO_DATA_LABEL), b.name);
      assert.equal(row.brandHref, `/brands/${b.slug}/`);
      assert.equal(row.compareHref, `/compare/#brands=${b.slug}`);
      assert.match(block, new RegExp(`href="/compare/?#brands=${b.slug}"`), b.name);
    }
  });
});

describe("lib/about-brands.ts 的名单规则（纯函数）", () => {
  const mk = (slug: string, displayOrder: number | null, status: Brand["status"] = "published"): Brand =>
    ({ ...BRANDS[0], id: slug, slug, name: slug, displayOrder, status, isExample: false }) as Brand;
  const plan = (brandId: string, billingCycle: Plan["billingCycle"], price: number, dataStatus: Plan["dataStatus"] = "verified"): Plan =>
    ({ ...PLANS[0], id: `${brandId}-${billingCycle}-${price}`, brandId, billingCycle, price, dataStatus, name: `${billingCycle}-${price}`, isExample: false }) as Plan;

  it("草稿与下线的品牌不出现；点名的品牌发布后自动回到指定位置", () => {
    const brands = [mk("zzz", 1), mk("tiziyun", 5, "draft"), mk("wuyou", 10), mk("lingdongyun", 3), mk("aaa", 2), mk("gone", 0, "archived")];
    assert.deepEqual(buildAboutBrandList(brands, [], () => undefined).map((r) => r.slug), ["lingdongyun", "wuyou", "zzz", "aaa"]);
    const published = brands.map((b) => (b.slug === "tiziyun" ? { ...b, status: "published" as const } : b));
    const rows = buildAboutBrandList(published, [], () => undefined);
    assert.deepEqual(rows.map((r) => r.slug), ["lingdongyun", "tiziyun", "wuyou", "zzz", "aaa"]);
    assert.deepEqual(rows.map((r) => r.core), [true, true, true, false, false]);
  });

  it("顺序不看价格：最便宜的品牌不会被排到前面", () => {
    const brands = [mk("lingdongyun", 1), mk("wuyou", 2)];
    const rows = buildAboutBrandList(brands, [plan("lingdongyun", "annual", 999), plan("wuyou", "annual", 12)], () => undefined);
    assert.deepEqual(rows.map((r) => r.slug), ["lingdongyun", "wuyou"]);
  });

  it("最低年付：只看已核实的年付套餐；月付、流量包与未核实的不算；没有年付时为 null，没有卡片资料时特色为 null", () => {
    const plans = [plan("x", "monthly", 5), plan("x", "one_time", 3), plan("x", "annual", 60, "pending" as Plan["dataStatus"]), plan("x", "annual", 120), plan("x", "annual", 96)];
    const lowest = lowestAnnualPlan(plans);
    assert.equal(lowest?.price, 96);
    assert.equal(lowest?.monthlyEquivalent, 8);
    assert.equal(lowestAnnualPlan([plan("x", "monthly", 5)]), null);
    const [row] = buildAboutBrandList([mk("x", 1)], [plan("x", "monthly", 5)], () => undefined);
    assert.equal(row.annual, null);
    assert.equal(row.feature, null);
    assert.equal(row.line, null);
  });
});

describe("关于页：保留的原有说法", () => {
  it("实测状态按 FIELD_TEST_POLICY 写：暂停期间保留「本站暂不提供实测截图」，不宣称测速已开放", () => {
    assert.equal(FIELD_TEST_POLICY.paused, true);
    assert.ok(text.includes(`${FIELD_TEST_POLICY.statement}，这部分目前暂停公开`));
    assert.doesNotMatch(text, /测速功能已开放|本站整理具有明确日期|历史测试图片/);
  });

  it("五条编辑原则都在，另写明编辑顺序与数据排名分开", () => {
    const block = section("principles");
    for (const h of ["没有证据，不虚构数据", "内容有可靠依据后再发布", "推广关系透明披露", "不生成虚假用户评价", "重要数据与更新记录可追溯", "编辑顺序与数据排名分开"]) {
      assert.match(block, new RegExp(`<h3[^>]*>${h}</h3>`), h);
    }
    assert.ok(text.includes(`“${NO_DATA_LABEL}”`));
  });

  it("商业关系：链接到商业推广声明，推广链接的家数按数据现算；纠错入口与本站邮箱保留", () => {
    const business = section("business");
    assert.match(business, /href="\/disclosure\/?"/);
    const affiliate = PUBLISHED.filter((b) => b.purchaseLinkType === "affiliate" && b.purchaseUrl).length;
    const businessText = business.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
    if (affiliate > 0) assert.ok(businessText.includes(`目前已发布的 ${PUBLISHED.length} 家品牌里，有 ${affiliate} 家的购买入口是联盟推广链接`), businessText);
    else assert.ok(businessText.includes("目前已发布的品牌里没有联盟推广链接"));
    // 关于页只链接站内页面，不放购买链接
    for (const b of PUBLISHED) if (b.purchaseUrl) assert.ok(!html.includes(b.purchaseUrl), `${b.name} 的购买链接不应出现在关于页`);
    const corrections = section("corrections");
    assert.match(corrections, /href="\/contact\/?"/);
    assert.ok(corrections.includes(`mailto:${CONTACT_EMAIL}`));
  });

  it("署名说明：指南与对比文章署凯文，品牌档案页署编辑部", () => {
    assert.ok(text.includes("指南与对比文章署名 凯文 Kevin"));
    assert.ok(text.includes("以「机场比较编辑部」署名"));
  });
});

describe("关于页：结构化数据", () => {
  const org = `${SITE_URL}/#organization`;
  const person = `${SITE_URL}/about/#author`;

  it("页面输出 AboutPage 与 Person 各一个", () => {
    assert.equal(jsonLd.filter((n) => n["@type"] === "AboutPage").length, 1);
    assert.equal(jsonLd.filter((n) => n["@type"] === "Person").length, 1);
    assert.deepEqual(jsonLd.find((n) => n["@type"] === "Person"), JSON.parse(JSON.stringify(authorPersonJsonLd())));
  });

  it("AboutPage：主体是本站 Organization，地址、标题与描述和页面一致", () => {
    const ld = aboutPageJsonLd({ title: "t", description: "d", path: "/about/", modifiedTime: "2026-12-01" }) as Record<string, unknown>;
    assert.equal(ld["@type"], "AboutPage");
    assert.deepEqual(ld.mainEntity, { "@id": org });
    assert.deepEqual(ld.about, [{ "@id": org }, { "@id": person }]);
    assert.equal(ld.url, `${SITE_URL}/about/`);
    assert.equal(ld.dateModified, "2026-12-01");
    const onPage = jsonLd.find((n) => n["@type"] === "AboutPage");
    assert.equal(onPage?.name, "关于机场比较｜作者凯文、机场价格研究与数据比较实验室");
    assert.equal(onPage?.description, metadata.description);
  });

  it("Person：只有页面上看得见的内容，没有 sameAs、邮箱、电话、学历与认证", () => {
    const p = authorPersonJsonLd() as Record<string, unknown>;
    assert.equal(p["@type"], "Person");
    assert.equal(p["@id"], person);
    assert.equal(p.url, person);
    assert.equal(p.name, "凯文");
    assert.equal(p.alternateName, "Kevin");
    assert.equal(p.jobTitle, "机场比较作者与内容编辑");
    assert.deepEqual(p.worksFor, { "@id": org });
    assert.deepEqual(p.homeLocation, {
      "@type": "Place",
      name: "中国广东广州",
      address: { "@type": "PostalAddress", addressCountry: "CN", addressRegion: "广东", addressLocality: "广州" },
    });
    assert.equal(p.description, AUTHOR.bio.join(""));
    assert.deepEqual(p.knowsAbout, RESEARCH_DIRECTIONS.map((d) => d.title));
    for (const key of ["sameAs", "email", "telephone", "alumniOf", "hasCredential", "award", "image", "birthDate", "affiliation"]) {
      assert.equal(key in p, false, `Person 不应有 ${key}`);
    }
    // 结构化数据里的每个字符串值都能在页面上找到
    for (const value of [p.name, p.alternateName, p.jobTitle, ...AUTHOR.bio, ...(p.knowsAbout as string[])]) assert.ok(text.includes(value as string), String(value));
  });
});
