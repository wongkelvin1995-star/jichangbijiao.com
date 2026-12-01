import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";

import { ComparisonCard } from "@/components/article/ComparisonCard";
import { CompareLab } from "@/components/compare/CompareLab";
import { PageHeader } from "@/components/layout/PageHeader";
import { deferSizeStyle } from "@/components/layout/Section";
import { JsonLd } from "@/components/seo/JsonLd";
import { FaqList } from "@/components/ui/FaqList";
import { ARTICLES_PATH, getAllComparisonEntries, getPublishedComparisonEntries } from "@/lib/comparisons";
import { getSiteStats } from "@/lib/data";
import { COMPARE_FAQ } from "@/lib/faq";
import { TEST_CONDUCTOR_LABEL } from "@/lib/format";
import { getCompareLabProps } from "@/lib/home-compare-views";
import { COMPARE_EDITORIAL_HEADING } from "@/lib/hub-headings";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { buildMetadata, faqJsonLd, itemListJsonLd, webPageJsonLd } from "@/lib/seo";

// 「2026」与「机场」之间留空格，与页面 H1 和其他页面的写法一致（审计 TS-06）；站名后缀由 lib/seo.ts 的 documentTitle 按显示宽度决定
const SEO = {
  title: "2026 机场对比工具｜品牌、套餐价格与节点线路比较",
  description:
    "使用 2026 机场对比工具，横向比较不同机场品牌的套餐价格、月流量、每GB成本、节点地区、线路协议及客户端兼容性，了解品牌差异与数据核验情况，选择适合自己的网络套餐。",
  path: "/compare/",
};

export const metadata: Metadata = buildMetadata(SEO);

/** 本页的配色范围：只覆盖主色、强调色与次要文字色，卡片底色不变 */
const PAGE_PALETTE: CSSProperties & Record<string, string> = {
  "--color-primary": "#38C7F5",
  "--color-accent": "#28D6B0",
  "--color-muted": "#AFC0D6",
};

const INTRO =
  "不知道哪家机场更适合自己？通过机场对比工具，自由选择两个不同品牌，一站式查看套餐费用、流量配置、节点地区、线路协议与设备兼容性，快速了解不同网络服务的主要区别。";

const USAGE =
  "两个选择器不能选同一个品牌；缺少可靠依据的项目显示「暂无可核实数据」；选择的组合记在网址的 # 后面，可以收藏和分享，不会生成新的可索引页面；深入分析请阅读编辑对比文章。";

const EDITORIAL_DESC =
  "深入了解不同机场品牌在套餐价格、流量额度、线路类型、客户端兼容及服务政策方面的差异，通过有来源的原创分析，帮助用户找到适合自己的网络套餐。";

/**
 * 比较工具下面的说明文字区块延后处理（审计 PF-03）：加 .cv-auto，靠近视口才排版与绘制（不包 Suspense，原因见 components/layout/Section.tsx）。
 * 文字、标题与链接照常输出在服务端 HTML 里。页头与比较工具本身不延后：工具是本页的主要功能，选择器的下拉列表也不能放进裁剪绘制的区块。
 * SHORT_DEFER：较短区块在延后渲染前的占位高度估计（1024px 以下 640px，以上 360px），渲染过一次后浏览器改用真实高度。
 * 正文里的站内链接不预取（审计 PF-02）；两个「对比文章」按钮是单独的醒目入口，保留默认预取。
 */
const SHORT_DEFER = deferSizeStyle({ base: 640, lg: 360 });
/** 「使用说明」区块很短、对比文章区块很长：按 2026-11-26 实测高度单独估计（审计 A-2） */
const USAGE_DEFER = deferSizeStyle({ base: 240, lg: 170 });
const EDITORIAL_DEFER = deferSizeStyle({ base: 3000, lg: 1400 });

function ArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export default function ComparePage() {
  // 比较工具只带品牌索引和默认组合两家的资料（审计 PF-01），其他品牌按需从 /api/compare/<slug>/data.json 载入
  const { index, initialBrands } = getCompareLabProps();
  const stats = getSiteStats();
  const entries = getAllComparisonEntries();
  const published = getPublishedComparisonEntries();

  // 编辑对比文章的登记信息：只有已发布的会在工具里给出链接
  const comparisons = entries.map((e) => ({
    slug: e.slug,
    brandIds: [e.brands[0].id, e.brands[1].id] as [string, string],
    status: e.status,
    title: e.title,
  }));

  // 本站自己的测速记录条数决定这一节怎么写，不写死结论
  const speedSentence =
    stats.speedTests === 0
      ? `需要说明的是，本站目前没有公开自己完成的测速记录，因此对比工具不按速度给品牌排序，实测延迟、实测下载与丢包率这几项显示暂无可核实数据。品牌方提供的测速数据标注为${TEST_CONDUCTOR_LABEL.brand}，单独列出，不计入本站的测量与评分。`
      : `本站目前公开了 ${stats.speedTests} 条自己完成的测速记录，覆盖 ${stats.regions} 个地区，这些项目只在有记录的品牌上显示，没有记录的品牌仍然显示暂无可核实数据。品牌方提供的测速数据标注为${TEST_CONDUCTOR_LABEL.brand}，单独列出，不计入本站的测量与评分。`;

  return (
    <div style={PAGE_PALETTE}>
      <JsonLd
        data={[
          // dateModified 与 sitemap lastmod 用同一个函数（审计 TS-05、TS-10）
          webPageJsonLd({ ...SEO, modifiedTime: getStaticPageLastModified(SEO.path) }),
          faqJsonLd(COMPARE_FAQ),
          published.length ? itemListJsonLd("机场品牌对比文章", published.map((e) => ({ name: e.title, path: e.path }))) : null,
        ]}
      />

      <PageHeader
        breadcrumbs={[{ name: "机场对比", path: "/compare/" }]}
        kicker="COMPARE LAB · 机场对比"
        title="2026 机场对比工具"
        description={
          <>
            <p className="font-medium text-text">机场套餐价格、流量与线路，一站式横向比较</p>
            <p className="mt-3">{INTRO}</p>
          </>
        }
      />

      <div className="container-x pb-10">
        <CompareLab index={index} initialBrands={initialBrands} comparisons={comparisons} dataVersion={stats.lastDataUpdate ?? "0"} />
      </div>

      <section className="container-x pb-12 cv-auto" style={USAGE_DEFER} aria-labelledby="cmp-usage">
        <div className="card p-5 sm:p-6">
          <h2 id="cmp-usage" className="text-lg font-semibold text-text">
            使用说明
          </h2>
          <p className="mt-2 text-sm leading-7 text-muted">{USAGE}</p>
        </div>
      </section>

      <section className="container-x pb-12 cv-auto" style={SHORT_DEFER} aria-labelledby="cmp-what">
        <h2 id="cmp-what" className="section-title">
          什么是机场对比工具？
        </h2>
        <div className="mt-4 max-w-3xl space-y-3 text-base leading-7 text-muted">
          <p>
            机场对比工具是本站的横向比较功能，把两个机场品牌的公开资料放在同一屏里逐项对照。目前支持比较的项目包括套餐价格与付款周期、月流量与总流量、每 GB
            成本、同时连接设备数量、节点地区与线路类型、协议、支持的客户端系统、订阅链接政策、客服与退款说明，以及资料的来源条数与更新日期。
          </p>
          <p>
            比较的方式是把两边的同一个项目放在同一行上：两边写法一致的标为相同，不一致的标为有差异，任何一方没有可靠依据的标为数据不足并显示暂无可核实数据。缺失的值不会用
            0 或估计值代替，也不会参与排序和平均。
          </p>
          <p>
            适合三类情况使用：第一次挑选机场、需要先弄清各家资料的差别；已经在用一家、想看另一家的套餐结构；或者只想确认一项具体条件，例如设备数量、某个地区有没有节点、客户端能不能导入订阅。
          </p>
        </div>
      </section>

      <section className="container-x pb-12 cv-auto" style={SHORT_DEFER} aria-labelledby="cmp-price">
        <h2 id="cmp-price" className="section-title">
          机场套餐价格应该如何比较？
        </h2>
        <div className="mt-4 max-w-3xl space-y-3 text-base leading-7 text-muted">
          <p>
            先分清付款方式。月付是每个月实际付一次的金额；季付、半年付、年付与两年付需要在购买时一次付清整个周期的费用，不能按月单买。页面上的折算月均价格由一次付款金额除以周期月数得到，只是方便横向比较的换算值，不是每月实际支出，所以它始终和购买周期、一次付款金额一起显示。
          </p>
          <p>
            再看流量额度。周期套餐的流量多数按月重置；一次性流量包是一整份总流量，不按月重置，本站收录的流量包资料都写明流量不过期、用完为止。两种规则不能放在一起比较，因此本站把月流量与总流量分开显示。
          </p>
          <p>
            最后算每 GB 成本：一次付款金额除以这个周期能用的总流量。流量按月重置时，总流量等于每月流量乘以周期月数。单价低不等于总支出低，每月只用 50 GB
            的人买 500 GB 的大套餐，每 GB 更便宜，一次要付的钱却更多。算法细节写在
            <Link href="/guides/plan-price-comparison-method/" prefetch={false} className="link-inline">
              套餐价格比较方法
            </Link>
            与
            <Link href="/guides/monthly-vs-annual-plans/" prefetch={false} className="link-inline">
              月付与年付的差别
            </Link>
            ，全部品牌的价格横向表在
            <Link href="/pricing/" prefetch={false} className="link-inline">
              价格表
            </Link>
            。
          </p>
        </div>
      </section>

      <section className="container-x pb-12 cv-auto" style={SHORT_DEFER} aria-labelledby="cmp-nodes">
        <h2 id="cmp-nodes" className="section-title">
          如何比较机场节点与线路？
        </h2>
        <div className="mt-4 max-w-3xl space-y-3 text-base leading-7 text-muted">
          <p>
            节点地区决定数据走的物理路径。香港地区距离内地近，常用于日常网页、社交与办公；日本与新加坡地区常用于游戏、视频与部分区域限定的服务；美国地区常用于美区流媒体与
            AI 工具，物理距离远，延迟通常更高。地区数量多不等于里面就有你需要的那一个，要看具体列表。
          </p>
          <p>
            几个名词的含义：延迟是数据从本地到节点再返回的往返时间，单位是毫秒，受物理距离与线路拥堵影响；协议是客户端与节点之间的传输方式，例如 Shadowsocks、Trojan、VLESS，它决定客户端能不能直接导入订阅；线路类型描述数据走的网络路径，中转、IEPL、IPLC
            与直连在成本和拥堵表现上并不相同。
          </p>
          <p>
            本站在对比工具里只记录各家公开的节点地区、线路类型与协议，不给出哪一家线路更快的结论。线路名词的解释见
            <Link href="/guides/iepl-iplc-bgp-direct-lines/" prefetch={false} className="link-inline">
              线路类型说明
            </Link>
            ，本站公开的测速记录见
            <Link href="/speedtests/" prefetch={false} className="link-inline">
              测速记录
            </Link>
            。
          </p>
        </div>
      </section>

      <section className="container-x pb-12 cv-auto" style={SHORT_DEFER} aria-labelledby="cmp-priority">
        <h2 id="cmp-priority" className="section-title">
          机场流量、速度与稳定性哪个更重要？
        </h2>
        <div className="mt-4 max-w-3xl space-y-3 text-base leading-7 text-muted">
          <p>
            取决于用途。只看网页、收发邮件与聊天，每月十几 GB
            就够，流量不是瓶颈；看高码率视频、下载大文件，流量会先用完；开视频会议、玩对战游戏，延迟与丢包率比下载峰值更重要；一个账号给手机、电脑、平板同时用，先确认同时连接设备的数量限制。
          </p>
          <p>{speedSentence}</p>
          <p>
            可行的判断顺序是先按用途定优先项，再回到套餐条件：日常轻度使用先看价格与流量；长时间看视频先看流量额度与倍率说明；会议与游戏先看节点地区是否贴近、线路类型是否写明；多设备先看同时连接数量。数据收集与评分口径写在
            <Link href="/methodology/" prefetch={false} className="link-inline">
              数据与评分方法
            </Link>
            。
          </p>
        </div>
      </section>

      <section className="container-x pb-12 cv-auto" style={SHORT_DEFER} aria-labelledby="cmp-choose">
        <h2 id="cmp-choose" className="section-title">
          如何选择适合自己的机场套餐？
        </h2>
        <div className="mt-4 max-w-3xl space-y-3 text-base leading-7 text-muted">
          <p>
            第一步定预算。先决定每月能接受的支出，再决定是月付还是长周期。月付灵活，单价通常更高；长周期单价更低，但要一次付清整个周期，万一服务中断，损失也更大。
          </p>
          <p>
            第二步算设备与流量。把手机、电脑、平板、路由器一起算进同时在线的设备数；再按实际用量估算每月流量，留出余量，不要只按最低档买。
          </p>
          <p>
            第三步确认客户端与节点。先看你用的系统在不在支持列表里、是否提供订阅链接；再看需要的地区有没有节点。最后看服务条件：客服渠道、退款说明与支付方式。按这个顺序筛一遍，再用上面的工具把两家并排对照。品牌列表见
            <Link href="/brands/" prefetch={false} className="link-inline">
              品牌库
            </Link>
            ，排名与套餐价格榜见
            <Link href="/ranking/" prefetch={false} className="link-inline">
              排行榜
            </Link>
            。
          </p>
        </div>
      </section>

      <section className="container-x pb-12 cv-auto" style={EDITORIAL_DEFER} aria-labelledby="cmp-editorial">
        <p className="kicker-lab">EDITORIAL COMPARISONS · BRAND INSIGHTS</p>
        {/* 本页语境的区块标题，不与 /articles/ 的 H1 同名；问答里提到的区块名称用同一个常量（审计 KW-02） */}
        <h2 id="cmp-editorial" className="section-title">
          {COMPARE_EDITORIAL_HEADING}
        </h2>
        <p className="section-desc">{EDITORIAL_DESC}</p>
        {published.length ? (
          <>
            <ul className="mt-6 grid gap-5 md:grid-cols-2">
              {published.map((entry) => (
                <ComparisonCard key={entry.slug} entry={entry} />
              ))}
            </ul>
            <Link href={ARTICLES_PATH} className="btn-secondary btn-sm mt-6">
              全部品牌对比文章
              <ArrowIcon />
            </Link>
          </>
        ) : (
          <div className="card mt-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 p-5">
            <p className="text-sm leading-6 text-muted">对比文章正在核对数据，核对完成后发布。</p>
            <Link href={ARTICLES_PATH} className="btn-secondary btn-sm shrink-0">
              查看对比文章栏目
              <ArrowIcon />
            </Link>
          </div>
        )}
      </section>

      <section className="container-x pb-16 cv-auto" aria-labelledby="cmp-faq">
        <h2 id="cmp-faq" className="section-title">
          机场对比常见问题
        </h2>
        <p className="section-desc">关于比较口径、价格换算与数据来源的常见疑问，答案与页面上的显示规则一致。</p>
        <div className="mt-6">
          <FaqList items={COMPARE_FAQ} openFirst />
        </div>
      </section>
    </div>
  );
}
