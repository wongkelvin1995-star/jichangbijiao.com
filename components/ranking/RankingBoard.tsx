import Link from "next/link";
import type { CSSProperties } from "react";

import { BrandIcon } from "@/components/brand/BrandIcon";
import { DataStatusRow } from "@/components/brand/DataStatusRow";
import { SponsoredBadge } from "@/components/ui/StatusBadge";
import { formatMoney, NO_DATA_LABEL, VERIFICATION_LABEL } from "@/lib/format";
import {
  PROFILE_DIMENSIONS,
  PROFILE_RANK_CONFIG,
  profileExcludedPlansText,
  profileRankDisclaimers,
  profileRankDriversText,
  profileRankMethod,
  type ProfileBand,
  type ProfileRanking,
  type ProfileRankRow,
} from "@/lib/profile-ranking";
import { buildBrandFacts, buildFieldTestRows, coverageLabel, dimensionCoverage, type FieldTestRow } from "@/lib/ranking-facts";
import { DIMENSION_LABEL, FIELD_TEST_DIMENSIONS, FIELD_TEST_POLICY, SCORE_MODEL_VERSION, SCORE_WEIGHTS, type ScoreDimension } from "@/lib/scoring";
import type { BrandSummary } from "@/lib/view-models";

import styles from "./ranking.module.css";

/** 既没有综合分、也排不出资料面名次时显示的说明，文字固定 */
const EMPTY_NOTICE = "当前暂无符合完整评分条件的品牌。你仍可以查看已核验套餐、品牌资料以及已公开的测试记录。";

/** 综合资料卡默认展开多少个品牌，其余放进原生 <details>（内容仍在 HTML 里，可被抓取） */
const PREVIEW_COUNT = 6;

/** 维度顺序与权重都来自评分模型的常量，不在这里写死 */
const DIMENSIONS = Object.keys(SCORE_WEIGHTS) as ScoreDimension[];
const MAX_WEIGHT = Math.max(...DIMENSIONS.map((d) => SCORE_WEIGHTS[d]));

const PR = PROFILE_RANK_CONFIG;

const FIELD_ROW_DOT: Record<FieldTestRow["state"], string> = {
  // 因站点口径不计分：中性色，不是警告
  paused: "bg-border",
  sufficient: "bg-success",
  insufficient: "bg-warning",
};

/** 分档只有「靠前」用强调色；「中段」「靠后」都用中性色——这是价格与订阅政策的排名，靠后不等于不好 */
const BAND_BADGE: Record<ProfileBand, string> = { top: "badge-success", middle: "badge-neutral", bottom: "badge-neutral" };

function ratioStyle(ratio: number): CSSProperties {
  return { "--ratio": ratio } as CSSProperties;
}

function rankText(rank: number, tied: boolean): string {
  return `第 ${rank} 名${tied ? "（并列）" : ""}`;
}

function rangeText(best: number, worst: number): string {
  return best === worst ? `始终第 ${best} 名` : `${best}–${worst} 名`;
}

/**
 * 综合分（五个维度）的权重图例：每个维度的百分比由 SCORE_WEIGHTS 算出，条形长度是它占最大权重的比例。
 * 每个维度下面那行状态（暂不计分 / 尚未评分 / N 个品牌已计分）由传入的品牌数据统计，不写死。
 */
