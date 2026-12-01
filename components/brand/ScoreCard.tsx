import Link from "next/link";

import { PROFILE_RANK_CONFIG, profileScopeNote } from "@/lib/profile-ranking";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import type { BrandSummary, ScoreView } from "@/lib/view-models";

const PR = PROFILE_RANK_CONFIG;

/**
 * 品牌页的综合评分卡。
 *
 * 没有综合分时分两种说法：
 *  - 实测维度因站点口径（暂不提供实测截图）而不计分 → 写口径，用中性色，不写「数据不足」，
 *    因为这不是这个品牌的资料没补齐；
 *  - 其余情况（有记录但没到门槛、缺编辑评估）→ 照旧提示还差什么。
 *
 * 综合分暂不计算、而这个品牌在「资料面排名」里有名次时，把名次单独列在一个框里：
 * 它有自己的名字和「不含实测」标记，不放进综合分的位置，免得被读成综合分。
 */
export function ScoreCard({ score, brandName, profileRank }: { score: ScoreView; brandName: string; profileRank: BrandSummary["profileRank"] }) {
  const pausedDims = score.dimensions.filter((d) => d.paused);
  // 不是因为口径、而是确实还缺数据的维度
  const pendingDims = score.dimensions.filter((d) => !d.sufficient && !d.paused);
  const showProfileRank = score.overall === null && pausedDims.length > 0 && profileRank !== null;

  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">综合评分</h2>
          <p className="mt-1 text-xs text-muted">评分模型 {score.modelVersion} · 不受商业合作影响</p>
        </div>
        <div className="text-right">
          {score.overall !== null ? (
            <>
              <div className="tnum text-4xl font-extrabold text-text">{score.overall}</div>
              <div className="text-xs text-muted">/ 100</div>
            </>
          ) : pausedDims.length ? (
            <span className="badge-neutral">综合分暂不计算</span>
          ) : (
            <span className="badge-warning">数据不足，暂不评分</span>
          )}
        </div>
      </div>

      {showProfileRank && profileRank ? (
        <div className="mt-5 rounded-xl border border-border bg-bg/40 p-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h3 className="text-sm font-semibold text-text">{PR.boardTitle}</h3>
            <span className="badge-warning whitespace-nowrap">{PR.boardTag}</span>
          </div>
          <p className="tnum mt-2 text-sm leading-6 text-slate-200">
            第 {profileRank.rank} 名{profileRank.tied ? "（并列）" : ""}，共 {profileRank.of} 个品牌 · {PR.scoreName} {profileRank.total} · {PR.bandLabels[profileRank.band]}
          </p>
          <p className="tnum mt-1 text-xs leading-5 text-muted">
            只比月付价格与订阅链接政策，不代表速度与稳定性，也不等于推荐。把权重上下调 {PR.neighborhoodPct} 个百分点后，这个品牌的名次
            {profileRank.rankBest === profileRank.rankWorst ? `始终是第 ${profileRank.rankBest} 名` : `在第 ${profileRank.rankBest} 到第 ${profileRank.rankWorst} 名之间`}。
            <Link href="/ranking/#ranking" className="link-inline ml-1">
              查看完整榜单与规则
            </Link>
          </p>
          {/* 同一张卡上「套餐性价比」的分数可能和资料面名次方向相反，这里说明两者口径不同 */}
          <p className="mt-1 text-xs leading-5 text-muted">{profileScopeNote()}</p>
        </div>
      ) : null}

      <ul className="mt-5 space-y-3">
        {score.dimensions.map((d) => (
          <li key={d.key}>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-slate-200">
                {d.label} <span className="tnum text-xs text-muted">（权重 {Math.round(d.weight * 100)}%）</span>
              </span>
              {/* 没有分数时写明原因，不留一个短横线：口径暂停的写「暂不计分」，其余写「未评分」——
                  具体缺什么写在下面那行说明里。这里不写「暂无可核实数据」：资料可能是核实过的，缺的只是这一项的评分。 */}
              {d.score !== null ? (
                <span className="tnum font-semibold text-text">{d.score}</span>
              ) : (
                <span className="text-xs whitespace-nowrap text-muted">{d.paused ? "暂不计分" : "未评分"}</span>
              )}
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg/80" aria-hidden="true">
              <div className={`h-full rounded-full ${d.sufficient ? "bg-gradient-to-r from-primary to-secondary" : "bg-border"}`} style={{ width: `${d.score ?? 0}%` }} />
            </div>
            <p className={`mt-1 text-xs ${d.sufficient || d.paused ? "text-muted" : "text-warning/90"}`}>{d.completeness}</p>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-xs leading-5 text-muted">
        {score.overall !== null
          ? "各维度分数的证据来源、计算日期与门槛说明见评分方法页。"
          : pausedDims.length
            ? `${FIELD_TEST_POLICY.statement}，${pausedDims.map((d) => d.label).join("、")}暂不计分，所以 ${brandName} 暂不输出综合分，也不会用别的数据顶替。${
                // 用各维度自己的说明，不写死成「缺编辑评估」：性价比缺已核实套餐时也会落在这里
                pendingDims.length ? `其余未计分的维度：${pendingDims.map((d) => `${d.label}（${d.completeness}）`).join("、")}。` : ""
              }`
            : `${brandName} 尚未满足全部 ${score.dimensions.length} 个维度的数据门槛，因此不输出综合分。补齐测速记录、已核实套餐与编辑评估后会自动计算。`}
        <Link href="/methodology/" className="link-inline ml-1">
          查看评分方法
        </Link>
      </p>
    </div>
  );
}
