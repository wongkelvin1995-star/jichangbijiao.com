/**
 * 品牌资料与正文的数字核对（scripts/validate-content.ts 调用；tests/brand-data-checks.test.ts 直接测这些纯函数）。
 *  - CD-04：套餐说明（plans.notes）只写套餐条款，不写品牌对速度、稳定性与使用场景的说法（那些放在 officialClaims，页面标「品牌自述」）；
 *  - 站长 2026-11-26 决定：暂停公开实测期间，已发布品牌的品牌自述说明不写「以实测为准」；
 *  - KW-03：已发布的品牌档案文章，description 以「X机场」开头（与品牌页 H1 同一个 brandAirportName）；
 *  - CE-05：档案文章里写到的速度（MB/s、KB/s）必须是品牌方记录算出的值（与表格同一套十进制四舍五入）；
 *           「美国 10 个节点 26.99 MB/s」这类写法，节点数要等于这个中位数实际用到的、测出速度的节点数；
 *  - CE-07：「全站最低」「本站已发布品牌中最高」这类全站性比较，要么写明截至日期，要么登记在 SUPERLATIVE_CLAIMS 里由数据复核；
 *  - 站点规则：已发布文章的正文不放推广链接（推广链接只出现在品牌页的购买入口）。
 * 只做计算，不读文件以外的东西、不打印、不退出；读文章用 readArticleDocs。
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

import { brandAirportName } from "../../lib/cjk-spacing";
import { roundHalfUp, summarizeBatchByRegion } from "../../lib/field-tests";
import { REGIONS, regionLabel } from "../../lib/regions";
import type { Brand, FieldTest, Plan } from "../../lib/types";

export interface ArticleDoc {
  /** 相对项目根目录的路径，例如 content/brands/u1s1.mdx */
  file: string;
  /** frontmatter 原样（只读 status、brandId、title、description、faq） */
  fm: { status?: string; brandId?: string; title?: string; description?: string; faq?: { q: string; a: string }[] };
  body: string;
}

export interface SuperlativeClaim {
  file: string;
  /** 在这篇文章的哪句话里认出它 */
  pattern: RegExp;
  /** 用当前数据复核：仍然成立返回 null，不成立返回原因 */
  verify: (d: BrandDataInput) => string | null;
}

export interface BrandDataInput {
  brands: Brand[];
  plans: Plan[];
  fieldTests: FieldTest[];
  /** content/brands 下的档案文章 */
  brandArticles: ArticleDoc[];
  /** content/guides 与 content/comparisons 下的文章 */
  otherArticles: ArticleDoc[];
  /** FIELD_TEST_POLICY.paused */
  paused: boolean;
  /** 登记过的全站性比较；不传时用 SUPERLATIVE_CLAIMS（测试里可以传自己的登记表） */
  superlativeClaims?: readonly SuperlativeClaim[];
}

/** 读一个内容目录下的全部 MDX（frontmatter 原样，不做日期规范化） */
export function readArticleDocs(root: string, dir: "brands" | "guides" | "comparisons"): ArticleDoc[] {
  const abs = path.join(root, "content", dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((f) => /\.mdx?$/.test(f))
    .sort()
    .map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join(abs, f), "utf8"));
      return { file: `content/${dir}/${f}`, fm: data as ArticleDoc["fm"], body: content };
    });
}

/**
 * 套餐说明里不该出现的品牌说法：高峰速度承诺、单节点峰值、低延迟、使用场景（审计 CD-04）。
 * scripts/imports/2026-11-26-plan-claims.mjs 里有同一个正则（导入脚本是 .mjs，不能引用这里），改一处要同步改另一处。
 */
export const PLAN_NOTE_CLAIM = /(?:晚)?高峰[^，,；;。]{0,6}?(?:不限速|不降速|稳定)|单节点(?:最高|峰值)|低延迟|适合/;

/** 全站性比较（审计 CE-07） */
const SUPERLATIVE = /全站[^。；;\n]{0,12}?(?:最高|最低)|本站已发布[^。；;\n]{0,12}?(?:最高|最低)/;

/** 写明了截至日期的说法不需要登记 */
const DATED = /截至\s*\d{4}(?:-\d{1,2}-\d{1,2}|\s*年\s*\d{1,2}\s*月(?:\s*\d{1,2}\s*日)?)|按\s*\d{4}-\d{2}-\d{2}\s*核实/;

/**
 * 已发布品牌（不含演示数据）各自的月付最低价：regular 只算常规档（月付、周期套餐、说明里没有「限时开放」），any 算全部月付档。
 * 给 SUPERLATIVE_CLAIMS 的 verify 用：例如「月付起步价最高的是浪网」就是 regular 里最大的那一家。
 */
