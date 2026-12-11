/**
 * 解析站长的「机场资料库（34 家）」MD（2026-12-09）。纯函数：输入 MD 文本，输出每家的结构化资料与没读懂的行。
 * 只解析，不写数据；导入脚本决定怎么用。没读懂的行原样列出，由人工看，不猜。
 */

const CYCLE = { 月付: "monthly", 季付: "quarterly", 半年付: "semiannual", 年付: "annual", 两年付: "biennial", 三年付: "triennial" };
const REGION = { 香港: "HK", 台湾: "TW", 日本: "JP", 新加坡: "SG", 美国: "US", 韩国: "KR", 英国: "UK", 德国: "DE", 欧洲: "EU", 马来西亚: "MY", 泰国: "TH", 越南: "VN", 印度: "IN", 加拿大: "CA", 澳大利亚: "AU", 菲律宾: "PH", 土耳其: "TR", 法国: "FR", 荷兰: "NL", 俄罗斯: "RU", 印尼: "ID", 印度尼西亚: "ID" };

const num = (s) => Number(String(s).replace(/,/g, ""));
/** 「1.2 TB」「200 GB」→ GB 数 */
export function toGB(text) {
  const m = /([\d.,]+)\s*(TB|GB|G|T)\b/i.exec(text);
  if (!m) return null;
  const v = num(m[1]);
  return /^t/i.test(m[2]) ? Math.round(v * 1000) : v;
}

/** 把 MD 按品牌切段：标题行下一行是 ===== */
export function splitSections(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 1; i < lines.length; i++) if (/^={10,}/.test(lines[i]) && i > 3) out.push({ title: lines[i - 1].trim(), start: i - 1 });
  out.forEach((s, k) => {
    s.end = out[k + 1]?.start ?? lines.length;
    s.lines = lines.slice(s.start, s.end);
  });
  return out;
}

/** 顶部表格：排名、名称、推广链接 */
export function parseIndex(text) {
  const rows = [];
  for (const l of text.split(/\r?\n/).slice(0, 60)) {
    const m = /^\| (\d{2}) \| ([^|]+) \| (https?:\/\/\S+) \|/.exec(l);
    if (m) rows.push({ rank: Number(m[1]), name: m[2].trim(), url: m[3] });
  }
  return rows;
}

/** 一节（「三、…」到下一个「四、…」）里的行 */
function block(lines, head) {
  const i = lines.findIndex((l) => new RegExp(`^${head}、`).test(l));
  if (i < 0) return [];
  const j = lines.findIndex((l, k) => k > i + 1 && /^[一二三四五六七八九十]+、/.test(l));
  return lines.slice(i + 2, j < 0 ? lines.length : j).filter((l) => l.trim());
}

/** 「- 键：值」 */
function field(lines, key) {
  const l = lines.find((x) => new RegExp(`^-\\s*${key}[：:]`).test(x.trim()));
  return l ? l.trim().replace(new RegExp(`^-\\s*${key}[：:]\\s*`), "").trim() : null;
}

