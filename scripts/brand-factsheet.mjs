/**
 * 生成“品牌事实清单”：把一个品牌在数据文件里的全部已核实资料整理成一页 Markdown，
 * 供撰写或核对品牌档案文章（content/brands/[slug].mdx）时逐项对照。文章里的事实只能来自这份清单。
 *
 * 用法：node scripts/brand-factsheet.mjs            全部品牌 → reports/brand-facts/[slug].md
 *       node scripts/brand-factsheet.mjs lingmao    只生成一个品牌
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const brands = read("data/brands.json");
const plans = read("data/plans.json");
const cards = read("data/brand-cards.json");
const fieldTests = read("data/field-tests.json");
const speedTests = read("data/speedtests.json");
const sources = read("data/sources.json");

const REGION = { HK: "香港", JP: "日本", SG: "新加坡", TW: "台湾", US: "美国", KR: "韩国", EU: "欧洲", MY: "马来西亚", VN: "越南", PH: "菲律宾", TH: "泰国", IN: "印度", AR: "阿根廷", TR: "土耳其", BR: "巴西", RU: "俄罗斯" };
const CYCLE = { monthly: "月付", quarterly: "季付", semiannual: "半年付", annual: "年付", biennial: "两年付", triennial: "三年付", one_time: "一次性" };
const MONTHS = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12, biennial: 24, triennial: 36, one_time: null };
const PLATFORM = { windows: "Windows", macos: "macOS", ios: "iOS", android: "Android", linux: "Linux", router: "路由器", tv: "电视盒子" };
const POLICY = { provided: "正常提供订阅链接", on_request: "需向客服申请订阅链接", not_recommended: "官方不推荐使用订阅链接", not_provided: "官方不提供订阅链接（仅官方客户端）" };
const TIER = { period: "周期套餐", annual_lite: "年付小包", one_time: "不限时流量包", custom: "独享 / 定制" };

const r2 = (n) => Math.round(n * 100) / 100;
const r4 = (n) => Math.round(n * 10000) / 10000;
/**
 * 速度读数按十进制写法四舍五入到两位：11.135 → 11.14（与 lib/field-tests.ts 的 roundHalfUp 同一规则，审计 CE-05）。
 * 中位数先按 r4 保留 4 位（与 lib/field-tests.ts 的 stat 相同），清单与页面表格就是同一个数；金额仍用 r2。
 */
