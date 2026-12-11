/**
 * 品牌页模板（审计 KW-03、CD-05、CD-06、CD-12、CD-17、BG-07；站长 2026-11-26 决定：推广链接的 rel 全站统一）：
 *  - lib/cjk-spacing.ts：「X机场」与中文、拉丁字母之间的空格；
 *  - lib/affiliate.ts：推广链接的 rel、官网入口是不是推广链接、购买入口与官网是不是两个地址；
 *  - lib/brand-display.ts：地区数与设备限制的写法；
 *  - 页头（BrandHero）：H1、购买按钮的文字与 rel、署名与日期；
 *  - 品牌页正文（直接调用页面函数，按元素树检查）：暂停实测时没有地区「待测」面板、品牌自述脚注每页一次、官网入口的 rel；
 *  - 测速卡片（FieldTestCard）：品牌页只放分地区汇总，没有逐节点明细；
 *  - app/ 与 components/ 里没有手写的推广 rel。
 * 运行：npx tsx --test tests/brand-page-template.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as BrandPageModule from "../app/brands/[slug]/page";
import type * as FieldTestCardModule from "../components/brand/FieldTestCard";
import type * as BrandHeroModule from "../components/brand/detail/BrandHero";
import type * as BrandSidebarModule from "../components/brand/detail/BrandSidebar";
import type * as SpeedtestSectionModule from "../components/home/SpeedtestSection";
import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import plansJson from "../data/plans.json";
import { AFFILIATE_REL, officialIsAffiliate, purchaseDiffersFromOfficial } from "../lib/affiliate";
import { deviceLimitSummary, regionCountNote } from "../lib/brand-display";
import { airportSuffix, brandAirportName, joinCjk } from "../lib/cjk-spacing";
import { fieldTestName, fieldTestSlug, testedDateText } from "../lib/field-tests";
import { NO_DATA_LABEL } from "../lib/format";
import { fieldTestSchema } from "../lib/schemas";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import type { Brand, FieldTest, Plan } from "../lib/types";
import type * as ViewModelsModule from "../lib/view-models";

// 品牌页经由 lib/data.ts 等加载 import "server-only"：这个标记包只允许在服务端组件里加载，在 Node 里直接加载会抛错，先换成空模块。
// 正文用 next-mdx-remote 渲染，只能在 RSC 环境里加载：这里只看页面交出的元素树，正文换成空组件。
// 价格表引入 CSS Module，Node 没有 CSS 加载器：.css 换成空对象。每个测试文件在单独的进程里运行，不影响别的测试（与 tests/brand-promo-labels.test.ts 相同）
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const articleBodyFile = localRequire.resolve("../components/article/ArticleBody");
localRequire.cache[articleBodyFile] = { id: articleBodyFile, filename: articleBodyFile, loaded: true, exports: { ArticleBody: () => null } } as unknown as NodeModule;
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const BrandPage = (localRequire("../app/brands/[slug]/page") as typeof BrandPageModule).default;
const { BrandHero } = localRequire("../components/brand/detail/BrandHero") as typeof BrandHeroModule;
const { BrandSidebar } = localRequire("../components/brand/detail/BrandSidebar") as typeof BrandSidebarModule;
const { buildBrandSummary } = localRequire("../lib/view-models") as typeof ViewModelsModule;
const { FieldTestCard } = localRequire("../components/brand/FieldTestCard") as typeof FieldTestCardModule;
const { SpeedtestSection } = localRequire("../components/home/SpeedtestSection") as typeof SpeedtestSectionModule;

const BRANDS = brandsJson as unknown as Brand[];
const PLANS = plansJson as unknown as Plan[];
const PUBLISHED = BRANDS.filter((b) => b.status === "published" && !b.isExample);
const PUBLISHED_TESTS: FieldTest[] = (fieldTestsJson as unknown[])
  .map((row): FieldTest => fieldTestSchema.parse(row))
  .filter((t) => t.status === "published" && !t.isExample);

function brand(id: string): Brand {
  const b = BRANDS.find((x) => x.id === id);
  assert.ok(b, `data/brands.json 里找不到品牌 ${id}`);
  return b;
}

describe("joinCjk 与 brandAirportName：中文与拉丁字母、数字之间的空格", () => {
  it("中文结尾不加空格，拉丁字母或数字结尾加一个", () => {
    assert.equal(brandAirportName("微风网络"), "微风网络机场");
    assert.equal(brandAirportName("Firefly"), "Firefly 机场");
    assert.equal(brandAirportName("FLYV 飞V"), "FLYV 飞V 机场");
    assert.equal(brandAirportName("Sogo云"), "Sogo云机场");
    assert.equal(brandAirportName("U1S1"), "U1S1 机场");
  });

  it("airportSuffix 是品牌名后面的部分，含空格", () => {
    assert.equal(airportSuffix("Firefly"), " 机场");
    assert.equal(airportSuffix("微风网络"), "机场");
    assert.equal(airportSuffix("FLYV 飞V"), " 机场");
  });

  it("joinCjk 两个方向都加空格，同类字符之间不加，标点旁不加", () => {
    assert.equal(joinCjk("用", "MiaoKo"), "用 MiaoKo");
    assert.equal(joinCjk("Firefly", "节点批量测速"), "Firefly 节点批量测速");
    assert.equal(joinCjk("查看", "Firefly"), "查看 Firefly");
    assert.equal(joinCjk("微风网络", "节点"), "微风网络节点");
    assert.equal(joinCjk("A", "B"), "AB");
    assert.equal(joinCjk("机场", "（品牌方提供）"), "机场（品牌方提供）");
    assert.equal(joinCjk("2026", "年"), "2026 年");
    assert.equal(joinCjk("", "机场"), "机场");
  });

  it("每个已发布品牌：「X机场」以品牌名开头、以「机场」结尾，没有连续空格", () => {
    assert.ok(PUBLISHED.length > 0);
    for (const b of PUBLISHED) {
      const name = brandAirportName(b.name);
      assert.ok(name.startsWith(b.name) && name.endsWith("机场"), name);
      assert.doesNotMatch(name, /\s{2}/, name);
      assert.equal(`${b.name}${airportSuffix(b.name)}`, name);
    }
  });
});

describe("推广链接（站长 2026-11-26 决定：rel 统一为 sponsored nofollow noopener）", () => {
  it("AFFILIATE_REL 不带 noreferrer", () => {
    assert.equal(AFFILIATE_REL, "sponsored nofollow noopener");
    assert.doesNotMatch(AFFILIATE_REL, /noreferrer/);
  });

  it("officialIsAffiliate：官网入口就是推广链接时为 true", () => {
    assert.equal(officialIsAffiliate({ officialUrl: "https://a/x", purchaseUrl: "https://a/x", purchaseLinkType: "affiliate" }), true);
    assert.equal(officialIsAffiliate({ officialUrl: "https://a/x", purchaseUrl: "https://a/x", purchaseLinkType: "direct" }), false);
    assert.equal(officialIsAffiliate({ officialUrl: "https://a/", purchaseUrl: "https://a/x", purchaseLinkType: "affiliate" }), false);
    assert.equal(officialIsAffiliate({ officialUrl: null, purchaseUrl: null, purchaseLinkType: "affiliate" }), false);
  });

  it("purchaseDiffersFromOfficial：两个地址都有且不同时为 true", () => {
    assert.equal(purchaseDiffersFromOfficial({ officialUrl: "https://a/", purchaseUrl: "https://b/x" }), true);
    assert.equal(purchaseDiffersFromOfficial({ officialUrl: "https://a/", purchaseUrl: "https://a/" }), false);
    assert.equal(purchaseDiffersFromOfficial({ officialUrl: null, purchaseUrl: "https://b/x" }), false);
  });

  it("真实数据：FLYV 的购买入口与官网不同，其余已发布品牌的官网入口就是推广链接", () => {
    assert.equal(purchaseDiffersFromOfficial(brand("flyv")), true);
    assert.equal(officialIsAffiliate(brand("flyv")), false);
    for (const b of PUBLISHED) {
      if (b.id === "flyv") continue;
      assert.equal(purchaseDiffersFromOfficial(b), false, b.id);
      assert.equal(officialIsAffiliate(b), b.purchaseLinkType === "affiliate" && b.officialUrl === b.purchaseUrl, b.id);
    }
  });
});

describe("regionCountNote：列出的地区与给出节点数的地区分开说（审计 CD-12）", () => {
  const note = (id: string) => {
    const b = brand(id);
    assert.ok(b.regions, `${id} 没有地区资料`);
    return regionCountNote(b.regions, b.nodesByRegion ?? null);
  };

  it("只有一部分地区给出节点数时写明", () => {
    assert.equal(note("feimaoyun"), "共 13 个地区，其中 6 个给出节点数");
    assert.equal(note("weituyun"), "共 10 个地区，其中 7 个给出节点数");
    // 2026-12-11 资料库补了马来西亚 2 个节点
    assert.equal(note("guangsuyun"), "共 10 个地区，其中 6 个给出节点数");
    assert.equal(note("yinxingren"), "共 6 个地区，其中 5 个给出节点数");
  });

  it("全部给出节点数，或者没有分地区节点数时，只写地区数", () => {
    assert.equal(note("lingdongyun"), "共 5 个地区");
    assert.equal(note("muguang-jiasu"), "共 5 个地区");
    assert.equal(regionCountNote(["HK", "JP"], {}), "共 2 个地区");
    assert.equal(regionCountNote(["HK"], undefined), "共 1 个地区");
  });
});

describe("deviceLimitSummary：品牌不限设备、个别套餐限台数时分开写（审计 CD-12）", () => {
  const plansOf = (id: string) => PLANS.filter((p) => p.brandId === id);

  it("隐形人：不限时流量包限 1–3 台，其余套餐不限", () => {
    assert.equal(deviceLimitSummary(brand("yinxingren").deviceLimit, plansOf("yinxingren")), "不限时流量包限 1–3 台，其余套餐官方说明不限");
  });

  it("套餐都不限设备时与原来的写法相同", () => {
    assert.equal(deviceLimitSummary(brand("lingdongyun").deviceLimit, plansOf("lingdongyun")), "官方说明不限");
  });

  it("只有一个台数时不写区间；没有类别的套餐按周期套餐", () => {
    assert.equal(deviceLimitSummary("unlimited", [{ tier: "one_time", deviceLimit: 2 }]), "不限时流量包限 2 台，其余套餐官方说明不限");
    assert.equal(deviceLimitSummary("unlimited", [{ tier: null, deviceLimit: 3 }, { tier: "annual_lite", deviceLimit: 5 }]), "周期套餐、年付小包限 3–5 台，其余套餐官方说明不限");
  });

  it("品牌写了台数或没有资料时，按 deviceLimitLabel 写", () => {
    assert.equal(deviceLimitSummary(3, [{ tier: "period", deviceLimit: 3 }]), "3 台");
    assert.equal(deviceLimitSummary(null, []), NO_DATA_LABEL);
    assert.equal(deviceLimitSummary(undefined, [{ tier: "one_time", deviceLimit: 1 }]), NO_DATA_LABEL);
  });

  it("每个已发布品牌都有一句可以显示的写法", () => {
    for (const b of PUBLISHED) assert.ok(deviceLimitSummary(b.deviceLimit, plansOf(b.id)).length > 0, b.id);
  });
});

/* ---------- 页面组件：直接调用组件函数，按元素树检查（不渲染子组件） ---------- */

