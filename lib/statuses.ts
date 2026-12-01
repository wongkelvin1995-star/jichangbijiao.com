/**
 * 四种互不替代的数据状态：套餐已核验、品牌资料完整、测速已完成、综合评分已达标。
 * 纯计算，不读文件；页面上分别显示，任何一个都不能代替另一个。
 */
import { FIELD_TEST_POLICY, SCORE_REQUIREMENTS, type BrandScore, type FieldTestPolicy } from "./scoring";
import type { Brand, BrandStatuses, FieldTest, Plan, SpeedTest } from "./types";

/** 判断“品牌资料完整”用的基础字段：每一项都必须有可核实的值 */
export const PROFILE_FIELDS: { label: string; filled: (b: Brand) => boolean }[] = [
  { label: "官网入口", filled: (b) => !!b.officialUrl },
  { label: "成立时间", filled: (b) => !!b.founded },
  { label: "协议", filled: (b) => !!b.protocols?.length },
  { label: "线路类型", filled: (b) => !!b.lineTypes?.length },
  { label: "节点地区", filled: (b) => !!b.regions?.length },
  { label: "节点数量", filled: (b) => b.nodeCount !== null && b.nodeCount !== undefined },
  { label: "设备数量", filled: (b) => b.deviceLimit !== null && b.deviceLimit !== undefined },
  { label: "支持的客户端", filled: (b) => !!b.clients?.platforms && Object.values(b.clients.platforms).some((v) => v === true) },
  {
    label: "订阅链接政策",
    filled: (b) => !!b.clients && (!!b.clients.subscriptionPolicy || (b.clients.subscriptionFormats !== null && b.clients.subscriptionFormats !== undefined)),
  },
  { label: "客服渠道", filled: (b) => !!b.support?.channels?.length },
  { label: "退款说明", filled: (b) => !!b.support?.refundNote },
  { label: "试用说明", filled: (b) => !!b.support?.trialNote },
  { label: "支付方式", filled: (b) => !!b.paymentMethods?.length },
];

export const PLAN_STATE_LABEL: Record<BrandStatuses["plans"]["state"], string> = {
  all_verified: "套餐已核验",
  partly_verified: "套餐部分核验",
  none_verified: "套餐待核验",
  no_plans: "暂无套餐资料",
};

export const PROFILE_STATE_LABEL: Record<BrandStatuses["profile"]["state"], string> = {
  complete: "资料完整",
  partial: "资料待补",
};

export const SPEED_STATE_LABEL: Record<BrandStatuses["speed"]["state"], string> = {
  done: "测速已完成",
  in_progress: "测速进行中",
  not_tested: "尚未测试",
};

export const SCORE_STATE_LABEL: Record<BrandStatuses["score"]["state"], string> = {
  qualified: "评分已达标",
  not_qualified: "评分未达标",
};

/** 实测口径暂停期间替换上面两个「未完成」标签的说法（见 lib/scoring.ts 的 FIELD_TEST_POLICY） */
export const SPEED_PAUSED_LABEL = "实测暂不提供";
export const SCORE_PAUSED_LABEL = "综合分暂不计算";

/**
 * @param speedTests 该品牌已公开的本站测速记录
 * @param fieldTests 该品牌已公开的其他实测记录（含品牌方提供的）
 */
export function computeBrandStatuses(
  brand: Brand,
  plans: Plan[],
  speedTests: SpeedTest[],
  fieldTests: FieldTest[],
  score: Pick<BrandScore, "overall" | "dimensions">,
  now: Date = new Date(),
  /** 实测口径；测试里可以传入别的值覆盖两种状态 */
  policy: FieldTestPolicy = FIELD_TEST_POLICY,
): BrandStatuses {
  const verified = plans.filter((p) => p.dataStatus === "verified").length;
  const planState: BrandStatuses["plans"]["state"] = !plans.length
    ? "no_plans"
    : verified === plans.length
      ? "all_verified"
      : verified > 0
        ? "partly_verified"
        : "none_verified";

  const missing = PROFILE_FIELDS.filter((f) => !f.filled(brand)).map((f) => f.label);

  const req = SCORE_REQUIREMENTS.speed;
  const recent = speedTests.filter((t) => Math.abs(now.getTime() - new Date(t.testedAt).getTime()) / 86_400_000 <= req.windowDays);
  const recentRegions = new Set(recent.map((t) => t.region)).size;
  const siteFieldTests = fieldTests.filter((t) => t.conductedBy === "site").length;
  const speedState: BrandStatuses["speed"]["state"] =
    recent.length >= req.minTests && recentRegions >= req.minRegions ? "done" : speedTests.length > 0 || siteFieldTests > 0 ? "in_progress" : "not_tested";

  return {
    plans: { state: planState, verified, total: plans.length },
    profile: {
      state: missing.length ? "partial" : "complete",
      filled: PROFILE_FIELDS.length - missing.length,
      total: PROFILE_FIELDS.length,
      missing,
    },
    speed: {
      state: speedState,
      siteTests: speedTests.length,
      recentTests: recent.length,
      requiredTests: req.minTests,
      recentRegions,
      requiredRegions: req.minRegions,
      windowDays: req.windowDays,
      externalRecords: fieldTests.filter((t) => t.conductedBy !== "site").length,
      // 只有「一条本站记录都没有」才算因口径没有数据；做过任何本站测试就照旧显示进度
      paused: policy.paused && speedState === "not_tested",
    },
    score: {
      state: score.overall !== null ? "qualified" : "not_qualified",
      sufficient: score.dimensions.filter((d) => d.sufficient).length,
      total: score.dimensions.length,
      pausedDimensions: score.dimensions.filter((d) => d.paused).length,
    },
  };
}
