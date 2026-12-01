/**
 * 相关内容的挑选规则（审计 KW-08、CC-04）。纯函数，不读文件；服务端包装见 lib/related-content.ts。
 *
 *  - 对比文章侧栏的「相关对比」（pickRelatedComparisons）：先放文章 related 里写明的对比文章，
 *    其余按相关度排：涉及同一品牌 +100，同样引用了某篇已发布指南 +2（每篇），共有一个少见标签 +1（每个）；
 *    相关度相同时按 slug 排序后、从这篇之后数起的循环距离先后，避免每篇都挑到同样几篇、有的文章从来没人链接。
 *  - 指南页底部的「相关内容」（pickGuideRelated）：related 里写明的指南与对比文章全部保留、不截断；
 *    写明的对比文章不到两篇时，补上在 related 里点名了这篇指南的对比文章（反向链接）；
 *    还不够 limit 时再按共有标签补指南。
 * 标签比较前去掉空白、转小写：「每 GB 成本」与「每GB成本」算同一个标签。
 */

export interface RelatedItem {
  slug: string;
  kind: "guide" | "comparison";
  /** frontmatter.related：作者写明的相关文章 slug，按书写顺序 */
  related: readonly string[];
  tags: readonly string[];
  /** 涉及的品牌 ID（对比文章是两个品牌） */
  brandIds: readonly string[];
}

/** 标签归一化：去掉全部空白、转小写 */
export function normTag(t: string): string {
  return t.replace(/\s+/g, "").toLowerCase();
}

function normTags(item: Pick<RelatedItem, "tags">): Set<string> {
  return new Set(item.tags.map(normTag));
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 按 slug 去重，保留第一次出现的 */
function uniqueBySlug<T extends RelatedItem>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    if (seen.has(i.slug)) return false;
    seen.add(i.slug);
    return true;
  });
}

/**
 * 对比文章的相关对比，最多 k 篇。
 * guideSlugs 是已发布指南的 slug：两篇对比文章的 related 里同时出现某篇已发布指南，才算「引用了同一篇指南」。
 * 超过一半对比文章都带的标签（例如「机场对比」）不加分，它说明不了两篇更相关。
 */
export function pickRelatedComparisons<T extends RelatedItem>(self: RelatedItem, comparisons: readonly T[], guideSlugs: ReadonlySet<string>, k = 3): T[] {
  const pool = uniqueBySlug(comparisons).filter((c) => c.slug !== self.slug);
  const bySlug = new Map(pool.map((c) => [c.slug, c] as const));

  const explicit: T[] = [];
  for (const slug of self.related) {
    const c = bySlug.get(slug);
    if (c && !explicit.includes(c)) explicit.push(c);
  }

  // 「全部对比文章」包括这一篇自己；这一篇不在列表里（例如开发环境的草稿）时也算进去
  const all: RelatedItem[] = [...uniqueBySlug(comparisons)];
  if (!all.some((c) => c.slug === self.slug)) all.push(self);
  const tagCarriers = new Map<string, number>();
  for (const c of all) for (const t of normTags(c)) tagCarriers.set(t, (tagCarriers.get(t) ?? 0) + 1);
  const rare = (t: string) => (tagCarriers.get(t) ?? 0) <= all.length / 2;

  const selfTags = [...normTags(self)].filter(rare);
  const selfGuides = new Set(self.related.filter((s) => guideSlugs.has(s)));
  const selfBrands = new Set(self.brandIds);

  const score = (c: T) => {
    const cRelated = new Set(c.related);
    const cTags = normTags(c);
    return (
      (c.brandIds.some((b) => selfBrands.has(b)) ? 100 : 0) +
      2 * [...selfGuides].filter((g) => cRelated.has(g)).length +
      selfTags.filter((t) => cTags.has(t)).length
    );
  };

  // 循环距离：全部 slug 排序后，从这一篇往后数要走几步（走到末尾回到开头）
  const order = all.map((c) => c.slug).sort(compareText);
  const selfIndex = order.indexOf(self.slug);
  const distance = (c: T) => (order.indexOf(c.slug) - selfIndex + order.length) % order.length;

  const rest = pool
    .filter((c) => !explicit.includes(c))
    .map((c) => ({ c, s: score(c), d: distance(c) }))
    .sort((a, b) => b.s - a.s || a.d - b.d)
    .map((x) => x.c);

  return [...explicit, ...rest].slice(0, k);
}

/**
 * 指南页的相关内容。guides 与 comparisons 都只传已发布的；guides 的顺序就是按标签补位时的先后。
 * 写明的部分不截断，所以结果可能多于 limit；反向补上的对比文章最多补到两篇为止。
 */
export function pickGuideRelated<T extends RelatedItem>(self: RelatedItem, guides: readonly T[], comparisons: readonly T[], limit = 4): T[] {
  const guidePool = uniqueBySlug(guides).filter((g) => g.slug !== self.slug);
  const comparisonPool = uniqueBySlug(comparisons).filter((c) => c.slug !== self.slug);
  const guideBySlug = new Map(guidePool.map((g) => [g.slug, g] as const));
  const comparisonBySlug = new Map(comparisonPool.map((c) => [c.slug, c] as const));

  const picked: T[] = [];
  const has = (item: T) => picked.some((p) => p.slug === item.slug);

  // 1. related 里写明的：按书写顺序，找不到（未发布或写错）的跳过
  for (const slug of self.related) {
    const item = guideBySlug.get(slug) ?? comparisonBySlug.get(slug);
    if (item && !has(item)) picked.push(item);
  }

  // 2. 写明的对比文章不到两篇：补上点名了这篇指南的对比文章，共有标签多的在前，再按 slug
  const selfTags = normTags(self);
  const shared = (item: T) => [...normTags(item)].filter((t) => selfTags.has(t)).length;
  const explicitComparisons = picked.filter((p) => p.kind === "comparison").length;
  if (explicitComparisons < 2) {
    const reverse = comparisonPool
      .filter((c) => !has(c) && c.related.includes(self.slug))
      .sort((a, b) => shared(b) - shared(a) || compareText(a.slug, b.slug))
      .slice(0, 2 - explicitComparisons);
    picked.push(...reverse);
  }

  // 3. 还不够 limit：按 guides 的顺序补共有至少一个标签的指南
  for (const g of guidePool) {
    if (picked.length >= limit) break;
    if (!has(g) && shared(g) > 0) picked.push(g);
  }

  return picked;
}
