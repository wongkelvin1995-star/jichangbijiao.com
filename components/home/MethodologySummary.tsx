// 审计 PF-02：入口链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { PROFILE_RANK_CONFIG } from "@/lib/profile-ranking";
import { DIMENSION_LABEL, FIELD_TEST_POLICY, SCORE_MODEL_VERSION, SCORE_REQUIREMENTS, SCORE_WEIGHTS, type ScoreDimension } from "@/lib/scoring";

export function MethodologySummary() {
  const dims = Object.keys(SCORE_WEIGHTS) as ScoreDimension[];
  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="card p-6">
        <h3 className="text-base font-semibold">评分模型 {SCORE_MODEL_VERSION}</h3>
        <ul className="mt-4 space-y-3">
          {dims.map((d) => {
            const pct = Math.round(SCORE_WEIGHTS[d] * 100);
            return (
              <li key={d}>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-200">{DIMENSION_LABEL[d]}</span>
                  <span className="tnum font-semibold text-text">{pct}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg/80" aria-hidden="true">
                  <div className="h-full rounded-full bg-gradient-to-r from-primary to-secondary" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs leading-5 text-muted">
          只有全部维度都满足数据门槛才输出综合分；评分代码不读取任何商业字段（赞助、推广链接）。
          {FIELD_TEST_POLICY.paused
            ? `${FIELD_TEST_POLICY.statement}，综合分暂不计算；排行榜目前按已核实的资料排出「${PROFILE_RANK_CONFIG.boardTitle}」，${PROFILE_RANK_CONFIG.boardTag}。`
            : null}
        </p>
      </div>
      <div className="grid gap-3">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-primary">测试环境</h3>
          <p className="mt-2 text-sm leading-6 text-muted">
            {FIELD_TEST_POLICY.paused ? `${FIELD_TEST_POLICY.statement}，这部分暂停公开。恢复之后：` : null}
            每条测速记录注明测试网络（运营商与带宽）、测试工具与版本、客户端与协议、测试日期与时段，并附日志或截图凭证。
          </p>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-primary">数据采集规则与门槛</h3>
          <p className="mt-2 text-sm leading-6 text-muted">
            稳定性需要最近 {SCORE_REQUIREMENTS.stability.windowDays} 天内 ≥ {SCORE_REQUIREMENTS.stability.minPeakTests} 条晚高峰测速、覆盖 ≥{" "}
            {SCORE_REQUIREMENTS.stability.minRegions} 个地区；性价比需要 ≥ {SCORE_REQUIREMENTS.value.minVerifiedPlans} 个已核实套餐；客户端与支持需要附来源的编辑评估。
            {FIELD_TEST_POLICY.paused ? `${FIELD_TEST_POLICY.statement}，实测维度暂不计分，门槛不变。` : null}
          </p>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-primary">更新机制与局限性</h3>
          <p className="mt-2 text-sm leading-6 text-muted">
            数据按来源逐条核对并记录核实日期；超过有效期会标记“已过期”。单一测试网络无法代表所有地区与运营商，结果仅供参考。
          </p>
          <Link href="/methodology/" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
            阅读完整方法说明 →
          </Link>
        </div>
      </div>
    </div>
  );
}
