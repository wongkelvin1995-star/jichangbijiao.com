/**
 * 2026-11-12 品牌资料导入：把站长提供的 8 份品牌资料文档中的价格表生成为 data/plans.json。
 *
 * 只录入资料中明确给出的价格；仅给出折扣比例（如“约 95%”）的长周期不计算、不录入。
 * 来源为各品牌的资料文档记录。站长于 2026-11-12 确认资料无误，因此记录以 verified 状态生成
 * （VERIFIED_AT）；如需回到待核实状态，把 DATA_STATUS 改为 "pending"、VERIFIED_AT 改为 null 后重新运行。
 *
 * 2026-11-26：以下几处套餐说明已与 2026-11-24-promo-cleanup.mjs、2026-11-26-plan-claims.mjs 的新写法对齐
 * （套餐说明只写套餐条款，不写速度、场景说法，也不写优惠码本身）；整批重跑本脚本后，仍需再运行 2026-11-26-* 脚本。
 *
 * 运行：node scripts/imports/2026-11-12-brand-materials.mjs
 */
import fs from "node:fs";
import path from "node:path";

const UPDATED = "2026-11-12";
const DATA_STATUS = "verified";
const VERIFIED_AT = "2026-11-12";
const CYCLES = ["monthly", "quarterly", "semiannual", "annual", "biennial", "triennial"];

