import Link from "next/link";

import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { NO_DATA_LABEL } from "@/lib/format";
import { PROFILE_RANK_CONFIG } from "@/lib/profile-ranking";
import { FIELD_TEST_POLICY } from "@/lib/scoring";

import styles from "./ranking.module.css";

/** Hero 统计卡用到的数字，全部来自数据层（lib/data.ts 的 getSiteStats），这里不写任何固定数值 */
export interface RankingHeroStats {
  /** 已收录的品牌数 */
  brands: number;
  /** 五个评分维度全部达标、已有综合分的品牌数 */
  scoredBrands: number;
  /** 进入资料面排名（不含实测）的品牌数 */
  profileRankedBrands: number;
  /** 已收录的套餐总数 */
  totalPlans: number;
  /** 已核验的套餐数 */
  verifiedPlans: number;
  /** 品牌资料完整度：公开品牌在基础资料上的平均完成比例（0–100 的整数） */
  profileCompletionPct: number;
  /** 基础资料全部有值的品牌数 */
  profileCompleteBrands: number;
  /** 基础资料的项数 */
  profileFieldCount: number;
  /** 数据最近更新日期（YYYY-MM-DD）；没有记录时为 null */
  lastDataUpdate: string | null;
}

const UNIT_CLASS = "ml-1 text-sm font-medium tracking-normal text-muted";
const NOTE_CLASS = "mt-1 block text-xs leading-5 font-normal tracking-normal text-muted";

function count(n: number): string {
  return n.toLocaleString("zh-CN");
}

/**
 * 排行榜页首屏：面包屑、全页唯一的 H1、副标题、三个页内入口和五张统计卡。
 * 文字与数字都直接输出在服务端 HTML 中，不依赖脚本。
 */
export function RankingHero({
  stats,
  fieldTestsPaused,
  profileShown,
}: {
  stats: RankingHeroStats;
  /** 实测口径暂停、综合分暂不计算（由页面统一判断后传入） */
  fieldTestsPaused: boolean;
  /** 榜单此刻排的是资料面排名（由页面统一判断后传入，和榜单组件用同一个值） */
  profileShown: boolean;
}) {
  // 口径暂停期间榜单排的是「资料面排名」：副标题和第二张统计卡都要照实说，不再承诺综合评分与测速
  const profileMode = profileShown;
  return (
    <section className="hero-shell" aria-labelledby="ranking-hero-title">
      {/* 背景：细网格与两团缓慢移动的光晕，纯装饰 */}
      <div className="hero-grid" aria-hidden="true" />
      <div className={`hero-orb ${styles.orbBlue}`} aria-hidden="true" />
      <div className={`hero-orb ${styles.orbTeal}`} aria-hidden="true" />

      <div className="container-x pt-8 pb-10 sm:pt-10 sm:pb-12 lg:pb-14">
        <Breadcrumbs items={[{ name: "机场排行榜", path: "/ranking/" }]} />

        <p className="kicker-lab mt-7">01 · 数据总览</p>
        <h1 id="ranking-hero-title" className="text-[2rem] leading-tight font-extrabold tracking-tight sm:text-5xl lg:text-[3.25rem]">
          <span className="inline-block">2026</span> <span className="text-lab inline-block">机场排行榜</span>
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-pretty text-muted sm:text-lg sm:leading-8">
          {profileMode
            ? `按已核实的资料排名、分计费周期比较套餐价格，并逐项核对品牌资料。${FIELD_TEST_POLICY.statement}，名次不含实测，不代表哪家更快更稳。`
            : "综合机场评测、套餐价格比较、节点速度测试与服务分析。"}
        </p>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <a href="#ranking" className="btn-primary px-4 whitespace-nowrap sm:px-5">
            {profileMode ? `查看${PROFILE_RANK_CONFIG.boardTitle}` : "查看综合榜"}
          </a>
          <a href="#pricing" className="btn-secondary px-4 whitespace-nowrap sm:px-5">
            套餐对比
          </a>
          <a href="#speed" className="btn-secondary px-4 whitespace-nowrap sm:px-5">
            节点测速
          </a>
        </div>

        {/* 五张统计卡：手机每行两张，平板每行三张，宽屏一行五张 */}
        <dl className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <div className="stat-tile min-w-0">
            <dt>已收录品牌</dt>
            <dd>
              {count(stats.brands)}
              <span className={UNIT_CLASS}>个</span>
            </dd>
          </div>

          {/*
            * 第二张卡：口径暂停期间显示进入资料面排名的品牌数，并写明它不含实测、不是综合分；
            * 否则显示有综合分的品牌数——这里的 0 是真实的计数，照实显示并写明原因。
            */}
          {profileMode ? (
            <div className="stat-tile min-w-0">
              <dt>已排出资料面名次</dt>
              <dd>
                {count(stats.profileRankedBrands)}
                <span className={UNIT_CLASS}>个</span>
                <span className={NOTE_CLASS}>{`${PROFILE_RANK_CONFIG.boardTag}；综合分暂不计算`}</span>
              </dd>
            </div>
          ) : (
            <div className="stat-tile min-w-0">
              <dt>达到评分条件的品牌</dt>
              <dd>
                {count(stats.scoredBrands)}
                <span className={UNIT_CLASS}>个</span>
                <span className={NOTE_CLASS}>
                  {stats.scoredBrands > 0 ? "已计算综合分并进入综合榜" : fieldTestsPaused ? "实测维度暂不计分，综合分暂不计算" : "暂无品牌的数据达到完整评分条件"}
                </span>
              </dd>
            </div>
          )}

          <div className="stat-tile min-w-0">
            <dt>已核验套餐</dt>
            <dd>
              {count(stats.verifiedPlans)}
              <span className={UNIT_CLASS}>个</span>
              <span className={NOTE_CLASS}>{`共收录 ${count(stats.totalPlans)} 个套餐`}</span>
            </dd>
          </div>

          {/*
            * 品牌资料完整度：公开品牌在基础资料上的平均完成比例，由数据层实时算出。
            * 只看字段有没有可核实的值，与测速、评分无关；明细在资料统计中心
            */}
          <div className="stat-tile min-w-0">
            <dt>品牌资料完整度</dt>
            <dd>
              {count(stats.profileCompletionPct)}
              <span className={UNIT_CLASS}>%</span>
              <span className="mt-1 block text-xs leading-5 font-medium tracking-normal text-slate-200">
                {`${count(stats.profileCompleteBrands)} 个品牌 ${stats.profileFieldCount} 项全有值`}
              </span>
              <Link href="/statistics/" prefetch={false} className="mt-0.5 block text-xs leading-5 font-normal tracking-normal text-primary hover:underline">
                查看资料统计中心
              </Link>
            </dd>
          </div>

          <div className="stat-tile col-span-2 min-w-0 md:col-span-1">
            <dt>最近数据更新</dt>
            {stats.lastDataUpdate ? (
              <dd className="text-lg leading-8 sm:text-xl sm:leading-8">
                <time dateTime={stats.lastDataUpdate}>{stats.lastDataUpdate}</time>
              </dd>
            ) : (
              <dd className="text-sm leading-8 font-normal tracking-normal">
                <span className="no-data">{NO_DATA_LABEL}</span>
              </dd>
            )}
          </div>
        </dl>
      </div>

      <div className="divider absolute inset-x-0 bottom-0" aria-hidden="true" />
    </section>
  );
}
