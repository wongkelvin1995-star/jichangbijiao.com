/**
 * 依赖本站实测的筛选与排序（站长 2026-11-26 默认决定：暂停公开实测期间停用，并写明原因）：
 *  - 常量：停用的状态选项、排序都是筛选器里真实存在的选项；「有外部测速数据」不在停用之列；停用说明与后缀的文字；
 *  - siteTestOptionsPaused（/brands/ 品牌筛选器）与 siteSpeedFilterPaused（首页智能筛选）的判断，用现编的品牌；
 *  - 真实数据：判断结果与按原始数据（data/*.json）现算的一致；停用期间这些选项选了只会得到空列表，停用不会藏起任何品牌。
 * 运行：npx tsx --test tests/site-test-filters.test.ts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

import brandsJson from "../data/brands.json";
import fieldTestsJson from "../data/field-tests.json";
import speedTestsJson from "../data/speedtests.json";
import { applyExplorerFilters, DEFAULT_EXPLORER_FILTERS, EXPLORER_SORT_OPTIONS, rankBrands, STATUS_FILTER_OPTIONS } from "../lib/explorer";
import { decodeExplorerBrands, toExplorerBrandWire } from "../lib/explorer-view";
import { applyFilters, DEFAULT_FILTERS } from "../lib/filters";
import { FIELD_TEST_POLICY } from "../lib/scoring";
import {
  SITE_TEST_OPTION_SUFFIX,
  SITE_TEST_OPTIONS_NOTE,
  SITE_TEST_SORTS,
  SITE_TEST_STATUS_FILTERS,
  siteSpeedFilterPaused,
  siteTestOptionsPaused,
} from "../lib/site-test-filters";
import type * as HomeCompareViewsModule from "../lib/home-compare-views";
import type * as ViewModelsModule from "../lib/view-models";

// lib/view-models.ts 与 lib/home-compare-views.ts 第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { getBrandSummaries } = localRequire("../lib/view-models") as typeof ViewModelsModule;
const { getFilterBrandCards } = localRequire("../lib/home-compare-views") as typeof HomeCompareViewsModule;

/** 现编的品牌：只有判断函数读到的字段 */
const statusBrand = (paused: boolean) => ({ statuses: { speed: { paused } } });
const speedBrand = (count: number) => ({ speed: { count } });

/** 临时改实测口径（FIELD_TEST_POLICY 是普通对象），用完恢复 */
function withPolicyPaused<T>(paused: boolean, fn: () => T): T {
  const original = FIELD_TEST_POLICY.paused;
  FIELD_TEST_POLICY.paused = paused;
  try {
    return fn();
  } finally {
    FIELD_TEST_POLICY.paused = original;
  }
}

describe("停用的选项与说明文字", () => {
  it("停用的状态选项：本站测速已完成、综合评分已达标、有本站实测记录；都是 /brands/ 筛选器里的选项", () => {
    assert.deepEqual([...SITE_TEST_STATUS_FILTERS], ["speed_done", "score_qualified", "has_site_tests"]);
    const values = STATUS_FILTER_OPTIONS.map((o) => o.value);
    for (const status of SITE_TEST_STATUS_FILTERS) assert.ok(values.includes(status), status);
  });

  it("「有外部测速数据」「有深度评测文章」等其余选项不停用", () => {
    for (const status of ["", "plans_verified", "profile_complete", "has_external_tests", "has_review"] as const) {
      assert.ok(!SITE_TEST_STATUS_FILTERS.includes(status), status);
    }
  });

  it("停用的排序只有「综合得分 从高到低」，是筛选器里的排序", () => {
    assert.deepEqual([...SITE_TEST_SORTS], ["score-desc"]);
    const keys = EXPLORER_SORT_OPTIONS.map((o) => o.key);
    for (const sort of SITE_TEST_SORTS) assert.ok(keys.includes(sort), sort);
  });

  it("后缀与说明文字", () => {
    assert.equal(SITE_TEST_OPTION_SUFFIX, "（暂不可用）");
    assert.ok(SITE_TEST_OPTIONS_NOTE.startsWith(FIELD_TEST_POLICY.statement));
    assert.equal(SITE_TEST_OPTIONS_NOTE, "本站暂不提供实测截图，依赖本站实测的筛选与排序暂不可用。");
  });
});