const BRANDS = [
  {
    id: "lingdongyun",
    src: "src-lingdongyun-material-2026-11-12",
    speed: "unlimited",
    device: "unlimited",
    periodNote: "流量每月重置，未用完不结转；月内流量用完可购买同档重置包（价格等于该套餐月付价）；不限速",
    tiers: [
      { slug: "fufeng", name: "拂风", gb: 100, prices: { monthly: 20, quarterly: 57, semiannual: 108, annual: 204, biennial: 384, triennial: 540 } },
      { slug: "yulang", name: "驭浪", gb: 300, prices: { monthly: 50, quarterly: 142.5, semiannual: 270, annual: 510, biennial: 960, triennial: 1350 } },
      { slug: "poxiao", name: "破晓", gb: 700, prices: { monthly: 100, quarterly: 285, semiannual: 540, annual: 1020, biennial: 1920, triennial: 2700 } },
      { slug: "lingxiao", name: "凌霄", gb: 1500, prices: { monthly: 180, quarterly: 513, semiannual: 972, annual: 1836, biennial: 3456, triennial: 4860 } },
    ],
    // 线路口径 2026-11-16 由站长更新为 IEPL（原资料写 IPLC），见 2026-11-16-lingdongyun-line.mjs
    annualLite: [{ slug: "chuanyun", name: "穿云（IEPL 专线）", gb: 70, price: 99, note: "从购买日起每 30 天刷新 70 GB；IEPL 专线；不适用优惠码" }],
    oneTime: [
      { slug: "xianyun", name: "闲云", gb: 150, price: 199 },
      { slug: "jingyun", name: "惊云", gb: 400, price: 499 },
      { slug: "feiyun", name: "飞云", gb: 800, price: 899 },
    ],
    custom: [{ slug: "zhizun", name: "至尊私人定制", gb: 500, price: 680, note: "独立带宽、专属公网 IP，约 2–3 个工作日交付；不适用优惠码" }],
  },
  {
    id: "muguang-jiasu",
    src: "src-muguang-jiasu-material-2026-11-12",
    speed: "unlimited",
    device: "unlimited",
    periodNote: "流量每月重置，未用完不结转；不限速",
    tiers: [
      { slug: "jichu", name: "基础版", gb: 120, prices: { monthly: 20, quarterly: 57, semiannual: 108, annual: 204 } },
      { slug: "biaozhun", name: "标准版", gb: 300, prices: { monthly: 40, quarterly: 114, semiannual: 216, annual: 408 } },
      { slug: "qijian", name: "旗舰版", gb: 700, prices: { monthly: 100, quarterly: 285, semiannual: 540, annual: 1020 } },
      { slug: "zhizun", name: "至尊版", gb: 1500, prices: { monthly: 180, quarterly: 513, semiannual: 972, annual: 1836 } },
    ],
    annualLite: [{ slug: "qingliang", name: "年付轻量版", gb: 70, price: 109, note: "每 30 天刷新 70 GB；不适用优惠码" }],
    oneTime: [
      { slug: "qingliang-pack", name: "轻量包", gb: 150, price: 219 },
      { slug: "biaozhun-pack", name: "标准包", gb: 400, price: 529 },
      { slug: "darongliang-pack", name: "大容量包", gb: 800, price: 959 },
    ],
    custom: [{ slug: "dingzhi", name: "独享私人定制节点", gb: 500, price: 680, note: "独立带宽、独立公网 IP，需工单咨询" }],
  },
  {
    id: "breezenet",
    src: "src-breezenet-material-2026-11-12",
    speed: "unlimited",
    device: "unlimited",
    periodNote: "从购买日起按月重置，未用完不结转；不限速；所有设备共用同一份流量",
    tiers: [
      { slug: "chengfeng", name: "乘风（Riding）", gb: 200, prices: { monthly: 25, quarterly: 67, semiannual: 127, annual: 240 } },
      { slug: "pofeng", name: "破风（Breaking）", gb: 500, prices: { monthly: 55, quarterly: 148, semiannual: 280, annual: 528 } },
      { slug: "yufeng", name: "御风（Mastery）", gb: 1200, prices: { monthly: 125, quarterly: 337, semiannual: 637, annual: 998 } },
    ],
    annualLite: [{ slug: "qingfeng", name: "清风（Breeze）", gb: 60, price: 99, note: "从购买日起每月自动重置 60 GB；不适用优惠码" }],
    oneTime: [
      { slug: "weifeng-pack", name: "微风·不限时", gb: 100, price: 100 },
      { slug: "xinfeng-pack", name: "信风·不限时", gb: 270, price: 200 },
      { slug: "changfeng-pack", name: "长风·不限时", gb: 570, price: 370 },
    ],
    custom: [],
  },
  {
    id: "feimaoyun",
    src: "src-feimaoyun-material-2026-11-12",
    speed: "unlimited",
    device: "unlimited",
    periodNote: "季付及以上从购买日起每 30 天刷新流量，未用完不结转（月付的重置规则资料未说明）。两年付 7 折、三年付 6 折仅给出比例，精确价格未录入",
    tiers: [
      { slug: "xingyao", name: "星耀版", gb: 150, prices: { monthly: 25, quarterly: 67, semiannual: 127, annual: 240 } },
      { slug: "xinghuan", name: "星环版", gb: 300, prices: { monthly: 45, quarterly: 121, semiannual: 229, annual: 432 } },
      { slug: "yinhe", name: "银河版", gb: 600, prices: { monthly: 85, quarterly: 229, semiannual: 433, annual: 816 } },
      // 站长 2026-11-13 确认：原稿的 ¥400 / ¥750 / ¥1360 更正为 9 折 / 85 折 / 8 折对应的 ¥405 / ¥765 / ¥1440
      { slug: "yuzhou", name: "宇宙版", gb: 1000, prices: { monthly: 150, quarterly: 405, semiannual: 765, annual: 1440 } },
    ],
    annualLite: [{ slug: "xuesheng", name: "学生版", gb: 50, price: 84, note: "每月自动刷新 50 GB" }],
    oneTime: [{ slug: "buxianshi", name: "不限时套餐", gb: 1000, price: 680, note: "用完可付费重置（¥612）" }],
    custom: [{ slug: "dingzhi", name: "定制套餐", gb: 500, price: 550, note: "独享原生 IP、可选地区、独立带宽，细节以客服报价为准" }],
  },
  {
    id: "dalaoyun",
    src: "src-dalaoyun-material-2026-11-12",
    speed: "unlimited",
    device: "unlimited",
    periodNote: "流量每月重置，未用完不结转；没有半年付",
    tiers: [
      { slug: "chuyun-fuli", name: "初云·福利版", gb: 120, prices: { monthly: 19.99 } },
      { slug: "chuyun-jinjie", name: "初云·进阶版", gb: 150, prices: { monthly: 25 } },
      { slug: "lingyun", name: "凌云·基础版", gb: 300, prices: { monthly: 43, quarterly: 123, annual: 408 } },
      { slug: "yuyun", name: "御云·高级版", gb: 600, prices: { monthly: 73, quarterly: 210, annual: 696 } },
    ],
    annualLite: [{ slug: "huodong", name: "年付活动包", gb: 60, price: 96, note: null }],
    oneTime: [
      { slug: "xianyun-pack", name: "闲云·随心包", gb: 78, price: 99 },
      { slug: "youyun-pack", name: "悠云·长享包", gb: 160, price: 199 },
    ],
    custom: [],
  },
  {
    id: "wavenet",
    src: "src-wavenet-material-2026-11-12",
    speed: null,
    device: "unlimited",
    periodNote: "从购买当日起按月重置，未用完不结转；流量耗尽可复购，支持流量包叠加",
    tiers: [
      { slug: "rukou", name: "入口", gb: 150, prices: { monthly: 30, quarterly: 85.5, semiannual: 162, annual: 306 } },
      { slug: "jinjie", name: "进阶", gb: 400, prices: { monthly: 70, quarterly: 199.5, semiannual: 378, annual: 714 } },
      { slug: "gaoduan", name: "高端", gb: 800, prices: { monthly: 120, quarterly: 342, semiannual: 648, annual: 1224 } },
      { slug: "shangye", name: "商业", gb: 2000, prices: { monthly: 200, quarterly: 570, semiannual: 1080, annual: 2040 }, note: "官方标注 2 TB，按 2000 GB 录入，是否为 2048 GB 待确认" },
    ],
    annualLite: [{ slug: "nianfu-biaozhun", name: "年付标准", gb: 80, price: 119, note: "不适用优惠码" }],
    oneTime: [
      { slug: "pack-180", name: "不限时流量包 180 GB", gb: 180, price: 239 },
      { slug: "pack-450", name: "不限时流量包 450 GB", gb: 450, price: 569 },
      { slug: "pack-900", name: "不限时流量包 900 GB", gb: 900, price: 1099 },
    ],
    custom: [{ slug: "dingzhi", name: "定制线路包", gb: 500, price: 680, note: "仅支持月付" }],
  },
  {
    id: "flyv",
    src: "src-flyv-material-2026-11-12",
    // 季付/半年付/年付价格来自站长提供的官网套餐页截图（2026-11-12），截图同时标注所有套餐不限速、设备不限
    extraSrc: "src-flyv-pricing-screenshots-2026-11-12",
    speed: "unlimited",
    device: "unlimited",
    periodNote: "流量每月重置，未用完不结转；月内用完可购买同档重置包（价格等于月付价）；不限速。两年付/三年付资料仅给出比例，未录入",
    tiers: [
      { slug: "rumen", name: "入门方案", gb: 150, prices: { monthly: 25, quarterly: 71.25, semiannual: 135, annual: 255 } },
      { slug: "jinjie", name: "进阶方案", gb: 380, prices: { monthly: 50, quarterly: 142.5, semiannual: 270, annual: 510 } },
      { slug: "gaoduan", name: "高端方案", gb: 800, prices: { monthly: 110, quarterly: 313.5, semiannual: 594, annual: 1122 } },
      { slug: "shangye", name: "商业方案", gb: 1800, prices: { monthly: 190, quarterly: 541.5, semiannual: 1026, annual: 1938 }, note: "官方标注 1.8 TB，按 1800 GB 录入，待确认" },
    ],
    annualLite: [{ slug: "qingliang", name: "年付标准轻量版", gb: 65, price: 99, note: "不适用优惠码" }],
    oneTime: [
      { slug: "xiao-pack", name: "单次轻量版 · 小流量包", gb: 130, price: 189 },
      { slug: "biaozhun-pack", name: "单次轻量版 · 标准流量包", gb: 380, price: 479 },
      { slug: "jingying-pack", name: "单次轻量版 · 精英流量包", gb: 600, price: 799 },
    ],
    custom: [{ slug: "huangjin", name: "原生 IP · 独享黄金专线", gb: 500, price: 680, device: "unlimited", speed: "unlimited", note: "不适用优惠码" }],
  },
  {
    id: "yinxingren",
    src: "src-yinxingren-material-2026-11-12",
    speed: "unlimited",
    device: "unlimited",
    periodNote: "流量每月重置，未用完不结转；不限速",
    tiers: [
      { slug: "baiyin", name: "白银纪元", gb: 144, prices: { monthly: 24, quarterly: 68.4, semiannual: 129.6, annual: 244.8 } },
      { slug: "huangjin", name: "黄金序列", gb: 360, prices: { monthly: 48, quarterly: 136.8, semiannual: 259.2, annual: 489.6 } },
      { slug: "bojin", name: "铂金至臻", gb: 750, prices: { monthly: 105, quarterly: 299.25, semiannual: 567, annual: 1071 } },
      { slug: "zuanshi", name: "钻石穹顶", gb: 1600, prices: { monthly: 185, quarterly: 527.25, semiannual: 999, annual: 1887 } },
    ],
    annualLite: [{ slug: "xingyao", name: "星耀风暴", gb: 80, price: 109, note: "每 30 天刷新 80 GB" }],
    oneTime: [
      { slug: "xiao-pack", name: "小流量包", gb: 160, price: 229, device: 1 },
      { slug: "biaozhun-pack", name: "标准流量包", gb: 420, price: 549, device: 2 },
      { slug: "jingying-pack", name: "精英流量包", gb: 1000, price: 1199, device: 3 },
    ],
    custom: [{ slug: "wangzhe", name: "王者定制版（独享带宽）", gb: 500, price: 680, note: null }],
  },
];

