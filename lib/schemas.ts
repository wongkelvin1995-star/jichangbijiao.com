import { z } from "zod";

/** ISO 日期 YYYY-MM-DD */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "必须是 YYYY-MM-DD");
/** ISO 日期时间（允许时区） */
export const isoDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/, "必须是 ISO 日期时间");

export const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug 只能包含小写字母、数字和连字符");
export const idSchema = z.string().regex(/^[a-z0-9][a-z0-9-_]*$/, "id 只能包含小写字母、数字、连字符和下划线");

export const verificationStatusSchema = z.enum(["verified", "pending", "unverified", "outdated"]);
export const contentStatusSchema = z.enum(["draft", "published", "archived"]);
/** 文章的发布状态：draft 草稿 / in_review 已导入、正在核对 / published 已发布 / archived 已下线 */
export const articleStatusSchema = z.enum(["draft", "in_review", "published", "archived"]);
export const regionSchema = z.enum(["HK", "JP", "SG", "TW", "US", "KR", "EU", "MY", "VN", "PH", "TH", "IN", "AR", "TR", "BR", "RU"]);
export const billingCycleSchema = z.enum(["monthly", "quarterly", "semiannual", "annual", "biennial", "triennial", "one_time"]);
export const currencySchema = z.enum(["CNY", "USD"]);
export const clientPlatformSchema = z.enum(["windows", "macos", "ios", "android", "linux", "router", "tv"]);

export const sourceSchema = z.object({
  id: idSchema,
  type: z.enum(["official_site", "official_doc", "screenshot", "speedtest", "editorial", "user_submission", "third_party"]),
  title: z.string().min(1),
  url: z.url().nullable().optional(),
  capturedAt: isoDate.nullable().optional(),
  note: z.string().nullable().optional(),
  evidencePath: z.string().nullable().optional(),
});

export const editorialAssessmentSchema = z.object({
  score: z.number().min(0).max(100),
  summary: z.string().min(1),
  sourceIds: z.array(idSchema).min(1, "编辑评估必须注明来源"),
  assessedAt: isoDate,
});

export const clientSupportSchema = z.object({
  platforms: z.partialRecord(clientPlatformSchema, z.boolean().nullable()),
  subscriptionFormats: z.array(z.string()).nullable().optional(),
  subscriptionPolicy: z.enum(["provided", "on_request", "not_recommended", "not_provided"]).nullable().optional(),
  note: z.string().nullable().optional(),
});

export const deviceLimitSchema = z.union([z.number().int().positive(), z.literal("unlimited")]).nullable();

export const officialClaimsSchema = z.object({
  positioning: z.string().nullable().optional(),
  highlights: z.array(z.string()).optional(),
  audiences: z.array(z.string()).optional(),
  streaming: z.array(z.string()).optional(),
  ai: z.array(z.string()).optional(),
  speedPolicy: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
});

export const promoSchema = z.object({
  code: z.string().min(1),
  discount: z.string().nullable().optional(),
  appliesTo: z.string().nullable().optional(),
  excludes: z.string().nullable().optional(),
  limits: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
});

