// 审计 PF-02：说明里的链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { NO_DATA_LABEL } from "@/lib/format";

/**
 * 「双品牌比较」模块的价值说明：为什么要比、比哪八项、不同强度的人该看什么。
 *
 * 八项对应比较工具里真实存在的八个分组（lib/compare-insights.ts 的 FIELD_GROUPS）：
 * 基础资料、套餐与价格、节点地区与线路、设备与客户端、AI与流媒体、测速与性能、服务支持、数据来源。
 * 其中「测速与性能」「晚高峰」两项本站目前没有任何已公开的测速记录，
 * 卡片里直接写明，避免让人以为点进去就有速度数字。
 *
 * 可抓取性：全文都在服务端渲染的 HTML 里，<details> 只是把两段长文折起来，
 * 不依赖 JavaScript，也不会把下面的比较工具挤远。
 */

interface Dimension {
  n: string;
  title: string;
  body: string;
  /** 本站暂时拿不出数据的维度，单独标一句，不让读者误以为有现成读数 */
  pending?: string;
}

const DIMENSIONS: Dimension[] = [
  {
    n: "01",
    title: "套餐价格",
    body: "月付、季付与年付各自的实际支付金额、最低购买门槛与续费口径。年付是一次付清，折算月价只是换算值。",
  },
  {
    n: "02",
    title: "套餐流量",
    body: "每月流量额度、是否按月重置、未用完能否结转，以及月内用尽后能不能加购重置包。",
  },
  {
    n: "03",
    title: "每 GB 成本",
    body: "把价格和实际可用流量放在一起算：价格 ÷ 流量。同样 ¥100，拿到 500 GB 还是 1200 GB，差距一算就清楚。",
  },
  {
    n: "04",
    title: "设备限制",
    body: "同时在线设备数。有的品牌周期套餐不限设备，但一次性流量包反而限 1 到 3 台，这类差别要逐档看。",
  },
  {
    n: "05",
    title: "客户端兼容",
    body: "Windows、macOS、Android、iOS、Linux 的支持情况，以及能不能拿到订阅链接导入 Clash、Mihomo 这类第三方客户端——有的品牌要先联系客服才能拿到订阅链接。",
  },
  {
    n: "06",
    title: "节点地区与线路",
    body: "香港、日本、新加坡、台湾、美国等地区的覆盖，以及 IEPL、IPLC、BGP 等线路类别。注意线路类别不等于代理协议。",
  },
  {
    n: "07",
    title: "节点测速表现",
    body: "同一测试环境下的延迟、下载速度与丢包率。只有本站自己测过并留存凭证的记录才会计入，品牌方提供的截图单独列出、不参与。",
    pending: "本站尚未公开任何测速记录，这一项目前对所有品牌都显示「" + NO_DATA_LABEL + "」。",
  },
  {
    n: "08",
    title: "晚高峰稳定性",
    body: "网络繁忙时段的延迟变化与速度波动，而不是只看非高峰期的单次测速。衡量方式是晚高峰与非高峰的下载速度保留率。",
    pending: "同样需要本站实测数据，目前尚未公开，不以品牌宣传代替。",
  },
];

const TIERS = [
  { name: "轻度用户", body: "优先看入门价格、基础流量和客户端操作是否省事，以及最低一次要付多少钱。" },
  { name: "中度用户", body: "重点比每 GB 成本、节点地区和多设备支持，覆盖日常 AI 工具、在线视频与办公。" },
  { name: "重度用户", body: "再往上看高流量档位、设备限制、退款与服务条款，以及线路类型是否匹配自己的用途。" },
];

export function CompareValue() {
  return (
    <div className="mb-10">
      <h3 className="text-lg font-semibold text-text">八大核心维度，帮你看清品牌差距</h3>
      <p className="mt-2 max-w-3xl text-sm leading-7 text-muted">
        比较工具按下面八组字段把两个品牌并排摊开。每一项都注明来源与核实日期，拿不到依据的格子显示「{NO_DATA_LABEL}」，
        不会用品牌宣传填上去。
      </p>

      <ol className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {DIMENSIONS.map((d) => (
          <li key={d.n} className="card min-w-0 p-4">
            <p className="kicker-lab mb-1.5">{d.n}</p>
            <h4 className="text-sm font-semibold text-text">{d.title}</h4>
            <p className="mt-1.5 text-xs leading-6 text-slate-300">{d.body}</p>
            {d.pending ? <p className="mt-2 text-xs leading-5 text-warning/90">{d.pending}</p> : null}
          </li>
        ))}
      </ol>

      <details className="group mt-5">
        <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg text-sm font-semibold text-primary hover:underline">
          为什么买之前要先比一遍，以及不同用户怎么选
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
            className="transition-transform duration-300 group-open:rotate-180"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>

        <div className="mt-4 grid gap-6 border-t border-border/70 pt-4 lg:grid-cols-2">
          <section aria-labelledby="compare-why">
            <h3 id="compare-why" className="text-base font-semibold text-text">
              为什么选机场之前需要先比一遍？
            </h3>
            <p className="mt-2 text-sm leading-7 text-slate-300">
              机场套餐不是越便宜越好，也不是流量越多越值。两个品牌同样给每月 100 GB，可能一个不限设备、另一个一次性流量包限
              1 到 3 台；可能一个直接发放订阅链接、另一个要先联系客服申请。只有把这些条件放在同一套口径下对照，
              才能看出套餐的真实使用价值，而不是被低价、大流量或节点数量的宣传带着走。
            </p>
            <p className="mt-2 text-sm leading-7 text-slate-300">
              比较的意义不是证明哪一家最好——本站也不会给出这种结论——而是帮不同需求的人找到更合适的那一档。
              想先看全站横向的价格，可以去
              <Link href="/pricing/" className="link-inline">
                套餐价格总表
              </Link>
              ；想知道每个字段怎么判定，见
              <Link href="/methodology/" className="link-inline">
                评分方法与数据透明度
              </Link>
              。
            </p>
          </section>

          <section aria-labelledby="compare-tiers">
            <h3 id="compare-tiers" className="text-base font-semibold text-text">
              不同使用强度该先看什么？
            </h3>
            <ul className="mt-2 grid gap-2.5">
              {TIERS.map((t) => (
                <li key={t.name} className="rounded-xl border border-border bg-bg/40 px-4 py-3">
                  <p className="text-sm font-semibold text-text">{t.name}</p>
                  <p className="mt-1 text-xs leading-6 text-slate-300">{t.body}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-6 text-muted">
              缺少本站实测数据的项目一律标「{NO_DATA_LABEL}」，不会把品牌宣传当成独立实测结果。各品牌的资料完整度见
              <Link href="/statistics/" className="link-inline">
                资料统计中心
              </Link>
              。
            </p>
          </section>
        </div>
      </details>
    </div>
  );
}
