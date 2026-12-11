/**
 * 品牌资料与正文的数字核对（scripts/checks/brand-data.ts；审计 CD-04、CE-05、CE-07、KW-03，站长 2026-11-26 决定）。
 * 先确认导入脚本改过的数据本身没有问题，再用手写的反例确认每条规则都拦得住。
 * 运行：npx tsx --test tests/brand-data-checks.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import plansJson from "../data/plans.json";
import { brandAirportName } from "../lib/cjk-spacing";
import { CLAIM_NOTES_DISCLAIMER } from "../lib/pricing-table";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import type { Brand, FieldTest, Plan } from "../lib/types";
import {
  brandDataErrors,
  brandDataWarnings,
  monthlyMinimums,
  PLAN_NOTE_CLAIM,
  readArticleDocs,
  SUPERLATIVE_CLAIMS,
  type ArticleDoc,
  type BrandDataInput,
  type SuperlativeClaim,
} from "../scripts/checks/brand-data";

const BRANDS = brandsJson as unknown as Brand[];
const PLANS = plansJson as unknown as Plan[];
const FIELD_TESTS = (fieldTestsJson as unknown as FieldTest[]).filter((t) => t.status === "published" && !t.isExample);

/** 只有数据、没有文章的输入；传入的字段覆盖默认值 */
function input(over: Partial<BrandDataInput> = {}): BrandDataInput {
  return { brands: BRANDS, plans: PLANS, fieldTests: FIELD_TESTS, brandArticles: [], otherArticles: [], paused: FIELD_TEST_POLICY.paused, ...over };
}

function brand(id: string): Brand {
  const b = BRANDS.find((x) => x.id === id);
  assert.ok(b, `data/brands.json 里找不到品牌 ${id}`);
  return b;
}

/** 一篇已发布的品牌档案文章 */
function brandDoc(brandId: string, body: string, fm: Partial<ArticleDoc["fm"]> = {}): ArticleDoc {
  return { file: `content/brands/${brandId}.mdx`, fm: { status: "published", brandId, description: `${brandAirportName(brand(brandId).name)}资料：测试`, ...fm }, body };
}

/** 一篇已发布的对比文章或指南 */
function otherDoc(file: string, body: string, status = "published"): ArticleDoc {
  return { file, fm: { status }, body };
}

describe("导入脚本改过的数据（2026-11-26-claim-notes / plan-claims）", () => {
  it("已发布品牌的套餐说明与品牌自述说明都通过核对", () => {
    assert.deepEqual(brandDataErrors(input()), []);
  });

  it("暂停实测期间，已发布品牌的品牌自述说明里没有「以实测为准」", () => {
    const left = BRANDS.filter((b) => b.status === "published" && /以实测为准/.test(b.officialClaims?.note ?? ""));
    assert.deepEqual(left.map((b) => b.id), []);
  });

  it("FLYV 的「适合 TikTok、跨境电商」移到了品牌自述", () => {
    assert.ok(brand("flyv").officialClaims?.highlights?.includes("独享黄金专线适合 TikTok、跨境电商"));
  });

  it("大佬云的购买入口是站长确认的推广链接，官网入口同步，来源已登记", () => {
    const d = brand("dalaoyun");
    // 2026-12-11 按站长资料库（2026-12-09）换成新的推广链接
    assert.match(d.purchaseUrl ?? "", /code=9xplPtHj$/);
    assert.equal(d.officialUrl, d.purchaseUrl);
    assert.ok(d.sourceIds.includes("src-affiliate-links-2026-11-26"));
  });

  it("价格表下方说明里举的两个例子，都是现有已发布套餐说明里真的有的写法（审计 CD-04）", () => {
    const published = new Set(BRANDS.filter((b) => b.status === "published" && !b.isExample).map((b) => b.id));
    const notes = PLANS.filter((p) => published.has(p.brandId) && !p.isExample).map((p) => p.notes ?? "");
    const examples = [...CLAIM_NOTES_DISCLAIMER.matchAll(/“([^”]+)”/g)].map((m) => m[1]);
    assert.ok(examples.length >= 2, CLAIM_NOTES_DISCLAIMER);
    for (const e of examples) assert.ok(notes.some((n) => n.includes(e)), `套餐说明里找不到“${e}”`);
  });
});

