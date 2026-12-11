/**
 * 数据模型（与 lib/schemas.ts 中的 Zod 定义一一对应）。
 *
 * 透明度原则：每条可比较的数据都带有 dataStatus（核实状态）、sourceIds（来源）与 verifiedAt（核实日期）。
 * 任何值为 null 的字段在 UI 中必须显示“暂无可核实数据”，禁止用占位数字填充。
 */

/** 数据核实状态 */
export type VerificationStatus =
  | "verified" // 已由编辑核对来源
  | "pending" // 已收集，待核实
  | "unverified" // 未核实（例如仅来自品牌宣传）
  | "outdated"; // 曾核实，但已超过有效期

export type ContentStatus = "draft" | "published" | "archived";

/**
 * 文章的发布状态（指南、对比文章、品牌档案文章）：
 *  draft 草稿 / in_review 已导入、正在核对数据 / published 已发布 / archived 已下线。
 * 只有 published 会出现在正式列表与 sitemap 里；draft 和 in_review 只能在开发或预览环境查看。
 */
export type ArticleStatus = ContentStatus | "in_review";

/** 主要测速地区（7 个）+ 品牌节点覆盖可能出现的其他地区 */
export type RegionCode = "HK" | "JP" | "SG" | "TW" | "US" | "KR" | "EU" | "MY" | "VN" | "PH" | "TH" | "IN" | "AR" | "TR" | "BR" | "RU";

export type BillingCycle = "monthly" | "quarterly" | "semiannual" | "annual" | "biennial" | "triennial" | "one_time";

export type Currency = "CNY" | "USD";

export type ClientPlatform = "windows" | "macos" | "ios" | "android" | "linux" | "router" | "tv";

export type SourceType =
  | "official_site" // 品牌官网公开资料
  | "official_doc" // 品牌官方文档/公告
  | "screenshot" // 编辑截图留档
  | "speedtest" // 实测记录
  | "editorial" // 平台独立整理
  | "user_submission" // 用户提交
  | "third_party"; // 第三方公开资料

/** 来源：所有数据必须可追溯 */
export interface Source {
  id: string;
  type: SourceType;
  title: string;
  url?: string | null;
  capturedAt?: string | null; // ISO 日期：资料采集/截图日期
  note?: string | null;
  /** 证据文件（如截图）在站内的相对路径；没有则为 null */
  evidencePath?: string | null;
}

export interface EditorialAssessment {
  /** 0–100 分 */
  score: number;
  summary: string;
  sourceIds: string[];
  assessedAt: string; // ISO 日期
}

/**
 * 订阅链接政策：
 *  provided 正常提供 / on_request 需向客服申请 / not_recommended 官方不推荐使用 / not_provided 不提供（仅官方客户端）
 */
export type SubscriptionPolicy = "provided" | "on_request" | "not_recommended" | "not_provided";

export interface ClientSupport {
  platforms: Partial<Record<ClientPlatform, boolean | null>>;
  /** 可导入的订阅格式 / 第三方客户端，例如 Clash、Shadowrocket、sing-box */
  subscriptionFormats?: string[] | null;
  /** 订阅链接政策；缺省时：formats 非空视为 provided，空数组视为 not_provided，null 为暂无可核实数据 */
  subscriptionPolicy?: SubscriptionPolicy | null;
  note?: string | null;
}

/**
 * 品牌自述（来自品牌提供的资料）。UI 必须标注“品牌宣称，未经本站核实”，
 * 不得写成实测结论；流媒体/AI 解锁情况尤其如此。
 */
export interface OfficialClaims {
  /** 品牌一句话定位 */
  positioning?: string | null;
  /** 品牌自述的主要优势 */
  highlights?: string[];
  /** 品牌自述的适合人群 */
  audiences?: string[];
  /** 宣称支持的流媒体平台 */
  streaming?: string[];
  /** 宣称支持的 AI 工具 */
  ai?: string[];
  /** 宣称的限速 / 倍率 / 带宽说明 */
  speedPolicy?: string | null;
  note?: string | null;
}

/**
 * 商业推广信息（优惠码等）。显示时必须标注“推广信息”，并链接到商业推广声明；
 * 评分与排序不读取此字段。
 */
export interface PromoInfo {
  code: string;
  /** 例如“8 折” */
  discount?: string | null;
  appliesTo?: string | null;
  excludes?: string | null;
  limits?: string | null;
  note?: string | null;
}

