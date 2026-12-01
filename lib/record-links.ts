import "server-only";

import { getBrandById, getFieldTestsByBrand } from "./data";
import { fieldTestLabel, fieldTestName, fieldTestPageTitle, fieldTestSlug, fieldTestWhen, unlockScope, type UnlockScope } from "./field-tests";
import type { FieldTestKind, TestConductor } from "./types";

/**
 * 品牌方或第三方提供、本站未复测的记录链接（审计 CC-12；对比文章的数据对照表与文章里的 AI 检测列用）。
 * 本站自己的测速另算，不在这里：「本站测速记录」一行只算本站实测，品牌方提供的记录单列一行。
 *
 * 链接文字一律带品牌名（复核 KW-09）：两个品牌同一天各有一份「节点批量测速」时，只写记录名称加日期的链接文字会一模一样、
 * 却指向不同的页面。页面上用 linkText（品牌名 + 记录名称 +（时间）），需要完整说明时用 title（与记录页 Title 相同）。
 */
export interface RecordLink {
  /** 记录 ID，例如 ft-lingmao-node-batch-2026-07-19 */
  id: string;
  /** 记录页地址：/speedtests/<slug>/ */
  href: string;
  /** 记录名称，不带品牌与日期，例如「节点批量测速」「节点流媒体解锁检测」 */
  label: string;
  /** 测试日期；同品牌同一天另有同名记录时带时刻（HH:mm）；没有测试时间为 null */
  when: string | null;
  /** 品牌名加记录名称，例如「灵猫节点批量测速」「Firefly 节点流媒体解锁检测」 */
  name: string;
  /** 链接文字：品牌名、记录名称加时间，例如「灵猫节点批量测速（2026-07-19）」 */
  linkText: string;
  /** 与记录页 Title 相同，例如「灵猫节点批量测速（2026-07-19，品牌方提供）」 */
  title: string;
  kind: FieldTestKind;
  /** 谁提供的记录：品牌方或第三方（本站实测不在这里）；对照表按它写行名「品牌方提供的测速与检测」 */
  conductedBy: Exclude<TestConductor, "site">;
  /** 解锁检测实际覆盖的范围（流媒体 / AI / 两类都有）；不是解锁检测或认不出服务类别时为 null */
  scope: UnlockScope | null;
}

/** 某个品牌已公开、非演示、不是本站实测的记录，顺序与 getFieldTests 相同（测试时间从新到旧）；品牌不存在时为空数组 */
export function externalRecordLinks(brandId: string): RecordLink[] {
  const brand = getBrandById(brandId);
  if (!brand) return [];
  const all = getFieldTestsByBrand(brandId);
  return all.flatMap((t): RecordLink[] => {
    if (t.conductedBy === "site" || t.isExample) return [];
    const when = fieldTestWhen(t, all);
    const name = fieldTestName(t, brand.name);
    return [
      {
        id: t.id,
        href: `/speedtests/${fieldTestSlug(t.id)}/`,
        label: fieldTestLabel(t),
        when,
        name,
        linkText: when ? `${name}（${when}）` : name,
        title: fieldTestPageTitle(t, brand.name, all),
        kind: t.kind,
        conductedBy: t.conductedBy,
        scope: t.kind === "node_unlock" ? unlockScope(t.services) : null,
      },
    ];
  });
}
