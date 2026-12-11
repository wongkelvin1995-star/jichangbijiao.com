/**
 * 实测记录的名称与标题（审计 TS-02，别名 KW-05、CC-01）：
 * 解锁检测按实际检测的服务命名，两类都测了才叫「流媒体与 AI」；记录页的 Title、H1、面包屑两两不同。
 * 最后一组把记录页、品牌页卡片，以及 /ranking/ 与品牌页「检测时间与环境」里的检测记录列表（CompatEvidenceList，审计复核 R1-01）
 * 真正渲染出来，核对页面上用的确实是这些名称。
 * 运行：npx tsx --test tests/field-tests-labels.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { FieldTestCard } from "../components/brand/FieldTestCard";
import { CompatEvidenceList } from "../components/compat/CompatEvidenceList";
import { FieldTestDetail } from "../components/speed/FieldTestDetail";
import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import { buildCompatRow, COMPAT_SCENARIOS, collectCompatEvidence } from "../lib/compat";
import {
  fieldTestCrumb,
  fieldTestHeading,
  fieldTestLabel,
  fieldTestName,
  fieldTestPageTitle,
  fieldTestSlug,
  fieldTestWhen,
  unlockScope,
  type FieldTestNamed,
  testedDateText,
  testedPeriodText,
} from "../lib/field-tests";
import { FIELD_TEST_KIND_LABEL, formatDateTime, UNLOCK_SCOPE_LABEL } from "../lib/format";
import { fieldTestSchema } from "../lib/schemas";
import type { FieldTest, NodeUnlockTest, TestConductor } from "../lib/types";

type Rec = FieldTestNamed & { conductedBy: TestConductor };

function unlock(id: string, testedAt: string | null, services: string[], brandId = "firefly"): Rec {
  return { id, brandId, kind: "node_unlock", services, testedAt, conductedBy: "brand" };
}

function batch(id: string, testedAt: string | null, brandId = "firefly"): Rec {
  return { id, brandId, kind: "node_batch", testedAt, conductedBy: "brand" };
}

/** 与 data/field-tests.json 里两类解锁检测的服务名单相同 */
const STREAMING = ["YouTube", "Netflix", "Disney+"];
const AI = ["OpenAI", "Copilot", "Gemini", "Meta AI"];

describe("unlockScope：按检测了哪些服务判断范围", () => {
  it("只有流媒体、只有 AI、两类都有", () => {
    assert.equal(unlockScope(STREAMING), "streaming");
    assert.equal(unlockScope(AI), "ai");
    assert.equal(unlockScope(["Netflix", "ChatGPT"]), "mixed");
  });

  it("服务名按全角转半角、忽略大小写与空白匹配，Disney+ 的加号不能省", () => {
    assert.equal(unlockScope(["ＮＥＴＦＬＩＸ", " disney + ", "You Tube"]), "streaming");
    assert.equal(unlockScope(["meta ai", "OPENAI"]), "ai");
    assert.equal(unlockScope(["Disney"]), null);
  });

  it("认不出的服务、空名单都不猜类别", () => {
    assert.equal(unlockScope(["Netflix", "Steam"]), null);
    assert.equal(unlockScope(["OpenAI", "某个新服务"]), null);
    assert.equal(unlockScope([]), null);
    assert.equal(unlockScope(["constructor", "toString"]), null);
  });

  it("与兼容性矩阵（lib/compat.ts）的服务类别一致", () => {
    for (const scenario of COMPAT_SCENARIOS) {
      for (const service of scenario.services) {
        assert.equal(unlockScope([service]), scenario.category, `${scenario.label}：${service}`);
      }
    }
  });
});