export interface Brand {
  id: string; // 稳定 ID，供套餐/测速/文章关联
  slug: string; // URL：/brands/[slug]/
  name: string;
  nameEn?: string | null;
  aliases?: string[];
  status: ContentStatus;
  dataStatus: VerificationStatus;
  /** 品牌一句话中性介绍（平台整理） */
  summary: string;
  officialUrl?: string | null; // null：暂无可核实官网
  /** 实际购买/官网入口。为 null 时不展示购买按钮 */
  purchaseUrl?: string | null;
  purchaseLinkType?: "affiliate" | "direct" | null;
  /** 是否为付费赞助位。true 时 UI 必须显示“赞助”标识；不影响评分 */
  sponsored?: boolean;
  /**
   * 展示顺序（平台收录顺序，由站长设定，数字小的在前；缺省排在最后）。
   * 只用于列表、筛选、比较工具的默认排列，评分与排行榜不读取此字段。
   */
  displayOrder?: number | null;
  founded?: string | null;
  protocols?: string[] | null;
  /** 协议的来源或补充说明，例如“据公开资料；另有 Trojan 说法” */
  protocolNote?: string | null;
  lineTypes?: string[] | null; // IEPL / IPLC / BGP 中转 / 直连
  regions?: RegionCode[] | null;
  nodeCount?: number | null;
  /** 官方口径为“N+”（至少 N 个）时为 true，页面显示 N+ */
  nodeCountPlus?: boolean;
  /** 各地区节点数（品牌提供的数据） */
  nodesByRegion?: Partial<Record<RegionCode, number>> | null;
  /** 同时在线设备上限；"unlimited" 表示官方说明不限制 */
  deviceLimit?: number | "unlimited" | null;
  clients?: ClientSupport | null;
  support?: { channels: string[]; responseNote?: string | null; refundNote?: string | null; trialNote?: string | null } | null;
  paymentMethods?: string[] | null;
  /** 支付方式的补充说明，例如“另有资料记载支持 USDT” */
  paymentNote?: string | null;
  /** 品牌自述与宣称（标注为未核实的宣传资料） */
  officialClaims?: OfficialClaims | null;
  /** 商业推广信息（优惠码），显示时明确标识 */
  promo?: PromoInfo | null;
  /** 编辑评估（客户端易用性、服务支持）；缺失时相应维度不计分 */
  assessments?: {
    clients?: EditorialAssessment | null;
    support?: EditorialAssessment | null;
  } | null;
  sourceIds: string[];
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  /** 演示数据标记：仅在 INCLUDE_EXAMPLE_DATA=true 时加载，永不进入 sitemap */
  isExample?: boolean;
}

/**
 * 品牌卡上的四行简短说明（data/brand-cards.json）。
 * 内容必须能从品牌档案与套餐数据中找到依据：“优势”只写客观条件（倍率、设备数、是否限速、价格、流量、套餐种类），
 * 不写未经实测的速度或稳定性表现；“注意”写限制与提醒（退款、试用、缺少的周期、支付方式等）。
 * 四行都不写优惠码（码本身、折扣、适用范围、新用户限制）：品牌卡没有推广标注，优惠码只放在品牌页标注“推广信息”的区块里
 * （来自 data/brands.json 的 promo）。tests/brand-promo-labels.test.ts 会检查这四行。
 */
export interface BrandCardNotes {
  brandId: string;
  /** 线路 */
  line: string;
  /** 优势 */
  advantage: string;
  /** 使用 */
  usage: string;
  /** 注意 */
  caution: string;
}

/**
 * 品牌图标（data/brand-icons.json，由 scripts/imports/2026-11-14-brand-icons.mjs 生成）。
 *  site_icon     站长提供的站内品牌图标，不是品牌官方 Logo
 *  official_logo 品牌官方 Logo（需要有来源）
 * 页面上的替代文字按 kind 区分，不把站内图标说成官方标识。
 */
export interface BrandIcon {
  brandId: string;
  /** 站内路径，例如 /brand-icons/lingdongyun.webp */
  src: string;
  width: number;
  height: number;
  kind: "site_icon" | "official_logo";
  providedAt: string;
  note?: string | null;
}