export const brandSchema = z
  .object({
    id: idSchema,
    slug: slugSchema,
    name: z.string().min(1),
    nameEn: z.string().nullable().optional(),
    aliases: z.array(z.string()).optional(),
    status: contentStatusSchema,
    dataStatus: verificationStatusSchema,
    summary: z.string().min(1),
    officialUrl: z.url().nullable().optional(),
    purchaseUrl: z.url().nullable().optional(),
    purchaseLinkType: z.enum(["affiliate", "direct"]).nullable().optional(),
    sponsored: z.boolean().optional(),
    displayOrder: z.number().int().positive().nullable().optional(),
    founded: z.string().nullable().optional(),
    protocols: z.array(z.string()).nullable().optional(),
    protocolNote: z.string().nullable().optional(),
    lineTypes: z.array(z.string()).nullable().optional(),
    regions: z.array(regionSchema).nullable().optional(),
    nodeCount: z.number().int().nonnegative().nullable().optional(),
    nodeCountPlus: z.boolean().optional(),
    nodesByRegion: z.partialRecord(regionSchema, z.number().int().nonnegative()).nullable().optional(),
    deviceLimit: deviceLimitSchema.optional(),
    clients: clientSupportSchema.nullable().optional(),
    support: z
      .object({
        channels: z.array(z.string()),
        responseNote: z.string().nullable().optional(),
        refundNote: z.string().nullable().optional(),
        trialNote: z.string().nullable().optional(),
      })
      .nullable()
      .optional(),
    paymentMethods: z.array(z.string()).nullable().optional(),
    paymentNote: z.string().nullable().optional(),
    officialClaims: officialClaimsSchema.nullable().optional(),
    promo: promoSchema.nullable().optional(),
    assessments: z
      .object({
        clients: editorialAssessmentSchema.nullable().optional(),
        support: editorialAssessmentSchema.nullable().optional(),
      })
      .nullable()
      .optional(),
    sourceIds: z.array(idSchema),
    verifiedAt: isoDate.nullable().optional(),
    createdAt: isoDate,
    updatedAt: isoDate,
    isExample: z.boolean().optional(),
  })
  .superRefine((brand, ctx) => {
    // 规则：已核实状态必须有来源与核实日期；禁止“已核实”却无证据
    if (brand.dataStatus === "verified") {
      if (brand.sourceIds.length === 0) {
        ctx.addIssue({ code: "custom", message: `品牌 ${brand.id} 标记为 verified 但没有 sourceIds`, path: ["sourceIds"] });
      }
      if (!brand.verifiedAt) {
        ctx.addIssue({ code: "custom", message: `品牌 ${brand.id} 标记为 verified 但没有 verifiedAt`, path: ["verifiedAt"] });
      }
    }
    // 规则：有购买链接必须声明链接类型，便于披露
    if (brand.purchaseUrl && !brand.purchaseLinkType) {
      ctx.addIssue({ code: "custom", message: `品牌 ${brand.id} 有 purchaseUrl 但缺少 purchaseLinkType`, path: ["purchaseLinkType"] });
    }
  });

/** 品牌卡四行说明：保持简短，便于在卡片上显示 */
export const brandCardSchema = z.object({
  brandId: idSchema,
  line: z.string().min(1).max(40, "线路说明最多 40 字"),
  advantage: z.string().min(1).max(60, "优势说明最多 60 字"),
  usage: z.string().min(1).max(60, "使用说明最多 60 字"),
  caution: z.string().min(1).max(60, "注意事项最多 60 字"),
});

/** 品牌图标（data/brand-icons.json，由导入脚本生成） */
export const brandIconSchema = z.object({
  brandId: idSchema,
  src: z.string().regex(/^\/brand-icons\/[a-z0-9-]+\.(webp|png|svg)$/, "图标路径必须在 /brand-icons/ 下"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  kind: z.enum(["site_icon", "official_logo"]),
  providedAt: isoDate,
  note: z.string().nullable().optional(),
});

/** 品牌发展记录（data/brand-history.json）：每个事件都必须有来源，没有来源的事件不能录入 */
export const brandHistorySchema = z.object({
  brandId: idSchema,
  events: z.array(
    z.object({
      date: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, "日期写成 YYYY、YYYY-MM 或 YYYY-MM-DD"),
      title: z.string().min(1).max(60),
      detail: z.string().nullable().optional(),
      sourceIds: z.array(idSchema).min(1, "发展记录的每个事件都必须有来源"),
    }),
  ),
});

/**
 * 品牌档案文章的正文分节：content/brands/[slug].mdx 里的二级标题必须使用这些固定标题，
 * 品牌页按 key 把每一节放到对应的位置（见 lib/brand-articles.ts）。
 */
