import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildCompareHash,
  clearCompare,
  COMPARE_EVENT,
  COMPARE_MAX,
  COMPARE_MIN,
  COMPARE_PAIR,
  COMPARE_STORAGE_KEY,
  compareHref,
  derivePair,
  droppedFrom,
  getCompareServerSnapshot,
  getCompareSnapshot,
  normalizeSelection,
  parseCompareHash,
  parseCompareSnapshot,
  placeInPair,
  readCompareSelection,
  removeFromCompare,
  selectPair,
  subscribeCompare,
  swapPair,
  toggleCompare,
  writeCompareSelection,
} from "../lib/compare-store";

describe("对比页两两比较：清单前两个是 A、B，其余是候选（审计 LK-01）", () => {
  const list = ["a", "b", "c", "d"];

  it("候选换到 A 或 B：与该位置对调，清单里四个品牌一个不少", () => {
    assert.deepEqual(placeInPair(list, 0, "c"), ["c", "b", "a", "d"]);
    assert.deepEqual(placeInPair(list, 1, "d"), ["a", "d", "c", "b"]);
    for (const slot of [0, 1] as const) for (const s of ["c", "d"]) assert.deepEqual([...placeInPair(list, slot, s)].sort(), ["a", "b", "c", "d"]);
  });

  it("选另一侧的品牌：A、B 对调", () => {
    assert.deepEqual(placeInPair(list, 0, "b"), ["b", "a", "c", "d"]);
    assert.deepEqual(placeInPair(list, 1, "a"), ["b", "a", "c", "d"]);
  });

  it("选的就是当前位置的品牌：不变", () => {
    assert.deepEqual(placeInPair(list, 0, "a"), list);
    assert.deepEqual(placeInPair(list, 1, "b"), list);
  });

  it("清单外的品牌：换上它，被换下的品牌留作第一个候选；清单已满 4 个时才移出被换下的品牌", () => {
    assert.deepEqual(placeInPair(["a", "b"], 1, "x"), ["a", "x", "b"]);
    assert.deepEqual(placeInPair(["a", "b", "c"], 0, "x"), ["x", "b", "a", "c"]);
    // 已满：放不下，被换下的 a 移出，其余候选不动（对比页会提示移出了谁）
    assert.deepEqual(placeInPair(list, 0, "x"), ["x", "b", "c", "d"]);
    assert.deepEqual(droppedFrom(list, placeInPair(list, 0, "x")), ["a"]);
    assert.deepEqual(droppedFrom(["a", "b", "c"], placeInPair(["a", "b", "c"], 0, "x")), []);
  });

  it("整组换入最近比较记录：原来的品牌按原顺序留作候选，超过 4 个才从末尾移出", () => {
    // 复核员复现过的场景：4 个品牌时换入一组新组合，旧的 A、B 留下，末尾两个放不下
    assert.deepEqual(selectPair(list, "x", "y"), ["x", "y", "a", "b"]);
    assert.deepEqual(droppedFrom(list, selectPair(list, "x", "y")), ["c", "d"]);
    // 新组合里有清单里的品牌：不重复，谁都不丢
    assert.deepEqual(selectPair(list, "c", "a"), ["c", "a", "b", "d"]);
    assert.deepEqual(droppedFrom(list, selectPair(list, "c", "a")), []);
    assert.deepEqual(selectPair(["a", "b"], "x", "y"), ["x", "y", "a", "b"]);
  });

  it("derivePair：只认已收录的品牌，前两个是 A、B，其余是候选；不足两个时用默认组合补齐", () => {
    const order = ["a", "b", "c", "d", "e"];
    assert.deepEqual(derivePair(["c", "d", "a", "b"], order), { a: "c", b: "d", extras: ["a", "b"], list: ["c", "d", "a", "b"] });
    // 不认识的 slug 不占位置，也不进候选
    assert.deepEqual(derivePair(["zz", "c", "yy", "e"], order), { a: "c", b: "e", extras: [], list: ["c", "e"] });
    // 只有一个：B 用默认组合的第二个品牌
    assert.deepEqual(derivePair(["d"], order), { a: "d", b: "b", extras: [], list: ["d", "b"] });
    // 只有一个且正好是默认第二个：B 换成第一个不同的品牌
    assert.deepEqual(derivePair(["b"], order), { a: "b", b: "a", extras: [], list: ["b", "a"] });
    // 空清单：默认组合
    assert.deepEqual(derivePair([], order), { a: "a", b: "b", extras: [], list: ["a", "b"] });
    // 旧链接 #a=…&b=… 经 parseCompareHash 读出后同样适用
    assert.deepEqual(derivePair(parseCompareHash("#a=e&b=c"), order), { a: "e", b: "c", extras: [], list: ["e", "c"] });
    // 3 个品牌：第 3 个成为候选
    assert.deepEqual(derivePair(parseCompareHash("#brands=b,e,d"), order).extras, ["d"]);
  });

  it("交换只对调 A、B，候选顺序不变", () => {
    assert.deepEqual(swapPair(list), ["b", "a", "c", "d"]);
    assert.deepEqual(swapPair(["a", "b"]), ["b", "a"]);
  });

  it("不足两个、空 slug 时原样返回；不改动传入的数组", () => {
    const copy = [...list];
    placeInPair(list, 0, "c");
    swapPair(list);
    assert.deepEqual(list, copy);
    assert.deepEqual(placeInPair(["a"], 1, "x"), ["a"]);
    assert.deepEqual(placeInPair(list, 0, "  "), list);
    assert.deepEqual(swapPair(["a"]), ["a"]);
  });

  it("CompareLab 的每个改动都经过这些函数、以完整清单为参数（防止组件退回只传 A、B 而悄悄丢掉候选）", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../components/compare/CompareLab.tsx", import.meta.url), "utf8");
    assert.match(src, /derivePair\(picked,/);
    assert.match(src, /placeInPair\(pairList, 0,/);
    assert.match(src, /placeInPair\(pairList, 1,/);
    assert.match(src, /selectPair\(pairList,/);
    assert.match(src, /swapPair\(pairList\)/);
    assert.match(src, /droppedFrom\(pairList,/);
    // 不再出现只写 A、B 两个的旧写法
    assert.doesNotMatch(src, /#a=\$\{/);
    assert.doesNotMatch(src, /placeInPair\(\[a, b\]/);
    assert.doesNotMatch(src, /commit\(\[nextA, nextB\]\)/);
  });

  it("写回 hash 后再读出来，四个品牌与顺序都保留（不会退回只有 #a=&b= 的两个）", () => {
    const next = placeInPair(list, 1, "c");
    assert.deepEqual(parseCompareHash(buildCompareHash(next)), next);
    assert.equal(COMPARE_PAIR, 2);
  });
});

describe("比较清单的常量", () => {
  it("最少 2 个、最多 4 个；存储键与事件名固定", () => {
    assert.equal(COMPARE_MIN, 2);
    assert.equal(COMPARE_MAX, 4);
    assert.equal(COMPARE_STORAGE_KEY, "jcb:compare:v1");
    assert.equal(COMPARE_EVENT, "jcb-compare-change");
  });
});

describe("normalizeSelection", () => {
  it("去掉首尾空白，丢弃空值", () => {
    assert.deepEqual(normalizeSelection(["  a ", "", "   ", "b\n"]), ["a", "b"]);
    assert.deepEqual(normalizeSelection([]), []);
  });

  it("重复项只保留先出现的一个", () => {
    assert.deepEqual(normalizeSelection(["b", "a", "b", " a ", "c"]), ["b", "a", "c"]);
  });

  it("最多保留 4 个", () => {
    assert.deepEqual(normalizeSelection(["a", "b", "c", "d", "e", "f"]), ["a", "b", "c", "d"]);
    assert.equal(normalizeSelection(["a", "b", "c", "d", "e"]).length, COMPARE_MAX);
  });

  it("给了有效名单时只保留名单里的 slug，数组与 Set 都可以", () => {
    assert.deepEqual(normalizeSelection(["a", "gone", "b"], ["a", "b", "c"]), ["a", "b"]);
    assert.deepEqual(normalizeSelection(["a", "gone", "b"], new Set(["b"])), ["b"]);
    assert.deepEqual(normalizeSelection(["a", "b"], []), []);
  });

  it("不在名单里的 slug 不占名额", () => {
    const valid = ["a", "b", "c", "d", "e"];
    assert.deepEqual(normalizeSelection(["x", "a", "y", "b", "c", "d", "e"], valid), ["a", "b", "c", "d"]);
  });

  it("不改动传入的数组", () => {
    const input = [" b ", "a", "a", "", "c", "d", "e"];
    const copy = [...input];
    normalizeSelection(input, ["a", "b"]);
    assert.deepEqual(input, copy);
  });

  it("混进来的非字符串直接忽略，不抛错", () => {
    const junk = ["a", 1, null, undefined, { slug: "x" }, ["b"], "b"] as unknown as string[];
    assert.deepEqual(normalizeSelection(junk), ["a", "b"]);
    assert.deepEqual(normalizeSelection("a,b" as unknown as string[]), []);
  });
});

describe("parseCompareHash", () => {
  it("读取 #brands=a,b,c", () => {
    assert.deepEqual(parseCompareHash("#brands=a,b,c"), ["a", "b", "c"]);
    assert.deepEqual(parseCompareHash("#brands=only-one"), ["only-one"]);
  });

  it("开头的 # 可以省略，也可以直接传带 hash 的链接", () => {
    assert.deepEqual(parseCompareHash("brands=a,b"), ["a", "b"]);
    assert.deepEqual(parseCompareHash("/compare/#brands=a,b"), ["a", "b"]);
  });

  it("每个 slug 都做 URL 解码", () => {
    assert.deepEqual(parseCompareHash("#brands=%E4%BA%91%E7%AB%AF,a%20b,c%2Cd"), ["云端", "a b", "c,d"]);
  });

  it("结果经过整理：去空白、去空值、去重复、最多 4 个", () => {
    assert.deepEqual(parseCompareHash("#brands=,,a,%20b%20,,a,"), ["a", "b"]);
    assert.deepEqual(parseCompareHash("#brands=a,b,c,d,e,f"), ["a", "b", "c", "d"]);
    assert.equal(parseCompareHash("#brands=a,b,c,d,e").length, COMPARE_MAX);
  });

  it("兼容旧写法 #a=x&b=y，顺序固定为 a 在前", () => {
    assert.deepEqual(parseCompareHash("#a=x&b=y"), ["x", "y"]);
    assert.deepEqual(parseCompareHash("a=x&b=y"), ["x", "y"]);
    assert.deepEqual(parseCompareHash("#b=y&a=x"), ["x", "y"]);
    assert.deepEqual(parseCompareHash("#a=%E4%BA%91&b=y-2"), ["云", "y-2"]);
  });

  it("旧写法只有一个品牌或两个相同时，得到一个品牌", () => {
    assert.deepEqual(parseCompareHash("#a=x"), ["x"]);
    assert.deepEqual(parseCompareHash("#b=y"), ["y"]);
    assert.deepEqual(parseCompareHash("#a=x&b=x"), ["x"]);
    assert.deepEqual(parseCompareHash("#a=&b="), []);
  });

  it("两种写法同时出现时以 brands 为准；brands 为空时才用旧写法", () => {
    assert.deepEqual(parseCompareHash("#brands=p,q&a=x&b=y"), ["p", "q"]);
    assert.deepEqual(parseCompareHash("#a=x&b=y&brands=p,q"), ["p", "q"]);
    assert.deepEqual(parseCompareHash("#brands=&a=x&b=y"), ["x", "y"]);
  });

  it("百分号编码不合法时不抛错，丢弃坏掉的片段，保留其余的", () => {
    const malformed = ["#brands=%", "#brands=%E0%A4%A", "#brands=a,%zz,b", "#brands=%E4%BA,a", "#a=%&b=%zz", "#a=%E0&b=y", "%", "#%=%"];
    for (const hash of malformed) assert.doesNotThrow(() => parseCompareHash(hash), hash);
    assert.deepEqual(parseCompareHash("#brands=%"), []);
    assert.deepEqual(parseCompareHash("#brands=a,%zz,b"), ["a", "b"]);
    assert.deepEqual(parseCompareHash("#brands=%E4%BA,a"), ["a"]);
    assert.deepEqual(parseCompareHash("#a=%E0&b=y"), ["y"]);
    assert.deepEqual(parseCompareHash("#a=%&b=%zz"), []);
  });

  it("读不出清单的输入一律返回空数组", () => {
    for (const hash of ["", "#", "##", "#brands", "#brands=", "#brands=,,,", "#foo=bar", "#section-06", "&&&", "=", "#=a,b", "/compare/"]) {
      assert.deepEqual(parseCompareHash(hash), [], JSON.stringify(hash));
    }
    assert.deepEqual(parseCompareHash(undefined as unknown as string), []);
    assert.deepEqual(parseCompareHash(null as unknown as string), []);
  });

  it("只认 brands、a、b 这三个键，其他参数不影响结果", () => {
    assert.deepEqual(parseCompareHash("#utm=1&brands=a,b&x=y"), ["a", "b"]);
    assert.deepEqual(parseCompareHash("#Brands=a,b"), []);
    assert.deepEqual(parseCompareHash("#c=z&a=x"), ["x"]);
  });
});

describe("buildCompareHash", () => {
  it("生成 #brands=a,b；空清单返回空字符串", () => {
    assert.equal(buildCompareHash(["a", "b"]), "#brands=a,b");
    assert.equal(buildCompareHash(["a"]), "#brands=a");
    assert.equal(buildCompareHash([]), "");
  });

  it("先整理清单：去空值、去重复、最多 4 个", () => {
    assert.equal(buildCompareHash([" a ", "", "a", "b"]), "#brands=a,b");
    assert.equal(buildCompareHash(["", "  "]), "");
    assert.equal(buildCompareHash(["a", "b", "c", "d", "e"]), "#brands=a,b,c,d");
  });

  it("每个 slug 单独编码，逗号只用来分隔", () => {
    assert.equal(buildCompareHash(["云端", "a b"]), "#brands=%E4%BA%91%E7%AB%AF,a%20b");
    assert.equal(buildCompareHash(["a,b", "c&d=e", "f#g"]), "#brands=a%2Cb,c%26d%3De,f%23g");
  });

  it("无法编码的内容不抛错", () => {
    assert.doesNotThrow(() => buildCompareHash(["\uD800", "a"]));
    assert.equal(buildCompareHash(["\uD800", "a"]), "#brands=a");
  });

  it("生成后再解析，得到整理后的同一份清单", () => {
    const cases: string[][] = [
      [],
      ["a"],
      ["flyint", "wuyou-cloud"],
      ["a", "b", "c", "d"],
      ["a", "b", "c", "d", "e"],
      [" a ", "a", "", "b"],
      ["云端", "a b", "a,b", "c&d=e"],
      ["100%", "f#g", "h+i", "j/k?l"],
    ];
    for (const slugs of cases) {
      assert.deepEqual(parseCompareHash(buildCompareHash(slugs)), normalizeSelection(slugs), JSON.stringify(slugs));
    }
  });
});

describe("compareHref", () => {
  it("清单放在 /compare/ 的 hash 里；空清单就是 /compare/", () => {
    assert.equal(compareHref(["a", "b"]), "/compare/#brands=a,b");
    assert.equal(compareHref(["a", "b", "c", "d", "e"]), "/compare/#brands=a,b,c,d");
    assert.equal(compareHref([]), "/compare/");
    assert.equal(compareHref([" "]), "/compare/");
  });

  it("链接可以直接交给 parseCompareHash 读回来", () => {
    assert.deepEqual(parseCompareHash(compareHref(["a", "云端", "c"])), ["a", "云端", "c"]);
  });
});

describe("parseCompareSnapshot", () => {
  it("解析 JSON 数组并整理", () => {
    assert.deepEqual(parseCompareSnapshot('["a","b"]'), ["a", "b"]);
    assert.deepEqual(parseCompareSnapshot("[]"), []);
    assert.deepEqual(parseCompareSnapshot('[" a ","a","","b","c","d","e"]'), ["a", "b", "c", "d"]);
  });

  it("损坏的 JSON 返回空清单，不抛错", () => {
    for (const raw of ["", " ", "{", '["a"', "undefined", "a,b", "[,]", "\u0000"]) {
      assert.deepEqual(parseCompareSnapshot(raw), [], JSON.stringify(raw));
    }
  });

  it("不是数组的 JSON 返回空清单", () => {
    for (const raw of ["null", "true", "42", '"a"', '{"0":"a","length":1}', '{"brands":["a"]}']) {
      assert.deepEqual(parseCompareSnapshot(raw), [], raw);
    }
    assert.deepEqual(parseCompareSnapshot(null as unknown as string), []);
    assert.deepEqual(parseCompareSnapshot(undefined as unknown as string), []);
  });

  it("数组里的非字符串元素被丢弃", () => {
    assert.deepEqual(parseCompareSnapshot('["a",1,null,{"slug":"x"},["b"],true,"b"]'), ["a", "b"]);
  });

  it("写回去再读，结果不变", () => {
    const selection = ["flyint", "wuyou-cloud", "云端"];
    assert.deepEqual(parseCompareSnapshot(JSON.stringify(selection)), selection);
  });
});

describe("服务端（没有 window）的默认值", () => {
  it("测试环境里没有 window", () => {
    assert.equal(typeof window, "undefined");
  });

  it("读取得到空清单，快照是 \"[]\"", () => {
    assert.deepEqual(readCompareSelection(), []);
    assert.equal(getCompareSnapshot(), "[]");
    assert.equal(getCompareServerSnapshot(), "[]");
    assert.deepEqual(parseCompareSnapshot(getCompareServerSnapshot()), []);
  });

  it("写入类的函数什么也不做，也不抛错，之后读到的仍是空清单", () => {
    assert.doesNotThrow(() => writeCompareSelection(["a", "b"]));
    assert.deepEqual(toggleCompare("a"), { selection: [], added: false, full: false });
    assert.deepEqual(removeFromCompare("a"), []);
    assert.doesNotThrow(() => clearCompare());
    assert.deepEqual(readCompareSelection(), []);
    assert.equal(getCompareSnapshot(), "[]");
  });

  it("订阅返回可以安全调用的取消函数，回调不会被触发", () => {
    let calls = 0;
    const unsubscribe = subscribeCompare(() => {
      calls += 1;
    });
    assert.equal(typeof unsubscribe, "function");
    writeCompareSelection(["a"]);
    assert.doesNotThrow(() => unsubscribe());
    assert.equal(calls, 0);
  });
});