/**
 * 品牌发展记录（data/brand-history.json）。每个事件必须有来源；没有可靠来源的事件不录入，
 * 页面显示“暂无可核实的完整发展记录”。成立时间取自 Brand.founded，不在这里重复。
 */
export interface BrandHistoryEvent {
  /** YYYY、YYYY-MM 或 YYYY-MM-DD */
  date: string;
  title: string;
  detail?: string | null;
  sourceIds: string[];
}

export interface BrandHistory {
  brandId: string;
  events: BrandHistoryEvent[];
}

/**
 * 套餐类别（按计费方式归类，用于价格榜与筛选）：
 *  multi_year   两年付 / 三年付
 *  one_time     一次性套餐，有有效期
 *  non_expiring 一次性套餐，官方说明流量不过期（不限时流量包）
 * 一次性套餐没有“月均价”，不与周期套餐放在同一个排序里。
 */
export type PlanKind = "monthly" | "quarterly" | "semiannual" | "annual" | "multi_year" | "one_time" | "non_expiring";

/** 品牌分类标签（lib/brand-tags.ts 由品牌档案与套餐数据推导，不是主观评价） */
export type BrandTagId =
  | "dedicated_line"
  | "bgp"
  | "non_expiring_pack"
  | "third_party_client"
  | "official_client_only"
  | "wide_regions"
  | "router"
  | "linux"
  | "multi_protocol";

/**
 * 四种互不替代的数据状态（lib/statuses.ts）：
 *  plans   套餐已核验：该品牌的套餐里有多少条经过核对
 *  profile 品牌资料完整：基础资料字段有多少项有可核实的值
 *  speed   测速已完成：只算本站实测，门槛与评分模型的速度维度一致
 *  score   综合评分已达标：五个评分维度全部满足数据门槛
 */
export interface BrandStatuses {
  plans: { state: "all_verified" | "partly_verified" | "none_verified" | "no_plans"; verified: number; total: number };
  profile: { state: "complete" | "partial"; filled: number; total: number; missing: string[] };
  speed: {
    state: "done" | "in_progress" | "not_tested";
    /** 本站已公开的测速记录总数 */
    siteTests: number;
    /** 评分窗口内（最近 N 天）的本站测速记录数 */
    recentTests: number;
    requiredTests: number;
    recentRegions: number;
    requiredRegions: number;
    windowDays: number;
    /** 品牌方或第三方提供、本站未复测的记录数；不计入 state */
    externalRecords: number;
    /**
     * 因站点口径（暂不提供实测截图）而没有本站记录。state 仍是 not_tested，
     * 只是页面改用口径的说法，不写成「尚未测试」或「0/6 条」这样像是品牌资料没补齐的进度。
     */
    paused: boolean;
  };
  score: {
    state: "qualified" | "not_qualified";
    sufficient: number;
    total: number;
    /** 因站点口径不计分的维度数；大于 0 时没有综合分不是因为品牌资料不足 */
    pausedDimensions: number;
  };
}

/** 品牌档案文章的正文分节（content/brands/[slug].mdx 中的二级标题，对应品牌页的固定位置） */
export type BrandArticleSlot = "intro" | "features" | "plans" | "network" | "clients" | "tests" | "compat" | "advice";

export interface BrandArticleFrontmatter {
  brandId: string;
  /** 与文件名、品牌 slug 一致 */
  slug: string;
  /** 页面 Title 用的标题，必须包含品牌名称 */
  title: string;
  description: string;
  status: ArticleStatus;
  publishedAt: string;
  updatedAt: string;
  reviewedAt?: string | null;
  author: string;
  /** 一句话结论：只写资料能支持的客观概括 */
  verdict?: string | null;
  /** 主要特点 2–4 条，显示在品牌卡上；只写客观条件，不写未经实测的速度或稳定性 */
  highlights: string[];
  /** 适合 / 不太适合的使用情况（依据套餐与资料推导，不是实测结论） */
  fit: string[];
  notFit: string[];
  faq: ArticleFaq[];
  sources: ArticleSource[];
  /** 相关指南文章的 slug */
  related: string[];
  /** 同类品牌的 brandId（可留空，页面会按数据自动推荐） */
  similarBrands: string[];
}

export interface BrandArticle {
  frontmatter: BrandArticleFrontmatter;
  /** 按二级标题拆分后的正文分节（MDX 原文，不含标题行）；缺少的分节没有对应键 */
  slots: Partial<Record<BrandArticleSlot, string>>;
  /** 正文估算字数（不含 frontmatter） */
  charCount: number;
}