describe("站内现有内容（content/ 与 data/）", () => {
  it("已发布的品牌档案文章：description 以「X机场」开头，速度读数与品牌方记录一致，正文没有推广链接与未注明日期的全站性比较", () => {
    assert.deepEqual(brandDataErrors(input({ brandArticles: readArticleDocs(process.cwd(), "brands") })), []);
  });

  it("已发布的品牌档案文章：Title 与 description 的长度都在提醒线以内（审计 TS-06）", () => {
    assert.deepEqual(brandDataWarnings({ brandArticles: readArticleDocs(process.cwd(), "brands") }), []);
  });

  it("已发布的指南与对比文章：没有未注明日期、也没有登记的全站性比较，正文没有推广链接（审计 CE-07）", () => {
    const otherArticles = [...readArticleDocs(process.cwd(), "guides"), ...readArticleDocs(process.cwd(), "comparisons")];
    assert.deepEqual(brandDataErrors(input({ otherArticles })), []);
  });
});

describe("CD-04：套餐说明只写套餐条款", () => {
  it("在套餐说明里加回「晚高峰不限速」会被拦下，只报这一条", () => {
    const target = PLANS.find((p) => p.brandId === "dalaoyun" && p.notes);
    assert.ok(target);
    const plans = PLANS.map((p) => (p === target ? { ...p, notes: `${p.notes}；晚高峰不限速` } : p));
    const errors = brandDataErrors(input({ plans }));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.ok(errors[0].includes(target.id) && errors[0].includes("晚高峰不限速"), errors[0]);
  });

  it("认得出删掉的三种写法，普通的套餐条款不算", () => {
    for (const s of ["流量每月重置；晚高峰不限速", "刷新流量；高峰不降速。", "适合 TikTok、跨境电商", "单节点峰值 2.5 Gbps", "低延迟游戏线路"]) assert.match(s, PLAN_NOTE_CLAIM, s);
    for (const s of ["流量每月重置，未用完不结转；没有半年付", "不限速", "不适用优惠码", "最大带宽 1000 Mbps"]) assert.doesNotMatch(s, PLAN_NOTE_CLAIM, s);
  });

  it("下线品牌的套餐不核对", () => {
    const archived = BRANDS.find((b) => b.status !== "published");
    if (!archived) return;
    const plans: Plan[] = [...PLANS, { ...PLANS[0], id: "x-archived", brandId: archived.id, notes: "晚高峰不降速" }];
    assert.deepEqual(brandDataErrors(input({ plans })), []);
  });
});

describe("品牌自述说明不写「以实测为准」（站长 2026-11-26 决定）", () => {
  const withNote = (note: string) => BRANDS.map((b) => (b.id === "lingmao" ? { ...b, officialClaims: { ...b.officialClaims, note } } : b));

  it("暂停实测期间写着「以实测为准」会被拦下", () => {
    const errors = brandDataErrors(input({ brands: withNote("以上为品牌自述；可用性以实测为准。"), paused: true }));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /lingmao/);
  });

  it("恢复实测以后不拦", () => {
    assert.deepEqual(brandDataErrors(input({ brands: withNote("以上为品牌自述；可用性以实测为准。"), paused: false })), []);
  });
});