describe("fieldTestLabel：记录名称", () => {
  it("解锁检测只写真的检测了的类别", () => {
    assert.equal(fieldTestLabel({ kind: "node_unlock", services: STREAMING }), "节点流媒体解锁检测");
    assert.equal(fieldTestLabel({ kind: "node_unlock", services: AI }), "节点 AI 服务解锁检测");
    assert.equal(fieldTestLabel({ kind: "node_unlock", services: [...STREAMING, ...AI] }), "节点流媒体与 AI 解锁检测");
  });

  it("只测流媒体的名称里没有 AI，只测 AI 的没有流媒体", () => {
    assert.doesNotMatch(fieldTestLabel({ kind: "node_unlock", services: STREAMING }), /AI/);
    assert.doesNotMatch(fieldTestLabel({ kind: "node_unlock", services: AI }), /流媒体/);
  });

  it("认不出类别时用不说类别的通用名", () => {
    assert.equal(fieldTestLabel({ kind: "node_unlock", services: ["Netflix", "Steam"] }), "节点解锁检测");
  });

  it("类型的通用名本身不说检测了哪类服务：只按类型取名的列表也不能夸大检测范围", () => {
    assert.equal(FIELD_TEST_KIND_LABEL.node_unlock, "节点解锁检测");
    assert.doesNotMatch(FIELD_TEST_KIND_LABEL.node_unlock, /流媒体|AI/);
    assert.match(UNLOCK_SCOPE_LABEL.mixed, /流媒体与 AI/);
  });

  it("其他类型用类型名", () => {
    assert.equal(fieldTestLabel({ kind: "node_batch" }), "节点批量测速");
    assert.equal(fieldTestLabel({ kind: "connectivity" }), FIELD_TEST_KIND_LABEL.connectivity);
    assert.equal(fieldTestLabel({ kind: "exit_ip" }), FIELD_TEST_KIND_LABEL.exit_ip);
  });
});

describe("Title、H1、面包屑：同品牌同名记录的区分", () => {
  it("同一天一份流媒体、一份 AI：名称不同，标题不用加时刻（原 Firefly 两页同名的情形）", () => {
    const streaming = unlock("ft-firefly-node-unlock-2026-07-17", "2026-07-17T12:11:59+08:00", STREAMING);
    const ai = unlock("ft-firefly-ai-unlock-2026-07-17", "2026-07-17T11:48:25+08:00", AI);
    const all = [streaming, ai];
    assert.equal(fieldTestPageTitle(streaming, "Firefly", all), "Firefly 节点流媒体解锁检测（2026-07-17，品牌方提供）");
    assert.equal(fieldTestPageTitle(ai, "Firefly", all), "Firefly 节点 AI 服务解锁检测（2026-07-17，品牌方提供）");
    assert.equal(fieldTestHeading(streaming, "Firefly", all), "Firefly 节点流媒体解锁检测");
    assert.equal(fieldTestHeading(ai, "Firefly", all), "Firefly 节点 AI 服务解锁检测");
    assert.equal(fieldTestCrumb(ai, "Firefly", all), "Firefly 节点 AI 服务解锁检测 2026-07-17");
  });

  it("同一天两份同名记录：标题、H1、面包屑都加上时刻", () => {
    const a = unlock("a", "2026-07-17T11:48:25+08:00", STREAMING);
    const b = unlock("b", "2026-07-17T12:11:59+08:00", STREAMING);
    const all = [a, b];
    assert.equal(fieldTestWhen(a, all), "2026-07-17 11:48");
    assert.equal(fieldTestPageTitle(a, "Firefly", all), "Firefly 节点流媒体解锁检测（2026-07-17 11:48，品牌方提供）");
    assert.equal(fieldTestPageTitle(b, "Firefly", all), "Firefly 节点流媒体解锁检测（2026-07-17 12:11，品牌方提供）");
    assert.equal(fieldTestHeading(a, "Firefly", all), "Firefly 节点流媒体解锁检测（2026-07-17 11:48）");
    assert.equal(fieldTestCrumb(b, "Firefly", all), "Firefly 节点流媒体解锁检测 2026-07-17 12:11");
  });

  it("不同日期的同名记录：标题本来就带日期，H1 补上日期", () => {
    const a = batch("a", "2026-07-16T01:14:26+08:00");
    const b = batch("b", "2026-08-01T21:00:00+08:00");
    const all = [a, b];
    assert.equal(fieldTestWhen(a, all), "2026-07-16");
    assert.equal(fieldTestHeading(a, "Firefly", all), "Firefly 节点批量测速（2026-07-16）");
    assert.equal(fieldTestHeading(b, "Firefly", all), "Firefly 节点批量测速（2026-08-01）");
  });

  it("别的品牌的记录、记录自己都不算同名记录", () => {
    const own = batch("a", "2026-07-19T18:38:20+08:00", "breezenet");
    const other = batch("b", "2026-07-19T16:18:50+08:00", "kuajie");
    assert.equal(fieldTestWhen(own, [own, other]), "2026-07-19");
    assert.equal(fieldTestHeading(own, "微风网络", [own, other]), "微风网络节点批量测速");
  });

  it("没有测试时间时标题只写测试方", () => {
    const draft = batch("a", null);
    assert.equal(fieldTestPageTitle(draft, "灵动云"), "灵动云节点批量测速（品牌方提供）");
    assert.equal(fieldTestCrumb(draft, "灵动云"), "灵动云节点批量测速");
  });

  it("品牌名与记录名称之间：中文结尾不加空格，拉丁字母或数字结尾加一个（复核 R1-04）", () => {
    const draft = batch("a", null);
    assert.equal(fieldTestHeading(draft, "Sogo云"), "Sogo云节点批量测速");
    assert.equal(fieldTestHeading(draft, "FLYV 飞V"), "FLYV 飞V 节点批量测速");
    assert.equal(fieldTestHeading(draft, "Firefly"), "Firefly 节点批量测速");
    assert.equal(fieldTestHeading(draft, "U1S1"), "U1S1 节点批量测速");
  });
});

