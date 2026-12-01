// 审计 PF-02：说明里的链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";

import { Collapsible } from "./Collapsible";

/**
 * 「套餐价格总表」模块的选购说明：每 GB 成本怎么算、三种付款方式怎么选、按用量定预算。
 *
 * 所有举例都用站内真实存在的套餐，不编造假设价格——这一段下面紧接着就是真实价格表，
 * 虚构的例子很容易被当成真有这款套餐。举例里的数字与 data/plans.json 逐条核对过：
 *  - 灵动云「拂风」月付 ¥20 / 100GB = ¥0.200/GB
 *  - 跨界「无界 Infinity」月付 ¥130 / 1800GB = ¥0.072/GB（全站月付每 GB 最低）
 *  - 公开品牌的 84 条年付套餐，流量口径全部是「每月重置」
 *  - 33 条一次性套餐，全部标注「流量不过期」
 */

const PAYMENT_MODES = [
  {
    name: "月付",
    body: "适合第一次买、预算有限或用量不固定的人。单次支出最低，不满意随时停，不用预付一整年。缺点是折算下来的单价通常最高。",
  },
  {
    name: "年付",
    body: "一次付清 12 个月，适合已经用过、确认合适的人。关键是分清流量口径：是每月重置，还是全年共用一份总量——两者差 12 倍。站内已录入的年付套餐，流量口径全部是每月重置。",
  },
  {
    name: "一次性流量包",
    body: "买一份流量慢慢用，适合用得少或用量不规律的人。要看清有效期与过期是否清零。站内已录入的一次性套餐都标注流量不过期，但每 GB 单价普遍高于月付。",
  },
];

const BUDGET_TIERS = [
  { name: "轻度", body: "优先看低月费与基础流量，别为用不完的额度多付钱。" },
  { name: "中度", body: "结合 AI 工具、在线视频与多设备，比月流量和每 GB 成本。" },
  { name: "重度", body: "看高流量档的单价、有没有写明倍率与设备限制，以及长期付款的总支出。" },
];

export function PricingValue() {
  return (
    <div className="mb-10">
      <div className="card p-5 sm:p-6">
        <p className="text-[15px] leading-8 text-slate-200">
          低价不等于划算。每 GB 成本就是价格除以流量：灵动云「拂风」月付 ¥20 含 100 GB，每 GB ¥0.200；
          全站月付每 GB 最低的是跨界「无界 Infinity」¥130 含 1800 GB，每 GB 约 ¥0.072，单价只有前者的三分之一略多。
          但如果你每月只跑 50 GB，选后者等于每月多付 ¥110 去买用不完的额度，一年多花 ¥1,320。
          <strong className="font-semibold text-text">单价低，不等于总支出少。</strong>
        </p>

        <div className="mt-4">
          <Collapsible summary="展开：三种付款方式怎么选，以及按用量定预算">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* 所在区块的标题是 H2，这里接 H3，不跳级（审计 TS-06） */}
              <section aria-labelledby="pricing-modes">
                <h3 id="pricing-modes" className="text-base font-semibold text-text">
                  月付、年付与一次性流量包怎么选
                </h3>
                <ul className="mt-2 grid gap-2.5">
                  {PAYMENT_MODES.map((m) => (
                    <li key={m.name} className="rounded-xl border border-border bg-bg/40 px-4 py-3">
                      <p className="text-sm font-semibold text-text">{m.name}</p>
                      <p className="mt-1 text-xs leading-6 text-slate-300">{m.body}</p>
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-labelledby="pricing-budget">
                <h3 id="pricing-budget" className="text-base font-semibold text-text">
                  按使用习惯定预算
                </h3>
                <ul className="mt-2 grid gap-2.5">
                  {BUDGET_TIERS.map((t) => (
                    <li key={t.name} className="rounded-xl border border-border bg-bg/40 px-4 py-3">
                      <p className="text-sm font-semibold text-text">{t.name}用户</p>
                      <p className="mt-1 text-xs leading-6 text-slate-300">{t.body}</p>
                    </li>
                  ))}
                </ul>
                {/* 首页只放总表的前几行，没有筛选控件（审计 X-01）：筛选指向价格比较页，不写死行数 */}
                <p className="mt-3 text-xs leading-6 text-muted">
                  下面列出总表里月均价格最低的几个套餐；按品牌、套餐类别与付款周期筛选，或只看已核验的套餐，请到价格比较页。每一行都标注实际付款周期与核实日期；
                  折算月价只是换算值，不会被当成真实月付价。口径见
                  <Link href="/methodology/" className="link-inline">
                    评分方法与数据透明度
                  </Link>
                  ，完整价格见
                  <Link href="/pricing/" className="link-inline">
                    价格比较页
                  </Link>
                  。
                </p>
              </section>
            </div>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