type AnyElement = ReactElement<Record<string, unknown>>;

/** 元素树里的全部元素，按文档顺序；只沿 props.children 往下走，不调用组件 */
function elements(node: ReactNode): AnyElement[] {
  const out: AnyElement[] = [];
  const visit = (n: ReactNode) => {
    Children.forEach(n, (child) => {
      if (!isValidElement(child)) return;
      out.push(child as AnyElement);
      visit((child.props as { children?: ReactNode }).children);
    });
  };
  visit(node);
  return out;
}

/** 元素树里的文字（只取 children，组件的其他属性不算） */
function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

/** 组件函数的名字（页面里没导出的 ClaimBox 按名字认） */
function typeName(e: AnyElement): string {
  return typeof e.type === "function" ? e.type.name : typeof e.type === "string" ? e.type : "";
}

describe("页头 BrandHero（审计 KW-03、CD-17、BG-07）", () => {
  const hero = (b: Brand) =>
    elements(BrandHero({ brand: b, icon: null, breadcrumbs: [], titleSuffix: "档案：套餐、线路与评测", verdict: null, updatedAt: "2026-11-26" }));

  it("每个已发布品牌：H1 以「X机场」开头，保留「评测」", () => {
    for (const b of PUBLISHED) {
      const h1 = hero(b).find((e) => e.type === "h1");
      assert.ok(h1, b.id);
      const text = textOf(h1.props.children as ReactNode);
      assert.ok(text.startsWith(brandAirportName(b.name)), `${b.id}：${text}`);
      assert.match(text, /评测/, b.id);
    }
  });

  it("购买按钮：rel 是 AFFILIATE_REL；FLYV 写「购买入口 / 前往购买页」，其余写「官网入口 / 前往官网」", () => {
    for (const b of PUBLISHED) {
      const all = hero(b);
      const buy = all.filter((e) => e.type === "a" && e.props.href === b.purchaseUrl);
      assert.equal(buy.length, 1, b.id);
      assert.equal(buy[0].props.rel, b.purchaseLinkType === "affiliate" ? AFFILIATE_REL : "nofollow noopener", b.id);
      const distinct = purchaseDiffersFromOfficial(b);
      assert.equal(distinct, b.id === "flyv", b.id);
      assert.equal(textOf(buy[0].props.children as ReactNode), `${distinct ? "前往购买页" : "前往官网"}（推广链接）`, b.id);
      const heading = all.find((e) => e.type === "p" && /入口$/.test(textOf(e.props.children as ReactNode)));
      assert.equal(textOf(heading?.props.children as ReactNode), distinct ? "购买入口" : "官网入口", b.id);
    }
  });

  it("署名与日期：作者链接到 /about/，首发是 brand.createdAt，「资料核实」「页面更新」都在 <time> 里", () => {
    for (const b of PUBLISHED) {
      const all = hero(b);
      const dts = all.filter((e) => e.type === "dt").map((e) => textOf(e.props.children as ReactNode));
      assert.deepEqual(dts, ["作者", "首发", "资料核实", "页面更新"], b.id);
      const about = all.find((e) => e.props.href === "/about/");
      assert.ok(about, b.id);
      assert.equal(textOf(about.props.children as ReactNode), "机场比较编辑部", b.id);
      const times = all.filter((e) => e.type === "time").map((e) => e.props.dateTime);
      assert.deepEqual(times, [b.createdAt, b.verifiedAt, "2026-11-26"].filter(Boolean), b.id);
    }
  });
});

