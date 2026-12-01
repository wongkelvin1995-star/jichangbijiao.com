/**
 * 更新记录的日期与 id（lib/changelog-id.ts，scripts/changelog.ts 使用；审计 TS-05 / BG-06）。
 *  - 日期按北京时间取，UTC 16:00 之后已是北京时间的第二天；
 *  - id 只含小写字母、数字和连字符，中文摘要不会把 id 变成只剩日期和类型的重复值；重复时自动加 -2、-3；
 *  - 命令行 --id 写错格式或已被占用时报错，不悄悄改名；
 *  - 现有 data/changelog.json 的 id 不重复（npm run indexnow -- --changelog <id> 按 id 找记录）。
 * 运行：npx tsx --test tests/changelog-tool.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import changelogJson from "../data/changelog.json";
import { asciiSlug, changelogId, shanghaiDate } from "../lib/changelog-id";
import { changeLogSchema } from "../lib/schemas";

const DATE = "2026-11-26";

describe("shanghaiDate：北京时间的日期", () => {
  it("UTC 16:00 起是北京时间第二天，之前仍是当天", () => {
    assert.equal(shanghaiDate(new Date("2026-11-25T16:30:00Z")), "2026-11-26");
    assert.equal(shanghaiDate(new Date("2026-11-25T16:00:00Z")), "2026-11-26");
    assert.equal(shanghaiDate(new Date("2026-11-25T15:59:59Z")), "2026-11-25");
  });

  it("跨月、跨年也按北京时间", () => {
    assert.equal(shanghaiDate(new Date("2026-12-31T16:00:00Z")), "2027-01-01");
    assert.equal(shanghaiDate(new Date("2026-11-30T17:00:00Z")), "2026-12-01");
  });
});

describe("asciiSlug：摘要里的英文单词与数字", () => {
  it("只取 [a-z0-9] 片段，全角字母先转半角，没有英文时为空字符串", () => {
    assert.equal(asciiSlug("发布 Clash 指南"), "clash");
    assert.equal(asciiSlug("Ｃｌａｓｈ 与 Steam 2026"), "clash-steam-2026");
    assert.equal(asciiSlug("全是中文的摘要"), "");
  });

  it("在单词边界截断；第一个词就超长时直接截断", () => {
    assert.equal(asciiSlug("alpha beta gamma", 10), "alpha-beta");
    assert.equal(asciiSlug("abcdefghijkl", 5), "abcde");
  });
});

describe("changelogId：新条目的 id", () => {
  it("全中文摘要得到「日期-类型」，再来一条同样的得到 -2、-3", () => {
    const first = changelogId({ date: DATE, type: "content", summary: "发布新的选购指南" }, []);
    assert.equal(first, "2026-11-26-content");
    const second = changelogId({ date: DATE, type: "content", summary: "另一篇指南" }, [first]);
    assert.equal(second, "2026-11-26-content-2");
    assert.equal(changelogId({ date: DATE, type: "content", summary: "第三篇" }, [first, second]), "2026-11-26-content-3");
  });

  it("摘要里的英文单词进入 id", () => {
    assert.equal(changelogId({ date: DATE, type: "content", summary: "发布 Clash 指南" }, []), "2026-11-26-content-clash");
  });

  it("最长 80 个字符，结尾不留连字符", () => {
    const id = changelogId({ date: DATE, type: "site", summary: "a ".repeat(60) }, []);
    assert.ok(id.length <= 80, id);
    assert.ok(!id.endsWith("-"), id);
  });

  it("--id：去掉重复写的日期前缀；格式不对或已被占用时报错", () => {
    assert.equal(changelogId({ date: DATE, type: "content", summary: "x", idHint: "publish-steam-guide" }, []), "2026-11-26-publish-steam-guide");
    assert.equal(changelogId({ date: DATE, type: "content", summary: "x", idHint: "2026-11-26-publish-steam-guide" }, []), "2026-11-26-publish-steam-guide");
    for (const bad of ["Publish", "发布", "a--b", "-a", "a_b", "a b", "2026-11-26-"]) {
      assert.throws(() => changelogId({ date: DATE, type: "content", summary: "x", idHint: bad }, []), /--id 只能用小写字母、数字和连字符/, bad);
    }
    assert.throws(() => changelogId({ date: DATE, type: "content", summary: "x", idHint: "publish-x" }, ["2026-11-26-publish-x"]), /--id 已被占用/);
  });

  it("日期格式不对时报错", () => {
    assert.throws(() => changelogId({ date: "2026/11/26", type: "content", summary: "x" }, []), /YYYY-MM-DD/);
  });

  it("生成的 id 都能通过更新记录的 schema", () => {
    for (const id of [
      changelogId({ date: DATE, type: "content", summary: "发布新的选购指南" }, []),
      changelogId({ date: DATE, type: "speedtest", summary: "收录 MiaoKo 测速 2 份" }, []),
      changelogId({ date: DATE, type: "site", summary: "x", idHint: "audit-phase3-seo" }, []),
    ]) {
      changeLogSchema.parse({ id, date: DATE, type: "site", summary: "s", affectedPaths: ["/"] });
    }
  });
});

describe("data/changelog.json", () => {
  it("id 不重复", () => {
    const ids = (changelogJson as { id: string }[]).map((e) => e.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual(dupes, []);
  });
});