export interface Plan {
  id: string;
  brandId: string;
  name: string;
  billingCycle: BillingCycle;
  /** 实际一次付款金额 */
  price: number;
  currency: Currency;
  /** 流量额度（GB）。null：暂无可核实数据 */
  trafficGB: number | null;
  /** 流量重置周期：monthly（每月重置）/ per_cycle（整个计费周期总量）/ total（一次性总量，不重置） */
  trafficPeriod: "monthly" | "per_cycle" | "total";
  deviceLimit?: number | "unlimited" | null;
  /** 限速（Mbps）；"unlimited" 表示官方说明不限速；null 表示暂无可核实数据 */
  speedLimitMbps?: number | "unlimited" | null;
  /** 一次性套餐有效天数；"never" 表示官方说明流量不过期 */
  validityDays?: number | "never" | null;
  /** 套餐类别：period 周期套餐 / annual_lite 年付小包 / one_time 流量包 / custom 独享定制 */
  tier?: "period" | "annual_lite" | "one_time" | "custom" | null;
  notes?: string | null;
  dataStatus: VerificationStatus;
  sourceIds: string[];
  verifiedAt?: string | null;
  updatedAt: string;
  isExample?: boolean;
}

export interface SpeedTestEvidence {
  type: "screenshot" | "log" | "csv" | "video";
  /** 站内图片地址（/evidence/...）时，记录页会显示这张图；其他值只作记录 */
  path?: string | null;
  note?: string | null;
  /** 图片的像素尺寸，显示时预留位置用 */
  width?: number | null;
  height?: number | null;
}

export interface SpeedTest {
  id: string;
  slug: string; // /speedtests/[slug]/
  brandId: string;
  region: RegionCode;
  nodeName?: string | null;
  testedAt: string; // ISO 日期时间（含时区）
  timeOfDay: "off_peak" | "peak" | "other"; // peak = 晚高峰 20:00–23:00
  latencyMs: number | null;
  jitterMs: number | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
  packetLossPct: number | null;
  testNetwork: string; // 例如“上海电信 500M 家庭宽带”
  testTool: string; // 例如“speedtest-cli 2.1.3”
  clientApp?: string | null;
  protocol?: string | null;
  /** 测试地点（城市），例如“上海”；为接入 CSV / JSON 记录预留，旧记录可以不填 */
  testLocation?: string | null;
  /** 测试用的宽带运营商，例如“中国电信” */
  isp?: string | null;
  /** 这条记录由多少次采样汇总而来；单次测试为 1，不清楚时为 null */
  sampleCount?: number | null;
  /** 这条记录的核验状态；缺省时按 status 判断（published 视为已核验） */
  verificationStatus?: VerificationStatus;
  evidence: SpeedTestEvidence[];
  methodologyVersion: string;
  notes?: string | null;
  status: ContentStatus;
  isExample?: boolean;
}

/**
 * 测试方：
 *  site 本站（站长）实测 / brand 品牌方提供，本站未复测 / third_party 第三方公开数据，本站未复测。
 * 只有 site 的记录算“平台实际测试数据”；其余单独放在“品牌方提供的测速数据”区块，不计入实测统计与评分。
 */
export type TestConductor = "site" | "brand" | "third_party";

/**
 * 速度测试以外的实测记录（data/field-tests.json）：
 *  node_latency 节点延迟快照（客户端内置延迟测试）
 *  node_batch   节点批量测速（测速机器人对订阅内全部节点测速）
 *  node_unlock  节点流媒体 / AI 解锁检测（逐节点）
 *  connectivity 常用服务连通性（网站能否打开，不等于解锁）
 *  exit_ip      出口 IP 检测（位置、ASN、IP 属性标签）
 *  region_latency 地区延迟汇总（只有各地区的节点数、平均 / 最低 / 最高延迟与超时节点，没有逐节点读数；2026-12-11 起）
 *  speed_test   测速网站测试（Cloudflare Speed Test 等：逐个测速服务器的下载、上传、延迟、抖动与丢包；2026-12-11 起）
 * 这些记录目前都不参与评分。
 */
export type FieldTestKind = "node_latency" | "node_batch" | "node_unlock" | "connectivity" | "exit_ip" | "region_latency" | "speed_test";

