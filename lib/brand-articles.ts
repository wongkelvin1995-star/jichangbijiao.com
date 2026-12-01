import "server-only";

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

import { canShowDrafts } from "./articles";
import { countArticleChars, splitBrandArticle } from "./brand-article-slots";
import { brandArticleFrontmatterSchema, normalizeFrontmatterDates } from "./schemas";
import type { ArticleFaq, Brand, BrandArticle, BrandArticleFrontmatter } from "./types";

/**
 * 品牌档案文章（content/brands/[slug].mdx）：每个品牌一篇，文件名与品牌 slug 一致。
 * 品牌数量不写死：有文件就加载，没有文章的品牌页只显示数据区块。
 */
const BRANDS_DIR = path.join(process.cwd(), "content", "brands");

/** 正文少于这个字数的文章不算“正文完整”，品牌页不进入 sitemap */
export const BRAND_ARTICLE_MIN_CHARS = 800;

let cache: BrandArticle[] | null = null;

function loadAll(): BrandArticle[] {
  if (cache && process.env.NODE_ENV === "production") return cache;
  const list: BrandArticle[] = [];
  if (fs.existsSync(BRANDS_DIR)) {
    for (const file of fs.readdirSync(BRANDS_DIR).filter((f) => f.endsWith(".mdx") || f.endsWith(".md"))) {
      const raw = fs.readFileSync(path.join(BRANDS_DIR, file), "utf8");
      const { data, content } = matter(raw);
      const parsed = brandArticleFrontmatterSchema.safeParse(normalizeFrontmatterDates(data));
      if (!parsed.success) throw new Error(`content/brands/${file} 的 frontmatter 不合法：${parsed.error.message}`);
      const fm = parsed.data as BrandArticleFrontmatter;
      if (fm.slug !== file.replace(/\.mdx?$/, "")) throw new Error(`content/brands/${file}：frontmatter.slug (${fm.slug}) 必须与文件名一致`);
      const split = splitBrandArticle(content);
      if (split.unknownHeadings.length) throw new Error(`content/brands/${file}：正文出现了不在固定列表里的二级标题：${split.unknownHeadings.join("、")}`);
      list.push({ frontmatter: fm, slots: split.slots, charCount: countArticleChars(content) });
    }
  }
  cache = list;
  return list;
}

function visible(a: BrandArticle): boolean {
  if (a.frontmatter.status === "archived") return false;
  if (a.frontmatter.status !== "published") return canShowDrafts();
  return true;
}

/** 某品牌的档案文章；草稿只在开发或预览环境可见 */
export function getBrandArticle(slug: string): BrandArticle | undefined {
  const a = loadAll().find((x) => x.frontmatter.slug === slug);
  return a && visible(a) ? a : undefined;
}

/** 已发布的品牌档案文章，按更新时间从新到旧 */
export function getPublishedBrandArticles(): BrandArticle[] {
  return loadAll()
    .filter((a) => a.frontmatter.status === "published")
    .sort((a, b) => b.frontmatter.updatedAt.localeCompare(a.frontmatter.updatedAt));
}

export function getPublishedBrandArticle(slug: string): BrandArticle | undefined {
  return loadAll().find((a) => a.frontmatter.slug === slug && a.frontmatter.status === "published");
}

/** 正文完整（已发布且达到最低字数）的品牌，才把品牌页放进 sitemap */
export function hasCompleteBrandArticle(slug: string): boolean {
  const a = getPublishedBrandArticle(slug);
  return !!a && a.charCount >= BRAND_ARTICLE_MIN_CHARS;
}

/* ---------- 优惠码的推广标注（品牌档案文章与编辑对比文章共用） ---------- */

/**
 * 推广标注用语。优惠码属于推广信息（见商业推广声明 /disclosure/ 与 PromoInfo 的说明）：
 * 品牌页侧栏的「推广信息：优惠码」区块、品牌档案与对比文章正文里的推广框、FAQ 问题的前缀都用这四个字。
 */
export const PROMO_LABEL = "推广信息";

/** 正文里放优惠码的框：<Callout type="warning" title="推广信息：优惠码">，标题与侧栏区块相同 */
export const PROMO_CALLOUT_TITLE = `${PROMO_LABEL}：优惠码`;

/**
 * 优惠码问答的答案用这句话收尾。FAQ 答案在页面上是纯文字（components/ui/FaqList.tsx），点不了，
 * 所以不写“详见商业推广声明”这种像链接的说法，只说规则写在哪一页、从哪里进（页脚的“商业推广声明”）。
 */
