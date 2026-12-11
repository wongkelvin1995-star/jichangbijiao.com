/**
 * SEO 自动验收（2026-12-11，docs/seo/SEO_VALIDATION_REPORT.md 由它生成）。
 * 读构建产物 out/（先运行 npm run build），逐页检查 Title、H1、描述、Canonical、robots、结构化数据、站内死链与孤岛页，
 * 并核对 robots.txt、sitemap 与 IndexNow 密钥文件是否在构建产物里。只读本地文件，不联网。
 *
 * 用法：node scripts/seo-validate.mjs [输出的 Markdown 路径]
 * 有未通过的项目时退出码为 1。
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "out");
const SITE = "https://jichangbijiao.com";
const report = process.argv[2];
if (!fs.existsSync(path.join(OUT, "index.html"))) {
  console.error("没有找到 out/index.html，先运行 npm run build。");
  process.exit(1);
}

const pick = (re, s) => (re.exec(s)?.[1] ?? "").trim();
const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (e.name !== "_next" && e.name !== "api") walk(path.join(dir, e.name));
    } else if (e.name === "index.html") files.push(path.join(dir, e.name));
  }
};
walk(OUT);

const pages = files.map((file) => {
  const rel = path.relative(OUT, path.dirname(file)).split(path.sep).join("/");
  const url = rel ? `/${rel}/` : "/";
  const h = fs.readFileSync(file, "utf8");
  return {
    url,
    h,
    title: pick(/<title>([^<]*)<\/title>/, h),
    desc: pick(/<meta name="description" content="([^"]*)"/, h),
    h1: (h.match(/<h1[\s>]/g) ?? []).length,
    canonical: pick(/<link rel="canonical" href="([^"]+)"/, h),
    robots: pick(/<meta name="robots" content="([^"]+)"/, h),
    ld: [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]),
    links: [...h.matchAll(/<a [^>]*href="(\/[^"#?]*)/g)].map((m) => m[1]),
  };
});
const indexable = pages.filter((p) => !/noindex/.test(p.robots));
const urlSet = new Set(pages.map((p) => p.url));

const checks = [];
const check = (group, name, problems) => checks.push({ group, name, ok: problems.length === 0, problems });

// 首页
const home = pages.find((p) => p.url === "/");
check("首页", "Title 以「机场推荐」开头", home.title.startsWith("机场推荐") ? [] : [home.title]);
check("首页", "只有一个 H1", home.h1 === 1 ? [] : [`H1 数量 ${home.h1}`]);
check("首页", "描述完整（50–200 字）", home.desc.length >= 50 && home.desc.length <= 200 ? [] : [`${home.desc.length} 字`]);
check("首页", "包含「按需求选择机场」模块", home.h.includes('id="by-need"') ? [] : ["缺少 #by-need"]);
check("首页", "可以收录", /noindex/.test(home.robots) ? [home.robots] : []);

// 页面
const dup = (key) => {
  const m = new Map();
  for (const p of indexable) m.set(key(p), [...(m.get(key(p)) ?? []), p.url]);
  return [...m].filter(([k, v]) => k && v.length > 1).map(([k, v]) => `${k} → ${v.join("、")}`);
};
check("页面", "每个可收录页面都有 Title", indexable.filter((p) => !p.title).map((p) => p.url));
check("页面", "每个可收录页面只有一个 H1", indexable.filter((p) => p.h1 !== 1).map((p) => `${p.url}（${p.h1} 个）`));
check("页面", "Title 不重复", dup((p) => p.title));
check("页面", "描述不重复", dup((p) => p.desc));
check("页面", "每个可收录页面都有描述", indexable.filter((p) => !p.desc).map((p) => p.url));
check("页面", "Canonical 指向自己（https、带斜杠）", indexable.filter((p) => p.canonical !== SITE + p.url).map((p) => `${p.url} → ${p.canonical || "缺失"}`));
const inbound = Object.fromEntries(pages.map((p) => [p.url, 0]));
for (const p of pages) for (const l of new Set(p.links)) if (l !== p.url && l in inbound) inbound[l] += 1;
check("页面", "没有孤岛页（每个可收录页面至少有一个站内入链）", indexable.filter((p) => p.url !== "/" && inbound[p.url] === 0).map((p) => p.url));
const isFile = (l) => /\.[a-z0-9]+$/i.test(l);
const dead = [];
for (const p of pages) for (const l of new Set(p.links)) if (!isFile(l) && !urlSet.has(l.endsWith("/") ? l : `${l}/`)) dead.push(`${p.url} → ${l}`);
const redirects = fs.existsSync(path.join(OUT, "_redirects")) ? fs.readFileSync(path.join(OUT, "_redirects"), "utf8").split("\n").map((l) => l.split(" ")[0]) : [];
check("页面", "没有站内死链（跳转规则里的旧地址除外）", dead.filter((d) => !redirects.includes(d.split(" → ")[1])));

// 技术
const robotsTxt = fs.readFileSync(path.join(OUT, "robots.txt"), "utf8");
check("Bing 技术", "robots.txt 允许抓取，没有全站 Disallow", /^Allow: \/\s*$/m.test(robotsTxt) && !/^Disallow: \/\s*$/m.test(robotsTxt) ? [] : [robotsTxt.trim()]);
check("Bing 技术", "robots.txt 写了 Sitemap", /^Sitemap: https:\/\/jichangbijiao\.com\/sitemap\.xml/m.test(robotsTxt) ? [] : ["缺少 Sitemap 行"]);
const sitemap = fs.readFileSync(path.join(OUT, "sitemap.xml"), "utf8");
const smUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, ""));
check("Bing 技术", "sitemap 与可收录页面一致", [
  ...indexable.filter((p) => !smUrls.includes(p.url)).map((p) => `不在 sitemap：${p.url}`),
  ...smUrls.filter((u) => !indexable.some((p) => p.url === u)).map((u) => `sitemap 多出：${u}`),
]);
check("Bing 技术", "sitemap 每个网址都有 lastmod", (sitemap.match(/<url>/g) ?? []).length === (sitemap.match(/<lastmod>/g) ?? []).length ? [] : ["有网址缺少 lastmod"]);
const keyFiles = fs.readdirSync(OUT).filter((f) => /^[a-zA-Z0-9-]{8,128}\.txt$/.test(f) && fs.readFileSync(path.join(OUT, f), "utf8").trim() === f.slice(0, -4));
check("Bing 技术", "IndexNow 密钥文件在构建产物里", keyFiles.length === 1 ? [] : [`找到 ${keyFiles.length} 个`]);
const badLd = [];
const bannedTypes = [];
for (const p of pages)
  for (const raw of p.ld) {
    try {
      const j = JSON.parse(raw);
      const types = JSON.stringify(j).match(/"@type":"(AggregateRating|Review|Offer)"/g);
      if (types) bannedTypes.push(`${p.url}：${types.join(",")}`);
    } catch {
      badLd.push(p.url);
    }
  }
check("Bing 技术", "结构化数据能正常解析", badLd);
check("Bing 技术", "结构化数据里没有评分、评论或报价类型", bannedTypes);
check("Bing 技术", "可收录页面没有 noindex", indexable.filter((p) => /nosnippet|noindex/.test(p.robots)).map((p) => p.url));

const failed = checks.filter((c) => !c.ok);
const date = new Date().toISOString().slice(0, 10);
const md = [
  "# SEO_VALIDATION_REPORT — 自动验收结果",
  "",
  `- 生成：${date}，\`node scripts/seo-validate.mjs\`（读构建产物 out/，不联网）`,
  `- 页面：${pages.length} 个 HTML，其中可收录 ${indexable.length} 个；sitemap ${smUrls.length} 个网址`,
  `- 结果：${checks.length - failed.length} / ${checks.length} 项通过`,
  "",
  "| 分组 | 检查项 | 结果 |",
  "|---|---|---|",
  ...checks.map((c) => `| ${c.group} | ${c.name} | ${c.ok ? "✅" : `❌ ${c.problems.slice(0, 5).join("；")}${c.problems.length > 5 ? `；另 ${c.problems.length - 5} 项` : ""}`} |`),
  "",
  "## 这个脚本不检查的内容",
  "",
  "- 线上环境：脚本只读本地构建产物。线上的 robots.txt、响应头与 IndexNow 提交结果要另外检查（见 BING_SEO_GUIDE.md）。",
  "- 数据真实性：品牌与套餐资料是否和品牌官网一致，需要人工核对（见 DATABASE_AUDIT_REPORT.md 第 6 节）。",
  "- 移动端显示、性能（LCP、INP、CLS）与 Bing 的收录和排名。",
  "",
].join("\n");
if (report) fs.writeFileSync(report, md, "utf8");
console.log(`${checks.length - failed.length}/${checks.length} 项通过`);
for (const c of failed) console.log(`✘ ${c.group}｜${c.name}：${c.problems.slice(0, 5).join("；")}`);
process.exit(failed.length ? 1 : 0);
