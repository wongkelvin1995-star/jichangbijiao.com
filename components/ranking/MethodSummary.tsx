import Link from "next/link";

import { NO_DATA_LABEL, TEST_CONDUCTOR_LABEL } from "@/lib/format";
import { PROFILE_RANK_CONFIG } from "@/lib/profile-ranking";
import { DIMENSION_LABEL, FIELD_TEST_POLICY, SCORE_MODEL_VERSION, SCORE_REQUIREMENTS, SCORE_WEIGHTS, type ScoreDimension } from "@/lib/scoring";
import { PLAN_STATE_LABEL, PROFILE_FIELDS, PROFILE_STATE_LABEL, SCORE_STATE_LABEL, SPEED_STATE_LABEL } from "@/lib/statuses";

const DIMENSIONS = Object.keys(SCORE_WEIGHTS) as ScoreDimension[];

/** 权重文字由评分模型的常量拼出，改模型时这里会跟着变 */
const WEIGHT_TEXT = DIMENSIONS.map((d) => `${DIMENSION_LABEL[d]} ${Math.round(SCORE_WEIGHTS[d] * 100)}%`).join("、");

const STABILITY = SCORE_REQUIREMENTS.stability;
const SPEED = SCORE_REQUIREMENTS.speed;

/** 四种互不替代的状态：标签用 lib/statuses.ts 的常量，页面上不另起名字 */
const STATUS_ITEMS: { label: string; badge: string; text: string }[] = [
  { label: PLAN_STATE_LABEL.all_verified, badge: "badge-success", text: "该品牌已收录的套餐全部核对过来源，并写明了核验日期。" },
  { label: PROFILE_STATE_LABEL.complete, badge: "badge-primary", text: `品牌基础资料的 ${PROFILE_FIELDS.length} 项都有可核实的值，缺一项就算资料待补。` },
  { label: SPEED_STATE_LABEL.done, badge: "badge-accent", text: `最近 ${SPEED.windowDays} 天内本站实测记录达到 ${SPEED.minTests} 条并覆盖 ${SPEED.minRegions} 个地区。` },
  { label: SCORE_STATE_LABEL.qualified, badge: "badge-secondary", text: `${DIMENSIONS.length} 个评分维度的数据都充足，已算出综合分。` },
];

const COMMERCIAL_STATEMENT = "排名不出售，推广佣金不作为评分依据；赞助位会标明「赞助」，且不改变排序";

/**
 * 评分方法与数据透明度摘要：权重、门槛、取样与测试时段、缺数据的处理方式、四种状态与商业声明。
 * 所有数字都取自评分模型的常量，不在这里写死。
 */
export function MethodSummary() {
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <div className="card p-5">
        <h3 className="text-base font-semibold text-text">权重与综合分</h3>
        <p className="mt-2 text-sm leading-6 text-muted">
          评分模型 {SCORE_MODEL_VERSION}，满分 100 分：{WEIGHT_TEXT}。综合分是各维度得分乘以权重后相加，取整数。
        </p>
      </div>

      <div className="card p-5">
        <h3 className="text-base font-semibold text-text">数据门槛</h3>
        <p className="mt-2 text-sm leading-6 text-muted">
          稳定性需要最近 {STABILITY.windowDays} 天内至少 {STABILITY.minPeakTests} 条晚高峰测速并覆盖 {STABILITY.minRegions} 个地区；速度需要至少 {SPEED.minTests} 条测速并覆盖{" "}
          {SPEED.minRegions} 个地区；性价比需要至少 {SCORE_REQUIREMENTS.value.minVerifiedPlans} 个已核验且能换算每 GB 成本的套餐；客户端与服务两项各需要一份附来源的编辑评估。
        </p>
        {FIELD_TEST_POLICY.paused ? (
          <p className="mt-2 text-sm leading-6 text-muted">
            {FIELD_TEST_POLICY.statement}，稳定性与速度暂不计分；门槛本身没有改动，恢复公开实测后照上面的规则计分。
          </p>
        ) : null}
      </div>

      <div className="card p-5">
        <h3 className="text-base font-semibold text-text">取样与测试时段</h3>
        <p className="mt-2 text-sm leading-6 text-muted">
          {FIELD_TEST_POLICY.paused ? `${FIELD_TEST_POLICY.statement}，这部分暂停公开；恢复之后的取样规则不变：` : null}
          只统计本站自己发起的测速，按地区分别取样，晚高峰与非高峰分开记录，用来计算晚高峰的速度保留率。每条记录都写明测试时间、测试网络、工具、客户端与协议，并留存截图或日志。
        </p>
        <p className="mt-2 text-sm leading-6 text-muted">品牌方提供的测试数据标为{TEST_CONDUCTOR_LABEL.brand}，单独列出，不计入实测统计，也不参与评分与排序。</p>
      </div>

      <div className="card p-5">
        <h3 className="text-base font-semibold text-text">缺数据怎么处理</h3>
        <p className="mt-2 text-sm leading-6 text-muted">
          任何一个维度没有分数，这个品牌就没有综合分，不会用估算值或品牌方的数据补齐
          {FIELD_TEST_POLICY.paused ? `；综合分暂不计算期间，榜单改按已核实的资料排出「${PROFILE_RANK_CONFIG.boardTitle}」（${PROFILE_RANK_CONFIG.boardTag}），那是另一套规则，不是综合分` : null}
          。单项数据缺失时显示{NO_DATA_LABEL}
          ，不写 0，也不当成 0 参与排序或平均；排序用的数值缺失的套餐单独列出，不给名次。
        </p>
      </div>

      <div className="card p-5 lg:col-span-2">
        <h3 className="text-base font-semibold text-text">四种状态互不替代</h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {STATUS_ITEMS.map((item) => (
            <li key={item.label} className="min-w-0">
              <span className={item.badge}>{item.label}</span>
              <p className="mt-1.5 text-sm leading-6 text-muted">{item.text}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="card p-5 lg:col-span-2">
        <h3 className="text-base font-semibold text-text">商业声明</h3>
        <p className="mt-2 text-sm leading-6 text-muted">
          {COMMERCIAL_STATEMENT}。综合分只读取测速记录、套餐与编辑评估字段；{PROFILE_RANK_CONFIG.scoreName}只读已核实的月付套餐与订阅链接政策；两者都不读取赞助与推广链接等商业字段。
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Link href="/methodology/" className="btn-secondary btn-sm">
            阅读完整的评分方法与数据透明度说明
          </Link>
          <Link href="/disclosure/" className="btn-ghost btn-sm">
            商业推广与赞助声明
          </Link>
        </div>
      </div>
    </div>
  );
}