describe("已公开的记录（data/field-tests.json）", () => {
  const tests = (fieldTestsJson as unknown[])
    .map((row): FieldTest => fieldTestSchema.parse(row))
    .filter((t) => t.status === "published" && !t.isExample);
  const brands = brandsJson as { id: string; name: string; slug: string; status: string }[];
  const brandNames = new Map(brands.map((b) => [b.id, b.name]));
  const byId = (id: string): FieldTest => {
    const found = tests.find((t) => t.id === id);
    assert.ok(found, `找不到已公开的记录 ${id}`);
    return found;
  };
  const pages = tests.map((t) => {
    const name = brandNames.get(t.brandId) ?? t.brandId;
    const siblings = tests.filter((s) => s.brandId === t.brandId);
    return {
      test: t,
      name,
      others: siblings.filter((s) => s.id !== t.id),
      title: fieldTestPageTitle(t, name, siblings),
      heading: fieldTestHeading(t, name, siblings),
      crumb: fieldTestCrumb(t, name, siblings),
    };
  });

  it("记录页的 Title、H1、面包屑两两不同", () => {
    assert.ok(pages.length > 0);
    for (const key of ["title", "heading", "crumb"] as const) {
      const values = pages.map((p) => p[key]);
      assert.deepEqual(
        values.filter((v, i) => values.indexOf(v) !== i),
        [],
        `${key} 有重复`,
      );
    }
  });

  it("每条解锁检测的服务都认得出类别，名称只写检测了的类别", () => {
    const unlocks = tests.filter((t): t is NodeUnlockTest => t.kind === "node_unlock");
    assert.ok(unlocks.length > 0);
    for (const t of unlocks) {
      const scope = unlockScope(t.services);
      assert.notEqual(scope, null, `${t.id} 的服务没有登记类别：${t.services.join("、")}（在 lib/field-tests.ts 的 UNLOCK_SERVICE_NAMES 里登记）`);
      const label = fieldTestLabel(t);
      assert.equal(/流媒体/.test(label), scope !== "ai", `${t.id}：${label}`);
      assert.equal(/AI/.test(label), scope !== "streaming", `${t.id}：${label}`);
    }
  });

  /** Firefly 2026-07-17 同一天的两份解锁检测：一份流媒体、一份 AI。改名之前两页同名，下面几组都拿它做例子 */
  const FIREFLY_STREAMING = "ft-firefly-node-unlock-2026-07-17";
  const FIREFLY_AI = "ft-firefly-ai-unlock-2026-07-17";

  it("Firefly 同一天的两份解锁检测分别按流媒体与 AI 命名", () => {
    // 不用 skip：这两条记录改了 ID 或下线时，这里直接失败，提醒换一组同品牌、同一天、不同范围的记录来测
    const fireflyStreaming = pages.find((p) => p.test.id === FIREFLY_STREAMING);
    const fireflyAi = pages.find((p) => p.test.id === FIREFLY_AI);
    assert.ok(fireflyStreaming && fireflyAi, `data/field-tests.json 里找不到已公开的 ${FIREFLY_STREAMING} 与 ${FIREFLY_AI}`);
    assert.notEqual(fireflyStreaming.title, fireflyAi.title);
    assert.notEqual(fireflyStreaming.heading, fireflyAi.heading);
    assert.doesNotMatch(fireflyStreaming.title, /AI/);
    assert.doesNotMatch(fireflyAi.title, /流媒体/);
  });

  /** 标签之间的纯文字，去掉 React 插入的注释并还原基本实体 */
  function text(html: string): string {
    return html
      .replace(/<!-- -->/g, "")
      .replace(/<[^>]+>/g, "")
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .trim();
  }

  /** 页面里指定 @type 的 JSON-LD */
  function jsonLd(html: string, type: string): Record<string, unknown> | undefined {
    return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map((m) => JSON.parse(m[1]) as Record<string, unknown>)
      .find((d) => d["@type"] === type);
  }

  /** 渲染记录页时传入的页面更新日期；实际的取值规则（收录日期与更新记录点名日期取较晚）见 lib/page-dates.ts 的 getRecordPageDates */
  const MODIFIED_AT = "2026-11-19";

  it("记录页渲染出的 H1、面包屑与 WebPage 名称就是上面这些名称，H1 两两不同", () => {
    const h1s: string[] = [];
    for (const p of pages) {
      const html = renderToStaticMarkup(
        createElement(FieldTestDetail, {
          test: p.test,
          brand: { name: p.name, slug: p.test.brandId },
          publishedAt: p.test.publishedAt ?? null,
          modifiedAt: MODIFIED_AT,
          others: p.others,
        }),
      );
      const found = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1]));
      assert.deepEqual(found, [p.heading], p.test.id);
      h1s.push(found[0]);
      const crumbs = jsonLd(html, "BreadcrumbList")?.itemListElement as { name: string }[] | undefined;
      assert.equal(crumbs?.at(-1)?.name, p.crumb, p.test.id);
      assert.equal(jsonLd(html, "WebPage")?.name, p.title, p.test.id);
    }
    assert.equal(new Set(h1s).size, h1s.length);
  });

  it("记录页的 WebPage：datePublished 是本站收录日期、dateModified 是页面更新日期，页面上的「测试时间」仍是测试时间（审计 TS-05、复核 R1-02）", () => {
    for (const p of pages) {
      assert.ok(p.test.testedAt, p.test.id);
      const publishedAt = p.test.publishedAt ?? null;
      assert.ok(publishedAt, `${p.test.id} 没有收录日期 publishedAt`);
      const html = renderToStaticMarkup(
        createElement(FieldTestDetail, { test: p.test, brand: { name: p.name, slug: p.test.brandId }, publishedAt, modifiedAt: MODIFIED_AT, others: p.others }),
      );
      const webPage = jsonLd(html, "WebPage");
      assert.equal(webPage?.dateModified, MODIFIED_AT, p.test.id);
      // 发布日期写收录日期，不再拿测试日期顶上
      assert.equal(webPage?.datePublished, publishedAt, p.test.id);
      assert.notEqual(webPage?.datePublished, p.test.testedAt.slice(0, 10), p.test.id);
      const shown = html.match(/<dt[^>]*>测试时间<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/)?.[1];
      // 有时间段或日期范围的记录写成「2026-11-29，北京时间 20:00–21:00」（2026-12-11 起）
      assert.equal(text(shown ?? ""), testedPeriodText(p.test) ?? `${formatDateTime(p.test.testedAt)}（北京时间）`, p.test.id);
      // 页面上的收录与更新日期都在 <time> 里，与结构化数据一致
      assert.ok(html.includes(`本站收录：<time dateTime="${publishedAt}">${publishedAt}</time>`), p.test.id);
      assert.ok(html.includes(`；页面更新：<time dateTime="${MODIFIED_AT}">${MODIFIED_AT}</time>`), p.test.id);
      // 没有页面更新日期时不写 dateModified，也不显示「页面更新」
      const without = renderToStaticMarkup(
        createElement(FieldTestDetail, { test: p.test, brand: { name: p.name, slug: p.test.brandId }, publishedAt, modifiedAt: null, others: p.others }),
      );
      assert.equal(jsonLd(without, "WebPage")?.dateModified, undefined, p.test.id);
      assert.ok(!without.includes("页面更新："), p.test.id);
      // 更新日期与收录日期相同时只写收录日期
      const same = renderToStaticMarkup(
        createElement(FieldTestDetail, { test: p.test, brand: { name: p.name, slug: p.test.brandId }, publishedAt, modifiedAt: publishedAt, others: p.others }),
      );
      assert.ok(!same.includes("页面更新："), p.test.id);
    }
  });

  it("品牌页卡片的标题与记录页用同一个名称；链接的读屏文字带品牌名、记录名称与日期，两两不同（审计 KW-09）", () => {
    const names: string[] = [];
    for (const p of pages) {
      const html = renderToStaticMarkup(createElement(FieldTestCard, { test: p.test, brandName: p.name }));
      assert.equal(text(html.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? ""), fieldTestLabel(p.test), p.test.id);
      const link = html.match(/<a [^>]*href="\/speedtests\/[^"]+"[^>]*>([\s\S]*?)<\/a>/)?.[1];
      assert.ok(link, p.test.id);
      const srOnly = text(link.match(/<span class="sr-only">([\s\S]*?)<\/span>/)?.[1] ?? "");
      assert.equal(srOnly, `：${fieldTestName(p.test, p.name)}（${testedDateText(p.test)}）`, p.test.id);
      names.push(text(link));
    }
    assert.equal(new Set(names).size, names.length);
  });

  describe("检测时间与环境（CompatEvidenceList）：/ranking/ 与品牌页列出检测记录时也用同一个名称（审计复核 R1-01）", () => {
    // 与 lib/view-models.ts 的 getCompatRows 相同：每个已公开的品牌一行，品牌自述不影响列出哪些记录
    const rows = brands
      .filter((b) => b.status === "published")
      .map((b) => buildCompatRow({ id: b.id, name: b.name, slug: b.slug, claimedStreaming: null, claimedAi: null }, tests, []));

    /** 列表里的每一条：H4 的文字，以及「查看这条检测记录」链接指向的记录 ID（脱离 Next 渲染时 Link 不补结尾的 /） */
    function listed(html: string): { heading: string; id: string }[] {
      return [...html.matchAll(/<li(?:\s[^>]*)?>([\s\S]*?)<\/li>/g)].map((m) => {
        const slug = m[1].match(/href="\/speedtests\/([^"/]+)\/?"/)?.[1];
        const record = tests.find((t) => fieldTestSlug(t.id) === slug);
        assert.ok(record, `列表里的链接 /speedtests/${slug}/ 找不到对应的记录`);
        return { heading: text(m[1].match(/<h4[^>]*>([\s\S]*?)<\/h4>/)?.[1] ?? ""), id: record.id };
      });
    }

    it("品牌页（不带品牌名）：Firefly 两份解锁检测是两个不同的 H4，各自等于记录的 fieldTestLabel", () => {
      const firefly = rows.find((r) => r.brandId === "firefly");
      assert.ok(firefly);
      const items = listed(renderToStaticMarkup(createElement(CompatEvidenceList, { rows: [firefly], showBrand: false })));
      assert.deepEqual(items.map((i) => i.id).sort(), [FIREFLY_AI, FIREFLY_STREAMING]);
      for (const i of items) assert.equal(i.heading, fieldTestLabel(byId(i.id)), i.id);
      assert.deepEqual(items.map((i) => i.heading).sort(), ["节点 AI 服务解锁检测", "节点流媒体解锁检测"]);
    });

    it("/ranking/（带品牌名，超出的收进 <details>）：每条都是「品牌名 · 记录名称」，Firefly 的两条不同，没有一条退回通用名", () => {
      const items = listed(renderToStaticMarkup(createElement(CompatEvidenceList, { rows, limit: 3 })));
      // 矩阵引用到的每一条记录都列出，而且只列一次
      assert.deepEqual(items.map((i) => i.id).sort(), collectCompatEvidence(rows).map((e) => e.testId).sort());
      assert.ok(items.length > 0);
      for (const i of items) {
        const record = byId(i.id);
        // 名称按原始记录现算，不经过列表的数据：列表带出的服务名单不完整时这里会对不上
        assert.equal(i.heading, `${brandNames.get(record.brandId)} · ${fieldTestLabel(record)}`, i.id);
        assert.doesNotMatch(i.heading, new RegExp(`· ${FIELD_TEST_KIND_LABEL.node_unlock}$`), i.id);
      }
      const firefly = items.filter((i) => i.id === FIREFLY_STREAMING || i.id === FIREFLY_AI).map((i) => i.heading);
      assert.deepEqual(firefly.sort(), ["Firefly · 节点 AI 服务解锁检测", "Firefly · 节点流媒体解锁检测"]);
    });
  });
});
