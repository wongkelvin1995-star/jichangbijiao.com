import type { Metadata } from "next";
import Link from "next/link";

import { BRAND_ICON_NOTE } from "@/components/brand/BrandIcon";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { COMPAT_MAX_AGE_DAYS, COMPAT_SCENARIOS, COMPAT_STATE_LABEL } from "@/lib/compat";
import { getProfileRanking, getSiteStats } from "@/lib/data";
import { NO_DATA_LABEL, TEST_CONDUCTOR_LABEL, TIME_OF_DAY_LABEL } from "@/lib/format";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { PROFILE_RANK_CONFIG, profileRankDisclaimers, profileRankMethod, type ProfileBand } from "@/lib/profile-ranking";
import { MAJOR_REGIONS } from "@/lib/regions";
import { BRAND_ARTICLE_SLOTS } from "@/lib/schemas";
import { DIMENSION_LABEL, FIELD_TEST_POLICY, SCORE_MODEL_VERSION, SCORE_REQUIREMENTS, SCORE_WEIGHTS, type ScoreDimension } from "@/lib/scoring";
import { buildMetadata, webPageJsonLd } from "@/lib/seo";
import { PLAN_STATE_LABEL, PROFILE_FIELDS, PROFILE_STATE_LABEL, SCORE_STATE_LABEL, SPEED_STATE_LABEL } from "@/lib/statuses";

const SEO = {
  title: "评分方法与数据透明度：评分权重、采样方式与缺失数据处理",
  description:
    "本站的评分权重、采样方式、测试时间与数据条件，以及缺失数据的处理方法、四种互不替代的数据状态、外部测速数据的标注规则，和推广合作对排名的影响。",
  path: "/methodology/",
};

export const metadata: Metadata = buildMetadata(SEO);

const CN_NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十"];

/** 平台上出现的数据类型：标题里的数量与下面的表格都来自这个数组 */
const DATA_TYPES: { type: string; source: string; mark: string; scoring: string }[] = [
  {
    type: "品牌官方公开资料",
    source: "官网套餐页、公告、帮助文档，保存截图与采集日期",
    mark: "来源类型 official_site / official_doc",
    scoring: "核实后可参与套餐性价比；已核实的月付常规套餐价格与订阅链接政策也是资料分的输入",
  },
  {
    type: "平台独立整理的数据",
    source: "编辑根据公开资料整理并核对的结构化字段",
    mark: "来源类型 editorial，附核实日期",
    scoring: "可参与客户端与支持两个维度，需附评估来源",
  },
  { type: "本站实测数据", source: "站长在固定测试环境下的测速与检测记录", mark: "来源类型 speedtest，附凭证", scoring: "参与稳定性与速度两个维度" },
  {
    type: "外部测速数据",
    source: "品牌方提供的测速截图，或第三方测速工具的输出截图，本站没有复测",
    mark: `单独放在品牌页的外部测速数据区块，逐条标注“${TEST_CONDUCTOR_LABEL.brand}”或“${TEST_CONDUCTOR_LABEL.third_party}”`,
    scoring: "不参与评分，也不计入实测记录数",
  },
  { type: "用户提交的反馈", source: "读者通过表单提交，经人工审核", mark: "标注读者反馈，附审核状态", scoring: "不参与评分，仅作为线索触发复核" },
  { type: "商业合作内容", source: "赞助位、推广链接、优惠码", mark: "标注赞助或推广信息，并在商业推广声明中披露", scoring: "完全不参与评分与排序" },
];

/** 五个维度的输入与计算方式；顺序与权重都取自 SCORE_WEIGHTS */
const MODEL: Record<ScoreDimension, { inputs: string; method: string }> = {
  stability: {
    inputs: "晚高峰测速的丢包率、抖动；晚高峰与非高峰的下载速度",
    method: "丢包 0% 得 100 分、5% 得 0 分；抖动 0 ms 得 100 分、50 ms 得 0 分；晚高峰保留率不低于 90% 满分；三项取平均",
  },
  speed: { inputs: "所有时段测速的下载速度与延迟", method: "下载不低于 300 Mbps 满分，按线性折算；延迟 40 ms 以内满分、300 ms 以上 0 分；两项取平均" },
  value: { inputs: "品牌最低每 GB 成本；全站已核实套餐每 GB 成本的中位数", method: "等于中位数得 60 分；为中位数一半得 100 分；为两倍得 20 分，按对数刻度换算" },
  clients: { inputs: "编辑评估：平台覆盖、订阅格式、文档质量、安装难度", method: "0 到 100 的评估分，必须附来源与评估日期" },
  support: { inputs: "编辑评估：支持渠道、响应时间、退款与公告透明度", method: "0 到 100 的评估分，必须附来源与评估日期" },
};