describe("品牌页正文（调用页面函数，检查交出的元素树；审计 CD-05、CD-17）", () => {
  for (const b of PUBLISHED) {
    it(`/brands/${b.slug}/`, async () => {
      const all = elements(await BrandPage({ params: Promise.resolve({ slug: b.slug }) }));

      // 暂停公开实测、品牌也没有本站记录时，不再列出各地区的「待测」面板，改为链接到节点性能实验室
      if (FIELD_TEST_POLICY.paused) {
        assert.equal(all.filter((e) => e.type === SpeedtestSection).length, 0);
        assert.ok(all.some((e) => e.props.href === "/speedtests/" && textOf(e.props.children as ReactNode) === "节点性能实验室"));
      }

      // 品牌自述框的脚注每页只写一次，写在第一个框里
      const boxes = all.filter((e) => typeName(e) === "ClaimBox");
      if (boxes.length) {
        assert.deepEqual(
          boxes.map((e) => e.props.footer === true),
          boxes.map((_, i) => i === 0),
        );
      }

      // 官网入口：本身是推广链接时 rel 用 AFFILIATE_REL
      const official = all.filter((e) => e.type === "a" && e.props.href === b.officialUrl);
      assert.ok(official.length > 0);
      for (const a of official) assert.equal(a.props.rel, officialIsAffiliate(b) ? AFFILIATE_REL : "nofollow noopener noreferrer");

      // 测速卡片带上品牌名，读屏文字才能写出「品牌名 + 记录名」；张数等于这个品牌已公开的记录数
      const cards = all.filter((e) => e.type === FieldTestCard);
      assert.equal(cards.length, PUBLISHED_TESTS.filter((t) => t.brandId === b.id).length);
      for (const card of cards) assert.equal(card.props.brandName, b.name);
    });
  }
});