function WeightLegend({ brands, profileShown }: { brands: BrandSummary[]; profileShown: boolean }) {
  const coverage = DIMENSIONS.map((d) => ({ d, c: dimensionCoverage(brands, d) }));
  const pausedLabels = coverage.filter(({ d, c }) => FIELD_TEST_DIMENSIONS.includes(d) && c.paused).map(({ d }) => DIMENSION_LABEL[d]);
  const unscoredLabels = coverage.filter(({ d, c }) => !FIELD_TEST_DIMENSIONS.includes(d) && c.total > 0 && c.scored === 0).map(({ d }) => DIMENSION_LABEL[d]);

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-semibold text-text">综合分的 {DIMENSIONS.length} 个维度与权重</h3>
        <p className="text-xs text-muted">评分模型 {SCORE_MODEL_VERSION}</p>
      </div>
      <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {coverage.map(({ d, c }) => {
          const pct = Math.round(SCORE_WEIGHTS[d] * 100);
          return (
            <li key={d} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate text-slate-200">{DIMENSION_LABEL[d]}</span>
                <span className="tnum shrink-0 font-semibold text-text">{pct}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg/80" aria-hidden="true">
                <div className={`${styles.weightFill} h-full rounded-full bg-gradient-to-r from-primary to-accent`} style={ratioStyle(SCORE_WEIGHTS[d] / MAX_WEIGHT)} />
              </div>
              <p className="tnum mt-1 text-xs leading-4 text-muted">{coverageLabel(c)}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs leading-5 text-muted">
        综合分 = 各维度得分乘以权重后相加，满分 100 分。全部维度都有分数才会计算综合分，任何一项没有分数就不出综合分。
        {pausedLabels.length ? `${FIELD_TEST_POLICY.statement}，${pausedLabels.join("、")}暂不计分。` : null}
        {unscoredLabels.length ? `${unscoredLabels.join("、")}的编辑评估还没有录入，目前只展示已核实的资料。` : null}
        {profileShown ? `所以综合分暂不计算；上面的名次用的是「${PR.boardTitle}」自己的三项规则，和这里的权重无关。` : null}
        综合分只读取测速记录、套餐与附来源的编辑评估；{PR.scoreName}只读已核实的月付套餐与品牌档案里的订阅链接政策；两者都不读取赞助与推广字段。
      </p>
    </div>
  );
}

/**
 * 资料面排名表。全部品牌都直接输出在 HTML 里，不折叠、不依赖脚本。
 * 「分档 / 换权重后」紧挨着资料分：较窄的屏幕不用横向滚动也能看到这个名次稳不稳。
 * 每一格同时给出原始数值（价格、档位、政策）和换算出来的分数，读者可以对着价格表逐项复算。
 */
function ProfileRankTable({ rows, byId }: { rows: ProfileRankRow[]; byId: Map<string, BrandSummary> }) {
  return (
    <>
      <div className="table-wrap">
        <table className="data-table min-w-[1080px] table-fixed">
          <caption className="sr-only">
            {PR.boardTitle}（{PR.boardTag}）：名次、品牌、{PR.scoreName}、分档与换权重后的名次区间、{PROFILE_DIMENSIONS.map((d) => PR.labels[d]).join("、")}
          </caption>
          {/* 固定列宽：不定宽时长文字会把数字列挤到换行，各行对不齐 */}
          <colgroup>
            <col className="w-[84px]" />
            <col className="w-[180px]" />
            <col className="w-[86px]" />
            <col className="w-[150px]" />
            <col className="w-[190px]" />
            <col className="w-[170px]" />
            <col className="w-[220px]" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">名次</th>
              <th scope="col">品牌</th>
              <th scope="col" className="num">
                {PR.scoreName}
              </th>
              <th scope="col">分档 · 换权重后</th>
              {PROFILE_DIMENSIONS.map((d) => (
                <th key={d} scope="col">
                  {PR.labels[d]}
                  <span className="tnum ml-1.5 font-normal text-muted/80">{PR.weights[d]}%</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const b = byId.get(r.brandId) as BrandSummary;
              return (
                <tr key={r.brandId}>
                  <td>
                    <span className="tnum block text-lg font-bold text-text">{r.rank}</span>
                    {r.tied ? <span className="block text-xs whitespace-nowrap text-muted">并列</span> : null}
                  </td>
                  <th scope="row" className="px-4 py-3 text-left align-top font-normal">
                    <span className="flex min-w-0 items-start gap-2.5">
                      <BrandIcon name={b.name} icon={b.icon} size={32} className="shrink-0" />
                      <span className="min-w-0">
                        <Link href={`/brands/${b.slug}/`} prefetch={false} className="block truncate font-semibold text-text hover:text-primary" title={b.name}>
                          {b.name}
                        </Link>
                        {b.sponsored ? (
                          <span className="mt-1 block">
                            <SponsoredBadge />
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </th>
                  <td className="num">
                    <span className="tnum text-lg font-bold text-primary">{r.total}</span>
                  </td>
                  <td>
                    <span className={`${BAND_BADGE[r.band]} whitespace-nowrap`}>{PR.bandLabels[r.band]}</span>
                    <span className="tnum mt-1 block text-xs whitespace-nowrap text-muted">{rangeText(r.rankBest, r.rankWorst)}</span>
                  </td>
                  <td>
                    <span className="block whitespace-nowrap">
                      <span className="tnum font-semibold text-text">{formatMoney(r.entry.price)}</span>
                      {/* 分隔符写成文字：复制或读屏时不会把价格和分数连成一串 */}
                      <span className="tnum ml-1.5 text-xs text-muted">· {r.scores.entryPrice} 分</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted" title={r.entry.planName}>
                      {r.entry.planName} · {r.entry.trafficGB} GB
                    </span>
                  </td>
                  <td>
                    <span className="block whitespace-nowrap">
                      <span className="tnum font-semibold text-text">¥{r.unitPrice.toFixed(4)}</span>
                      <span className="tnum ml-1.5 text-xs text-muted">· {r.scores.unitPrice} 分</span>
                    </span>
                    <span className="mt-0.5 block text-xs whitespace-nowrap text-muted">{r.tiers.length} 个月付档的平均</span>
                  </td>
                  <td>
                    <span className="block text-xs leading-5 text-slate-300">{PR.subscriptionLabels[r.policy]}</span>
                    <span className="tnum mt-0.5 block text-xs text-muted">{r.scores.subscription} 分</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted md:hidden">表格较宽，可以左右滑动查看。</p>
    </>
  );
}

/**
 * 资料面排名：榜单名称已经是模块的大标题，这里不再重复；最显眼的位置放「不是速度排名」，
 * 然后是名次表、由数据算出的「名次跟着什么走」、按规则排除的套餐、没参与排名的品牌、计分规则。
 */
function ProfileRankSection({ ranking, byId }: { ranking: ProfileRanking; byId: Map<string, BrandSummary> }) {
  const method = profileRankMethod();
  const [lead, ...notes] = profileRankDisclaimers();
  const rows = ranking.rows.filter((r) => byId.has(r.brandId));
  const count = (band: ProfileBand) => rows.filter((r) => r.band === band).length;
  const unranked = ranking.unranked.filter((u) => byId.has(u.brandId));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const drivers = profileRankDriversText(ranking.drivers, nameOf);
  const excluded = profileExcludedPlansText(
    ranking.excludedPlans.filter((p) => byId.has(p.brandId)),
    nameOf,
  );

  return (
    <section aria-labelledby="profile-rank-title" className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 id="profile-rank-title" className="text-base font-semibold text-text">
          名次与计分
        </h3>
        <span className="badge-warning whitespace-nowrap">{PR.boardTag}</span>
        <span className="text-xs text-muted">模型 {PR.version}</span>
      </div>

      <div className="card mt-3 border-warning/30 p-4 sm:p-5">
        <p className="text-sm leading-6 font-medium text-slate-100">{lead}</p>
        <p className="mt-2 text-sm leading-6 text-muted">{notes[0]}</p>
      </div>

      <div className="mt-4 min-w-0">
        <ProfileRankTable rows={rows} byId={byId} />
      </div>

      <div className="tnum mt-3 space-y-2 text-xs leading-5 text-muted">
        <p>
          「分档 · 换权重后」一栏是稳健性检验：把三项权重各在基准上下 {PR.neighborhoodPct} 个百分点内逐组试算（共 {ranking.neighborhoodCombos} 组），记下每家出现过的最好与最差名次；分档按并列组实际占的位置判断，规则见下方。
          {rows.length} 家里稳在前三分之一的有 {count("top")} 家，稳在后三分之一的有 {count("bottom")} 家，其余 {count("middle")} 家的名次会随权重变动，相差两三分不代表有明显差距。
        </p>
        {drivers ? <p>{drivers}</p> : null}
        {excluded ? <p>{excluded}</p> : null}
      </div>

      {unranked.length ? (
        <div className="card mt-4 p-4">
          <h4 className="text-sm font-semibold text-text">没有参与排名的品牌</h4>
          <ul className="mt-2 space-y-1 text-sm leading-6 text-muted">
            {unranked.map((u) => (
              <li key={u.brandId}>
                {nameOf(u.brandId)}：{u.missing.join("；")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="card mt-4 p-5">
        <h4 className="text-sm font-semibold text-text">这个名次是怎么算的</h4>
        <ul className="mt-3 space-y-3 text-sm leading-6">
          {method.items.map((it) => (
            <li key={it.key}>
              <span className="font-semibold text-slate-200">
                {it.label} <span className="tnum font-normal text-muted">权重 {it.weightPct}%</span>
              </span>
              <span className="block text-muted">{it.rule}</span>
            </li>
          ))}
        </ul>
        <ul className="mt-4 space-y-1.5 text-xs leading-5 text-muted">
          <li>{method.scope}</li>
          <li>{method.total}</li>
          <li>{method.ties}</li>
          <li>{method.bands}</li>
          <li>{method.missing}</li>
          <li>{method.relative}</li>
          <li>{method.notScored}</li>
        </ul>
        <h4 className="mt-5 text-sm font-semibold text-text">读这张榜之前</h4>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-5 text-muted">
          {notes.slice(1).map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-5 text-muted">
          完整规则见
          <Link href="/methodology/#profile-rank" prefetch={false} className="link-inline">
            评分方法
          </Link>
          ；推广链接与赞助的披露见
          <Link href="/disclosure/" prefetch={false} className="link-inline">
            商业推广声明
          </Link>
          ；按价格单项比较可以看
          <a href="#pricing" className="link-inline">
            套餐价格排行榜
          </a>
          。
        </p>
      </div>
    </section>
  );
}

/**
 * 一个品牌的综合资料卡：资料面名次（如有）、已核实的套餐 / 线路 / 设备 / 客服资料逐行列出。
 * 文字全部由 lib/ranking-facts.ts 从 BrandSummary 整理出来，卡片自己不做任何计算。
 */
function FactsCard({ brand, showRank }: { brand: BrandSummary; showRank: boolean }) {
  const facts = buildBrandFacts(brand);
  const rank = showRank ? brand.profileRank : null;
  // 卡片上已经写了「资料面排名（不含实测）」时，不再重复一行实测口径
  const fieldRows = buildFieldTestRows(brand.score.dimensions).filter((r) => !(rank && r.state === "paused"));
  const verified = brand.dataStatus === "verified";

  return (
    <li className="card min-w-0 p-4">
      <div className="flex min-w-0 items-start gap-2.5">
        <BrandIcon name={brand.name} icon={brand.icon} size={36} />
        <div className="min-w-0 flex-1">
          <Link href={`/brands/${brand.slug}/`} prefetch={false} className="block truncate text-sm font-semibold text-text hover:text-primary" title={brand.name}>
            {brand.name}
          </Link>
          {brand.verifiedAt ? (
            <p className="tnum mt-0.5 text-xs leading-4 text-muted">
              资料核实于 <time dateTime={brand.verifiedAt}>{brand.verifiedAt}</time>
            </p>
          ) : null}
        </div>
        <span className={`${verified ? "badge-success" : "badge-warning"} shrink-0 whitespace-nowrap`}>资料{VERIFICATION_LABEL[brand.dataStatus]}</span>
      </div>

      {/* dl 的直接子元素是只包着 dt + dd 的 div；圆点放在 dt 里，纯装饰 */}
      <dl className="mt-3 space-y-2 text-xs leading-5">
        {rank ? (
          <div className="relative min-w-0 pl-4">
            <dt className="text-slate-300">
              <span aria-hidden="true" className="dot absolute top-[0.45rem] left-0 bg-primary" />
              {PR.boardTitle}（{PR.boardTag}）
            </dt>
            <dd className="tnum break-words text-muted">
              {rankText(rank.rank, rank.tied)} · {PR.scoreName} {rank.total} · {PR.bandLabels[rank.band]}（换权重后{rangeText(rank.rankBest, rank.rankWorst)}）
            </dd>
          </div>
        ) : null}
        {facts.map((f) => (
          <div key={f.key} className="relative min-w-0 pl-4">
            <dt className="text-slate-300">
              <span aria-hidden="true" className={`dot absolute top-[0.45rem] left-0 ${f.text ? (f.key === "caution" ? "bg-accent" : verified ? "bg-success" : "bg-border") : "bg-border"}`} />
              {f.label}
            </dt>
            <dd className={`break-words ${f.text ? "text-muted" : "no-data"}`}>{f.text ?? NO_DATA_LABEL}</dd>
          </div>
        ))}
        {fieldRows.map((r) => (
          <div key={r.label} className="relative min-w-0 pl-4">
            <dt className="text-slate-300">
              <span aria-hidden="true" className={`dot absolute top-[0.45rem] left-0 ${FIELD_ROW_DOT[r.state]}`} />
              {r.label}
            </dt>
            <dd className="tnum break-words text-muted">{r.text}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

/** 综合资料卡列表：默认露出前几张，其余放进 <details>；展开和收起各有自己的按钮文字 */
function FactsCards({ brands, showRank }: { brands: BrandSummary[]; showRank: boolean }) {
  if (!brands.length) return <p className="no-data mt-4 text-sm">{NO_DATA_LABEL}</p>;
  const preview = brands.slice(0, PREVIEW_COUNT);
  const rest = brands.slice(PREVIEW_COUNT);
  return (
    <>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {preview.map((b) => (
          <FactsCard key={b.id} brand={b} showRank={showRank} />
        ))}
      </ul>
      {rest.length ? (
        <details className="group mt-4">
          <summary className={`${styles.toggleSummary} btn-secondary btn-sm`}>
            <span className="group-open:hidden">展开其余 {rest.length} 个品牌的资料卡</span>
            <span className="hidden group-open:inline">收起，只看前 {preview.length} 个</span>
          </summary>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rest.map((b) => (
              <FactsCard key={b.id} brand={b} showRank={showRank} />
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

/**
 * 排行榜模块的主体。
 *  - 有品牌算出了综合分：显示综合分排名表；
 *  - 综合分暂不计算（实测口径暂停）而资料面排名可算：显示「资料面排名（不含实测）」，
 *    它有自己的名字、自己的规则和显眼的限制说明，不冒充综合分；
 *  - 两者都没有：只显示一句说明。
 * 不管哪种情况，没有综合分的品牌都会以综合资料卡的形式列出已核实的资料。
 * profileShown 由页面判断一次后传入（首屏统计卡用的是同一个值）；所有数字都来自传入的数据，组件自己不做估算。
 */
export function RankingBoard({ brands, ranking, profileShown }: { brands: BrandSummary[]; ranking: ProfileRanking; profileShown: boolean }) {
  const scored = brands
    .filter((b) => b.score.overall !== null)
    .sort((a, b) => (b.score.overall ?? 0) - (a.score.overall ?? 0) || a.name.localeCompare(b.name, "zh-CN"));
  const unscored = brands.filter((b) => b.score.overall === null);
  const byId = new Map(brands.map((b) => [b.id, b]));

  // 资料卡的先后：有资料面排名时按名次（并列按品牌 ID），其余保持传入顺序（平台收录顺序）
  const order = new Map(ranking.rows.map((r, i) => [r.brandId, i]));
  const cards = profileShown ? [...unscored].sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER)) : unscored;
  const allVerified = cards.length > 0 && cards.every((b) => b.dataStatus === "verified");

  return (
    <div className="mt-6 grid gap-6">
      {scored.length ? (
        <div className="min-w-0">
          <div className="table-wrap">
            <table className="data-table">
              <caption className="sr-only">机场综合评分排行：名次、品牌、综合分、各维度得分与数据状态</caption>
              <thead>
                <tr>
                  <th scope="col" className="num">
                    名次
                  </th>
                  <th scope="col">品牌</th>
                  <th scope="col" className="num">
                    综合分
                  </th>
                  {DIMENSIONS.map((d) => (
                    <th key={d} scope="col" className="num">
                      {DIMENSION_LABEL[d]}
                      <span className="tnum block font-normal text-muted/80">{Math.round(SCORE_WEIGHTS[d] * 100)}%</span>
                    </th>
                  ))}
                  <th scope="col">数据状态</th>
                </tr>
              </thead>
              <tbody>
                {scored.map((b, i) => (
                  <tr key={b.id}>
                    <td className="num tnum text-lg font-bold">{i + 1}</td>
                    <td>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <BrandIcon name={b.name} icon={b.icon} size={36} />
                        <div className="min-w-0">
                          <Link href={`/brands/${b.slug}/`} prefetch={false} className="font-semibold text-text hover:text-primary">
                            {b.name}
                          </Link>
                          {b.sponsored ? (
                            <div className="mt-1">
                              <SponsoredBadge />
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="num tnum text-lg font-bold text-primary">{b.score.overall}</td>
                    {b.score.dimensions.map((d) => (
                      <td key={d.key} className="num tnum">
                        {d.score !== null ? d.score : <span className="no-data text-xs">{NO_DATA_LABEL}</span>}
                      </td>
                    ))}
                    <td className="min-w-52">
                      <DataStatusRow statuses={b.statuses} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted md:hidden">可左右滑动查看全部列</p>
        </div>
      ) : null}

      {profileShown ? <ProfileRankSection ranking={ranking} byId={byId} /> : null}

      {!scored.length && !profileShown ? (
        <div className="card border-warning/30 p-5">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="dot mt-2 bg-warning" />
            <p className="min-w-0 text-sm leading-6 text-slate-200">{EMPTY_NOTICE}</p>
          </div>
        </div>
      ) : null}

      {cards.length ? (
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-text">{scored.length ? "还没有综合分的品牌" : `各品牌${allVerified ? "已核实的" : ""}综合资料`}</h3>
          <p className="mt-1.5 text-sm leading-6 text-muted">
            {profileShown ? `按上面${PR.boardTitle}的先后排列，并列的品牌按品牌 ID 字母顺序。` : "按平台收录顺序排列，顺序不代表名次。"}
            卡片内容取自{allVerified ? "已核对的" : ""}品牌资料与套餐记录：套餐与价格、线路与节点、设备与客户端、客服与退款。其中节点数量、地区、线路类型与协议取自品牌方材料（资料文档或品牌方提供的节点记录），本站未逐个核查。
          </p>
          <FactsCards brands={cards} showRank={profileShown} />
        </div>
      ) : null}

      <WeightLegend brands={brands} profileShown={profileShown} />
    </div>
  );
}
