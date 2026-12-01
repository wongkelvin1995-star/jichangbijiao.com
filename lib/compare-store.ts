/**
 * 品牌比较清单：访客最多同时选 4 个品牌，保存在浏览器 localStorage，也可以写进 /compare/ 的 URL hash 里分享。
 * 对比页一次并排比较 2 个：清单前两个是当前比较的品牌 A、B，其余是候选，可以随时换入（2026-11-19 站长决定，审计 LK-01）。
 *
 * 前半部分是纯函数，Node 与浏览器都能用。
 * 后半部分读写浏览器存储：导入时不碰 window；在服务端调用时什么也不做，读取一律得到空清单。
 */

/** 至少选几个品牌才能开始比较 */
export const COMPARE_MIN = 2;
/** 比较清单最多放几个品牌 */
export const COMPARE_MAX = 4;
/** 对比页一次并排比较几个品牌 */
export const COMPARE_PAIR = 2;
export const COMPARE_STORAGE_KEY = "jcb:compare:v1";
/** 本页内清单变化时在 window 上派发的事件名 */
export const COMPARE_EVENT = "jcb-compare-change";

const EMPTY_SNAPSHOT = "[]";

/**
 * 整理清单：去掉首尾空白，丢弃空值与重复项（保留先出现的），
 * 给了 valid 时只保留其中存在的 slug，最后截到 COMPARE_MAX 个。
 * 不在 valid 里的 slug 不占名额。不改动传入的数组。
 */
export function normalizeSelection(slugs: string[], valid?: Iterable<string>): string[] {
  if (!Array.isArray(slugs)) return [];
  const allowed = valid ? new Set(valid) : null;
  const out: string[] = [];
  for (const raw of slugs) {
    if (typeof raw !== "string") continue;
    const slug = raw.trim();
    if (!slug || out.includes(slug)) continue;
    if (allowed && !allowed.has(slug)) continue;
    out.push(slug);
    if (out.length === COMPARE_MAX) break;
  }
  return out;
}