export const BRAND_ARTICLE_SLOTS = [
  { key: "intro", heading: "品牌介绍与定位", required: true },
  { key: "features", heading: "核心特色与线路优势", required: true },
  { key: "plans", heading: "套餐与价格解读", required: true },
  { key: "network", heading: "节点地区与协议", required: false },
  { key: "clients", heading: "支持设备与客户端", required: false },
  { key: "tests", heading: "实测速度与稳定性", required: false },
  { key: "compat", heading: "AI 与流媒体兼容情况", required: false },
  { key: "advice", heading: "适合人群和选择建议", required: true },
] as const;

export const brandArticleFrontmatterSchema = z.object({
  brandId: idSchema,
  slug: slugSchema,
  title: z.string().min(4).max(60),
  description: z.string().min(40).max(200, "Meta Description 建议不超过 200 字符"),
  status: articleStatusSchema,
  publishedAt: isoDate,
  updatedAt: isoDate,
  reviewedAt: isoDate.nullable().optional(),
  author: z.string().min(1),
  verdict: z.string().max(90, "一句话结论最多 90 字").nullable().optional(),
  highlights: z.array(z.string().min(2).max(32, "每条主要特点最多 32 字")).min(2).max(4),
  fit: z.array(z.string().min(2).max(60)).default([]),
  notFit: z.array(z.string().min(2).max(60)).default([]),
  faq: z.array(z.object({ q: z.string().min(1), a: z.string().min(1) })).default([]),
  sources: z
    .array(
      z.object({
        title: z.string().min(1),
        url: z.string().nullable().optional(),
        accessedAt: isoDate.nullable().optional(),
        note: z.string().nullable().optional(),
      }),
    )
    .default([]),
  related: z.array(slugSchema).default([]),
  similarBrands: z.array(idSchema).default([]),
});

export const planSchema = z
  .object({
    id: idSchema,
    brandId: idSchema,
    name: z.string().min(1),
    billingCycle: billingCycleSchema,
    price: z.number().nonnegative(),
    currency: currencySchema,
    trafficGB: z.number().positive().nullable(),
    trafficPeriod: z.enum(["monthly", "per_cycle", "total"]),
    deviceLimit: deviceLimitSchema.optional(),
    speedLimitMbps: z.union([z.number().positive(), z.literal("unlimited")]).nullable().optional(),
    validityDays: z.union([z.number().int().positive(), z.literal("never")]).nullable().optional(),
    tier: z.enum(["period", "annual_lite", "one_time", "custom"]).nullable().optional(),
    notes: z.string().nullable().optional(),
    dataStatus: verificationStatusSchema,
    sourceIds: z.array(idSchema),
    verifiedAt: isoDate.nullable().optional(),
    updatedAt: isoDate,
    isExample: z.boolean().optional(),
  })
  .superRefine((plan, ctx) => {
    if (plan.dataStatus === "verified" && plan.sourceIds.length === 0) {
      ctx.addIssue({ code: "custom", message: `套餐 ${plan.id} 标记为 verified 但没有 sourceIds`, path: ["sourceIds"] });
    }
    if (plan.billingCycle === "one_time" && plan.trafficPeriod === "monthly") {
      ctx.addIssue({ code: "custom", message: `套餐 ${plan.id} 为一次性套餐，trafficPeriod 不应为 monthly`, path: ["trafficPeriod"] });
    }
  });