export const PROMO_FAQ_DISCLOSURE = "优惠码属于商业推广内容，不影响本站的数据与评分，规则写在商业推广声明页（页脚可进入）。";

/**
 * 提到优惠码的说法（不分大小写）：“优惠码”和它的同义说法折扣码、优惠券、推广码、促销码、coupon、promo code，
 * 以及“八折码”“8 折码”这类“×折码”。
 */
export const PROMO_CODE_WORDS = /优惠码|折扣码|折码|优惠券|推广码|促销码|coupon|promo\s*code/i;

/** 判断“提到优惠码”要用到的品牌字段 */
export type PromoBrand = Pick<Brand, "slug" | "name" | "nameEn" | "aliases" | "promo">;

/** 一个品牌（品牌档案文章），或者文章涉及的几个品牌（对比文章是两个） */
export type PromoBrands = PromoBrand | readonly PromoBrand[];

/** 折扣的写法：8 折、8.5 折、八折、九五折 */
const DISCOUNT = String.raw`(?:\d+(?:\.\d+)?|[一二三四五六七八九]{1,2})\s*折`;
/** 优惠码前后不能紧挨的字符：字母数字，以及链接路径和文件名里的 / _ . - */
const NOT_BEFORE = String.raw`(?<![A-Za-z0-9/_.-])`;
const NOT_AFTER = String.raw`(?![A-Za-z0-9/_.-])`;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 这个品牌的优惠码与它的 slug、名称、英文名或别名相同（例如 firefly、U1S1） */
function codeIsBrandName(brand: PromoBrand, code: string): boolean {
  const lower = code.toLowerCase();
  return [brand.slug, brand.name, brand.nameEn, ...(brand.aliases ?? [])].some((n) => !!n && n.toLowerCase() === lower);
}

function mentionsOneBrandCode(text: string, brand: PromoBrand): boolean {
  const code = brand.promo?.code.trim();
  if (!code) return false;
  const escaped = escapeRegExp(code);
  if (!codeIsBrandName(brand, code)) return new RegExp(`${NOT_BEFORE}${escaped}${NOT_AFTER}`, "i").test(text);
  // 单独出现的这个词多半是在说品牌：紧跟着折扣（“Firefly 为 8 折”“lingmao 的 9 折”“shanyue 可享八折”），
  // 或者写明填进结算页（“填 u1s1”）才算
  return new RegExp(`${NOT_BEFORE}${escaped}\\s*(?:是|为|的|可以?|能|可?享|可?打)?\\s*${DISCOUNT}|(?:填写?|输入)\\s*${escaped}${NOT_AFTER}`, "i").test(text);
}

/**
 * 文字里有没有提到优惠码：出现“优惠码”或它的同义说法（PROMO_CODE_WORDS），或者出现这些品牌中任何一家的优惠码本身
 * （不分大小写，更长的单词里、链接路径里的不算）。
 * 有的优惠码和品牌的 slug、名称、英文名或别名相同（例如 firefly、U1S1），单独出现的这个词多半是在说品牌，
 * 这时只有紧跟着折扣（“Firefly 为 8 折”）或写明填写（“填 u1s1”）才算，同样不分大小写。
 */
export function mentionsPromoCode(text: string, brands: PromoBrands): boolean {
  if (PROMO_CODE_WORDS.test(text)) return true;
  const list: readonly PromoBrand[] = "slug" in brands ? [brands] : brands;
  return list.some((brand) => mentionsOneBrandCode(text, brand));
}

/** 优惠码问答：问题或答案提到优惠码，或者已经带了推广标注 */
export function isPromoFaq(item: ArticleFaq, brands: PromoBrands): boolean {
  const text = `${item.q}\n${item.a}`;
  return text.includes(PROMO_LABEL) || mentionsPromoCode(text, brands);
}

/**
 * 写进 FAQPage 结构化数据的问答，只留编辑问答。品牌页（app/brands/[slug]/page.tsx）传这个品牌，
 * 对比文章页（app/articles/[slug]/page.tsx）传文章涉及的两个品牌。
 * 优惠码问答在页面上照常显示（问题以“推广信息：”开头，答案说明规则在商业推广声明页），但不进结构化数据：
 * 结构化数据会被搜索引擎单独摘出来展示，带不走页面上的推广标注；FAQPage 也不该用来放推广内容。
 */
export function editorialFaqForJsonLd(faq: ArticleFaq[], brands: PromoBrands): ArticleFaq[] {
  return faq.filter((item) => !isPromoFaq(item, brands));
}