interface FieldTestBase {
  id: string;
  brandId: string;
  conductedBy: TestConductor;
  /** 测试时间（ISO，含时区）；草稿可为空，公开时必填 */
  testedAt: string | null;
  /**
   * 测试日期只知道一个范围时（品牌方只说了「11 月 29 日到 12 月 5 日之间」）：testedAt 写范围的第一天，这里写最后一天（YYYY-MM-DD）。
   * 页面上写成「2026-11-29 至 12-05 之间」，不写成某一天；记录的新旧按 testedAt（较早的那天）算，偏保守。
   */
  testedDateTo?: string | null;
  /** 测试持续到几点（HH:mm，北京时间），例如图上写「01:00 - 02:00」时 testedAt 的时刻写 01:00，这里写 02:00 */
  testedTimeTo?: string | null;
  /**
   * 本站收录（首次公开）这份记录的日期，YYYY-MM-DD（北京时间），由导入脚本按收录它的更新记录写入。
   * 记录页 WebPage 的 datePublished 与 lastmod 的起点用它；testedAt 只作为页面上的「测试时间」（审计 TS-05）。
   * 公开的真实记录必须有（scripts/validate-content.ts 检查）；草稿与演示数据可以没有。
   */
  publishedAt?: string | null;
  /** 工具与版本，按凭证上的写法 */
  testTool: string;
  /** 测试网络或测试线路；草稿可为空，公开时必填 */
  testNetwork: string | null;
  clientApp?: string | null;
  protocol?: string | null;
  evidence: SpeedTestEvidence[];
  notes?: string | null;
  status: ContentStatus;
  isExample?: boolean;
}

export interface NodeLatencyReading {
  region: RegionCode;
  name: string;
  /** 延迟读数（ms）；null 表示超时或没有读数 */
  latencyMs: number | null;
}

export interface NodeLatencyTest extends FieldTestBase {
  kind: "node_latency";
  nodes: NodeLatencyReading[];
}

export interface NodeBatchReading {
  region: RegionCode;
  name: string;
  /** TLS RTT：单次数据交换延迟（ms） */
  tlsRttMs: number | null;
  /** HTTPS 延迟：单次请求延迟（ms） */
  httpsMs: number | null;
  /** 平均 / 最高下载速度，单位见 speedUnit；0 表示工具输出为 0 */
  avgSpeed: number | null;
  maxSpeed: number | null;
  udpType?: string | null;
}

export interface NodeBatchTest extends FieldTestBase {
  kind: "node_batch";
  /** 速度列的单位，按工具输出 */
  speedUnit: "MB/s" | "Mbps";
  threads?: number | null;
  nodes: NodeBatchReading[];
}

export interface NodeUnlockReading {
  region: RegionCode;
  name: string;
  /** 与 services 顺序一一对应的检测结果，按工具输出原样记录，例如“解锁(HK)”“失败”“N/A” */
  results: string[];
}

export interface NodeUnlockTest extends FieldTestBase {
  kind: "node_unlock";
  /** 检测的服务名称，例如 YouTube、Netflix、Disney+ */
  services: string[];
  nodes: NodeUnlockReading[];
}

export interface ConnectivityItem {
  name: string;
  category: "ai" | "streaming" | "social" | "tools";
  reachable: boolean;
  latencyMs: number | null;
}

export interface ConnectivityTest extends FieldTestBase {
  kind: "connectivity";
  /** 检测时使用的出口，例如“台湾节点（出口台北）” */
  via?: string | null;
  services: ConnectivityItem[];
}

export interface ExitIpTest extends FieldTestBase {
  kind: "exit_ip";
  region: RegionCode;
  nodeName?: string | null;
  asn: string | null;
  org: string | null;
  location: string | null;
  /** 检测工具给出的 IP 来源标签，例如“原生 IP” */
  ipSource?: string | null;
  /** 检测工具给出的 IP 属性标签，例如“机房 IP” */
  ipType?: string | null;
  /** 检测工具给出的风险 / 纯净度读数，例如“IPPure 系数 24%（纯净）” */
  purity?: string | null;
}

/** 地区延迟汇总的一行：按图上的写法照录，不从别处推算 */
export interface RegionLatencyRow {
  region: RegionCode;
  /** 这个地区的节点数 */
  nodes: number;
  /** 有延迟读数的节点数；其余为超时 */
  responded: number;
  /** 平均 / 最低 / 最高延迟（ms），只算有读数的节点；全部超时时为 null */
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
}