const evidenceItemSchema = z.object({
  type: z.enum(["screenshot", "log", "csv", "video"]),
  path: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

/** 速度测试以外的实测记录的共同字段（见 lib/types.ts 的 FieldTest） */
const fieldTestBase = {
  id: idSchema,
  brandId: idSchema,
  conductedBy: z.enum(["site", "brand", "third_party"]),
  testedAt: isoDateTime.nullable(),
  testedDateTo: isoDate.nullable().optional(),
  testedTimeTo: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "testedTimeTo 写成 HH:mm")
    .nullable()
    .optional(),
  /** 本站收录（首次公开）日期，见 lib/types.ts 的 FieldTestBase.publishedAt（审计 TS-05） */
  publishedAt: isoDate.nullable().optional(),
  testTool: z.string().min(1),
  testNetwork: z.string().min(1).nullable(),
  clientApp: z.string().nullable().optional(),
  protocol: z.string().nullable().optional(),
  evidence: z.array(evidenceItemSchema),
  notes: z.string().nullable().optional(),
  status: contentStatusSchema,
  isExample: z.boolean().optional(),
};

const ms = z.number().nonnegative().nullable();

export const fieldTestSchema = z
  .discriminatedUnion("kind", [
    z.object({
      ...fieldTestBase,
      kind: z.literal("node_latency"),
      nodes: z.array(z.object({ region: regionSchema, name: z.string().min(1), latencyMs: ms })).min(1),
    }),
    z.object({
      ...fieldTestBase,
      kind: z.literal("node_batch"),
      speedUnit: z.enum(["MB/s", "Mbps"]),
      threads: z.number().int().positive().nullable().optional(),
      nodes: z
        .array(
          z.object({
            region: regionSchema,
            name: z.string().min(1),
            tlsRttMs: ms,
            httpsMs: ms,
            avgSpeed: z.number().nonnegative().nullable(),
            maxSpeed: z.number().nonnegative().nullable(),
            udpType: z.string().nullable().optional(),
          }),
        )
        .min(1),
    }),
    z.object({
      ...fieldTestBase,
      kind: z.literal("node_unlock"),
      services: z.array(z.string().min(1)).min(1),
      nodes: z.array(z.object({ region: regionSchema, name: z.string().min(1), results: z.array(z.string().min(1)) })).min(1),
    }),
    z.object({
      ...fieldTestBase,
      kind: z.literal("connectivity"),
      via: z.string().nullable().optional(),
      services: z
        .array(
          z.object({
            name: z.string().min(1),
            category: z.enum(["ai", "streaming", "social", "tools"]),
            reachable: z.boolean(),
            latencyMs: ms,
          }),
        )
        .min(1),
    }),
    z.object({
      ...fieldTestBase,
      kind: z.literal("exit_ip"),
      region: regionSchema,
      nodeName: z.string().nullable().optional(),
      asn: z.string().nullable(),
      org: z.string().nullable(),
      location: z.string().nullable(),
      ipSource: z.string().nullable().optional(),
      ipType: z.string().nullable().optional(),
      purity: z.string().nullable().optional(),
    }),
    z.object({
      ...fieldTestBase,
      kind: z.literal("region_latency"),
      regions: z
        .array(
          z.object({
            region: regionSchema,
            nodes: z.number().int().positive(),
            responded: z.number().int().nonnegative(),
            avgMs: ms,
            minMs: ms,
            maxMs: ms,
          }),
        )
        .min(1),
      timeoutNodes: z.array(z.string().min(1)),
      sampleNodes: z.array(z.object({ region: regionSchema, name: z.string().min(1), latencyMs: ms })).optional(),
    }),
    z.object({
      ...fieldTestBase,
      kind: z.literal("speed_test"),
      servers: z
        .array(
          z.object({
            region: regionSchema,
            location: z.string().min(1),
            testedAt: isoDateTime.nullable(),
            downloadMbps: z.number().nonnegative().nullable(),
            uploadMbps: z.number().nonnegative().nullable(),
            latencyMs: ms,
            jitterMs: ms,
            lossPct: z.number().min(0).max(100).nullable(),
          }),
        )
        .min(1),
    }),
  ])
  .superRefine((t, ctx) => {
    // 地区延迟汇总：读数要自洽（有读数的节点不多于节点数；最低 ≤ 平均 ≤ 最高；超时节点数与各地区相加一致）
    if (t.kind === "region_latency") {
      t.regions.forEach((r, i) => {
        if (r.responded > r.nodes) ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 的 ${r.region} 有读数的节点多于节点数`, path: ["regions", i] });
        if (r.responded === 0 && (r.avgMs !== null || r.minMs !== null || r.maxMs !== null)) {
          ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 的 ${r.region} 全部超时，却有延迟读数`, path: ["regions", i] });
        }
        if (r.minMs !== null && r.maxMs !== null && r.avgMs !== null && !(r.minMs <= r.avgMs && r.avgMs <= r.maxMs)) {
          ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 的 ${r.region} 平均延迟不在最低与最高之间`, path: ["regions", i] });
        }
      });
      const timeouts = t.regions.reduce((n, r) => n + (r.nodes - r.responded), 0);
      if (timeouts !== t.timeoutNodes.length) {
        ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 的超时节点名单（${t.timeoutNodes.length} 个）与各地区相加（${timeouts} 个）不一致`, path: ["timeoutNodes"] });
      }
    }
    // 日期范围：结束日不能早于开始日；收录日期不能早于范围的最后一天
    if (t.testedDateTo && t.testedAt && t.testedDateTo < t.testedAt.slice(0, 10)) {
      ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 的 testedDateTo 早于 testedAt`, path: ["testedDateTo"] });
    }
    if (t.testedDateTo && t.publishedAt && t.publishedAt < t.testedDateTo) {
      ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 的收录日期早于测试日期范围的最后一天`, path: ["publishedAt"] });
    }
    if (t.kind === "node_unlock") {
      t.nodes.forEach((n, i) => {
        if (n.results.length !== t.services.length) {
          ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 第 ${i + 1} 个节点的结果数量与 services 不一致`, path: ["nodes", i, "results"] });
        }
      });
    }
    // 收录日期不能早于测试日期（审计 TS-05）
    if (t.publishedAt && t.testedAt && t.publishedAt < t.testedAt.slice(0, 10)) {
      ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 的收录日期 publishedAt 早于测试日期`, path: ["publishedAt"] });
    }
    // 规则：公开的实测记录必须有测试时间、测试网络与至少一条凭证
    if (t.status !== "published") return;
    if (!t.testedAt) ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 为 published 但没有测试时间`, path: ["testedAt"] });
    if (!t.testNetwork) ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 为 published 但没有测试网络`, path: ["testNetwork"] });
    if (t.evidence.length === 0) ctx.addIssue({ code: "custom", message: `实测记录 ${t.id} 为 published 但没有 evidence`, path: ["evidence"] });
  });

