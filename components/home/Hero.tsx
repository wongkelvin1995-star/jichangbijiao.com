import Link from "next/link";

import { NO_DATA_LABEL } from "@/lib/format";
import { HOME_H1_EMPHASIS, HOME_SEO } from "@/lib/site";

import { StatCounter } from "../ui/StatCounter";
import { BrandSearch, type BrandSearchItem } from "./BrandSearch";
import { HeroVisual, type HeroOverview } from "./HeroVisual";
import styles from "./hero.module.css";

/** Hero 底部四张统计卡用到的数字，全部来自数据层（lib/data.ts 的 getSiteStats） */
export interface HeroStats {
  /** 已收录的品牌数 */
  brands: number;
  /** 已收录的套餐总数 */
  totalPlans: number;
  /** 其中已核验的套餐数 */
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

/** 副标题分成两段输出：一行放不下时在逗号后换行，不会断在词中间（2026-12-11 站长给的首屏文字） */
const SUBTITLE = ["通过品牌资料、套餐价格、流量成本与线路特点进行横向比较，", "让机场选择更透明、更容易理解。"] as const;

const UNIT_CLASS = "ml-1 text-sm font-medium tracking-normal text-muted";

/** 把标题按要强调的词拆成三段，这个词用渐变色强调；标题里没有这个词时返回 null，整句原样输出 */
function splitByName(title: string, name: string): [string, string, string] | null {
  const at = name ? title.indexOf(name) : -1;
  if (at < 0) return null;
  return [title.slice(0, at), name, title.slice(at + name.length)];
}

/**
 * 首页首屏。H1、文案与统计数字都直接输出在服务端 HTML 中，不依赖脚本。
 * 桌面端左侧是文字、入口与品牌搜索，右侧是数据面板；手机端依次为标题、文字、按钮、搜索、数据面板、统计卡。
 */
export function Hero({ brands, stats, overview }: { brands: BrandSearchItem[]; stats: HeroStats; overview: HeroOverview }) {
  const title = splitByName(HOME_SEO.h1, HOME_H1_EMPHASIS);

  return (
    <section className={`hero-shell ${styles.shell}`}>
      {/* 背景：细网格与两团缓慢移动的光晕，纯装饰 */}
      <div className={styles.backdrop} aria-hidden="true">
        <div className="hero-grid" />
        <div className={`hero-orb ${styles.orbBlue}`} />
        <div className={`hero-orb ${styles.orbTeal}`} />
      </div>

      <div className="container-x pt-10 pb-12 sm:pt-12 sm:pb-14 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-12">
          {/* z-10：搜索下拉列表要盖在右侧面板和下方统计卡上面 */}
          <div className="relative z-10 min-w-0">
            <p className="kicker-lab">机场比较 · COMPARE LAB · 2026</p>

            <h1 className={styles.title}>
              {title ? (
                <>
                  {title[0]}
                  <span className="text-lab inline-block">{title[1]}</span>
                  {/* 后半句正常换行：标点「：」紧跟在强调词后面，不会单独起一行 */}
                  {title[2] ? <span>{title[2]}</span> : null}
                </>
              ) : (
                HOME_SEO.h1
              )}
            </h1>

            <p className="mt-4 text-lg leading-8 font-semibold text-text sm:text-xl">
              {SUBTITLE.map((part) => (
                <span key={part} className="inline-block">
                  {part}
                </span>
              ))}
            </p>

            <p className="mt-4 max-w-[38rem] text-base leading-7 text-pretty text-muted sm:text-[1.0625rem] sm:leading-8">
              汇集不同机场品牌的套餐价格、流量配置、节点表现、设备兼容性与服务信息，提供清晰直观的横向比较。通过套餐核验、节点测速记录与多维度分析，帮助用户了解不同服务的实际差异。
            </p>

            <p className="mt-3 flex max-w-[38rem] items-start gap-2 text-sm leading-6 text-muted">
              <svg className={`${styles.aux} mt-1 shrink-0`} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 1.75 2.75 3.9v3.6c0 3.1 2.1 5.5 5.25 6.75 3.15-1.25 5.25-3.65 5.25-6.75V3.9L8 1.75Z" />
                <path d="m5.75 7.9 1.6 1.6 2.9-3.1" />
              </svg>
              {/* 这句用实时数字说已核验的覆盖面，不写死也不夸大。两处措辞是刻意的：
                  ① profileCompletionPct 是全站按字段数取的平均值，不是任何一个品牌的完成度，
                     所以必须写「平均填到」，不能写成「每家都填到」；真正填满的家数另给。
                  ② 只说「价格已逐条核验」，不说流量：有个别定制档 trafficGB 为 null，
                     价格核验过但流量没有可核实值，说成「流量口径全部核验」就是假话。 */}
              <span>
                {`${stats.brands} 家品牌各 ${stats.profileFieldCount} 项基础资料，平均填到 ${stats.profileCompletionPct}%，其中 ${stats.profileCompleteBrands} 家全部填齐；` +
                  (stats.verifiedPlans >= stats.totalPlans
                    ? `${stats.totalPlans} 个套餐的价格已逐条核验，`
                    : `${stats.totalPlans} 个套餐中 ${stats.verifiedPlans} 个价格已核验，`) +
                  `每一项都标注来源与核验日期。`}
              </span>
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2">
              {/* 首屏四个入口（2026-12-11 站长指令）：按需求看推荐、品牌比较、套餐价格、选购指南 */}
              <a href="#by-need" className="btn-primary flex-1 whitespace-nowrap sm:flex-none">
                按需求查看机场推荐
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </a>
              <Link href="/compare/" className="btn-secondary flex-1 whitespace-nowrap sm:flex-none">
                机场品牌比较
              </Link>
              <Link href="/pricing/" className={`${styles.textLink} inline-flex min-h-11 items-center px-1 text-sm font-semibold whitespace-nowrap`}>
                机场套餐价格
              </Link>
              <Link href="/guides/" className={`${styles.textLink} inline-flex min-h-11 items-center px-1 text-sm font-semibold whitespace-nowrap`}>
                机场选购指南
              </Link>
            </div>

            <div className="mt-6 max-w-xl">
              <BrandSearch brands={brands} />
            </div>
          </div>

          <HeroVisual overview={overview} />
        </div>

        {/* 四张统计卡：手机 2×2，平板及以上一行四张。数字由数据层算出，这里不写任何固定数值 */}
        <dl className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4 lg:mt-12">
          <div className="stat-tile">
            <dt>已收录品牌</dt>
            <dd>
              <StatCounter value={stats.brands} />
              <span className={UNIT_CLASS}>个</span>
            </dd>
          </div>

          <div className="stat-tile">
            <dt>已整理套餐</dt>
            <dd>
              <StatCounter value={stats.totalPlans} />
              <span className={UNIT_CLASS}>个</span>
              <span className="mt-1 block text-xs leading-5 font-medium tracking-normal text-slate-200">
                {stats.verifiedPlans === stats.totalPlans ? "全部已核验" : `其中已核验 ${stats.verifiedPlans.toLocaleString("zh-CN")} 个`}
              </span>
            </dd>
          </div>

          {/*
            * 品牌资料完整度：公开品牌在基础资料上的平均完成比例，由数据层实时算出。
            * 只看字段有没有可核实的值，与测速、评分无关；明细在资料统计中心
            */}
          <div className="stat-tile">
            <dt>品牌资料完整度</dt>
            <dd>
              <StatCounter value={stats.profileCompletionPct} />
              <span className={UNIT_CLASS}>%</span>
              <span className="mt-1 block text-xs leading-5 font-medium tracking-normal text-slate-200">
                {`${stats.profileCompleteBrands} 个品牌 ${stats.profileFieldCount} 项全有值`}
              </span>
              <Link href="/statistics/" className="mt-0.5 block text-xs leading-5 font-normal tracking-normal text-primary hover:underline">
                查看资料统计中心
              </Link>
            </dd>
          </div>

          <div className="stat-tile">
            <dt>最近更新</dt>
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