const DIMENSIONS = Object.keys(SCORE_WEIGHTS) as ScoreDimension[];
const WEIGHT_TOTAL = Math.round(DIMENSIONS.reduce((sum, d) => sum + SCORE_WEIGHTS[d], 0) * 100);
const YOUTUBE_4K = COMPAT_SCENARIOS.find((s) => s.minDownloadMbps !== undefined);

const SECTIONS = [
  { id: "data-types", label: `数据的${CN_NUM[DATA_TYPES.length - 1]}种类型` },
  { id: "weights", label: "评分权重" },
  { id: "model", label: "评分模型与计算方式" },
  { id: "sampling", label: "采样方式" },
  { id: "environment", label: "测试环境" },
  { id: "timing", label: "测试时间" },
  { id: "collection", label: "数据采集与核实规则" },
  { id: "thresholds", label: "数据条件" },
  { id: "missing", label: "缺失数据处理方法" },
  { id: "profile-rank", label: `${PROFILE_RANK_CONFIG.boardTitle}（${PROFILE_RANK_CONFIG.boardTag}）` },
  { id: "statuses", label: "四种互不替代的状态" },
  { id: "compat", label: "AI 与流媒体兼容性的三种状态" },
  { id: "external", label: "外部测速数据" },
  { id: "icons", label: "品牌图标" },
  { id: "articles", label: "品牌档案文章与发展记录" },
  { id: "updates", label: "更新机制" },
  { id: "limitations", label: "局限性" },
  { id: "independence", label: "推广合作与排名" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const SECTION_TITLE = new Map<string, string>(SECTIONS.map((s, i) => [s.id, `${CN_NUM[i] ?? String(i + 1)}、${s.label}`]));

const H2 = ({ id }: { id: SectionId }) => (
  <h2 id={id} className="scroll-mt-28 text-2xl font-bold">
    {SECTION_TITLE.get(id)}
  </h2>
);

/** 正文里的表格：横向滚动 + 小屏滑动提示 + 供读屏使用的表格说明 */
const Table = ({ caption, children }: { caption: string; children: React.ReactNode }) => (
  <div className="my-6">
    <div className="table-wrap">
      <table>
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
    <p className="mt-2 text-xs text-muted md:hidden">可左右滑动查看全部列</p>
  </div>
);

export default function MethodologyPage() {
  // 与 sitemap lastmod 同一个函数（审计 TS-05、TS-10）：更新记录最近点名这一页的日期；页头的「最近更新」也用它
  const modified = getStaticPageLastModified("/methodology/");
  const stats = getSiteStats();
  const profileFields = PROFILE_FIELDS.map((f) => f.label);
  // 资料面排名一节：文字来自常量表，数字来自当前数据，页面上不写死
  const profileRanking = getProfileRanking();
  const profileMethod = profileRankMethod();
  const profileBandCount = (band: ProfileBand) => profileRanking.rows.filter((r) => r.band === band).length;

  return (
    <>
      <JsonLd data={webPageJsonLd({ ...SEO, modifiedTime: modified })} />
      <PageHeader
        breadcrumbs={[{ name: "评分方法与数据透明度", path: "/methodology/" }]}
        kicker="Methodology · 方法与透明度"
        title="评分方法与数据透明度"
        description={`方法版本 ${SCORE_MODEL_VERSION}。本页公开评分权重、采样方式、数据条件与缺失数据的处理方法，是所有数据页面的来源依据。最近更新：${modified}。`}
      />

      <div className="container-x grid gap-10 pb-8 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="prose-article min-w-0 max-w-3xl">
          <p>
            本站收录 {stats.brands} 个品牌，已核实的套餐记录 {stats.verifiedPlans} 条（共 {stats.totalPlans} 条），本站自己完成并公开的测速记录{" "}
            {stats.speedTests} 条，覆盖 {stats.regions} 个测速地区；五个维度全部达标、已有综合分的品牌 {stats.scoredBrands} 个。
            {/* 没有本站测速记录时分两种说法：实测口径暂停（站长说明暂不提供实测截图）时写口径，
                否则写「目前没有记录」。两种情况下这两个维度都没有分数，也都不用品牌方数据代替。 */}
            {stats.speedTests === 0
              ? FIELD_TEST_POLICY.paused
                ? `${FIELD_TEST_POLICY.statement}，因此${DIMENSION_LABEL.stability}与${DIMENSION_LABEL.speed}对所有品牌都暂不计分，综合分暂不计算；排行榜目前按已核实的资料排出「${PROFILE_RANK_CONFIG.boardTitle}」（${PROFILE_RANK_CONFIG.boardTag}，规则见下文同名一节）。页面上的实测项目按“缺失数据处理方法”一节的规则显示“${NO_DATA_LABEL}”或“待测”，不会用品牌方提供的数据代替。综合分的计分公式、权重与门槛都没有改动，恢复公开实测后照原规则计分。`
                : `目前没有任何本站公开的测速记录，因此${DIMENSION_LABEL.stability}与${DIMENSION_LABEL.speed}对所有品牌都没有分数，排行榜与品牌页按下面“缺失数据处理方法”一节的规则显示“${NO_DATA_LABEL}”或“待测”，不会用品牌方提供的数据代替。`
              : "这些记录的测试环境、时段与凭证逐条公开，可以按本页的规则复核。"}
            {" 数据最近一次变更："}
            {stats.lastDataUpdate ?? <span className="no-data">{NO_DATA_LABEL}</span>}。
          </p>

          <H2 id="data-types" />
          <p>平台上出现的每一个数值或描述，都属于以下{CN_NUM[DATA_TYPES.length - 1]}类之一，并在页面上分别标注：</p>
          <Table caption="平台数据的类型、来源、页面标注与是否参与评分">
            <thead>
              <tr>
                <th scope="col">类型</th>
                <th scope="col">来源</th>
                <th scope="col">页面标注</th>
                <th scope="col">能否参与评分</th>
              </tr>
            </thead>
            <tbody>
              {DATA_TYPES.map((row) => (
                <tr key={row.type}>
                  <td className="font-semibold text-text">
                    {row.type}
                  </td>
                  <td>{row.source}</td>
                  <td>{row.mark}</td>
                  <td>{row.scoring}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p>
            任何字段缺少可核实来源时，页面显示“{NO_DATA_LABEL}”。平台不会用估算值、宣传数值或其他站点的二手数据填充空白，也不会把没有凭证的宣传内容写成实测结论。
            品牌的宣传说法统一标注为品牌自述，与本站核实过的字段分开展示。
          </p>

          <H2 id="weights" />
          <p>
            综合分 = Σ（维度分 × 权重），四舍五入到整数，范围 0 到 100。权重写在评分代码里（lib/scoring.ts 的 SCORE_WEIGHTS），本页的数字直接取自同一处常量：
          </p>
          <Table caption="五个评分维度的权重，合计 100%">
            <thead>
              <tr>
                <th scope="col">维度</th>
                <th scope="col">权重</th>
              </tr>
            </thead>
            <tbody>
              {DIMENSIONS.map((d) => (
                <tr key={d}>
                  <td className="font-semibold text-text">
                    {DIMENSION_LABEL[d]}
                  </td>
                  <td className="tnum">{Math.round(SCORE_WEIGHTS[d] * 100)}%</td>
                </tr>
              ))}
              <tr>
                <td className="font-semibold text-text">
                  合计
                </td>
                <td className="tnum">{WEIGHT_TOTAL}%</td>
              </tr>
            </tbody>
          </Table>
          <p>
            权重只在方法版本升级时调整，调整原因会写进本页与<Link href="/updates/">更新记录</Link>
            ，旧版本的分数不与新版本混合比较。当前方法版本为 {SCORE_MODEL_VERSION}。
          </p>

          <H2 id="model" />
          <Table caption="五个评分维度的输入数据与计算方式">
            <thead>
              <tr>
                <th scope="col">维度</th>
                <th scope="col">输入数据</th>
                <th scope="col">计算方式</th>
              </tr>
            </thead>
            <tbody>
              {DIMENSIONS.map((d) => (
                <tr key={d}>
                  <td className="font-semibold text-text">
                    {DIMENSION_LABEL[d]}
                  </td>
                  <td>{MODEL[d].inputs}</td>
                  <td>{MODEL[d].method}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p>
            每个维度分都保留证据来源（测速记录 ID、套餐 ID、评估来源 ID）、计算日期与方法版本；品牌页会展示各维度的数据完整度说明，而不是只给一个分数。
          </p>

          <H2 id="sampling" />
          <ul>
            <li>
              <strong>谁来测</strong>：本站的测速与检测由站长本人在固定的家庭宽带环境下进行。品牌方代测的结果不计入本站实测，也不会改变任何评分或状态。
            </li>
            <li>
              <strong>一条记录要有什么</strong>：品牌、地区、节点名、测试时间、测试地点与运营商、测试工具、延迟、抖动、丢包率、下载、上传、采样次数与凭证。
              记录要公开必须同时满足三项：核实状态为已核实、至少有一条凭证、延迟与下载不是同时为空。缺一项只保存为草稿，页面不显示。
            </li>
            <li>
              <strong>地区怎么取样</strong>：主要测速地区共 {MAJOR_REGIONS.length} 个（{MAJOR_REGIONS.map((r) => r.label).join("、")}
              ）。横向比较只在同一地区、同一测试网络、同一工具之间进行；没有记录的地区显示“待测”，不参与平均值。
            </li>
            <li>
              <strong>时段怎么取样</strong>：每个品牌在每个地区至少记录{TIME_OF_DAY_LABEL.peak}与{TIME_OF_DAY_LABEL.off_peak}各一次，才能算晚高峰保留率。
            </li>
            <li>
              <strong>采样次数</strong>：每条记录注明由多少次采样汇总而来；单次测试记为 1 次，无法确认时留空并显示“{NO_DATA_LABEL}”，不按 1 次处理。
            </li>
            <li>
              <strong>批量导入</strong>：测速记录可以用 CSV 或 JSON 按固定字段批量导入（scripts/imports/speedtests-import.mjs），字段与本页规则一一对应。
              导入默认只试跑并打印将要写入的内容；空单元格转成缺失值，延迟、下载或上传写 0 的记录会被拒收，因为 0 在这些字段里只会是占位符。
            </li>
          </ul>

          <H2 id="environment" />
          <p>每条测速记录都包含以下环境字段；测试时间、测试网络与凭证缺任何一项的记录只保存为草稿，不会公开：</p>
          <ul>
            <li>
              <strong>测试网络</strong>：测试地点与宽带运营商，例如上海的电信家庭宽带。不同运营商的国际出口差异很大，跨网络的结果不直接比较。
            </li>
            <li>
              <strong>测试工具与版本</strong>：例如 speedtest-cli、iperf3 或客户端内置延迟测试。工具不同，延迟的含义也不同，可能是 TCP 握手、HTTP 往返或 ICMP。
            </li>
            <li>
              <strong>客户端与协议</strong>：例如 Clash 系客户端加 Trojan。协议与客户端实现会影响吞吐。
            </li>
            <li>
              <strong>日期与时段</strong>：见下一节。
            </li>
            <li>
              <strong>数据凭证</strong>：工具输出日志、截图或 CSV。凭证文件可能因包含个人网络信息而不公开，但记录会注明凭证类型。
            </li>
          </ul>
          <p>
            除速度测试外，本站还记录另外几类实测：节点延迟快照是客户端内置延迟测试对各节点的一次读数；常用服务连通性只说明网站能否打开和一次请求的往返时间，不等于流媒体的地区解锁；出口
            IP 检测记录检测工具给出的位置、ASN 与 IP 属性标签。它们同样要有测试时间、测试网络与凭证才会公开。目前本站公开的这类记录 {stats.siteFieldTests} 条。
          </p>

          <H2 id="timing" />
          <ul>
            <li>
              {TIME_OF_DAY_LABEL.peak}定义为北京时间 20:00 到 23:00；{TIME_OF_DAY_LABEL.off_peak}为 09:00 到 17:00；其余时间记为{TIME_OF_DAY_LABEL.other}
              并单独标注。导入记录时没有写时段的，按北京时间的整点推导：20、21、22 点记为{TIME_OF_DAY_LABEL.peak}，其余记为{TIME_OF_DAY_LABEL.off_peak}。
            </li>
            <li>
              评分只看时间窗口内的记录：{DIMENSION_LABEL.stability}看最近 {SCORE_REQUIREMENTS.stability.windowDays} 天，{DIMENSION_LABEL.speed}看最近{" "}
              {SCORE_REQUIREMENTS.speed.windowDays} 天。窗口之外的记录仍然保留在站内，只是不再参与评分。
            </li>
            <li>
              AI 与流媒体的兼容性状态有效期为 {COMPAT_MAX_AGE_DAYS} 天，过期后回到“{COMPAT_STATE_LABEL.untested}”，需要重新检测。
            </li>
            <li>套餐的核实日期超过有效期而没有复核时标记为已过期，在下次复核前不参与性价比计算。</li>
          </ul>

          <H2 id="collection" />
          <ol>
            <li>每条套餐记录必须注明来源（官网套餐页链接或截图）与采集日期；录入后由编辑二次核对才能标记为已核实。</li>
            <li>价格按实际一次付款金额录入，并记录计费周期；月均价只在页面上换算，不单独存储，避免误导。</li>
            <li>流量额度必须注明重置方式：每月重置、整个周期总量，或一次性不重置。</li>
            <li>测速按同一地区、同一测试网络、同一工具的原则横向比较，读数按工具输出原样录入，不做平滑或取整。</li>
            <li>用户提交的纠错作为复核线索；复核结果无论是否采纳都记录在更新记录中。</li>
          </ol>

          <H2 id="thresholds" />
          <p>
            只有全部维度都满足以下条件，才输出综合分。达不到时不出综合分：已经有本站记录但不够门槛的，页面写明各维度还差什么；因为实测口径暂停而没有记录的，页面写明口径，排行榜改按已核实的资料排出
            <a href="#profile-rank">{PROFILE_RANK_CONFIG.boardTitle}</a>。
          </p>
          <ul>
            <li>
              {DIMENSION_LABEL.stability}：最近 {SCORE_REQUIREMENTS.stability.windowDays} 天内不少于 {SCORE_REQUIREMENTS.stability.minPeakTests} 条
              {TIME_OF_DAY_LABEL.peak}测速，覆盖不少于 {SCORE_REQUIREMENTS.stability.minRegions} 个地区。
            </li>
            <li>
              {DIMENSION_LABEL.speed}：最近 {SCORE_REQUIREMENTS.speed.windowDays} 天内不少于 {SCORE_REQUIREMENTS.speed.minTests} 条测速，覆盖不少于{" "}
              {SCORE_REQUIREMENTS.speed.minRegions} 个地区。
            </li>
            <li>
              {DIMENSION_LABEL.value}：不少于 {SCORE_REQUIREMENTS.value.minVerifiedPlans} 个已核实且可计算每 GB 成本的套餐。
            </li>
            <li>
              {DIMENSION_LABEL.clients}、{DIMENSION_LABEL.support}：各需一份附来源的编辑评估。
            </li>
          </ul>

          <H2 id="missing" />
          <ul>
            <li>任何一个维度缺数据，就不输出综合分。缺口按维度分别说明，不会用 0 分、平均分或同类品牌的分数代替。</li>
            <li>
              字段没有可核实的值时存为空值，页面显示“{NO_DATA_LABEL}”；测速地区没有记录时显示“待测”。页面不会显示 0 ms、0 Mbps 或一个短横线来假装有数据。
            </li>
            <li>排序与筛选不把空值当成 0：缺少该指标的品牌或套餐不参与数值排序，统一列在已排序的条目之后，并注明缺少哪一项。</li>
            <li>平均值、中位数与保留率只用有读数的记录计算，空值不计入分母；丢包 0% 与抖动 0 ms 是真实读数，照常参与计算。</li>
            <li>一次性流量包不与月付套餐放进同一个排名；周期套餐的折算月价是换算值，页面会标注换算方式与原始付款金额。</li>
            <li>导入测速记录时，延迟、下载或上传写 0 的记录会被拒收：这三项的 0 只会是占位符，真正没有读数要留空。</li>
          </ul>

          <H2 id="profile-rank" />
          <p>
            综合分暂不计算期间，排行榜按已核实的资料排出「{PROFILE_RANK_CONFIG.boardTitle}」。它和综合分是两套东西：名字不同、规则不同，名次{PROFILE_RANK_CONFIG.boardTag}
            ，不代表哪家更快、更稳，也不能当成综合分使用。规则写在评分代码的一张常量表里（lib/profile-ranking.ts 的 PROFILE_RANK_CONFIG），本节的文字与数字由同一张表生成；当前模型版本{" "}
            {PROFILE_RANK_CONFIG.version}。
          </p>
          <Table caption={`${PROFILE_RANK_CONFIG.boardTitle}的三项计分、权重与规则`}>
            <thead>
              <tr>
                <th scope="col">计分项</th>
                <th scope="col">权重</th>
                <th scope="col">规则</th>
              </tr>
            </thead>
            <tbody>
              {profileMethod.items.map((it) => (
                <tr key={it.key}>
                  <td className="font-semibold text-text">{it.label}</td>
                  <td className="tnum">{it.weightPct}%</td>
                  <td>{it.rule}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <ul>
            <li>{profileMethod.scope}</li>
            <li>{profileMethod.total}</li>
            <li>{profileMethod.ties}</li>
            <li>{profileMethod.missing}</li>
            <li>{profileMethod.bands}</li>
            <li>{profileMethod.relative}</li>
            <li>{profileMethod.notScored}</li>
          </ul>
          {profileRanking.rows.length ? (
            <p>
              目前参与排名的品牌 <span className="tnum">{profileRanking.rows.length}</span> 个，榜内中位数：{PROFILE_RANK_CONFIG.labels.entryPrice}{" "}
              <span className="tnum">¥{profileRanking.medians.entryPrice}</span>，{PROFILE_RANK_CONFIG.labels.unitPrice}{" "}
              <span className="tnum">¥{profileRanking.medians.unitPrice}</span>。稳健性检验一共试了 <span className="tnum">{profileRanking.neighborhoodCombos}</span>{" "}
              组权重：换权重后仍稳在前三分之一的有 <span className="tnum">{profileBandCount("top")}</span> 个，稳在后三分之一的有{" "}
              <span className="tnum">{profileBandCount("bottom")}</span> 个，其余 <span className="tnum">{profileBandCount("middle")}</span>{" "}
              个的名次会随权重变动。<Link href="/ranking/#ranking">排行榜</Link>
              的表格列出每个品牌的入门档、各月付档的平均单价与三项分数；每一档月付套餐的价格与流量都在<Link href="/pricing/">价格表</Link>里，可以逐项复算。
              {profileRanking.excludedPlans.length ? `按规则排除的套餐有 ${profileRanking.excludedPlans.length} 个（备注写明「${PROFILE_RANK_CONFIG.pricePlans.excludeNoteContains}」）。` : null}
            </p>
          ) : null}
          <p>读这张榜之前要知道的几件事：</p>
          <ul>
            {profileRankDisclaimers().map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>

          <H2 id="statuses" />
          <p>
            品牌页与品牌卡上有四种状态，它们各自回答一个问题，互不替代：套餐已核验、品牌资料完整、测速已完成、综合评分已达标。只看其中任何一种都不足以判断一个品牌的数据完整度。
          </p>
          <Table caption="四种数据状态的判定条件与不能代表的含义">
            <thead>
              <tr>
                <th scope="col">状态</th>
                <th scope="col">达成条件</th>
                <th scope="col">它不代表什么</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-semibold text-text">
                  {PLAN_STATE_LABEL.all_verified}
                </td>
                <td>该品牌录入的全部套餐都有来源与核实日期</td>
                <td>不代表测过速度，也不代表有综合分</td>
              </tr>
              <tr>
                <td className="font-semibold text-text">
                  品牌{PROFILE_STATE_LABEL.complete}
                </td>
                <td>{profileFields.length} 项基础资料全部有可核实的值</td>
                <td>只说明资料齐全，不含任何性能结论</td>
              </tr>
              <tr>
                <td className="font-semibold text-text">
                  {SPEED_STATE_LABEL.done}
                </td>
                <td>
                  最近 {SCORE_REQUIREMENTS.speed.windowDays} 天内有不少于 {SCORE_REQUIREMENTS.speed.minTests} 条本站测速，覆盖不少于{" "}
                  {SCORE_REQUIREMENTS.speed.minRegions} 个地区
                </td>
                <td>不代表速度快慢，也不代表套餐已核验</td>
              </tr>
              <tr>
                <td className="font-semibold text-text">
                  综合{SCORE_STATE_LABEL.qualified}
                </td>
                <td>五个维度全部满足数据条件，已输出综合分</td>
                <td>只说明数据够算分，不代表分数高</td>
              </tr>
            </tbody>
          </Table>
          <p>
            品牌{PROFILE_STATE_LABEL.complete}看的 {profileFields.length} 项基础资料是：{profileFields.join("、")}。缺哪几项会在品牌页逐项列出。目前{" "}
            {stats.brands} 个品牌中，综合{SCORE_STATE_LABEL.qualified}的有 {stats.scoredBrands} 个。
          </p>

          <H2 id="compat" />
          <p>
            AI 与流媒体兼容性矩阵覆盖 {COMPAT_SCENARIOS.length} 个使用场景，每个场景只有三种状态：“{COMPAT_STATE_LABEL.verified_ok}”“
            {COMPAT_STATE_LABEL.verified_fail}”“{COMPAT_STATE_LABEL.untested}”。
          </p>
          <ul>
            <li>状态只由本站自己的解锁检测或连通性检测决定。没有本站检测的格子一律是“{COMPAT_STATE_LABEL.untested}”，不会由品牌自述或外部数据改写。</li>
            <li>
              本站检测的有效期是 {COMPAT_MAX_AGE_DAYS} 天。超过有效期的格子回到“{COMPAT_STATE_LABEL.untested}”，并注明上次检测日期，等待重新检测。
            </li>
            <li>品牌方或第三方提供的检测结果单独显示在同一格的参考信息里，注明本站未复测，不改变状态。</li>
            {YOUTUBE_4K ? (
              <li>
                {YOUTUBE_4K.label} 这类带速度门槛的场景，除了能打开，还需要有效期内的本站测速达到下载 {YOUTUBE_4K.minDownloadMbps} Mbps
                以上；只测到能打开时仍然显示“{COMPAT_STATE_LABEL.untested}”，并说明缺的是速度数据。
              </li>
            ) : null}
            <li>连通性检测只说明网站能否打开，不等于该地区的版权内容可以播放，两者在页面上分开表述。</li>
          </ul>

          <H2 id="external" />
          <p>
            品牌方提供的测速图、第三方测速工具的截图，只出现在品牌页的外部测速数据区块，逐条标注“{TEST_CONDUCTOR_LABEL.brand}”或“
            {TEST_CONDUCTOR_LABEL.third_party}”，并附测试时间、工具与测试线路。
          </p>
          <ul>
            <li>它们不参与评分、排序与综合分，也不计入“{SPEED_STATE_LABEL.done}”所需的记录数。</li>
            <li>品牌卡、比较工具、排行榜与价格表里的实测字段不会用这些数据填充；没有本站记录时显示“{NO_DATA_LABEL}”。</li>
            <li>设计过的汇总卡片、重新绘制的图表，或同一张图发给多个品牌的，不作为凭证采用，并记录不采用的原因。</li>
            <li>目前站内这类记录共 {stats.externalFieldTests} 条，本站实测记录共 {stats.siteFieldTests} 条，两者在页面上始终分开计数。</li>
          </ul>

          <H2 id="icons" />
          <p>{BRAND_ICON_NOTE}</p>
          <ul>
            <li>图标按原比例显示，不改颜色、不裁剪，也不用来暗示任何品牌授权或合作关系。</li>
            <li>还没有图标的品牌显示名称首字，不会用其他品牌的图形代替。</li>
          </ul>

          <H2 id="articles" />
          <ul>
            <li>
              每个品牌的档案文章按 {BRAND_ARTICLE_SLOTS.length} 个固定小节撰写，文中的价格、流量、协议、线路与客户端资料只能来自已核实的品牌数据，
              并由独立核对流程逐项复核。
            </li>
            <li>品牌自述的内容标注为品牌自述；没有本站公开测速记录的品牌，文章里不写速度与稳定性结论。</li>
            <li>
              发展记录（成立时间、改版、迁移等）的每个事件都必须有来源，没有可靠来源的事件不录入。整段资料不足时，品牌页显示“暂无可核实的完整发展记录”，而不是用推测补齐。
            </li>
            {/* 这条原本只写「等站长提供原稿」。2026-11-17 起编辑部也自行撰写对比文章，
                再写成只有一种来路就是假话；但「发布前逐项核对数字」这条承诺不变，所以改成覆盖两种来路。 */}
            <li>
              对比文章有两种来路：站长提供原稿导入，或编辑部按站内已核实的套餐与品牌资料撰写。两种都必须在发布前把文中每一个价格、流量、节点与地区数字回到品牌与套餐记录逐项核对，核不上的写“待核实”，不用推测补齐；没有核对完成的保持草稿状态，不进入列表与
              sitemap。
            </li>
          </ul>

          <H2 id="updates" />
          <ul>
            <li>
              所有实质性内容与数据变更记录在<Link href="/updates/">更新记录</Link>，包含日期、类型、摘要与受影响页面。数据最近一次变更：
              {stats.lastDataUpdate ?? <span className="no-data">{NO_DATA_LABEL}</span>}。
            </li>
            <li>页面同时显示首次发布时间与最近实质更新时间；sitemap 的 lastmod 使用真实更新时间，而非构建时间。</li>
            <li>正式发布、实质修改或删除页面后，通过 IndexNow 向 Bing 提交对应 URL；提交成功只表示已通知，不代表已收录。</li>
            <li>评分模型变更会升级版本号，并在本页说明变更原因。</li>
          </ul>

          <H2 id="limitations" />
          <ul>
            <li>测试网络有限：目前只能代表所用运营商与城市的国际出口状况，不能推广到所有地区。</li>
            <li>样本规模有限：单次测速波动很大，平台用多次记录与数据条件缓解，但仍可能遗漏偶发故障。</li>
            <li>编辑评估带有主观判断：客户端与支持两个维度基于公开资料与实际体验，附评估依据供读者自行判断。</li>
            <li>
              {PROFILE_RANK_CONFIG.boardTitle}的局限：九成权重是月付价格，它和价格榜的排序接近，便宜不等于好；速度、稳定性与服务质量都不在里面。权重是本站的取舍而不是从数据里算出来的，所以只把换权重后仍然成立的名次标为「
              {PROFILE_RANK_CONFIG.bandLabels.top}」「{PROFILE_RANK_CONFIG.bandLabels.bottom}」，中段的名次不应逐名解读。只比月付，年付便宜的品牌会吃亏。
            </li>
            <li>服务商变化快：价格、节点与政策随时可能调整，请以核实日期为准，并在购买前核对官网。</li>
            <li>平台不承诺任何服务的可用性或合规性，请遵守所在地法律法规。</li>
          </ul>

          <H2 id="independence" />
          <p>
            站内存在联盟推广链接与品牌提供的优惠码，也可能出现赞助位，全部在
            <Link href="/disclosure/">商业推广声明</Link>中列出。排名不出售，推广佣金不作为评分依据。
          </p>
          <ul>
            <li>
              综合分只读取测速记录、套餐与编辑评估字段；{PROFILE_RANK_CONFIG.scoreName}只读已核实的月付套餐与品牌档案里的订阅链接政策。两者都不读取赞助、推广链接、优惠码与收录顺序，因此商业合作无法改变分数和名次。
            </li>
            <li>
              排行榜只按公开的规则排序：有综合分时按综合分；综合分暂不计算期间按{PROFILE_RANK_CONFIG.boardTitle}的{PROFILE_RANK_CONFIG.scoreName}
              ，它只读月付套餐标价与订阅链接政策。赞助位会标注为赞助，位置固定，不改变其他品牌的名次；{PROFILE_RANK_CONFIG.scoreName}相同的品牌并列，按品牌 ID
              字母顺序显示，不用收录顺序。
            </li>
            <li>品牌列表、筛选与比较工具的默认顺序是平台收录顺序，由站长设定，不代表推荐程度，也不参与评分。</li>
            <li>外部购买链接必须与实际品牌对应；缺少有效链接时不显示购买入口，不用搜索页或第三方链接代替。</li>
          </ul>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav aria-label="本页目录" className="card p-5 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
            <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">目录</p>
            <ol className="mt-3 space-y-1.5 text-sm">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="block py-0.5 text-slate-200 hover:text-primary">
                    {SECTION_TITLE.get(s.id)}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
      </div>
    </>
  );
}