export const speedTestSchema = z
  .object({
    id: idSchema,
    slug: slugSchema,
    brandId: idSchema,
    region: regionSchema,
    nodeName: z.string().nullable().optional(),
    testedAt: isoDateTime,
    timeOfDay: z.enum(["off_peak", "peak", "other"]),
    latencyMs: z.number().nonnegative().nullable(),
    jitterMs: z.number().nonnegative().nullable(),
    downloadMbps: z.number().nonnegative().nullable(),
    uploadMbps: z.number().nonnegative().nullable(),
    packetLossPct: z.number().min(0).max(100).nullable(),
    testNetwork: z.string().min(1),
    testTool: z.string().min(1),
    clientApp: z.string().nullable().optional(),
    protocol: z.string().nullable().optional(),
    // 以下四个字段为后续接入 CSV / JSON 测速记录预留，旧记录可以不填
    testLocation: z.string().min(1).nullable().optional(),
    isp: z.string().min(1).nullable().optional(),
    sampleCount: z.number().int().positive().nullable().optional(),
    verificationStatus: verificationStatusSchema.optional(),
    evidence: z.array(
      z.object({
        type: z.enum(["screenshot", "log", "csv", "video"]),
        path: z.string().nullable().optional(),
        note: z.string().nullable().optional(),
      }),
    ),
    methodologyVersion: z.string().min(1),
    notes: z.string().nullable().optional(),
    status: contentStatusSchema,
    isExample: z.boolean().optional(),
  })
  .superRefine((t, ctx) => {
    // 规则：公开的测速记录必须至少有一条数据凭证
    if (t.status === "published" && t.evidence.length === 0) {
      ctx.addIssue({ code: "custom", message: `测速 ${t.id} 为 published 但没有 evidence`, path: ["evidence"] });
    }
  });