export function monthlyMinimums(d: Pick<BrandDataInput, "brands" | "plans">): { regular: Map<string, number>; any: Map<string, number> } {
  const published = new Set(d.brands.filter((b) => b.status === "published" && !b.isExample).map((b) => b.id));
  const monthly = d.plans.filter((p) => published.has(p.brandId) && !p.isExample && p.billingCycle === "monthly");
  const minBy = (list: Plan[]) => {
    const m = new Map<string, number>();
    for (const p of list) m.set(p.brandId, Math.min(m.get(p.brandId) ?? Infinity, p.price));
    return m;
  };
  return { regular: minBy(monthly.filter((p) => (p.tier ?? "period") === "period" && !/限时开放/.test(p.notes ?? ""))), any: minBy(monthly) };
}

/**
 * 登记过、由数据复核的全站性比较（审计 CE-07）。
 * 2026-11-26：对比文章里原有的三句（「浪网这个门槛最高」「本站已发布品牌中最高」「全站记录到的最低月付价」）在这一轮改写中删去，登记表为空。
 * 以后文章要写不带截至日期的全站性比较，先在这里登记：file 写文章路径，pattern 认出那句话，verify 用 monthlyMinimums 等按当前数据复核。
 */
export const SUPERLATIVE_CLAIMS: readonly SuperlativeClaim[] = [];

/** 速度读数按表格的写法：十进制四舍五入到两位，0.1 MB/s 以下改用 KB/s（与 lib/field-tests.ts 的 formatSpeed 一致） */
function shownSpeed(v: number): string {
  return v > 0 && v < 0.1 ? `${roundHalfUp(v * 1000, 2)} KB/s` : `${roundHalfUp(v, 2)} MB/s`;
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[。！？；\n])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 链接的主机名；不是合法 URL 时为 null */
function hostOf(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

export function brandDataErrors(d: BrandDataInput): string[] {
  const errors: string[] = [];
  const published = d.brands.filter((b) => b.status === "published" && !b.isExample);
  const publishedIds = new Set(published.map((b) => b.id));

  // CD-04
  for (const p of d.plans) {
    if (!publishedIds.has(p.brandId) || p.isExample || !p.notes) continue;
    const m = PLAN_NOTE_CLAIM.exec(p.notes);
    if (m) errors.push(`套餐 ${p.id} 的说明写了品牌自述的速度或场景说法「${m[0]}」：套餐说明只写套餐条款，这类说法放进品牌的 officialClaims（审计 CD-04）`);
  }

  // 站长 2026-11-26 决定（KW-04 的一部分）
  if (d.paused) {
    for (const b of published) {
      if (/以实测为准/.test(b.officialClaims?.note ?? "")) errors.push(`品牌 ${b.id} 的品牌自述说明写着「以实测为准」，本站暂不提供实测截图：改成照实的写法（站长 2026-11-26 决定）`);
    }
  }

  // 正文不放推广链接：任何真实品牌（含草稿、下线品牌）的推广链接主机都算，演示数据不算
  const affiliateHosts = new Set(
    d.brands
      .flatMap((b) => (!b.isExample && b.purchaseUrl && b.purchaseLinkType === "affiliate" ? [hostOf(b.purchaseUrl)] : []))
      .filter((h): h is string => !!h),
  );
  for (const a of [...d.brandArticles, ...d.otherArticles]) {
    if (a.fm.status !== "published") continue;
    for (const m of a.body.matchAll(/https?:\/\/[^\s)"'<>\]]+/g)) {
      const host = hostOf(m[0]);
      if (host && affiliateHosts.has(host)) errors.push(`${a.file}：正文里有推广链接（${host}），推广链接只放在品牌页的购买入口`);
    }
  }

  // KW-03
  for (const a of d.brandArticles) {
    if (a.fm.status !== "published") continue;
    const brand = d.brands.find((b) => b.id === a.fm.brandId);
    if (brand && !String(a.fm.description ?? "").startsWith(brandAirportName(brand.name))) {
      errors.push(`${a.file}：description 要以「${brandAirportName(brand.name)}」开头（审计 KW-03）`);
    }
  }

  // CE-05
  const labels = REGIONS.map((r) => r.label).join("|");
  const countClaim = new RegExp(`(${labels})\\s*(\\d+)\\s*个节点\\s*(\\d+(?:\\.\\d+)?)\\s*MB/s`, "g");
  for (const a of d.brandArticles) {
    if (a.fm.status !== "published") continue;
    const batches = d.fieldTests.filter(
      (t): t is Extract<FieldTest, { kind: "node_batch" }> => t.brandId === a.fm.brandId && t.kind === "node_batch" && t.status === "published" && t.speedUnit === "MB/s",
    );
    if (!batches.length) continue;
    const allowed = new Set<string>();
    const rows: { label: string; measured: number; median: number }[] = [];
    for (const t of batches) {
      for (const n of t.nodes) for (const v of [n.avgSpeed, n.maxSpeed]) if (typeof v === "number") allowed.add(shownSpeed(v));
      for (const r of summarizeBatchByRegion(t)) {
        if (!r.avgSpeed) continue;
        for (const v of [r.avgSpeed.median, r.avgSpeed.min, r.avgSpeed.max]) allowed.add(shownSpeed(v));
        rows.push({ label: regionLabel(r.region), measured: r.avgSpeed.count, median: roundHalfUp(r.avgSpeed.median, 2) });
      }
    }
    const text = [a.body, ...(a.fm.faq ?? []).map((f) => f.a)].join("\n");
    for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(MB\/s|KB\/s)(?!\s*等于)/g)) {
      if (m[1] === "1" && m[2] === "MB/s") continue; // 「1 MB/s 等于 8 Mbps」这类单位换算
      if (!allowed.has(`${Number(m[1])} ${m[2]}`)) errors.push(`${a.file}：正文速度「${m[0]}」与品牌方记录算出的值对不上（表格按十进制四舍五入到两位小数，审计 CE-05）`);
    }
    for (const m of text.matchAll(countClaim)) {
      const row = rows.find((r) => r.label === m[1] && r.median === Number(m[3]));
      if (row && row.measured !== Number(m[2])) errors.push(`${a.file}：「${m[0]}」写的是 ${m[2]} 个节点，但这个中位数只来自 ${row.measured} 个测出速度的节点（审计 CE-05）`);
    }
  }

  // CE-07
  const claims = d.superlativeClaims ?? SUPERLATIVE_CLAIMS;
  for (const a of [...d.otherArticles, ...d.brandArticles]) {
    if (a.fm.status !== "published") continue;
    const text = [a.fm.description ?? "", a.body, ...(a.fm.faq ?? []).flatMap((f) => [f.q, f.a])].join("\n");
    for (const s of sentencesOf(text)) {
      if (!SUPERLATIVE.test(s) || DATED.test(s)) continue;
      const claim = claims.find((c) => c.file === a.file && c.pattern.test(s));
      if (!claim) {
        errors.push(`${a.file}：「${s.slice(0, 60)}」是全站性比较，请写明截至日期，或登记到 scripts/checks/brand-data.ts 的 SUPERLATIVE_CLAIMS 由数据复核（审计 CE-07）`);
        continue;
      }
      const why = claim.verify(d);
      if (why) errors.push(`${a.file}：「${s.slice(0, 60)}」已不成立：${why}（审计 CE-07）`);
    }
  }

  return errors;
}