function base(b, slug, extra) {
  return {
    id: `${b.id}-${slug}`,
    brandId: b.id,
    currency: "CNY",
    dataStatus: DATA_STATUS,
    sourceIds: b.extraSrc ? [b.src, b.extraSrc] : [b.src],
    verifiedAt: VERIFIED_AT,
    updatedAt: UPDATED,
    ...extra,
  };
}

const plans = [];
for (const b of BRANDS) {
  for (const t of b.tiers) {
    for (const cycle of CYCLES) {
      if (t.prices[cycle] === undefined) continue;
      plans.push(
        base(b, `${t.slug}-${cycle}`, {
          name: t.name,
          billingCycle: cycle,
          price: t.prices[cycle],
          trafficGB: t.gb,
          trafficPeriod: "monthly",
          deviceLimit: b.device,
          speedLimitMbps: b.speed,
          validityDays: null,
          tier: "period",
          notes: [t.note, b.periodNote].filter(Boolean).join("；"),
        }),
      );
    }
  }
  for (const a of b.annualLite) {
    plans.push(
      base(b, `${a.slug}-annual`, {
        name: a.name,
        billingCycle: "annual",
        price: a.price,
        trafficGB: a.gb,
        trafficPeriod: "monthly",
        deviceLimit: b.device,
        speedLimitMbps: b.speed,
        validityDays: null,
        tier: "annual_lite",
        notes: a.note ?? null,
      }),
    );
  }
  for (const o of b.oneTime) {
    plans.push(
      base(b, `${o.slug}-one-time`, {
        name: o.name,
        billingCycle: "one_time",
        price: o.price,
        trafficGB: o.gb,
        trafficPeriod: "total",
        deviceLimit: o.device ?? b.device,
        speedLimitMbps: b.speed,
        validityDays: "never",
        tier: "one_time",
        notes: [o.note, "流量不过期，用完为止"].filter(Boolean).join("；"),
      }),
    );
  }
  for (const c of b.custom) {
    plans.push(
      base(b, `${c.slug}-monthly`, {
        name: c.name,
        billingCycle: "monthly",
        price: c.price,
        trafficGB: c.gb,
        trafficPeriod: "monthly",
        // 站长 2026-11-12 确认：各品牌的定制/独享套餐均不限设备
        deviceLimit: c.device ?? b.device,
        speedLimitMbps: c.speed ?? null,
        validityDays: null,
        tier: "custom",
        notes: c.note ?? null,
      }),
    );
  }
}

// 合并写入：只替换本脚本负责的品牌的套餐，保留其他批次（例如 2026-11-13 第二批）的记录
const out = path.join(process.cwd(), "data", "plans.json");
const ownIds = new Set(BRANDS.map((b) => b.id));
const existing = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : [];
const kept = existing.filter((p) => !ownIds.has(p.brandId));
fs.writeFileSync(out, `${JSON.stringify([...plans, ...kept], null, 2)}\n`, "utf8");
console.log(`已生成 ${plans.length} 条套餐记录（保留其他批次 ${kept.length} 条）→ data/plans.json`);
for (const b of BRANDS) console.log(`  ${b.id}: ${plans.filter((p) => p.brandId === b.id).length}`);