describe("侧栏资料卡 BrandSidebar（审计 CE-07、CD-13、CD-12、CE-15、BG-07）", () => {
  const sidebar = (id: string) => {
    const b = brand(id);
    return elements(BrandSidebar({ summary: buildBrandSummary(b), promo: b.promo ?? null, updatedAt: "2026-11-26" }));
  };
  const allText = (id: string) => sidebar(id).map((e) => (typeof e.props.children === "string" ? e.props.children : "")).join("|");

  it("唯兔云：最便宜的月付档是限时档时，主数字是常规月付档 ¥19.90，限时档另起一行", () => {
    const text = allText("weituyun");
    assert.ok(text.includes("普通版，按月实际付款"), text);
    assert.ok(text.includes("限时档 ¥14.90 / 月（节假日限时，限时开放）"), text);
    const main = sidebar("weituyun").find((e) => e.type === "span" && /^¥/.test(String(e.props.children)));
    assert.equal(main?.props.children, "¥19.90");
  });

  it("没有限时档的品牌照旧：最低月付就是最便宜的月付档，不另起一行", () => {
    const text = allText("lingdongyun");
    assert.ok(!text.includes("限时档"), text);
  });

  it("FLYV、浪网：最高一档的流量注明换算待确认；跨界的 1800 GB 不标", () => {
    assert.ok(allText("flyv").includes("最高档按 1800 GB 计（官方标注 1.8 TB），换算待确认"));
    assert.ok(allText("wavenet").includes("最高档按 2000 GB 计（官方标注 2 TB），换算待确认"));
    assert.ok(!allText("kuajie").includes("换算待确认"));
  });

  it("设备与地区：隐形人写明流量包限台数，飞猫云写明只有一部分地区给出节点数", () => {
    assert.ok(allText("yinxingren").includes("不限时流量包限 1–3 台，其余套餐官方说明不限"));
    assert.ok(allText("feimaoyun").includes("共 13 个地区，其中 6 个给出节点数"));
  });

  it("推广框：优惠码与折扣之间有分隔，抽出的文字读作「优惠码 lw888，8 折」；日期标成「页面更新」", () => {
    const all = sidebar("wavenet");
    const promo = all.find((e) => e.type === "p" && textOf(e.props.children as ReactNode).startsWith("优惠码"));
    assert.equal(textOf(promo?.props.children as ReactNode), "优惠码 lw888，8 折");
    const updated = all.find((e) => e.type === "p" && textOf(e.props.children as ReactNode).startsWith("页面更新"));
    assert.equal(textOf(updated?.props.children as ReactNode), "页面更新 2026-11-26");
  });
});