const half2 = (n) => {
  const [m, e = "0"] = String(n).split("e");
  const s = Math.round(Number(`${m}e${Number(e) + 2}`));
  const [m2, e2 = "0"] = String(s).split("e");
  return Number(`${m2}e${Number(e2) - 2}`);
};
const list = (a) => (a && a.length ? a.join("、") : "（资料未列明）");
const val = (v) => (v === null || v === undefined || v === "" ? "（资料未列明）" : String(v));
function median(nums) {
  const a = nums.filter((n) => typeof n === "number" && Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
}

function economics(p) {
  const months = MONTHS[p.billingCycle];
  const monthly = months ? r2(p.price / months) : null;
  let total = null;
  if (p.trafficGB !== null && p.trafficGB !== undefined) total = p.trafficPeriod === "monthly" && months ? p.trafficGB * months : p.trafficGB;
  return { months, monthly, total, perGB: total ? r4(p.price / total) : null };
}

function sheet(b) {
  const out = [];
  const push = (...l) => out.push(...l);
  const ps = plans.filter((p) => p.brandId === b.id);
  const card = cards.find((c) => c.brandId === b.id);
  const platforms = b.clients?.platforms ? Object.entries(b.clients.platforms).filter(([, v]) => v === true).map(([k]) => PLATFORM[k] ?? k) : null;

  push(`# ${b.name} 事实清单`, "", `> 由 scripts/brand-factsheet.mjs 根据 data/ 下的已核实数据生成。写文章时只能使用这里列出的事实；标为“品牌自述”的内容必须写明是品牌的说法，不能写成本站结论；标为“资料未列明”的项目不能自行补充。`, "");
  push("## 基本资料", "");
  push(`- 品牌 ID / slug：${b.id} / ${b.slug}`);
  push(`- 名称：${b.name}；英文名：${val(b.nameEn)}；别名：${list(b.aliases)}`);
  push(`- 平台整理的一句话介绍：${b.summary}`);
  push(`- 成立时间（品牌资料记载）：${val(b.founded)}。除此以外没有任何可核实的创始人、运营主体、发展历程资料。`);
  push(`- 协议：${list(b.protocols)}${b.protocolNote ? `（${b.protocolNote}）` : ""}`);
  push(`- 线路类型：${list(b.lineTypes)}`);
  push(`- 节点地区（${b.regions ? b.regions.length : 0} 个）：${b.regions ? b.regions.map((r) => REGION[r] ?? r).join("、") : "（资料未列明）"}`);
  push(`- 节点数量：${b.nodeCount === null || b.nodeCount === undefined ? "（资料未列明）" : `${b.nodeCount}${b.nodeCountPlus ? "+" : ""}`}${b.nodesByRegion ? `；各地区：${Object.entries(b.nodesByRegion).map(([r, n]) => `${REGION[r] ?? r} ${n}`).join("、")}` : ""}`);
  // 节点数与地区没有一家是本站实测出来的：要么来自品牌资料文档，要么来自品牌方提供、本站未复测的
  // 节点记录（大佬云 2026-11-17 起属于后者）。这份清单是写品牌文章时唯一允许引用的事实来源，
  // 所以这句必须紧跟在数字后面，不能让人把它当成本站核实过的结论。
  push(`  - 来源说明：以上节点数量与地区为品牌方材料（资料文档，或品牌方提供、本站未复测的节点记录），本站未逐个节点核查，写文章时不得写成本站实测或已验证的结论。`);
  push(`- 同时在线设备：${b.deviceLimit === "unlimited" ? "官方说明不限" : val(b.deviceLimit)}`);
  push(`- 支持的系统：${platforms ? list(platforms) : "（资料未列明）"}`);
  push(`- 订阅链接政策：${b.clients?.subscriptionPolicy ? POLICY[b.clients.subscriptionPolicy] : "（资料未列明）"}；可导入的第三方客户端：${b.clients?.subscriptionFormats?.length ? b.clients.subscriptionFormats.join("、") : "无或未列明"}`);
  if (b.clients?.note) push(`- 客户端补充说明：${b.clients.note}`);
  push(`- 客服渠道：${list(b.support?.channels)}；响应说明：${val(b.support?.responseNote)}`);
  push(`- 退款说明：${val(b.support?.refundNote)}`);
  push(`- 试用说明：${val(b.support?.trialNote)}`);
  push(`- 支付方式：${list(b.paymentMethods)}${b.paymentNote ? `（${b.paymentNote}）` : ""}`);
  push(`- 资料核实日期：${val(b.verifiedAt)}；资料更新日期：${b.updatedAt}`);
  push(`- 来源：${b.sourceIds.map((id) => sources.find((s) => s.id === id)?.title ?? id).join("；")}`);
  push("");

  if (card) push("## 品牌卡上的四行说明（已核对）", "", `- 线路：${card.line}`, `- 优势：${card.advantage}`, `- 使用：${card.usage}`, `- 注意：${card.caution}`, "");

  const c = b.officialClaims;
  push("## 品牌自述（未经本站实测，引用时必须写明“品牌自述”或“官方说明”）", "");
  if (c) {
    push(`- 定位：${val(c.positioning)}`);
    push(`- 自述的优势：${list(c.highlights)}`);
    push(`- 自述的适合人群：${list(c.audiences)}`);
    push(`- 宣称支持的流媒体：${list(c.streaming)}`);
    push(`- 宣称支持的 AI 工具：${list(c.ai)}`);
    push(`- 限速 / 倍率 / 带宽说明：${val(c.speedPolicy)}`);
  } else push("- 没有记录");
  push("");

  push("## 推广信息（优惠码）", "");
  if (b.promo) push(`- 优惠码 ${b.promo.code}：${val(b.promo.discount)}；适用：${val(b.promo.appliesTo)}；不适用：${val(b.promo.excludes)}；限制：${val(b.promo.limits)}；${val(b.promo.note)}`, `- 购买链接类型：${b.purchaseLinkType === "affiliate" ? "联盟推广链接（本站可能获得返佣）" : val(b.purchaseLinkType)}`);
  else push("- 没有记录");
  push("");

  push(`## 套餐（共 ${ps.length} 个，全部状态：${[...new Set(ps.map((p) => p.dataStatus))].join("、") || "无"}）`, "");
  push("| 套餐 | 类别 | 周期 | 一次付款 | 折算月价 | 流量 | 每 GB 成本 | 设备 | 限速 | 备注 |", "|---|---|---|---|---|---|---|---|---|---|");
  for (const p of ps) {
    const e = economics(p);
    const traffic = p.trafficGB === null ? "未列明" : p.trafficPeriod === "monthly" ? `${p.trafficGB} GB/月` : `${p.trafficGB} GB（一次性总量${p.validityDays === "never" ? "，不过期" : ""}）`;
    push(
      `| ${p.name} | ${TIER[p.tier] ?? "—"} | ${CYCLE[p.billingCycle]} | ¥${p.price} | ${e.monthly === null ? "不适用" : `¥${e.monthly}`} | ${traffic} | ${e.perGB === null ? "无法计算" : `¥${e.perGB}`} | ${p.deviceLimit === "unlimited" ? "不限" : val(p.deviceLimit)} | ${p.speedLimitMbps === "unlimited" ? "官方说明不限速" : p.speedLimitMbps ? `${p.speedLimitMbps} Mbps` : "未列明"} | ${p.notes ?? ""} |`,
    );
  }
  push("");
  const monthly = ps.filter((p) => p.billingCycle === "monthly").sort((a, c2) => a.price - c2.price);
  const perGB = ps.map((p) => ({ p, e: economics(p) })).filter((x) => x.e.perGB !== null).sort((a, c2) => a.e.perGB - c2.e.perGB);
  push("### 由套餐数据算出的事实", "");
  push(`- 计费周期种类：${[...new Set(ps.map((p) => CYCLE[p.billingCycle]))].join("、")}`);
  push(`- 没有的周期：${Object.keys(CYCLE).filter((k) => !ps.some((p) => p.billingCycle === k)).map((k) => CYCLE[k]).join("、") || "无"}（只说明数据里没有这些周期的套餐）`);
  if (monthly.length) push(`- 月付最低：${monthly[0].name} ¥${monthly[0].price}/月（${monthly[0].trafficGB} GB/月）；月付最高：${monthly[monthly.length - 1].name} ¥${monthly[monthly.length - 1].price}/月（${monthly[monthly.length - 1].trafficGB} GB/月）`);
  if (perGB.length) push(`- 每 GB 成本最低：${perGB[0].p.name}（${CYCLE[perGB[0].p.billingCycle]}，¥${perGB[0].p.price}）约 ¥${perGB[0].e.perGB}/GB`);
  // 同名套餐的年付相对月付折扣
  for (const m of monthly) {
    const a = ps.find((p) => p.name === m.name && p.billingCycle === "annual" && p.trafficGB === m.trafficGB);
    if (a) push(`- ${m.name}：月付 ¥${m.price}，年付 ¥${a.price}（折算月价 ¥${r2(a.price / 12)}），年付总价相当于按月付 12 个月的 ${Math.round((a.price / (m.price * 12)) * 100)}%`);
  }
  const packs = ps.filter((p) => p.billingCycle === "one_time");
  if (packs.length) push(`- 一次性套餐 ${packs.length} 个：${packs.map((p) => `${p.name} ¥${p.price}/${p.trafficGB} GB`).join("；")}；有效期：${[...new Set(packs.map((p) => (p.validityDays === "never" ? "官方说明流量不过期" : p.validityDays ? `${p.validityDays} 天` : "未列明")))].join("、")}`);
  push("");

  push("## 测速与检测数据", "");
  const site = speedTests.filter((t) => t.brandId === b.id && t.status === "published");
  push(`- 本站实测的测速记录：${site.length} 条已公开。${site.length ? "" : "本站还没有对这个品牌做过公开的测速，文章里不能写任何本站的速度、延迟、稳定性结论。"}`);
  const fts = fieldTests.filter((t) => t.brandId === b.id && t.status === "published");
  if (!fts.length) push("- 外部测速数据：没有已公开的记录。");
  for (const t of fts) {
    const who = t.conductedBy === "site" ? "本站实测" : t.conductedBy === "brand" ? "品牌方提供，本站未复测" : "第三方提供，本站未复测";
    push("", `### ${t.kind}（${who}）· ${t.testedAt}`, "", `- 记录 ID：${t.id}；工具：${t.testTool}；测试线路：${t.testNetwork}；协议：${val(t.protocol)}`);
    if (t.notes) push(`- 记录备注：${t.notes}`);
    if (t.kind === "node_batch") {
      push(`- 节点数：${t.nodes.length}；速度单位：${t.speedUnit}（1 MB/s = 8 Mbps）`);
      for (const region of [...new Set(t.nodes.map((n) => n.region))]) {
        const rows = t.nodes.filter((n) => n.region === region);
        const speeds = rows.map((n) => n.avgSpeed).filter((v) => typeof v === "number" && v > 0);
        const med = median(speeds);
        push(`  - ${REGION[region] ?? region}：${rows.length} 个节点，平均速度中位数 ${med === null ? "无" : `${half2(r4(med))} ${t.speedUnit}`}（${speeds.length ? `${Math.min(...speeds)}–${Math.max(...speeds)}` : "无读数"}），TLS RTT 中位数 ${median(rows.map((n) => n.tlsRttMs)) ?? "无"} ms，速度为 0 或无读数 ${rows.length - speeds.length} 个`);
      }
    }
    if (t.kind === "node_unlock") {
      push(`- 检测服务：${t.services.join("、")}；节点数：${t.nodes.length}`);
      t.services.forEach((s, i) => {
        const ok = t.nodes.filter((n) => (n.results[i] ?? "").trim().startsWith("解锁")).length;
        const bad = t.nodes.filter((n) => !(n.results[i] ?? "").trim().startsWith("解锁"));
        push(`  - ${s}：${ok}/${t.nodes.length} 个节点显示解锁${bad.length ? `；未解锁：${bad.slice(0, 20).map((n) => `${n.name}（${n.results[i]}）`).join("、")}${bad.length > 20 ? " 等" : ""}` : ""}`);
      });
    }
  }
  push("");
  push("## 写作时不能出现的内容", "");
  push("- 任何没有列在上面的价格、流量、节点数、带宽、倍率、退款或试用条款。");
  push("- 本站实测口吻的速度、延迟、稳定性、晚高峰表现、解锁成功率（除非上面有本站实测记录）。品牌方提供的数据必须写明“品牌方提供、本站未复测”。");
  push("- 创始人、公司主体、融资、用户数量、发展历程、口碑评价、用户评论。");
  push("- “最好”“最快”“最稳定”“首选”“强烈推荐”之类的评价性结论，以及排名。");
  push("");
  return out.join("\n");
}

const only = process.argv[2];
const outDir = path.join(root, "reports", "brand-facts");
fs.mkdirSync(outDir, { recursive: true });
let n = 0;
for (const b of brands) {
  if (only && b.id !== only && b.slug !== only) continue;
  fs.writeFileSync(path.join(outDir, `${b.slug}.md`), sheet(b), "utf8");
  n++;
}
console.log(`✔ 已生成 ${n} 份品牌事实清单 → reports/brand-facts/`);