function parsePlans(lines) {
  const plans = [];
  const unread = [];
  let group = null;
  for (const raw of lines) {
    const l = raw.trim();
    if (/^-\s*(周期套餐|常规套餐|订阅套餐)/.test(l)) group = "period";
    else if (/^-\s*(年付小包|年付轻量|保号)/.test(l)) group = "annual_lite";
    else if (/^-\s*(不限时|一次性|流量包)/.test(l)) group = "one_time";
    else if (/^-\s*(定制|私人定制|独享|专属)/.test(l)) group = "custom";
    if (/^-\s*[^：:]+[：:]\s*$/.test(l)) continue; // 小标题
    if (!/^-\s/.test(l)) continue;
    const m = /^-\s*(.+?)[：:]\s*(.+)$/.exec(l);
    if (!m) {
      unread.push(l);
      continue;
    }
    const name = m[1].trim();
    const rest = m[2];
    const prices = [...rest.matchAll(/(月付|季付|半年付|年付|两年付|三年付)\s*¥\s*([\d.,]+)/g)].map((x) => ({ cycle: CYCLE[x[1]], price: num(x[2]) }));
    const gb = toGB(rest);
    if (prices.length) {
      plans.push({ group: group ?? "period", name, trafficGB: gb, perMonth: /\/\s*月|每月/.test(rest), cycles: prices, raw: l });
      continue;
    }
    const yearly = /¥\s*([\d.,]+)\s*\/\s*年/.exec(rest);
    if (yearly) {
      plans.push({ group: "annual_lite", name, trafficGB: gb, perMonth: /\/\s*月|每月/.test(rest), cycles: [{ cycle: "annual", price: num(yearly[1]) }], raw: l });
      continue;
    }
    const monthly = /¥\s*([\d.,]+)\s*\/\s*月/.exec(rest);
    if (monthly && (group === "custom" || /定制|独享/.test(name))) {
      plans.push({ group: "custom", name, trafficGB: gb, perMonth: true, cycles: [{ cycle: "monthly", price: num(monthly[1]) }], raw: l });
      continue;
    }
    // 周期套餐里只写「¥25/月」的一行：只有月付价（大佬云的初云两档、FLYV 四档的月付价写法）
    if (monthly && (group ?? "period") === "period") {
      plans.push({ group: "period", name, trafficGB: gb, perMonth: true, cycles: [{ cycle: "monthly", price: num(monthly[1]) }], raw: l });
      continue;
    }
    const once = /¥\s*([\d.,]+)/.exec(rest);
    if (once && (group === "one_time" || /不限时|流量包/.test(name + rest))) {
      plans.push({ group: "one_time", name, trafficGB: gb, perMonth: false, cycles: [{ cycle: "one_time", price: num(once[1]) }], raw: l });
      continue;
    }
    // 只是说明的行（折扣规则、「没有半年付」）：不是套餐，单独列出供人工看
    unread.push(l);
  }
  // 同名的两行合并（FLYV 先列月付与流量，再列各周期价格）
  const merged = [];
  for (const p of plans) {
    // 只合并周期不重叠的同名行；唯兔云三档都叫「永久不限时」（100 / 200 / 500 GB），是三个套餐，不能合并
    const same = merged.find((q) => q.group === p.group && q.name === p.name && !q.cycles.some((c) => p.cycles.some((x) => x.cycle === c.cycle)));
    if (!same) {
      merged.push(p);
      continue;
    }
    same.trafficGB ??= p.trafficGB;
    same.perMonth ||= p.perMonth;
    for (const c of p.cycles) if (!same.cycles.some((x) => x.cycle === c.cycle)) same.cycles.push(c);
  }
  return { plans: merged, unread };
}

function parseRegions(text) {
  if (!text) return null;
  const out = {};
  for (const [cn, code] of Object.entries(REGION)) {
    const m = new RegExp(`${cn}\\s*(\\d+)`).exec(text);
    if (m) out[code] = (out[code] ?? 0) + Number(m[1]);
  }
  return Object.keys(out).length ? out : null;
}

export function parseSection(sec) {
  const L = sec.lines;
  const basic = block(L, "一");
  const line = block(L, "二");
  const plan = block(L, "三");
  const traffic = block(L, "四");
  const device = block(L, "五");
  const media = block(L, "六");
  const promo = block(L, "七");
  const support = block(L, "八");
  const regionsText = field(line, "节点地区");
  const totalNodes = /共\s*(\d+)\s*个节点|(\d+)\s*个节点/.exec(regionsText ?? "");
  const { plans, unread } = parsePlans(plan);
  return {
    title: sec.title,
    nameCn: field(basic, "中文名"),
    nameEn: field(basic, "英文名"),
    founded: field(basic, "成立时间"),
    purchaseUrl: field(basic, "推广链接"),
    positioning: field(basic, "品牌定位"),
    regionsText,
    nodeCount: totalNodes ? Number(totalNodes[1] ?? totalNodes[2]) : null,
    nodesByRegion: parseRegions(field(line, "各地区节点数")),
    regionList: regionsText ? Object.entries(REGION).filter(([cn]) => regionsText.includes(cn)).map(([, c]) => c) : null,
    lineTypes: field(line, "线路类型"),
    protocol: field(line, "协议"),
    multiplier: field(line, "倍率"),
    plans,
    planUnread: unread,
    trafficRules: traffic.map((l) => l.trim().replace(/^-\s*/, "")),
    device: field(device, "设备数"),
    platforms: field(device, "支持系统"),
    usage: field(device, "使用方式"),
    clash: field(device, "可导入 Clash"),
    thirdParty: field(device, "第三方客户端"),
    subscription: field(device, "订阅链接获取"),
    streaming: field(media, "流媒体"),
    ai: field(media, "AI 工具"),
    promoCode: field(promo, "优惠码"),
    promoDiscount: field(promo, "折扣"),
    promoAppliesTo: field(promo, "适用套餐"),
    promoExcludes: field(promo, "不适用"),
    supportChannels: field(support, "客服渠道"),
    supportHours: field(support, "客服时间"),
    trial: field(support, "试用"),
    refund: field(support, "退款"),
    payment: field(support, "付款方式"),
  };
}