describe("测速卡片 FieldTestCard：品牌页只放分地区汇总（审计 CD-06、KW-09）", () => {
  it("每条已公开记录：没有 <details> 逐节点明细，链接到记录页，读屏文字带品牌名、记录名称与日期", () => {
    assert.ok(PUBLISHED_TESTS.length > 0);
    for (const t of PUBLISHED_TESTS) {
      const name = BRANDS.find((x) => x.id === t.brandId)?.name ?? t.brandId;
      const html = renderToStaticMarkup(createElement(FieldTestCard, { test: t, brandName: name }));
      assert.ok(!html.includes("<details"), t.id);
      // 脱离 Next 渲染时 Link 会去掉结尾的 /（构建时按 trailingSlash 配置补上），这里两种都认
      assert.match(html, new RegExp(`href="/speedtests/${fieldTestSlug(t.id)}/?"`), t.id);
      const hasImage = t.evidence.some((e) => e.path?.startsWith("/evidence/"));
      assert.ok(html.includes("nodes" in t ? "查看逐节点读数与完整记录" : hasImage ? "查看测速图与完整记录" : "查看完整记录"), t.id);
      // 日期：只有一天时写那一天，只知道范围时写范围（2026-12-11 起）
      assert.ok(html.includes(`：${fieldTestName(t, name)}（${testedDateText(t)}）`), t.id);
    }
  });
});

describe("推广链接的 rel 不在页面里手写（站长 2026-11-26 决定）", () => {
  /** app/ 与 components/ 下全部 .tsx */
  function tsxFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name);
      return d.isDirectory() ? tsxFiles(p) : d.name.endsWith(".tsx") ? [p] : [];
    });
  }

  it("rel 属性里的字符串都不含 sponsored（推广链接一律用 AFFILIATE_REL），也没有 sponsored 与 noreferrer 同时出现", () => {
    const files = [...tsxFiles(path.join(process.cwd(), "app")), ...tsxFiles(path.join(process.cwd(), "components"))];
    assert.ok(files.length > 0);
    const problems: string[] = [];
    for (const file of files) {
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(/\brel=(\{[^}]*\}|"[^"]*"|'[^']*')/g)) {
        for (const lit of m[1].matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`/g)) {
          const value = lit[1] ?? lit[2] ?? lit[3] ?? "";
          if (/sponsored/.test(value)) problems.push(`${path.relative(process.cwd(), file)}：rel 写成了 ${JSON.stringify(value)}`);
        }
      }
    }
    assert.deepEqual(problems, []);
  });
});