describe("KW-03：档案文章的 description 以「X机场」开头", () => {
  it("中文结尾的品牌名不加空格，拉丁字母结尾的加一个", () => {
    assert.deepEqual(brandDataErrors(input({ brandArticles: [brandDoc("flyv", "", { description: "FLYV 飞V 机场资料：港台 IEPL。" })] })), []);
    assert.deepEqual(brandDataErrors(input({ brandArticles: [brandDoc("sogoyun", "", { description: "Sogo云机场（SOGO Cloud）资料：IEPL 专线。" })] })), []);
  });

  it("不以「X机场」开头的 description 会被拦下；未发布的文章不核对", () => {
    const bad = brandDataErrors(input({ brandArticles: [brandDoc("flyv", "", { description: "FLYV 飞V 资料档案：港台 IEPL。" })] }));
    assert.equal(bad.length, 1, bad.join("\n"));
    assert.ok(bad[0].includes("「FLYV 飞V 机场」"), bad[0]);
    assert.deepEqual(brandDataErrors(input({ brandArticles: [brandDoc("flyv", "", { status: "draft", description: "别的写法" })] })), []);
  });
});

describe("CE-05：档案文章里的速度与品牌方记录算出的值一致", () => {
  it("按十进制舍入的值通过，toFixed 舍错的值被拦下（49.805 → 49.81，不是 49.80）", () => {
    assert.deepEqual(brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "日本 10 个节点的中位数是 49.81 MB/s。")] })), []);
    const errors = brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "日本 10 个节点的中位数是 49.80 MB/s。")] }));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.ok(errors[0].includes("49.80 MB/s"), errors[0]);
  });

  it("记录里没有的速度同样会被拦下", () => {
    assert.equal(brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "最低是 11.13 MB/s。")] })).length, 1);
  });

  it("「美国 10 个节点 26.99 MB/s」：中位数只来自 9 个测出速度的节点，节点数写错会被拦下", () => {
    const errors = brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "美国 10 个节点 26.99 MB/s。")] }));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /只来自 9 个测出速度的节点/);
    assert.deepEqual(brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "美国 10 个节点里测出速度的 9 个为 26.99 MB/s。")] })), []);
  });

  it("KB/s 读数与单位换算的说明", () => {
    assert.deepEqual(brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "马来西亚-02 只有 1.84 KB/s。1 MB/s 等于 8 Mbps。")] })), []);
    assert.equal(brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "马来西亚-02 只有 1.83 KB/s。")] })).length, 1);
  });

  it("FAQ 答案里的速度同样核对；没有品牌方批量测速的品牌不核对速度", () => {
    const faq = [{ q: "速度？", a: "日本的中位数是 49.80 MB/s。" }];
    assert.equal(brandDataErrors(input({ brandArticles: [brandDoc("u1s1", "", { faq })] })).length, 1);
    assert.deepEqual(brandDataErrors(input({ brandArticles: [brandDoc("lingdongyun", "官方说单节点 300 MB/s。")] })), []);
  });
});

