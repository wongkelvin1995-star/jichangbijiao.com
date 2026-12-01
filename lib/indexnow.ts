/**
 * IndexNow 提交（官方协议：https://www.indexnow.org/documentation）。
 *
 *  - 站点密钥：8–128 位，仅允许 a-z A-Z 0-9 与连字符；需在 https://<host>/<key>.txt 公开（构建时生成）。
 *  - 提交端点：https://api.indexnow.org/indexnow（会同步到 Bing 等参与的搜索引擎）。
 *  - 只在真实的发布、实质修改或删除事件后提交对应 URL；每次最多 10000 个 URL。
 *  - HTTP 200/202 只表示“已接收通知”，不代表已被收录或排名。
 *  - 429 时按 Retry-After（没有就 2 秒、4 秒）等待后重试，最多两次；请求都有超时（审计 BG-11）。
 *  - 文件末尾是 scripts/indexnow.ts 的 --sitemap、--since 用到的纯函数（不读文件、不联网，方便测试）。
 */

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

export function isValidIndexNowKey(key: string | undefined | null): key is string {
  return !!key && /^[a-zA-Z0-9-]{8,128}$/.test(key);
}

export interface IndexNowResult {
  ok: boolean;
  status: number;
  /** 协议返回码的解释 */
  meaning: string;
  submitted: string[];
  /** 一共发了几次请求（429 后会等待重试） */
  attempts: number;
}

/** 429 之后最多重试几次（审计 BG-11） */
export const INDEXNOW_MAX_RETRIES = 2;
/** 提交请求的超时 */
const REQUEST_TIMEOUT_MS = 30_000;
/** 读取密钥文件的超时 */
const KEY_FILE_TIMEOUT_MS = 10_000;
/** 按 Retry-After 等待的上限 */
const MAX_RETRY_WAIT_MS = 60_000;

/** 第 attempt 次重试（从 0 起）前等多久：有 Retry-After（秒数或 HTTP 日期）就照它，最多 60 秒；没有就 2 秒、4 秒……翻倍 */
export function retryDelayMs(retryAfter: string | null, attempt: number, now: number = Date.now()): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_RETRY_WAIT_MS);
    const at = Date.parse(retryAfter);
    if (!Number.isNaN(at)) return Math.min(Math.max(at - now, 0), MAX_RETRY_WAIT_MS);
  }
  return 2000 * 2 ** attempt;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const STATUS_MEANING: Record<number, string> = {
  200: "OK：URL 已提交，搜索引擎已收到通知（不代表已收录）",
  202: "Accepted：已接收，密钥校验待处理（不代表已收录）",
  400: "Bad request：请求格式错误",
  403: "Forbidden：密钥无效（密钥文件不可访问或内容不匹配）",
  422: "Unprocessable Entity：URL 不属于该站点或密钥与 URL 不匹配",
  429: "Too Many Requests：提交过于频繁",
};

export async function submitIndexNow(options: {
  siteUrl: string; // https://jichangbijiao.com
  key: string;
  paths: string[]; // 站内路径或绝对 URL
  keyLocation?: string;
  fetchImpl?: typeof fetch;
  /** 429 之后最多重试几次，默认 INDEXNOW_MAX_RETRIES */
  retries?: number;
  /** 测试用：替换等待函数 */
  sleep?: (ms: number) => Promise<void>;
}): Promise<IndexNowResult> {
  const { siteUrl, key, paths, keyLocation, fetchImpl = fetch, retries = INDEXNOW_MAX_RETRIES, sleep = defaultSleep } = options;
  if (!isValidIndexNowKey(key)) {
    throw new Error("INDEXNOW_KEY 不合法：需要 8–128 位字母、数字或连字符");
  }
  const host = new URL(siteUrl).host;
  const urlList = [...new Set(paths)].map((p) => (p.startsWith("http") ? p : `${siteUrl.replace(/\/+$/, "")}${p.startsWith("/") ? p : `/${p}`}`));
  for (const u of urlList) {
    if (new URL(u).host !== host) throw new Error(`URL ${u} 不属于站点 ${host}`);
  }
  if (!urlList.length) throw new Error("没有可提交的 URL");
  if (urlList.length > 10000) throw new Error("单次最多提交 10000 个 URL");

  const body = {
    host,
    key,
    keyLocation: keyLocation ?? `${siteUrl.replace(/\/+$/, "")}/${key}.txt`,
    urlList,
  };
  const payload = JSON.stringify(body);
  let attempts = 0;
  const post = () => {
    attempts += 1;
    return fetchImpl(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: payload,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  };
  let res = await post();
  // 429：按 Retry-After 或退避时间等一会儿再发，最多重试 retries 次（审计 BG-11）
  while (res.status === 429 && attempts <= retries) {
    await sleep(retryDelayMs(res.headers.get("retry-after"), attempts - 1));
    res = await post();
  }
  return {
    ok: res.status === 200 || res.status === 202,
    status: res.status,
    meaning: STATUS_MEANING[res.status] ?? `未知状态 ${res.status}`,
    submitted: urlList,
    attempts,
  };
}

/** 检查密钥文件是否可公开访问且内容等于密钥 */
export async function verifyKeyFile(siteUrl: string, key: string, fetchImpl: typeof fetch = fetch): Promise<{ ok: boolean; detail: string }> {
  const url = `${siteUrl.replace(/\/+$/, "")}/${key}.txt`;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(KEY_FILE_TIMEOUT_MS) });
    if (!res.ok) return { ok: false, detail: `${url} 返回 HTTP ${res.status}` };
    const text = (await res.text()).trim();
    if (text !== key) return { ok: false, detail: `${url} 内容与密钥不一致` };
    return { ok: true, detail: `${url} 可访问且内容正确` };
  } catch (err) {
    return { ok: false, detail: `无法访问 ${url}：${(err as Error).message}` };
  }
}