/** 百分号编码不完整或不合法时返回 null，不抛错 */
function safeDecode(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/** 无法编码（例如含不成对的代理字符）时返回 null，不抛错 */
function safeEncode(text: string): string | null {
  try {
    return encodeURIComponent(text);
  } catch {
    return null;
  }
}

/**
 * 从 URL hash 里读出比较清单，任何输入都不抛错。
 *  - 现行写法：#brands=a,b,c（先按逗号拆开，再逐个解码）
 *  - 旧写法：#a=x&b=y（两个品牌的比较工具留下的链接），只在没有读到 brands 时使用
 * 开头的 # 可以省略，也可以直接传带 hash 的完整链接；解码失败的片段直接丢弃。
 */
export function parseCompareHash(hash: string): string[] {
  if (typeof hash !== "string") return [];
  const at = hash.indexOf("#");
  const query = at >= 0 ? hash.slice(at + 1) : hash;

  const brands: string[] = [];
  let legacyA: string | null = null;
  let legacyB: string | null = null;
  for (const pair of query.split("&")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    const key = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    if (key === "brands") {
      for (const part of value.split(",")) {
        const slug = safeDecode(part);
        if (slug !== null) brands.push(slug);
      }
    } else if (key === "a") {
      legacyA ??= safeDecode(value);
    } else if (key === "b") {
      legacyB ??= safeDecode(value);
    }
  }

  const selection = normalizeSelection(brands);
  if (selection.length) return selection;
  return normalizeSelection([legacyA ?? "", legacyB ?? ""]);
}

/** 生成 #brands=a,b：先整理清单，每个 slug 单独编码；清单为空时返回空字符串 */
export function buildCompareHash(slugs: string[]): string {
  const parts = normalizeSelection(slugs)
    .map(safeEncode)
    .filter((part): part is string => part !== null);
  return parts.length ? `#brands=${parts.join(",")}` : "";
}

/** 比较页的链接：清单放在 hash 里，不发送到服务器，也不产生新的可索引 URL */
export function compareHref(slugs: string[]): string {
  return `/compare/${buildCompareHash(slugs)}`;
}

/**
 * 对比页当前的比较组合：从 hash 读出的清单里只认已收录的品牌（listedOrder，按选择器顺序），
 * 前两个是 A、B，其余是候选；hash 里不足两个时用默认组合补齐（选择器的第一、第二个品牌）。
 */
export function derivePair(picked: string[], listedOrder: string[]): { a: string; b: string; extras: string[]; list: string[] } {
  const listed = new Set(listedOrder);
  const valid = normalizeSelection(picked).filter((s) => listed.has(s));
  const defaultA = listedOrder[0] ?? "";
  const defaultB = listedOrder.find((s) => s !== defaultA) ?? "";
  const a = valid[0] ?? defaultA;
  let b = valid[1] ?? defaultB;
  // 两个位置不能是同一个品牌
  if (b === a) b = listedOrder.find((s) => s !== a) ?? "";
  const extras = valid.filter((s) => s !== a && s !== b);
  return { a, b, extras, list: [a, b, ...extras] };
}

/**
 * 把某个品牌放到品牌 A（slot 0）或品牌 B（slot 1）的位置。list 的前两个是当前比较的 A、B，其余是候选。
 *  - 它已经在清单里：与该位置原来的品牌对调，清单里谁都不丢；
 *  - 不在清单里：换上它，被换下的品牌留作第一个候选；
 *    清单已满 COMPARE_MAX 个时放不下，被换下的品牌移出清单（对比页会提示移出了谁）。
 * 不改动传入的数组；结果经过 normalizeSelection 整理。
 */
export function placeInPair(list: string[], slot: 0 | 1, slug: string): string[] {
  const current = normalizeSelection(list);
  const target = typeof slug === "string" ? slug.trim() : "";
  if (!target || current.length < COMPARE_PAIR) return current;
  const at = current.indexOf(target);
  if (at === slot) return current;
  const next = [...current];
  if (at === -1) {
    const displaced = current[slot];
    next[slot] = target;
    if (current.length < COMPARE_MAX) next.splice(COMPARE_PAIR, 0, displaced);
  } else {
    next[at] = current[slot];
    next[slot] = target;
  }
  return normalizeSelection(next);
}

/**
 * 整组换成 nextA、nextB（例如点「最近比较记录」）：原来的品牌按原顺序留作候选（原来的 A、B 在前），
 * 超过 COMPARE_MAX 个时从末尾移出（对比页会提示移出了谁）。
 */
export function selectPair(list: string[], nextA: string, nextB: string): string[] {
  const current = normalizeSelection(list);
  return normalizeSelection([nextA, nextB, ...current.filter((s) => s !== nextA && s !== nextB)]);
}

/** before 里有、after 里没有的品牌：这一步被移出清单的品牌 */
export function droppedFrom(before: string[], after: string[]): string[] {
  return before.filter((s) => !after.includes(s));
}

/** 对调品牌 A 与品牌 B，候选的顺序不变 */
export function swapPair(list: string[]): string[] {
  const current = normalizeSelection(list);
  if (current.length < COMPARE_PAIR) return current;
  return [current[1], current[0], ...current.slice(COMPARE_PAIR)];
}

/** 把存储里的原始字符串解析成清单；不是合法的 JSON 数组时返回空清单 */
export function parseCompareSnapshot(raw: string): string[] {
  if (typeof raw !== "string" || !raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return normalizeSelection(value.filter((item): item is string => typeof item === "string"));
  } catch {
    return [];
  }
}

/* ---------- 以下读写浏览器存储 ---------- */

/**
 * localStorage 不可用或写入失败时（例如浏览器禁用了站点存储），清单暂存在内存里，
 * 让本次访问期间的比较功能照常可用。只在浏览器里赋值，服务端始终为 null。
 */
let memoryCopy: string | null = null;

/**
 * 存储里的原始字符串（空清单为 "[]"）。
 * 返回的是字符串这种原始值，内容不变时前后两次结果全等，可直接用作 React useSyncExternalStore 的快照。
 */
export function getCompareSnapshot(): string {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  if (memoryCopy !== null) return memoryCopy;
  try {
    return window.localStorage.getItem(COMPARE_STORAGE_KEY) || EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

/** 服务端渲染与水合阶段使用的快照：空清单 */
export function getCompareServerSnapshot(): string {
  return EMPTY_SNAPSHOT;
}

/** 当前清单；在服务端、存储不可用或内容损坏时返回空清单 */
export function readCompareSelection(): string[] {
  return parseCompareSnapshot(getCompareSnapshot());
}

/** 整理、保存并通知本页的订阅者；返回实际保存的清单。服务端不做任何事 */
function commit(slugs: string[]): string[] {
  if (typeof window === "undefined") return [];
  const selection = normalizeSelection(slugs);
  const serialized = JSON.stringify(selection);
  try {
    if (selection.length) window.localStorage.setItem(COMPARE_STORAGE_KEY, serialized);
    else window.localStorage.removeItem(COMPARE_STORAGE_KEY);
    memoryCopy = null;
  } catch {
    memoryCopy = serialized;
  }
  window.dispatchEvent(new Event(COMPARE_EVENT));
  return selection;
}

/** 整理后保存清单，再在 window 上派发 COMPARE_EVENT */
export function writeCompareSelection(slugs: string[]): void {
  commit(slugs);
}

/**
 * 切换某个品牌：已在清单里就移除，不在就加入。
 * 清单已有 COMPARE_MAX 个时不能再加入：清单不变，返回 full: true。
 * full 只表示“这次加入因为名额已满而没有生效”，成功加入第 4 个时仍为 false。
 */
export function toggleCompare(slug: string): { selection: string[]; added: boolean; full: boolean } {
  const current = readCompareSelection();
  const target = typeof slug === "string" ? slug.trim() : "";
  if (typeof window === "undefined" || !target) return { selection: current, added: false, full: false };
  if (current.includes(target)) {
    return { selection: commit(current.filter((s) => s !== target)), added: false, full: false };
  }
  if (current.length >= COMPARE_MAX) return { selection: current, added: false, full: true };
  return { selection: commit([...current, target]), added: true, full: false };
}

/** 从清单里移除一个品牌，返回移除后的清单；本来就不在清单里时不写存储、不派发事件 */
export function removeFromCompare(slug: string): string[] {
  const current = readCompareSelection();
  const target = typeof slug === "string" ? slug.trim() : "";
  if (!current.includes(target)) return current;
  return commit(current.filter((s) => s !== target));
}

/** 清空清单 */
export function clearCompare(): void {
  commit([]);
}

/**
 * 订阅清单变化：本页的修改（COMPARE_EVENT）与其他标签页的修改（storage 事件）。
 * 返回取消订阅的函数；服务端返回空操作。
 */
export function subscribeCompare(callback: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onChange = () => callback();
  const onStorage = (event: StorageEvent) => {
    // key 为 null 表示整个存储被清空
    if (event.key === null || event.key === COMPARE_STORAGE_KEY) callback();
  };
  window.addEventListener(COMPARE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(COMPARE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