/** 显示宽度：全角字符计 2，其余计 1（Title 在搜索结果里会不会被截断按这个估） */
function displayWidth(s: string): number {
  return [...s].reduce((w, ch) => w + (/[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦　-〿]/.test(ch) ? 2 : 1), 0);
}

/** Title 不含站名后缀时的显示宽度上限：加上「｜机场比较」（宽度 10）后不超过 62（审计 TS-06） */
const BRAND_TITLE_MAX_WIDTH = 52;

/** description 的字数上限（审计 TS-06） */
const BRAND_DESCRIPTION_MAX_CHARS = 120;

/** 只提醒、不拦截：品牌档案文章的 Title 与 description 长度（审计 TS-06） */
export function brandDataWarnings(d: Pick<BrandDataInput, "brandArticles">): string[] {
  const warnings: string[] = [];
  for (const a of d.brandArticles) {
    if (a.fm.status !== "published") continue;
    const { title, description } = a.fm;
    if (title && displayWidth(title) > BRAND_TITLE_MAX_WIDTH) {
      warnings.push(`${a.file}：title 显示宽度 ${displayWidth(title)}，超过 ${BRAND_TITLE_MAX_WIDTH}，搜索结果里可能被截断（审计 TS-06）`);
    }
    if (description && [...description].length > BRAND_DESCRIPTION_MAX_CHARS) {
      warnings.push(`${a.file}：description ${[...description].length} 字，超过 ${BRAND_DESCRIPTION_MAX_CHARS} 字（审计 TS-06）`);
    }
  }
  return warnings;
}