/** YYYY-MM-DD，并且是日历上真实存在的日期（2026-02-30 不算） */
export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** sitemap 里的一条 URL；lastmod 是原文（可能只有日期，也可能带时间），没有时为 null */
export interface SitemapEntry {
  loc: string;
  lastmod: string | null;
}

const XML_ENTITIES: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };

/** 标签里的文字：去掉 CDATA 包裹，还原 XML 实体（一次替换，&amp;lt; 还原成 &lt; 而不是 <） */
function xmlText(raw: string): string {
  const text = raw.trim();
  const cdata = text.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
  if (cdata) return cdata[1].trim();
  return text.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (whole, name: string) => {
    const lower = name.toLowerCase();
    if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(parseInt(lower.slice(1), 10));
    return XML_ENTITIES[lower] ?? whole;
  });
}

/**
 * 取出 sitemap XML 里每个 <url> 的 <loc> 与 <lastmod>。
 * 只处理普通 sitemap（<urlset>）；sitemap 索引（<sitemapindex>）要先换成其中具体的 sitemap 地址。
 */
export function parseSitemapXml(xml: string): SitemapEntry[] {
  if (/<sitemapindex[\s>]/i.test(xml)) {
    throw new Error("这是 sitemap 索引文件（sitemapindex），请改用其中具体的 sitemap 地址");
  }
  const entries: SitemapEntry[] = [];
  for (const [, block] of xml.matchAll(/<url(?:\s[^>]*)?>([\s\S]*?)<\/url>/gi)) {
    const loc = block.match(/<loc(?:\s[^>]*)?>([\s\S]*?)<\/loc>/i);
    if (!loc) continue;
    const lastmod = block.match(/<lastmod(?:\s[^>]*)?>([\s\S]*?)<\/lastmod>/i);
    entries.push({ loc: xmlText(loc[1]), lastmod: lastmod ? xmlText(lastmod[1]) : null });
  }
  return entries;
}

/**
 * --sitemap --since：只保留 lastmod 不早于 since 的 URL（按 lastmod 的日期部分比较）。
 * 没有 lastmod 或日期写法不认识的 URL 判断不了是否变过，不保留，只计数（undated）。
 */
export function filterSitemapSince(entries: SitemapEntry[], since: string): { kept: SitemapEntry[]; undated: number } {
  const kept: SitemapEntry[] = [];
  let undated = 0;
  for (const entry of entries) {
    const day = entry.lastmod?.slice(0, 10);
    if (!isIsoDate(day)) {
      undated += 1;
      continue;
    }
    if (day >= since) kept.push(entry);
  }
  return { kept, undated };
}

/**
 * 绝对 URL 换成站内路径（保留查询串）。协议或主机与 siteUrl 不同的 URL 放进 foreign，
 * 调用方应当停下来：通常说明这份 sitemap 是用别的 NEXT_PUBLIC_SITE_URL 构建的（submitIndexNow 也会拒绝它们）。
 */
export function sitePathsFromUrls(urls: string[], siteUrl: string): { paths: string[]; foreign: string[] } {
  const origin = new URL(siteUrl).origin;
  const paths: string[] = [];
  const foreign: string[] = [];
  for (const raw of urls) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      foreign.push(raw);
      continue;
    }
    if (url.origin !== origin) foreign.push(raw);
    else paths.push(`${url.pathname}${url.search}`);
  }
  return { paths, foreign };
}

/** 更新记录（data/changelog.json）里提交 IndexNow 要用到的字段 */
export interface ChangelogPaths {
  id: string;
  date: string;
  affectedPaths: string[];
}

/**
 * --since：收集 date 不早于 since 的全部更新记录的受影响路径（去重，按出现顺序）。
 * ids 只含至少有一个路径的记录，提交成功后脚本据此把这些记录标为已提交。
 */
export function collectChangelogSince(log: ChangelogPaths[], since: string): { ids: string[]; paths: string[] } {
  const ids: string[] = [];
  const paths = new Set<string>();
  for (const entry of log) {
    if (entry.date.slice(0, 10) < since || !entry.affectedPaths.length) continue;
    ids.push(entry.id);
    for (const p of entry.affectedPaths) paths.add(p);
  }
  return { ids, paths: [...paths] };
}