describe("siteTestOptionsPaused：/brands/ 品牌筛选器", () => {
  it("每个品牌的 statuses.speed.paused 都为 true 时停用", () => {
    assert.equal(siteTestOptionsPaused([statusBrand(true), statusBrand(true)]), true);
  });

  it("有一个品牌不是暂停状态（已有本站记录）就恢复可用", () => {
    assert.equal(siteTestOptionsPaused([statusBrand(true), statusBrand(false)]), false);
    assert.equal(siteTestOptionsPaused([statusBrand(false)]), false);
  });

  it("没有品牌时不停用（没有可以说明的对象）", () => {
    assert.equal(siteTestOptionsPaused([]), false);
  });
});

describe("siteSpeedFilterPaused：首页智能筛选的「只看有可核实实测资料」", () => {
  it("实测口径暂停、所有品牌本站测速都是 0 条时停用", () => {
    withPolicyPaused(true, () => {
      assert.equal(siteSpeedFilterPaused([speedBrand(0), speedBrand(0)]), true);
    });
  });

  it("有一个品牌有本站测速就恢复可用", () => {
    withPolicyPaused(true, () => {
      assert.equal(siteSpeedFilterPaused([speedBrand(0), speedBrand(3)]), false);
    });
  });

  it("恢复公开实测（paused 改成 false）后不停用", () => {
    withPolicyPaused(false, () => {
      assert.equal(siteSpeedFilterPaused([speedBrand(0), speedBrand(0)]), false);
    });
  });
});

describe("真实数据", () => {
  type Row = { brandId: string; status: string; isExample?: boolean; conductedBy?: string };
  const liveBrands = new Set((brandsJson as { id: string; status: string }[]).filter((b) => b.status === "published").map((b) => b.id));
  const isLive = (t: Row) => t.status === "published" && !t.isExample && liveBrands.has(t.brandId);
  /** 有本站记录的品牌：公开的本站速度测试，或本站做的其他实测记录（品牌方、第三方提供的不算） */
  const siteSpeedBrands = new Set((speedTestsJson as Row[]).filter(isLive).map((t) => t.brandId));
  const siteRecordBrands = new Set([...siteSpeedBrands, ...(fieldTestsJson as Row[]).filter((t) => isLive(t) && t.conductedBy === "site").map((t) => t.brandId)]);

  const summaries = getBrandSummaries();
  // 与 /brands/ 相同：服务端压成 wire，客户端还原
  const explorerBrands = decodeExplorerBrands(summaries.map(toExplorerBrandWire));
  // 与首页相同的精简卡片
  const cards = getFilterBrandCards(summaries);

  it("有品牌可以判断", () => {
    assert.ok(explorerBrands.length > 0);
    assert.equal(cards.length, explorerBrands.length);
  });

  it("/brands/：停用与否和按原始数据现算的一致", () => {
    const expected = FIELD_TEST_POLICY.paused && explorerBrands.every((b) => !siteRecordBrands.has(b.id));
    assert.equal(siteTestOptionsPaused(explorerBrands), expected);
  });

  it("/brands/：停用期间，停用的状态选项选了只会得到空列表，停用的排序一个品牌也排不出来", () => {
    if (!siteTestOptionsPaused(explorerBrands)) return;
    for (const status of SITE_TEST_STATUS_FILTERS) {
      const { results, excludedForMissing } = applyExplorerFilters(explorerBrands, { ...DEFAULT_EXPLORER_FILTERS, status });
      assert.equal(results.length + excludedForMissing, 0, `${status} 停用期间仍能筛出品牌，不该停用`);
    }
    for (const sort of SITE_TEST_SORTS) {
      assert.equal(rankBrands(explorerBrands, sort).ranked.length, 0, `${sort} 停用期间仍能排出品牌，不该停用`);
    }
  });

  it("首页：停用与否和按原始数据现算的一致", () => {
    const expected = FIELD_TEST_POLICY.paused && cards.every((b) => !siteSpeedBrands.has(b.id));
    assert.equal(siteSpeedFilterPaused(cards), expected);
  });

  it("首页：停用期间，勾上「只看有可核实实测资料」只会得到空列表", () => {
    if (!siteSpeedFilterPaused(cards)) return;
    // 与 FilterSystem 相同：卡片不带套餐，只勾这一项时没有套餐层面的条件，不用载入套餐
    const merged = cards.map((b) => ({ ...b, plans: [] }));
    const { results, excludedForMissing } = applyFilters(merged, { ...DEFAULT_FILTERS, requireTests: true });
    assert.equal(results.length + excludedForMissing, 0);
  });
});