export interface RegionLatencyTest extends FieldTestBase {
  kind: "region_latency";
  regions: RegionLatencyRow[];
  /** 超时节点的名称，按图上的写法 */
  timeoutNodes: string[];
  /** 图上另外列出的个别节点读数（例如「低延迟节点参考」），只是举例，不是全部节点 */
  sampleNodes?: NodeLatencyReading[];
}

/** 测速网站对一个服务器的测试结果 */
export interface SpeedTestServer {
  region: RegionCode;
  /** 测速服务器所在地，按工具的写法，例如「Singapore」「Salt Lake City」 */
  location: string;
  /** 这一项的测试时间（ISO，含时区）；没有单独写明时为 null */
  testedAt: string | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
  latencyMs: number | null;
  jitterMs: number | null;
  /** 丢包率（%）；工具没有测出时为 null */
  lossPct: number | null;
}

export interface SpeedTestRecord extends FieldTestBase {
  kind: "speed_test";
  servers: SpeedTestServer[];
}

export type FieldTest = NodeLatencyTest | NodeBatchTest | NodeUnlockTest | ConnectivityTest | ExitIpTest | RegionLatencyTest | SpeedTestRecord;

export interface Comparison {
  id: string;
  slug: string; // /articles/[slug]/
  brandIds: [string, string];
  title: string;
  status: ArticleStatus;
  /** 对应 content/comparisons/[slug].mdx */
  contentFile: string;
  createdAt: string;
  updatedAt: string;
}

export type ReviewKind = "feedback" | "correction" | "report";
export type ReviewTarget = "brand" | "article" | "comparison" | "speedtest" | "site";
export type ReviewStatus = "pending" | "approved" | "rejected";

export interface Review {
  id: string;
  kind: ReviewKind;
  targetType: ReviewTarget;
  targetId: string;
  content: string;
  /** 可选联系方式（不公开） */
  contact?: string | null;
  status: ReviewStatus;
  createdAt: string;
  moderatedAt?: string | null;
  moderatorNote?: string | null;
  /** 审核通过后公开展示的署名（默认“读者”） */
  displayName?: string | null;
}

export type ChangeType = "content" | "data" | "site" | "speedtest";

export interface ChangeLogEntry {
  id: string;
  date: string; // ISO 日期
  type: ChangeType;
  summary: string;
  /** 受影响的站内路径（以 / 开头、以 / 结尾） */
  affectedPaths: string[];
  /** 是否已通过 IndexNow 提交对应 URL，以及提交时间；默认 false */
  indexNowSubmitted?: boolean;
  indexNowSubmittedAt?: string | null;
}

export type ArticleCategory = "guide" | "scenario" | "knowledge" | "comparison";

export interface ArticleFaq {
  q: string;
  a: string;
}

export interface ArticleSource {
  title: string;
  url?: string | null;
  accessedAt?: string | null;
  note?: string | null;
}

export interface ArticleFrontmatter {
  title: string;
  /** 可选：单独指定页面 <title>；不填则用 title。是否加「｜机场比较」由 lib/seo.ts 的 documentTitle 按显示宽度决定（审计 TS-06） */
  seoTitle?: string;
  slug: string;
  description: string;
  status: ArticleStatus;
  category: ArticleCategory;
  /** 这篇文章回答的搜索意图（编辑说明，页面展示） */
  intent: string;
  publishedAt: string;
  updatedAt: string;
  reviewedAt?: string | null;
  author: string;
  tags: string[];
  relatedBrands: string[];
  related: string[];
  sources: ArticleSource[];
  faq: ArticleFaq[];
  featured?: boolean;
  noindex?: boolean;
  /** 场景页专用：场景 ID */
  scenario?: string | null;
}

export interface TocItem {
  id: string;
  text: string;
  depth: 2 | 3;
}

export interface Article {
  frontmatter: ArticleFrontmatter;
  /** MDX 原文（含正文，不含 frontmatter） */
  body: string;
  toc: TocItem[];
  /** 估算汉字/字符数 */
  charCount: number;
  readingMinutes: number;
  /** 文章类型决定 URL 前缀：指南在 /guides/，编辑对比文章在 /articles/ */
  basePath: "/guides/" | "/articles/";
}