describe("CE-07：全站性比较要写明截至日期，或登记后由数据复核", () => {
  const FILE = "content/comparisons/example-vs-example.mdx";

  it("没有日期、没有登记的「全站最低」会被拦下", () => {
    const errors = brandDataErrors(input({ otherArticles: [otherDoc(FILE, "A 的月付是全站最低的一档。")] }));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.ok(errors[0].startsWith(FILE), errors[0]);
  });

  it("写明截至日期就不需要登记；未发布的文章不核对", () => {
    assert.deepEqual(brandDataErrors(input({ otherArticles: [otherDoc(FILE, "截至 2026-11-26，A 的月付是全站最低的一档。")] })), []);
    assert.deepEqual(brandDataErrors(input({ otherArticles: [otherDoc(FILE, "截至 2026 年 11 月，A 是本站已发布品牌中最高的。")] })), []);
    assert.deepEqual(brandDataErrors(input({ otherArticles: [otherDoc(FILE, "A 的月付是全站最低的一档。", "draft")] })), []);
  });

  it("档案文章的 description 与 FAQ 也核对", () => {
    const doc = brandDoc("u1s1", "", { faq: [{ q: "贵吗？", a: "月付在本站已发布品牌中最低。" }] });
    assert.equal(brandDataErrors(input({ brandArticles: [doc] })).length, 1);
  });

  /** 一条按数据复核的登记：浪网的常规月付起步价在已发布品牌里最高 */
  const WAVENET_HIGHEST: SuperlativeClaim = {
    file: FILE,
    pattern: /本站已发布品牌中最高/,
    verify: (d) => {
      const { regular } = monthlyMinimums(d);
      const max = Math.max(...regular.values());
      const top = [...regular].filter(([, v]) => v === max).map(([id]) => id);
      return top.length === 1 && top[0] === "wavenet" ? null : `常规月付起步价最高的已不只是浪网（现在是 ${top.join("、")}）`;
    },
  };
  const claimDoc = otherDoc(FILE, "浪网最低月付 ¥30，本站已发布品牌中最高。");

  it("登记过的说法在数据仍然支持时通过", () => {
    assert.deepEqual(brandDataErrors(input({ otherArticles: [claimDoc], superlativeClaims: [WAVENET_HIGHEST] })), []);
  });

  it("数据变了、说法不再成立时被拦下", () => {
    const plans = PLANS.map((p) => (p.brandId === "wavenet" && p.billingCycle === "monthly" ? { ...p, price: 10 } : p));
    const errors = brandDataErrors(input({ plans, otherArticles: [claimDoc], superlativeClaims: [WAVENET_HIGHEST] }));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /已不成立/);
  });

  it("登记表只对写明的那篇文章生效", () => {
    const elsewhere = otherDoc("content/guides/other.mdx", "浪网最低月付 ¥30，本站已发布品牌中最高。");
    assert.equal(brandDataErrors(input({ otherArticles: [elsewhere], superlativeClaims: [WAVENET_HIGHEST] })).length, 1);
  });

  it("站内现在的登记表：每条都指向存在的文章（2026-11-26 原有的三句已删去，登记表为空）", () => {
    const files = new Set([...readArticleDocs(process.cwd(), "comparisons"), ...readArticleDocs(process.cwd(), "guides"), ...readArticleDocs(process.cwd(), "brands")].map((a) => a.file));
    for (const c of SUPERLATIVE_CLAIMS) assert.ok(files.has(c.file), c.file);
  });
});

describe("正文不放推广链接", () => {
  it("已发布文章的正文里出现推广链接的主机会被拦下；未发布的不核对", () => {
    const url = brand("dalaoyun").purchaseUrl;
    assert.ok(url);
    const errors = brandDataErrors(input({ otherArticles: [otherDoc("content/guides/x.mdx", `去[这里](${url})买。`)] }));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /推广链接/);
    assert.deepEqual(brandDataErrors(input({ otherArticles: [otherDoc("content/guides/x.mdx", `去[这里](${url})买。`, "draft")] })), []);
  });

  it("站内链接与别的外部链接不算", () => {
    assert.deepEqual(brandDataErrors(input({ otherArticles: [otherDoc("content/guides/x.mdx", "见[价格表](/pricing/)与 https://example.com/a。")] })), []);
  });
});

describe("TS-06：只提醒、不拦截的长度检查", () => {
  it("Title 显示宽度超过 52、description 超过 120 字时提醒", () => {
    const longTitle = "很长的标题".repeat(6);
    const longDescription = "字".repeat(121);
    const warnings = brandDataWarnings({ brandArticles: [brandDoc("u1s1", "", { title: longTitle, description: longDescription })] });
    assert.equal(warnings.length, 2, warnings.join("\n"));
    assert.deepEqual(brandDataWarnings({ brandArticles: [brandDoc("u1s1", "", { title: "有一说一机场档案与套餐评测：120–1500 GB 四档", description: "字".repeat(120) })] }), []);
  });
});

describe("readArticleDocs", () => {
  it("读到全部品牌档案文章，路径相对项目根目录", () => {
    const docs = readArticleDocs(process.cwd(), "brands");
    for (const d of docs) assert.match(d.file, /^content\/brands\/[a-z0-9-]+\.mdx$/);
    for (const b of BRANDS.filter((x) => x.status === "published" && !x.isExample)) {
      assert.ok(
        docs.some((d) => d.fm.brandId === b.id),
        `content/brands 里没有 ${b.id} 的档案文章`,
      );
    }
  });
});
