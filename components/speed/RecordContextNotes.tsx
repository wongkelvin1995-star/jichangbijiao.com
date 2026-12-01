import { regionsPresent } from "@/lib/field-tests";
import { isRecordStale, RECORD_STALE_AFTER_DAYS, recordRegionDiff, recordStaleFrom } from "@/lib/record-context";
import { regionLabel } from "@/lib/regions";
import type { RegionCode } from "@/lib/types";

/**
 * 测速与检测记录页的两句背景说明（审计 CC-11、CC-20），服务端组件，不带客户端脚本。判断都在 lib/record-context.ts。
 * 测试时段只在「记录摘要」里写一次（lib/record-summary.ts），这里不再重复。
 */

/**
 * 时效：这份记录从哪一天起算较旧数据（测试日期加 90 天）。
 * 文字只取决于测试时间与页面自己的更新日期（modifiedAt），不读构建当天的日期：
 * 同一份数据每次构建输出同一句话，不会在没有更新记录的情况下某天突然多出「较旧」的说法（复核：结果必须确定）。
 */
export function RecordTimingNote({ testedAt, modifiedAt = null }: { testedAt: string | null; modifiedAt?: string | null }) {
  const staleFrom = recordStaleFrom(testedAt);
  if (!staleFrom) return null;
  const staleAtUpdate = isRecordStale(testedAt, modifiedAt);
  return (
    <p className="mt-2 text-sm leading-6 text-slate-200">
      时效：本站按 <span className="tnum">{RECORD_STALE_AFTER_DAYS}</span> 天区分数据新旧，这份记录从{" "}
      <time dateTime={staleFrom} className="tnum">
        {staleFrom}
      </time>{" "}
      起算较旧数据{staleAtUpdate ? "，本页最近一次更新时已是较旧数据" : ""}。
    </p>
  );
}

/**
 * 地区对照：记录里出现的节点地区与品牌资料列出的地区。品牌资料没有列出地区时不输出。
 * 两份材料的整理时间不一定相同，这里只列出差别，不判断哪一份对。
 */
export function RecordRegionDiffNote({ nodes, profileRegions }: { nodes: readonly { region: RegionCode }[]; profileRegions: readonly RegionCode[] | null | undefined }) {
  const diff = recordRegionDiff(regionsPresent([...nodes]), profileRegions);
  if (!diff) return null;
  if (!diff.onlyInRecord.length && !diff.onlyInProfile.length) {
    return <p className="mt-3 text-sm leading-6 text-muted">记录里的地区与品牌资料列出的地区一致。</p>;
  }
  const names = (codes: readonly RegionCode[]) => codes.map(regionLabel).join("、");
  return (
    <p className="mt-3 text-sm leading-6 text-slate-200">
      记录与品牌资料的地区对照：
      {diff.onlyInRecord.length ? `记录里有、品牌资料地区列表里没有：${names(diff.onlyInRecord)}；` : ""}
      {diff.onlyInProfile.length ? `资料列出、记录里没有节点：${names(diff.onlyInProfile)}；` : ""}
      两份材料的整理时间不一定相同，差别的原因待核实。
    </p>
  );
}
