import "server-only";

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import GithubSlugger from "github-slugger";

import { articleFrontmatterSchema, normalizeFrontmatterDates } from "./schemas";
import { canShowDrafts } from "./site";
import type { Article, ArticleFrontmatter, TocItem } from "./types";

const CONTENT_ROOT = path.join(process.cwd(), "content");
const GUIDES_DIR = path.join(CONTENT_ROOT, "guides");
const COMPARISONS_DIR = path.join(CONTENT_ROOT, "comparisons");

/** 草稿可见性，定义在 lib/site.ts（品牌与文章共用同一套规则），这里转出，保持原有引用路径可用 */
export { canShowDrafts };

function extractToc(markdown: string): TocItem[] {
  const slugger = new GithubSlugger();
  const toc: TocItem[] = [];
  // 跳过代码块中的 # 行
  let inFence = false;
  for (const rawLine of markdown.split("\n")) {
    const line = rawLine.trimEnd();
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const depth = m[1].length as 2 | 3;
    const text = m[2].replace(/[*_`]/g, "").trim();
    toc.push({ id: slugger.slug(text), text, depth });
  }
  return toc;
}

function countChars(markdown: string): number {
  const stripped = markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[#>*_`|\-]+/g, "")
    .replace(/\s+/g, "");
  return stripped.length;
}

function loadDir(dir: string, basePath: Article["basePath"]): Article[] {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".mdx") || f.endsWith(".md"));
  const articles: Article[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), "utf8");
    const { data, content } = matter(raw);
    const parsed = articleFrontmatterSchema.safeParse(normalizeFrontmatterDates(data));
    if (!parsed.success) {
      throw new Error(`content/${path.basename(dir)}/${file} 的 frontmatter 不合法：${parsed.error.message}`);
    }
    const fm = parsed.data as ArticleFrontmatter;
    const expectedSlug = file.replace(/\.mdx?$/, "");
    if (fm.slug !== expectedSlug) {
      throw new Error(`content/${path.basename(dir)}/${file}：frontmatter.slug (${fm.slug}) 必须与文件名一致`);
    }
    const charCount = countChars(content);
    articles.push({
      frontmatter: fm,
      body: content,
      toc: extractToc(content),
      charCount,
      readingMinutes: Math.max(1, Math.round(charCount / 400)),
      basePath,
    });
  }
  return articles;
}

let cache: { guides: Article[]; comparisons: Article[] } | null = null;

function loadAll() {
  if (cache && process.env.NODE_ENV === "production") return cache;
  cache = {
    guides: loadDir(GUIDES_DIR, "/guides/"),
    comparisons: loadDir(COMPARISONS_DIR, "/articles/"),
  };
  return cache;
}

function visible(a: Article): boolean {
  if (a.frontmatter.status === "archived") return false;
  // 草稿与审核中的文章只在开发或预览环境可见
  if (a.frontmatter.status !== "published") return canShowDrafts();
  return true;
}

export function getGuides(options: { includeDrafts?: boolean } = {}): Article[] {
  const all = loadAll().guides;
  const list = options.includeDrafts ? all.filter((a) => a.frontmatter.status !== "archived") : all.filter(visible);
  return list.sort((a, b) => b.frontmatter.updatedAt.localeCompare(a.frontmatter.updatedAt));
}

/** 已发布（非草稿）的指南 — 用于 sitemap、首页列表与推荐 */
export function getPublishedGuides(): Article[] {
  return loadAll()
    .guides.filter((a) => a.frontmatter.status === "published")
    .sort((a, b) => b.frontmatter.updatedAt.localeCompare(a.frontmatter.updatedAt));
}

export function getGuideBySlug(slug: string): Article | undefined {
  const a = loadAll().guides.find((g) => g.frontmatter.slug === slug);
  return a && visible(a) ? a : undefined;
}

export function getComparisonArticles(options: { includeDrafts?: boolean } = {}): Article[] {
  const all = loadAll().comparisons;
  return options.includeDrafts ? all : all.filter(visible);
}

export function getComparisonArticleBySlug(slug: string): Article | undefined {
  const a = loadAll().comparisons.find((c) => c.frontmatter.slug === slug);
  return a && visible(a) ? a : undefined;
}

export function getFeaturedGuides(limit = 6): Article[] {
  const published = getPublishedGuides();
  const featured = published.filter((a) => a.frontmatter.featured);
  const rest = published.filter((a) => !a.frontmatter.featured);
  return [...featured, ...rest].slice(0, limit);
}

export function getGuidesByCategory(category: ArticleFrontmatter["category"]): Article[] {
  return getGuides().filter((a) => a.frontmatter.category === category);
}

export function getScenarioGuide(scenarioId: string): Article | undefined {
  return getGuides().find((a) => a.frontmatter.category === "scenario" && a.frontmatter.scenario === scenarioId);
}

// 指南页的相关内容改由 lib/related-content.ts 的 getRelatedForGuide 挑选（候选含对比文章，写明的条目不截断；审计 KW-08、CA-09）

export function articleUrl(a: Article): string {
  return `${a.basePath}${a.frontmatter.slug}/`;
}
