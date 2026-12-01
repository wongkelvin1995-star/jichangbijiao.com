/**
 * 2026-11-13 第二批品牌资料导入（11 个品牌）：
 * 无忧、Firefly、唯兔云、灵猫、全球云、跨界、闪跃、Sogo云、星岛梦、光速云、有一说一。
 *
 * 来源：站长提供的“更新版”资料文档（文件 10–20），以及站长 2026-11-13 的逐项确认：
 *  - 全部标记为已核实（DATA_STATUS / VERIFIED_AT）
 *  - Firefly Nova 季付 / 年付按 9 折 / 8 折规律更正为 ¥405 / ¥1440
 *  - 唯兔云：新推广链接；节点 65 个；不再提供订阅链接，统一使用官方客户端；专业版与节假日限时的年付价按原稿保留
 *  - 灵猫：新推广链接；优惠码 lingmao 新用户 9 折（年付小包不支持）
 *  - 全球云、Sogo云：节点地区只有港台日新美，其他地区需联系客服增加
 *  - 全球云、有一说一：不限设备
 *  - Sogo云：不支持退款；优惠码 SOGO10000 为 8 折，套餐价格按原稿保留
 *  - 星岛梦：2025 年 10 月开始运营；超量150G 季付 ¥75 无折扣属实
 *  - 光速云：新推广链接；套餐名称、流量与各周期价格以官网套餐页为准（站长提供截图，未存档）；优惠码 AMM 8 折；
 *    口径为 10 个地区（不含韩国）；原稿的 1000 GB ¥680 不限时套餐已下架，不录入
 *  - 跨界：跃云 / 凌云 / 无界没有季付价属实
 *  - 传输协议：按站长提供的“公开资料中的协议”表录入（见 PROTOCOLS）
 *  - 支付方式与成立时间：按站长提供的表与年份录入（见 PAYMENTS、FOUNDED）；星岛梦成立时间最终确认为 2025 年 10 月
 *
 *  - 闪跃：全套餐不限设备，周期套餐按月重置
 *  - Firefly、闪跃、Sogo云、光速云：不限速
 *
 *  - 唯兔云、灵猫：支持 Windows、macOS、Android、iOS
 *
 * 品牌级字段已无空缺；仍缺少的是部分品牌的客服渠道，以及全部品牌的测速与编辑评估。
 * 仅给出折扣比例的长周期（两年付、三年付）不换算录入；“34 家中第 N”等站外排名不录入。
 *
 * 合并写入 data/brands.json、data/plans.json、data/sources.json（只替换本批次品牌的记录）。
 * 运行：node scripts/imports/2026-11-13-brand-batch2.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DATE = "2026-11-13";
const DATA_STATUS = "verified";
const VERIFIED_AT = "2026-11-13";
const CYCLES = ["monthly", "quarterly", "semiannual", "annual", "biennial", "triennial"];
const FOUR = { windows: true, macos: true, ios: true, android: true };

const CLAIM_NOTE = "以上为品牌自述，未经本站实测；速度、稳定性与流媒体 / AI 可用性以实测为准。";
const PROMO_NOTE = "在结算页优惠码栏填写，实付金额以结算页显示为准";

// 传输协议：站长 2026-11-13 提供的“公开资料中的协议”表（原表的补充说明写入 note）
const PROTOCOLS = {
  wuyou: { list: ["VLESS", "Trojan", "Hysteria2"], note: "据公开资料" },
  firefly: { list: ["VLESS"], note: "据公开资料；另有 Shadowsocks、Trojan 说法" },
  weituyun: { list: ["VLESS", "Shadowsocks"], note: "据公开资料" },
  lingmao: { list: ["Shadowsocks", "VLESS"], note: "据公开资料；不同资料说法不一" },
  quanqiuyun: { list: ["VLESS", "Shadowsocks"], note: "据公开资料" },
  kuajie: { list: ["VLESS", "Trojan", "Shadowsocks"], note: "据品牌展示页" },
  shanyue: { list: ["VLESS"], note: "据公开资料；另有 Shadowsocks、Trojan 说法" },
  sogoyun: { list: ["VLESS", "Shadowsocks"], note: "据公开资料；部分资料另列 Trojan" },
  xingdaomeng: { list: ["Shadowsocks"], note: "据公开资料；部分资料另列 Trojan、VLESS" },
  guangsuyun: { list: ["VLESS", "Shadowsocks"], note: "据公开资料" },
  u1s1: { list: ["Shadowsocks", "VLESS"], note: "据公开资料；部分资料另列 Trojan" },
};

// 支付方式：站长 2026-11-13 提供的“支付方式（资料记载）”表（原表的补充说明写入 note）
const ALL_THREE = ["支付宝", "微信", "USDT"];
const PAYMENTS = {
  wuyou: { list: [...ALL_THREE] },
  firefly: { list: ["支付宝", "USDT"], note: "是否支持微信支付，资料说法不一" },
  weituyun: { list: [...ALL_THREE] },
  lingmao: { list: ["支付宝", "微信"], note: "另有资料记载支持 USDT" },
  quanqiuyun: { list: [...ALL_THREE] },
  kuajie: { list: ["支付宝", "微信"], note: "另有资料记载支持 USDT" },
  shanyue: { list: [...ALL_THREE] },
  sogoyun: { list: [...ALL_THREE] },
  xingdaomeng: { list: [...ALL_THREE] },
  guangsuyun: { list: [...ALL_THREE] },
  u1s1: { list: [...ALL_THREE] },
};

// 成立时间：站长 2026-11-13 提供的创立年份。
// 星岛梦不在此表：站长最终确认为 2025 年 10 月（年份列表中的“2020 年”不采用），见品牌条目的 founded 字段。
const FOUNDED = {
  wuyou: "2026",
  firefly: "2026",
  weituyun: "2025",
  lingmao: "2026",
  quanqiuyun: "2026",
  kuajie: "2023",
  shanyue: "2026",
  sogoyun: "2026",
  guangsuyun: "2020",
  u1s1: "2023",
};

const BRANDS = [
  {
    brand: {
      id: "wuyou",
      slug: "wuyou",
      // 站长 2026-11-13 要求改名为“无忧连接”；原名“无忧”与资料文档里的“无忧链接”保留为别名，方便搜索
      name: "无忧连接",
      nameEn: null,
      aliases: ["无忧", "无忧链接", "无忧机场"],
      summary: "低门槛入门机场，主打跨境电商与 TikTok，IPLC 专线、全线 1x 倍率、不限设备，覆盖香港、台湾、日本、新加坡、美国等地区共 50+ 节点，周期套餐月付 ¥19 起（100 GB），另有 ¥79/年的 MINI 小包。",
      purchaseUrl: "https://wep01.worryfreeaff.com/#/?code=HgKiCWFk",
      founded: null,
      protocols: null,
      lineTypes: ["IPLC 专线"],
      regions: ["HK", "TW", "JP", "SG", "US"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: null,
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR },
        subscriptionFormats: [],
        subscriptionPolicy: "not_provided",
        note: "2026 年 10 月起新订单只能使用官方客户端，不提供订阅链接（老用户原有订阅不受影响），不支持导入 Clash、小火箭等。",
      },
      support: { channels: ["在线客服"], responseNote: "7×24 小时在线，夜间由 AI 客服值守", refundNote: "依实际订单条件处理，具体以客服答复为准", trialNote: null },
      paymentMethods: null,
      officialClaims: {
        positioning: "低门槛入门机场，月付 ¥19 起，年付 MINI 只要 ¥79，主打跨境电商与 TikTok",
        highlights: ["门槛低、全线节点无倍率、不限设备", "支持 TikTok 跨区直连与直播", "另有东南亚、欧美地区节点"],
        audiences: ["预算有限想先试一个月的人", "跨境电商与 TikTok 用户", "需要备用机场的人"],
        streaming: ["Netflix", "Disney+", "YouTube", "TikTok"],
        ai: ["ChatGPT", "Gemini"],
        speedPolicy: "所有套餐不限速；周期套餐流量每月重置，未用完不结转；全线节点 1x 倍率",
        note: CLAIM_NOTE,
      },
      promo: { code: "wuyou666", discount: "8 折", appliesTo: null, excludes: "MINI 链接", limits: null, note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "流量每月重置，未用完不结转；不限速；没有半年付",
      tiers: [
        { slug: "shuxin", name: "舒心链接", gb: 100, prices: { monthly: 19, quarterly: 51, annual: 182 } },
        { slug: "shengxin", name: "省心链接", gb: 200, prices: { monthly: 33, quarterly: 89, annual: 316 } },
        { slug: "suixin", name: "随心链接", gb: 500, prices: { monthly: 77, quarterly: 207, annual: 739 } },
        { slug: "wangyou", name: "忘忧链接", gb: 1000, prices: { monthly: 117, quarterly: 315, annual: 1123 } },
      ],
      annualLite: [{ slug: "mini", name: "MINI 链接", gb: 40, price: 79, note: "不适用优惠码" }],
      oneTime: [
        { slug: "pack-100", name: "100G 永久不限时", gb: 100, price: 108 },
        { slug: "pack-300", name: "300G 永久不限时", gb: 300, price: 298 },
      ],
      custom: [],
    },
  },
  {
    brand: {
      id: "firefly",
      slug: "firefly",
      name: "Firefly",
      nameEn: "Firefly",
      aliases: ["Firefly 机场", "飞为", "Firefly 飞为"],
      summary: "IPLC 专线入门机场，品牌主打低延迟与晚高峰稳定，覆盖香港、台湾、日本、新加坡、美国 5 个地区共 50+ 节点，不限设备，周期套餐月付 ¥25 起（150 GB），另有 ¥96/年小包与 100 GB 不限时包。",
      purchaseUrl: "https://vip02.fireflyaff.com/#/?code=ChuJcdvd",
      founded: null,
      protocols: null,
      lineTypes: ["IPLC 专线"],
      regions: ["HK", "TW", "JP", "SG", "US"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: null,
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR },
        subscriptionFormats: [],
        subscriptionPolicy: "not_provided",
        note: "2026 年 10 月起新订单只能使用官方客户端，不提供订阅链接，不支持导入 Clash、小火箭等；系统要求 Windows 10+、macOS 10.15+、Android 5.0+、iOS 12.0+。",
      },
      support: { channels: ["在线客服"], responseNote: "7×24 小时在线，夜间由 AI 客服值守", refundNote: "通过工单申请，具体条件以客服答复为准", trialNote: null },
      paymentMethods: null,
      officialClaims: {
        positioning: "IPLC 专线入门机场，月付 ¥25 含 150 GB，主打低延迟与晚高峰稳定",
        highlights: ["低延迟、晚高峰稳定", "原生 IP", "多平台自研客户端"],
        audiences: ["常用 AI 办公或深夜追剧的人", "多设备用户", "用量不大想年付的人"],
        streaming: ["YouTube", "Netflix", "Disney+", "HBO"],
        ai: ["ChatGPT", "Gemini", "Meta AI"],
        speedPolicy: "所有套餐不限速；周期套餐流量每月重置，未用完不结转",
        note: CLAIM_NOTE,
      },
      promo: { code: "firefly", discount: "8 折", appliesTo: "Lite、Plus、Blaze、Nova", excludes: "年付版", limits: "新用户专享", note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "流量每月重置，未用完不结转；不限速；没有半年付",
      tiers: [
        { slug: "lite", name: "Lite", gb: 150, prices: { monthly: 25, quarterly: 67, annual: 240 } },
        { slug: "plus", name: "Plus", gb: 300, prices: { monthly: 45, quarterly: 121, annual: 432 } },
        { slug: "blaze", name: "Blaze", gb: 600, prices: { monthly: 85, quarterly: 229, annual: 816 } },
        // 站长 2026-11-13 确认：原稿的季付 ¥400 / 年付 ¥1360 更正为 9 折 / 8 折对应的 ¥405 / ¥1440
        { slug: "nova", name: "Nova", gb: 1000, prices: { monthly: 150, quarterly: 405, annual: 1440 } },
      ],
      annualLite: [{ slug: "nianfu", name: "年付版", gb: 60, price: 96, note: "不适用优惠码" }],
      oneTime: [{ slug: "pack-100", name: "不限时套餐", gb: 100, price: 100 }],
      custom: [],
    },
  },
  {
    brand: {
      id: "weituyun",
      slug: "weituyun",
      name: "唯兔云",
      nameEn: "OnlyRabbit",
      aliases: ["V2云", "V2 云", "OnlyRabbit", "唯兔"],
      summary: "低价入门、多地区节点的专线机场，全 IPLC 专线（年付加强专线为 IEPL，另有备用直连节点），全节点 1x 倍率、不限设备，共 65 个节点，周期套餐月付 ¥19.9 起（150 GB）；统一使用官方客户端，不提供订阅链接。",
      purchaseUrl: "https://fast.v2yunvipaff.com/#/?code=FaBNJxg7",
      founded: null,
      protocols: null,
      lineTypes: ["IPLC 专线（全节点）", "IEPL 专线（年付加强专线）", "直连（备用节点）"],
      regions: ["HK", "TW", "JP", "SG", "MY", "US", "EU", "TH", "PH", "IN"],
      nodeCount: 65,
      nodeCountPlus: false,
      nodesByRegion: { HK: 20, TW: 10, JP: 10, SG: 10, US: 10, MY: 2, EU: 3 },
      deviceLimit: "unlimited",
      clients: {
        // 站长 2026-11-13 确认：支持 Windows、macOS、Android、iOS
        platforms: { ...FOUR },
        subscriptionFormats: [],
        subscriptionPolicy: "not_provided",
        note: "已不再提供订阅链接，统一使用官方客户端，账号登录即可连接。",
      },
      support: { channels: ["在线客服"], responseNote: "全天在线", refundNote: "依实际订单处理，不公布固定比例和期限", trialNote: null },
      paymentMethods: null,
      officialClaims: {
        positioning: "低价入门、多地区节点的专线机场，月付 ¥19.9 起含 150 GB",
        highlights: ["价格低、档位多", "其他地区可找客服加开", "原生 IP", "长周期：年付 8 折、两年付 7 折、三年付 6 折"],
        audiences: ["看重每 GB 单价的人", "预算有限的人", "个人家庭或小团队"],
        streaming: ["Netflix", "Hulu", "HBO", "Disney+", "HUGO"],
        ai: ["ChatGPT", "Gemini"],
        speedPolicy: "所有套餐不限速；周期套餐流量每月重置不结转；全节点 1x 倍率",
        note: `${CLAIM_NOTE} 欧洲 3 个节点为英国、德国、法国各 1 个。`,
      },
      promo: { code: "rabbit", discount: "9 折", appliesTo: "普通版、进阶版、专业版、至尊版", excludes: "年付版限量款、年付加强专线", limits: "新用户专享", note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "流量每月重置，未用完不结转；不限速",
      tiers: [
        { slug: "putong", name: "普通版", gb: 150, prices: { monthly: 19.9, quarterly: 53.9, semiannual: 101.9, annual: 191.9 } },
        { slug: "jinjie", name: "进阶版", gb: 200, prices: { monthly: 29.9, quarterly: 80.9, semiannual: 152.9, annual: 286.9 } },
        { slug: "zhuanye", name: "专业版", gb: 500, prices: { monthly: 59.9, quarterly: 161.9, semiannual: 305.9, annual: 547.9 } },
        { slug: "zhizun", name: "至尊版", gb: 1000, prices: { monthly: 119.9, quarterly: 323.9, semiannual: 611.9, annual: 1150.9 } },
        { slug: "jiejiari", name: "节假日限时", gb: 100, prices: { monthly: 14.9, quarterly: 40.9, semiannual: 75.9, annual: 149.9 }, note: "限时开放" },
      ],
      annualLite: [
        { slug: "xianliang", name: "年付版限量款（全 IPLC 专线）", gb: 45, price: 79.9, note: "不适用优惠码" },
        { slug: "jiaqiang", name: "年付加强专线（IEPL）", gb: 75, price: 120, note: "IEPL 专线；不适用优惠码" },
      ],
      oneTime: [
        { slug: "pack-100", name: "永久不限时 100 GB", gb: 100, price: 100 },
        { slug: "pack-200", name: "永久不限时 200 GB", gb: 200, price: 160 },
        { slug: "pack-500", name: "永久不限时 500 GB", gb: 500, price: 340, note: "续费重置 9 折" },
      ],
      custom: [],
    },
  },
  {
    brand: {
      id: "lingmao",
      slug: "lingmao",
      name: "灵猫",
      nameEn: null,
      aliases: ["灵猫网络", "CivetNet"],
      summary: "全 IPLC 专线、不限设备的机场，覆盖香港、台湾、日本、新加坡、美国 5 个地区共 50+ 节点，周期套餐 Small 150 GB 月付 ¥25、Big 300 GB 月付 ¥45，年付小包 ¥85/年，另有 ¥999/月的直播电商定制线路。",
      purchaseUrl: "https://vip02.civetaff.com/#/?code=tNz5xmfd",
      founded: null,
      protocols: null,
      lineTypes: ["IPLC 专线（全节点）"],
      regions: ["HK", "TW", "JP", "SG", "US"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: null,
      deviceLimit: "unlimited",
      clients: {
        // 站长 2026-11-13 确认：支持 Windows、macOS、Android、iOS
        platforms: { ...FOUR },
        subscriptionFormats: [],
        subscriptionPolicy: "not_provided",
        note: "2026 年 10 月起新订单只能使用官方客户端，不提供订阅链接，不支持导入 Clash、小火箭等。",
      },
      support: { channels: ["在线客服", "工单"], responseNote: "全天在线；增加节点需提交工单", refundNote: "未公布正式退款条款，需咨询客服", trialNote: null },
      paymentMethods: null,
      officialClaims: {
        positioning: "全 IPLC 专线、不限设备，年付性价比高",
        highlights: ["年付 Big 每 GB 约 ¥0.082", "流量用完可购买加油包", "增加节点需提交工单"],
        audiences: ["愿意年付的长期用户", "多设备用户", "需要直播电商定制线路的人"],
        streaming: ["Netflix", "Hulu", "HBO", "Disney+", "HUGO"],
        ai: ["ChatGPT", "Gemini"],
        speedPolicy: "不限速，最大带宽 1000 Mbps；按订单日每月自动重置流量；全节点 1x 倍率",
        note: CLAIM_NOTE,
      },
      promo: { code: "lingmao", discount: "9 折", appliesTo: "Small、Big", excludes: "年付小包", limits: "新用户专享", note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "按订单日每月自动重置流量；不限速（最大带宽 1000 Mbps）；没有半年付",
      tiers: [
        { slug: "small", name: "Small", gb: 150, prices: { monthly: 25, quarterly: 65, annual: 195 } },
        { slug: "big", name: "Big", gb: 300, prices: { monthly: 45, quarterly: 125, annual: 295 } },
      ],
      annualLite: [{ slug: "xiaobao", name: "年付小包", gb: 45, price: 85, note: "不适用优惠码" }],
      oneTime: [],
      custom: [{ slug: "dingzhi", name: "大流量定制（直播、电商专线）", gb: null, price: 999, note: "流量与细节以客服报价为准" }],
    },
  },
  {
    brand: {
      id: "quanqiuyun",
      slug: "quanqiuyun",
      name: "全球云",
      nameEn: null,
      aliases: ["全球云机场"],
      summary: "大流量机场，BGP 智能优化 + 专线出口（轻量版为全 IPLC 专线），全节点 1x 倍率、不限设备，节点位于香港、台湾、日本、新加坡、美国共 60+ 个（其他地区需联系客服增加），周期套餐月付 ¥20 起（120 GB），顶档每月 1500 GB，另有不限时流量包与独享专线。",
      purchaseUrl: "https://sswdh.gcvipaff.com/#/?code=po8R1Rnl",
      founded: null,
      protocols: null,
      lineTypes: ["BGP 智能优化", "专线出口", "IPLC 专线（轻量版）"],
      regions: ["HK", "TW", "JP", "SG", "US"],
      nodeCount: 60,
      nodeCountPlus: true,
      nodesByRegion: { HK: 20, TW: 10, JP: 10, SG: 10, US: 10 },
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR, router: true },
        subscriptionFormats: [],
        subscriptionPolicy: "not_recommended",
        note: "官方客户端账号登录即可连接；官方不推荐使用订阅链接与第三方客户端（Clash、小火箭等）。",
      },
      // 客服渠道：站长 2026-11-13 提交，并确认为实际情况
      support: { channels: ["工单", "Telegram"], responseNote: "7×24 小时", refundNote: "第三方资料称首单 24 小时内可按未用流量折算申请退款，以客服答复为准", trialNote: null },
      paymentMethods: ["支付宝", "微信", "USDT"],
      officialClaims: {
        positioning: "节点规模大的大流量机场，入门月付 ¥20 含 120 GB，顶档每月 1500 GB",
        highlights: ["节点位于香港、台湾、日本、新加坡、美国；其他地区需联系客服增加", "长周期：季付 9 折、半年付 85 折、年付 8 折、两年付 7 折、三年付 6 折", "独享私人专线节点可选"],
        audiences: ["流量需求大的人", "需要独享 IP 的人", "多设备用户"],
        streaming: ["Netflix", "Hulu", "HBO", "Disney+", "DAZN"],
        ai: ["ChatGPT", "Claude"],
        speedPolicy: "所有套餐不限速；未用完的流量不结转；全节点 1x 倍率",
        note: CLAIM_NOTE,
      },
      promo: { code: "qq88", discount: "8 折", appliesTo: null, excludes: "独享私人专线节点", limits: null, note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "未用完的流量不结转；不限速。两年付 7 折、三年付 6 折仅给出比例，未录入",
      tiers: [
        { slug: "rumen", name: "入门方案", gb: 120, prices: { monthly: 20, quarterly: 54, semiannual: 102, annual: 192 } },
        { slug: "jinjie", name: "进阶方案", gb: 300, prices: { monthly: 40, quarterly: 108, semiannual: 204, annual: 384 } },
        { slug: "gaoduan", name: "高端方案", gb: 700, prices: { monthly: 100, quarterly: 270, semiannual: 510, annual: 960 } },
        { slug: "shangye", name: "商业方案", gb: 1500, prices: { monthly: 180, quarterly: 486, semiannual: 918, annual: 1728 } },
      ],
      annualLite: [{ slug: "qingliang", name: "轻量版（全 IPLC 专线）", gb: 59, price: 99, note: "IPLC 专线" }],
      oneTime: [
        { slug: "pack-100", name: "不限时轻量包", gb: 100, price: 100 },
        { slug: "pack-400", name: "不限时标准包", gb: 400, price: 360 },
        { slug: "pack-800", name: "不限时大容量包", gb: 800, price: 700 },
      ],
      custom: [{ slug: "dingzhi", name: "独享私人专线节点", gb: 500, price: 680, note: "独立带宽、独立公网 IP，约 2–3 个工作日交付；不适用优惠码" }],
    },
  },
  {
    brand: {
      id: "kuajie",
      slug: "kuajie",
      name: "跨界",
      nameEn: null,
      aliases: ["跨界云", "跨界机场"],
      summary: "大流量 IPLC 专线机场，所有节点 1x 倍率、不限设备，覆盖香港、台湾、日本、新加坡、美国 5 个地区共 50+ 节点，周期套餐月付 ¥20 起（120 GB），顶档每月 1800 GB 月付 ¥130，另有 ¥96/年小包。",
      purchaseUrl: "https://vip02.kuajieaff.com/#/?code=tpRqrYXx",
      founded: null,
      protocols: null,
      lineTypes: ["IPLC 专线"],
      regions: ["HK", "TW", "JP", "SG", "US"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: null,
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR },
        subscriptionFormats: [],
        subscriptionPolicy: "not_recommended",
        note: "官方客户端账号登录即可连接；官方不推荐使用订阅链接与第三方客户端。系统要求 Windows 10+、macOS 10.15+、iOS 12.0+、Android 5.0+。",
      },
      support: { channels: ["在线客服"], responseNote: null, refundNote: "可通过工单申请，是否通过取决于客服答复", trialNote: null },
      paymentMethods: ["微信", "支付宝"],
      officialClaims: {
        positioning: "大流量机场，顶档每月 1800 GB 只要 ¥130，入门 ¥20 含 120 GB",
        highlights: ["每 GB 单价低", "所有节点 1x 倍率", "不限登录设备数"],
        audiences: ["流量用得多的人", "多设备用户", "想先小额试用的人"],
        streaming: ["Netflix", "Hulu", "HBO", "Disney+", "DAZN"],
        ai: ["ChatGPT", "Gemini", "Claude"],
        speedPolicy: "所有套餐不限速；从购买日起算每月流量",
        note: CLAIM_NOTE,
      },
      promo: { code: "kuajie", discount: "8 折", appliesTo: null, excludes: null, limits: "新用户专享", note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      // 资料只列出月付、季付（仅轻云）、年付价格，没有写明“没有半年付”，因此不作此断言
      periodNote: "从购买日起算每月流量；不限速",
      tiers: [
        { slug: "lite", name: "轻云 Lite", gb: 120, prices: { monthly: 20, quarterly: 54, annual: 192 } },
        // 站长 2026-11-13 确认：以下三档没有季付
        { slug: "leap", name: "跃云 Leap", gb: 330, prices: { monthly: 40, annual: 384 }, note: "没有季付" },
        { slug: "soar", name: "凌云 Soar", gb: 830, prices: { monthly: 90, annual: 864 }, note: "没有季付" },
        { slug: "infinity", name: "无界 Infinity", gb: 1800, prices: { monthly: 130, annual: 1248 }, note: "没有季付" },
      ],
      annualLite: [{ slug: "nianfu", name: "跨界年付版", gb: 60, price: 96, note: null }],
      oneTime: [],
      custom: [],
    },
  },
  {
    brand: {
      id: "shanyue",
      slug: "shanyue",
      name: "闪跃",
      nameEn: "FlashLeap",
      aliases: ["FlashLeap", "闪跃机场"],
      summary: "纯 IPLC 专线机场，品牌主打晚高峰稳定，不限设备、不限速，覆盖香港、台湾、日本、新加坡、美国 5 个地区共 50+ 节点，周期套餐月付 ¥24 起（150 GB），另有 ¥96/年小包。",
      purchaseUrl: "https://vip02.flashleapaff.com/#/?code=mS7mSSyk",
      founded: null,
      protocols: null,
      lineTypes: ["IPLC 专线（全节点）"],
      regions: ["HK", "TW", "JP", "SG", "US"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: null,
      // 站长 2026-11-13 确认：全套餐不限设备
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR, linux: true },
        subscriptionFormats: [],
        subscriptionPolicy: "not_recommended",
        note: "官方客户端账号登录即可连接；官方不推荐使用订阅链接与第三方客户端。",
      },
      // 客服渠道：站长 2026-11-13 提交，并确认为实际情况
      support: { channels: ["在线客服", "工单"], responseNote: "工单 24 小时内回复", refundNote: "可通过工单申请，具体条件以客服答复为准", trialNote: null },
      paymentMethods: null,
      officialClaims: {
        positioning: "纯 IPLC 专线机场，主打晚高峰稳定，入门档约 ¥0.16/GB",
        highlights: ["IPLC 专线、晚高峰稳定、单价低", "原生 IP"],
        audiences: ["长期高频使用 AI 或追剧的人", "在意 IPLC 线路的人", "想一年付一次的人"],
        streaming: ["Netflix", "Disney+", "HBO"],
        ai: ["ChatGPT", "Claude", "Gemini"],
        speedPolicy: "所有套餐不限速；周期套餐流量按月重置；全套餐不限设备",
        note: CLAIM_NOTE,
      },
      promo: { code: "shanyue", discount: "8 折", appliesTo: "闪动、飞跃、瞬移、跃迁", excludes: "闪跃年付版", limits: null, note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      // 资料只列出月付、季付、年付价格，没有写明“没有半年付”，因此不作此断言
      periodNote: "周期套餐流量按月重置；不限速",
      tiers: [
        { slug: "flicker", name: "闪动 Flicker", gb: 150, prices: { monthly: 24, quarterly: 64, annual: 230 } },
        { slug: "leap", name: "飞跃 Leap", gb: 300, prices: { monthly: 44, quarterly: 118, annual: 422 } },
        { slug: "teleport", name: "瞬移 Teleport", gb: 600, prices: { monthly: 84, quarterly: 226, annual: 806 } },
        { slug: "warp", name: "跃迁 Warp", gb: 1000, prices: { monthly: 134, quarterly: 369, annual: 1315 } },
      ],
      annualLite: [{ slug: "nianfu", name: "闪跃年付版", gb: 60, price: 96, note: "不适用优惠码" }],
      oneTime: [],
      custom: [],
    },
  },
  {
    brand: {
      id: "sogoyun",
      slug: "sogoyun",
      name: "Sogo云",
      nameEn: "SOGO Cloud",
      aliases: ["Sogo 云", "SOGO Cloud", "Sogo"],
      summary: "IEPL 专线 + 三网 BGP 优化的机场，全节点 1x 倍率、不限设备，节点位于香港、台湾、日本、新加坡、美国共 55 个（其他地区需联系客服增加），周期套餐月付 ¥25 起（150 GB），另有 ¥98/年小包与 4 档不限时流量包；只能使用自研官方客户端。",
      purchaseUrl: "https://wzjc.sogoyunaff.cc/#/?code=EJx2Kerr",
      founded: null,
      protocols: null,
      lineTypes: ["IEPL 专线", "三网 BGP 优化"],
      regions: ["HK", "TW", "JP", "SG", "US"],
      nodeCount: 55,
      nodeCountPlus: false,
      nodesByRegion: { HK: 20, TW: 5, JP: 10, SG: 10, US: 10 },
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR, router: true },
        subscriptionFormats: [],
        subscriptionPolicy: "not_provided",
        note: "不提供订阅链接，只能使用自研官方客户端，不支持导入 Clash、小火箭等；支持主流软路由。",
      },
      // 客服渠道：站长 2026-11-13 提交，并确认为实际情况
      support: { channels: ["工单"], responseNote: null, refundNote: "不支持退款", trialNote: "无免费试用" },
      paymentMethods: null,
      officialClaims: {
        positioning: "IEPL 专线机场，入门 ¥25 含 150 GB，另有 4 档不限时流量包",
        highlights: ["IEPL 专线 + 三网 BGP 优化", "全节点 1x 倍率", "4 档不限时流量包", "节点位于香港、台湾、日本、新加坡、美国；其他地区需联系客服增加"],
        audiences: ["多设备用户", "偶尔使用的人"],
        streaming: ["Netflix", "Disney+", "HBO Max", "Hulu", "YouTube Premium"],
        ai: ["ChatGPT", "Claude", "Midjourney"],
        speedPolicy: "所有套餐不限速；每 30 天刷新流量；全节点 1x 倍率",
        note: CLAIM_NOTE,
      },
      // 站长 2026-11-13 确认：优惠码折扣为 8 折（原稿写 9 折）；套餐价格按原稿保留
      promo: { code: "SOGO10000", discount: "8 折", appliesTo: null, excludes: null, limits: null, note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "每 30 天刷新流量；不限速",
      tiers: [
        { slug: "jichu", name: "基础版", gb: 150, prices: { monthly: 25, quarterly: 65, semiannual: 120, annual: 250 } },
        { slug: "youxuan", name: "优选版", gb: 350, prices: { monthly: 45, quarterly: 125, semiannual: 245, annual: 485 } },
        { slug: "qianghua", name: "强化版", gb: 550, prices: { monthly: 80, quarterly: 230, semiannual: 450, annual: 850 } },
        { slug: "dingpei", name: "顶配版", gb: 1100, prices: { monthly: 150, quarterly: 440, semiannual: 870, annual: 1750 } },
      ],
      annualLite: [{ slug: "xiaobao", name: "小包·年付版", gb: 60, price: 98, note: null }],
      oneTime: [
        { slug: "pack-120", name: "基础餐不限时版", gb: 120, price: 120 },
        { slug: "pack-250", name: "优选餐不限时版", gb: 250, price: 220 },
        { slug: "pack-500", name: "强化餐不限时版", gb: 500, price: 450 },
        { slug: "pack-1000", name: "至尊餐不限时版", gb: 1000, price: 850 },
      ],
      custom: [],
    },
  },
  {
    brand: {
      id: "xingdaomeng",
      slug: "xingdaomeng",
      name: "星岛梦",
      nameEn: "StarDream",
      aliases: ["StarDream", "星岛梦机场"],
      summary: "2025 年 10 月开始运营的 IEPL / IPLC 专线机场，套餐形式丰富，全节点 1x 倍率、不限设备，共 50+ 节点，周期套餐月付 ¥25 起（150 GB），另有 ¥96/年小包、永久不限时流量包与定制套餐。",
      purchaseUrl: "https://kfccbb.xingdaomeng.com/#/?code=8OfXD5OF",
      founded: "2025-10",
      protocols: null,
      lineTypes: ["IEPL / IPLC 专线"],
      regions: ["HK", "TW", "JP", "SG", "US", "MY", "EU", "TR", "TH", "BR", "PH"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: { HK: 20, TW: 5, JP: 10, SG: 10, US: 10 },
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR },
        subscriptionFormats: [],
        subscriptionPolicy: "not_recommended",
        note: "官方客户端账号登录即可连接；官方不推荐使用订阅链接与第三方客户端。电脑、手机、路由器可同时在线。",
      },
      // 客服渠道：站长 2026-11-13 提交，并确认为实际情况
      support: { channels: ["在线客服", "工单"], responseNote: "全天在线", refundNote: "按订单及套餐条款执行，无固定无理由退款承诺", trialNote: null },
      paymentMethods: null,
      officialClaims: {
        positioning: "套餐形式丰富、节点地区多的专线机场，入门 ¥25 含 150 GB",
        highlights: ["全节点 1x 倍率，晚高峰不降速", "有永久流量包", "单节点峰值 2.5 Gbps", "原生 IP", "长周期：两年付 7 折、三年付 6 折"],
        audiences: ["学生", "多设备家庭或小团队", "需要多地区出口的人", "偶尔使用的人"],
        streaming: ["Netflix", "Disney+", "HBO Max", "YouTube", "Spotify", "Hulu", "TikTok"],
        ai: ["ChatGPT", "Copilot", "Gemini"],
        speedPolicy: "每 30 天自动刷新流量；晚高峰不降速，单节点峰值至 2.5 Gbps",
        note: CLAIM_NOTE,
      },
      promo: { code: "nmw888", discount: "9 折", appliesTo: null, excludes: "贴心小包", limits: "新用户专享", note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "每 30 天自动刷新流量；晚高峰不降速",
      tiers: [
        // 站长 2026-11-13 确认：超量150G 季付 ¥75 无折扣属实
        { slug: "chaoliang-150", name: "超量150G", gb: 150, prices: { monthly: 25, quarterly: 75, semiannual: 135, annual: 240 } },
        { slug: "jinjie-300", name: "进阶300G", gb: 300, prices: { monthly: 50, quarterly: 145, semiannual: 270, annual: 480 } },
        { slug: "shanguang-500", name: "闪光500G", gb: 500, prices: { monthly: 70, quarterly: 195, semiannual: 385, annual: 699 } },
        { slug: "qijian-1t", name: "旗舰1T版", gb: 1000, prices: { monthly: 130, quarterly: 370, semiannual: 699, annual: 1249 } },
      ],
      annualLite: [{ slug: "tiexin", name: "贴心小包（全 IPLC 专线）", gb: 60, price: 96, note: "IPLC 专线；不适用优惠码" }],
      oneTime: [
        { slug: "pack-100", name: "永久不限时 100", gb: 100, price: 100 },
        { slug: "pack-300", name: "永久不限时 300", gb: 300, price: 300 },
        { slug: "pack-1000", name: "永久不限时 1TB", gb: 1000, price: 600, note: "续费 9 折" },
      ],
      custom: [{ slug: "dingzhi", name: "定制套餐", gb: 500, price: 680, note: "细节以客服报价为准" }],
    },
  },
  {
    brand: {
      id: "guangsuyun",
      slug: "guangsuyun",
      name: "光速云",
      nameEn: "LightSpeed",
      aliases: ["LightSpeed", "光速云机场"],
      summary: "专线机场（月付套餐 IEPL 专线，轻量版 IPLC 专线），覆盖 10 个地区共 50+ 节点，不限设备，周期套餐月付 ¥25 起（168 GB），另有 ¥99/年小包、一次性流量包与美国原生家宽 IP 定制套餐。",
      purchaseUrl: "https://mdlky.gsyaff.com/#/?code=sRU847Vn",
      founded: null,
      protocols: null,
      lineTypes: ["IEPL 专线（月付套餐）", "IPLC 专线（轻量版）"],
      // 站长 2026-11-13 确认：口径为 10 个地区，不含韩国（欧洲 = 英国、法国、德国）
      regions: ["HK", "TW", "JP", "SG", "US", "MY", "EU", "TR", "TH", "BR"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: { HK: 20, JP: 10, SG: 10, US: 10, TW: 5 },
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR, linux: true },
        subscriptionFormats: [],
        subscriptionPolicy: "not_recommended",
        note: "官方客户端账号登录即可连接；官方不推荐使用订阅链接与第三方客户端。",
      },
      // 客服渠道：站长 2026-11-13 提交，并确认为实际情况
      support: { channels: ["工单", "Telegram"], responseNote: "7×24 小时运维支持", refundNote: "特殊商品不支持退款", trialNote: "无免费试用" },
      paymentMethods: null,
      officialClaims: {
        positioning: "覆盖 10 个地区的专线机场，入门 ¥25 含 168 GB",
        highlights: ["覆盖 10 个地区", "有美国原生家宽 IP 定制", "原生 IP", "单节点最高 2.5 Gbps"],
        audiences: ["看重每 GB 单价的人", "需要多出口地区的人", "需要固定 IP 的人"],
        streaming: ["YouTube", "Netflix", "Disney+", "Hulu", "HBO", "TikTok"],
        ai: ["ChatGPT", "Gemini"],
        speedPolicy: "所有套餐不限速；每 30 天自动刷新流量；单节点最高 2.5 Gbps",
        note: CLAIM_NOTE,
      },
      promo: { code: "AMM", discount: "8 折", appliesTo: null, excludes: null, limits: null, note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "每 30 天自动刷新流量；不限速",
      // 套餐名称、流量与各周期价格以官网套餐页为准（站长 2026-11-13 提供截图，未存档）
      extraSrc: "src-guangsuyun-pricing-2026-11-13",
      tiers: [
        { slug: "jisu", name: "极速A版", gb: 168, prices: { monthly: 25, quarterly: 74, semiannual: 94, annual: 179 } },
        { slug: "liuguang", name: "流光C版", gb: 268, prices: { monthly: 34, quarterly: 96, semiannual: 147, annual: 249 } },
        { slug: "liangzi", name: "量子B版", gb: 568, prices: { monthly: 68, quarterly: 198, semiannual: 375, annual: 667 } },
        { slug: "wujie", name: "无界A版", gb: 938, prices: { monthly: 138, quarterly: 398, semiannual: 567, annual: 998 } },
      ],
      annualLite: [{ slug: "qingliang", name: "轻量B版", gb: 69, price: 99, note: "IPLC 专线" }],
      // 原稿中的“不限时套餐 1000 GB ¥680”已下架（站长 2026-11-13 确认），不再录入
      oneTime: [{ slug: "pack-147", name: "致敬斯诺克147永久C套餐", gb: 247, price: 147 }],
      custom: [{ slug: "dingzhi", name: "定制套餐（美国原生家宽 IP，全 IPLC 专线接入）", gb: 500, price: 680, note: null }],
    },
    extraSources: [
      {
        id: "src-guangsuyun-pricing-2026-11-13",
        type: "official_site",
        title: "光速云官网套餐页价格（2026-11-13）",
        url: null,
        capturedAt: DATE,
        note: "各套餐的流量与月付、季付、半年付、年付价格。",
        evidencePath: null,
      },
    ],
  },
  {
    brand: {
      id: "u1s1",
      slug: "u1s1",
      name: "有一说一",
      nameEn: "U1S1",
      aliases: ["U1S1", "有一说一机场"],
      summary: "大流量档位的专线机场，BGP 三网智能优化 + IEPL 专线出口，不限设备，覆盖香港、台湾、日本、新加坡、美国、英国、德国、法国 8 个地区共 50+ 节点，周期套餐月付 ¥20 起（120 GB），最高每月 1500 GB，另有 ¥96/年小包与按需定制包。",
      purchaseUrl: "https://pkdj7.vipaff.cc/#/?code=fRPgEjR9",
      founded: null,
      protocols: null,
      lineTypes: ["BGP 三网智能优化", "IEPL 专线出口"],
      regions: ["HK", "TW", "JP", "SG", "US", "EU"],
      nodeCount: 50,
      nodeCountPlus: true,
      nodesByRegion: null,
      deviceLimit: "unlimited",
      clients: {
        platforms: { ...FOUR, router: true },
        subscriptionFormats: [],
        subscriptionPolicy: "not_recommended",
        note: "官方客户端账号登录即可连接；官方不推荐使用订阅链接与第三方客户端。",
      },
      // 客服渠道：站长 2026-11-13 提交，并确认为实际情况
      support: { channels: ["工单"], responseNote: null, refundNote: "需通过工单咨询", trialNote: null },
      paymentMethods: null,
      officialClaims: {
        positioning: "大流量档位、套餐命名有趣的专线机场，最低 ¥20/月含 120 GB",
        highlights: ["大流量（最高每月 1500 GB）", "每两个月额外增加 200 兆带宽", "长周期：季付 9 折、半年付 85 折、年付 8 折"],
        audiences: ["流量用得多的人", "需要多出口地区的人", "多台设备一起用的人"],
        streaming: ["Netflix", "Disney+", "HBO", "DAZN"],
        ai: ["ChatGPT", "Claude", "Midjourney"],
        speedPolicy: "所有套餐不限速；每自然月自动重置流量",
        note: `${CLAIM_NOTE} 欧洲节点为英国、德国、法国。`,
      },
      promo: { code: "U1S1", discount: "8 折", appliesTo: null, excludes: "就是好用包", limits: null, note: PROMO_NOTE },
    },
    plans: {
      device: "unlimited",
      speed: "unlimited",
      periodNote: "每自然月自动重置流量；不限速",
      tiers: [
        { slug: "putongren", name: "普通人真够了包", gb: 120, prices: { monthly: 20, quarterly: 54, semiannual: 102, annual: 192 } },
        { slug: "niyiwei", name: "你以为用不到包", gb: 300, prices: { monthly: 40, quarterly: 108, semiannual: 204, annual: 384 } },
        { slug: "yinda", name: "瘾大就拉满包", gb: 700, prices: { monthly: 100, quarterly: 270, semiannual: 510, annual: 960 } },
        { slug: "woquandouyao", name: "我全都要包", gb: 1500, prices: { monthly: 180, quarterly: 486, semiannual: 918, annual: 1728 } },
      ],
      annualLite: [{ slug: "jiushihaoyong", name: "就是好用包", gb: 60, price: 96, note: "不适用优惠码" }],
      oneTime: [],
      custom: [{ slug: "dingzhi", name: "定制包", gb: null, price: 600, note: "流量按需定制，细节以客服报价为准" }],
    },
  },
];

// ---------- 生成 ----------

const materialSourceId = (id) => `src-${id}-material-${DATE}`;

// 展示顺序（平台收录顺序）：站长 2026-11-13 指定，第二批按资料编号依次为 10–20（BRANDS 数组的顺序）
const FIRST_DISPLAY_ORDER = 10;

function brandRecord(entry, index) {
  const b = entry.brand;
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    nameEn: b.nameEn,
    aliases: b.aliases,
    status: "published",
    dataStatus: DATA_STATUS,
    summary: b.summary,
    // 站长提供的官网入口均为推广链接，页面标注“官网入口（推广链接）”
    officialUrl: b.purchaseUrl,
    purchaseUrl: b.purchaseUrl,
    purchaseLinkType: "affiliate",
    sponsored: false,
    displayOrder: FIRST_DISPLAY_ORDER + index,
    founded: FOUNDED[b.id] ?? b.founded ?? null,
    protocols: PROTOCOLS[b.id]?.list ?? b.protocols,
    protocolNote: PROTOCOLS[b.id]?.note ?? null,
    lineTypes: b.lineTypes,
    regions: b.regions,
    nodeCount: b.nodeCount,
    nodeCountPlus: !!b.nodeCountPlus,
    nodesByRegion: b.nodesByRegion,
    deviceLimit: b.deviceLimit,
    clients: b.clients,
    support: b.support,
    paymentMethods: PAYMENTS[b.id]?.list ?? b.paymentMethods,
    paymentNote: PAYMENTS[b.id]?.note ?? null,
    officialClaims: b.officialClaims,
    promo: b.promo,
    assessments: null,
    sourceIds: [materialSourceId(b.id), ...(entry.extraSources ?? []).map((s) => s.id)],
    verifiedAt: VERIFIED_AT,
    createdAt: DATE,
    updatedAt: DATE,
  };
}

function planRecords(entry) {
  const b = entry.brand;
  const p = entry.plans;
  const sourceIds = p.extraSrc ? [materialSourceId(b.id), p.extraSrc] : [materialSourceId(b.id)];
  const base = (slug, extra) => ({
    id: `${b.id}-${slug}`,
    brandId: b.id,
    currency: "CNY",
    dataStatus: DATA_STATUS,
    sourceIds,
    verifiedAt: VERIFIED_AT,
    updatedAt: DATE,
    ...extra,
  });
  const out = [];
  for (const t of p.tiers) {
    for (const cycle of CYCLES) {
      if (t.prices[cycle] === undefined) continue;
      out.push(
        base(`${t.slug}-${cycle}`, {
          name: t.name,
          billingCycle: cycle,
          price: t.prices[cycle],
          trafficGB: t.gb,
          trafficPeriod: "monthly",
          deviceLimit: p.device,
          speedLimitMbps: p.speed,
          validityDays: null,
          tier: "period",
          notes: [t.note, p.periodNote].filter(Boolean).join("；"),
        }),
      );
    }
  }
  for (const a of p.annualLite) {
    out.push(
      base(`${a.slug}-annual`, {
        name: a.name,
        billingCycle: "annual",
        price: a.price,
        trafficGB: a.gb,
        trafficPeriod: "monthly",
        deviceLimit: p.device,
        speedLimitMbps: p.speed,
        validityDays: null,
        tier: "annual_lite",
        notes: a.note ?? null,
      }),
    );
  }
  for (const o of p.oneTime) {
    out.push(
      base(`${o.slug}-one-time`, {
        name: o.name,
        billingCycle: "one_time",
        price: o.price,
        trafficGB: o.gb,
        trafficPeriod: "total",
        deviceLimit: o.device ?? p.device,
        speedLimitMbps: p.speed,
        validityDays: "never",
        tier: "one_time",
        notes: [o.note, "流量不过期，用完为止"].filter(Boolean).join("；"),
      }),
    );
  }
  for (const c of p.custom) {
    out.push(
      base(`${c.slug}-monthly`, {
        name: c.name,
        billingCycle: "monthly",
        price: c.price,
        trafficGB: c.gb,
        trafficPeriod: "monthly",
        deviceLimit: c.device ?? p.device,
        speedLimitMbps: c.speed ?? p.speed,
        validityDays: null,
        tier: "custom",
        notes: c.note ?? null,
      }),
    );
  }
  return out;
}

function sourceRecords(entry) {
  const b = entry.brand;
  return [
    {
      id: materialSourceId(b.id),
      type: "editorial",
      title: `${b.name}品牌资料（${DATE} 核对）`,
      url: null,
      capturedAt: DATE,
      note: "品牌套餐、节点、客户端与客服资料。",
      evidencePath: null,
    },
    ...(entry.extraSources ?? []),
  ];
}

const root = process.cwd();
const ids = new Set(BRANDS.map((e) => e.brand.id));

const brandsPath = path.join(root, "data", "brands.json");
const brands = JSON.parse(fs.readFileSync(brandsPath, "utf8")).filter((b) => !ids.has(b.id));
brands.push(...BRANDS.map(brandRecord));
fs.writeFileSync(brandsPath, `${JSON.stringify(brands, null, 2)}\n`, "utf8");

const plansPath = path.join(root, "data", "plans.json");
const plans = JSON.parse(fs.readFileSync(plansPath, "utf8")).filter((p) => !ids.has(p.brandId));
const newPlans = BRANDS.flatMap(planRecords);
plans.push(...newPlans);
fs.writeFileSync(plansPath, `${JSON.stringify(plans, null, 2)}\n`, "utf8");

const sourcesPath = path.join(root, "data", "sources.json");
const newSources = BRANDS.flatMap(sourceRecords);
const newSourceIds = new Set(newSources.map((s) => s.id));
const sources = JSON.parse(fs.readFileSync(sourcesPath, "utf8")).filter((s) => !newSourceIds.has(s.id));
sources.push(...newSources);
fs.writeFileSync(sourcesPath, `${JSON.stringify(sources, null, 2)}\n`, "utf8");

console.log(`第二批导入完成（${DATA_STATUS}）：品牌 ${BRANDS.length} 个（总 ${brands.length}），套餐 ${newPlans.length} 条（总 ${plans.length}），来源 ${newSources.length} 条`);
for (const e of BRANDS) console.log(`  ${e.brand.id}: ${newPlans.filter((p) => p.brandId === e.brand.id).length} 条套餐`);