export const comparisonSchema = z
  .object({
    id: idSchema,
    slug: slugSchema,
    brandIds: z.tuple([idSchema, idSchema]),
    title: z.string().min(1),
    status: articleStatusSchema,
    contentFile: z.string().min(1),
    createdAt: isoDate,
    updatedAt: isoDate,
  })
  .refine((c) => c.brandIds[0] !== c.brandIds[1], { message: "对比的两个品牌不能相同", path: ["brandIds"] });

export const reviewSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["feedback", "correction", "report"]),
  targetType: z.enum(["brand", "article", "comparison", "speedtest", "site"]),
  targetId: z.string().min(1),
  content: z.string().min(1).max(2000),
  contact: z.string().max(200).nullable().optional(),
  status: z.enum(["pending", "approved", "rejected"]),
  createdAt: isoDateTime,
  moderatedAt: isoDateTime.nullable().optional(),
  moderatorNote: z.string().nullable().optional(),
  displayName: z.string().max(40).nullable().optional(),
});

export const changeLogSchema = z.object({
  id: idSchema,
  date: isoDate,
  type: z.enum(["content", "data", "site", "speedtest"]),
  summary: z.string().min(1),
  affectedPaths: z.array(z.string().regex(/^\/.*\/$|^\/$/, "路径必须以 / 开头并以 / 结尾")),
  indexNowSubmitted: z.boolean().optional(),
  indexNowSubmittedAt: isoDateTime.nullable().optional(),
});

export const articleFrontmatterSchema = z.object({
  title: z.string().min(1),
  /** 可选：单独指定页面 <title>；不填则用 title。两种都按 lib/seo.ts 的 documentTitle 决定是否加「｜机场比较」（按显示宽度，审计 TS-06） */
  seoTitle: z.string().min(4).max(70, "Meta Title 建议不超过 70 字符").optional(),
  slug: slugSchema,
  description: z.string().min(20).max(200, "Meta Description 建议不超过 200 字符"),
  status: articleStatusSchema,
  category: z.enum(["guide", "scenario", "knowledge", "comparison"]),
  intent: z.string().min(1),
  publishedAt: isoDate,
  updatedAt: isoDate,
  reviewedAt: isoDate.nullable().optional(),
  author: z.string().min(1),
  tags: z.array(z.string()).default([]),
  relatedBrands: z.array(idSchema).default([]),
  related: z.array(slugSchema).default([]),
  sources: z
    .array(
      z.object({
        title: z.string().min(1),
        url: z.string().nullable().optional(),
        accessedAt: isoDate.nullable().optional(),
        note: z.string().nullable().optional(),
      }),
    )
    .default([]),
  faq: z.array(z.object({ q: z.string().min(1), a: z.string().min(1) })).default([]),
  featured: z.boolean().optional(),
  noindex: z.boolean().optional(),
  scenario: z.string().nullable().optional(),
});

/**
 * gray-matter 的 YAML 解析会把 2026-11-12 这类裸日期转成 Date 对象；
 * 统一在校验前转换回 YYYY-MM-DD 字符串，保证 frontmatter 的日期以字符串形式进入 schema。
 */
export function normalizeFrontmatterDates<T>(value: T): T {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((v) => normalizeFrontmatterDates(v)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = normalizeFrontmatterDates(v);
    return out as T;
  }
  return value;
}

/** 读者反馈提交（API 入口） */
export const feedbackSubmissionSchema = z.object({
  kind: z.enum(["feedback", "correction", "report"]),
  targetType: z.enum(["brand", "article", "comparison", "speedtest", "site"]),
  targetId: z.string().min(1).max(120),
  content: z.string().trim().min(10, "请至少填写 10 个字").max(2000, "最多 2000 字"),
  contact: z.string().trim().max(200).optional().or(z.literal("")),
  displayName: z.string().trim().max(40).optional().or(z.literal("")),
  /** 蜜罐字段：真实用户不会填写；非空时由 API 静默丢弃（返回假成功，不保存） */
  website: z.string().max(500).optional(),
  consent: z.literal(true, { error: "请确认已阅读隐私说明" }),
});

export type FeedbackSubmission = z.infer<typeof feedbackSubmissionSchema>;
