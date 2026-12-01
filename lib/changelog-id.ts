/**
 * 更新记录（data/changelog.json）的日期与 id（scripts/changelog.ts 使用；审计 TS-05 / BG-06）。
 *  - 日期按北京时间取：以前用 UTC，北京时间 00:00–08:00 写入的条目会落到前一天；
 *  - id 只用小写字母、数字和连字符：以前把中文摘要原样塞进 id 再整体删掉非 ASCII 字符，常常只剩日期和类型，而且可能和已有的 id 重复。
 *    npm run indexnow -- --changelog <id> 按 id 找记录，所以 id 必须唯一。
 * 纯函数，不读写文件。
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID_HINT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** 北京时间（Asia/Shanghai）的日期 YYYY-MM-DD；中国不实行夏令时 */
export function shanghaiDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * 从摘要里取出英文单词与数字，连成 slug：先做 NFKC（全角字母、数字变半角），再转小写，只保留 [a-z0-9] 连续片段；
 * 在单词边界截断到 max 个字符以内（第一个词就超长时直接截断）；没有任何英文单词或数字时返回空字符串。
 */
export function asciiSlug(text: string, max = 40): string {
  const words = text.normalize("NFKC").toLowerCase().match(/[a-z0-9]+/g) ?? [];
  let out = "";
  for (const word of words) {
    const next = out ? `${out}-${word}` : word;
    if (next.length > max) {
      if (!out) out = word.slice(0, max);
      break;
    }
    out = next;
  }
  return out;
}

/**
 * 新更新记录的 id。
 *  - 给了 idHint（命令行 --id）：去掉开头重复写的「日期-」，只允许小写字母、数字和连字符；id 为「日期-idHint」，已被占用时报错，不自动改名；
 *  - 没给：「日期-类型-摘要里的英文单词」，摘要里没有英文单词时为「日期-类型」；最长 80 个字符；已被占用时依次加 -2、-3……
 */
export function changelogId(opts: { date: string; type: string; summary: string; idHint?: string | null }, existing: Iterable<string>): string {
  if (!ISO_DATE.test(opts.date)) throw new Error(`日期必须是 YYYY-MM-DD：${opts.date}`);
  const taken = new Set(existing);

  if (opts.idHint) {
    const hint = opts.idHint.startsWith(`${opts.date}-`) ? opts.idHint.slice(opts.date.length + 1) : opts.idHint;
    if (!ID_HINT.test(hint)) throw new Error("--id 只能用小写字母、数字和连字符，例如 publish-steam-guide");
    const id = `${opts.date}-${hint}`;
    if (taken.has(id)) throw new Error(`--id 已被占用：${id}`);
    return id;
  }

  const slug = asciiSlug(opts.summary);
  const base = (slug ? `${opts.date}-${opts.type}-${slug}` : `${opts.date}-${opts.type}`).slice(0, 80).replace(/-+$/, "");
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const id = `${base}-${n}`;
    if (!taken.has(id)) return id;
  }
}
