/**
 * 页内锚点的落点校正（审计 B-01 / D-01 / E-R1，lib/anchor-reanchor.ts）。
 *  - 哪些锚点、哪些链接点击需要校正；
 *  - 校正循环：隔两帧量一次，偏了就重新对齐，连续几轮到位才结束，有次数上限，可以随时取消。
 * 取帧、测量与滚动都换成假的，在 Node 里按轮推进。浏览器里的实测见审计记录（各页锚点落点表）。
 * 运行：npx tsx --test tests/anchor-reanchor.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  hashIdCandidates,
  isScrollKey,
  LANDING_MAX_FIXES,
  LANDING_STABLE_ROUNDS,
  landingVerdict,
  samePageHash,
  startLandingLoop,
  type LandingEnd,
  type LandingLimits,
  type LandingSample,
} from "../lib/anchor-reanchor";

describe("hashIdCandidates：锚点对应的元素 id", () => {
  it("去掉 #，原样优先；空锚点没有候选", () => {
    assert.deepEqual(hashIdCandidates("#faq"), ["faq"]);
    assert.deepEqual(hashIdCandidates("faq"), ["faq"]);
    assert.deepEqual(hashIdCandidates("#"), []);
    assert.deepEqual(hashIdCandidates(""), []);
  });

  it("百分号编码的中文 id 再按解码后的写法找一次；不合法的编码只用原样", () => {
    assert.deepEqual(hashIdCandidates("#bgp-%E4%B8%AD%E8%BD%AC"), ["bgp-%E4%B8%AD%E8%BD%AC", "bgp-中转"]);
    assert.deepEqual(hashIdCandidates("#%E0%A4%A"), ["%E0%A4%A"]);
  });

  it("比较页一类的状态锚点原样返回，由调用方发现找不到元素后跳过", () => {
    assert.deepEqual(hashIdCandidates("#brands=wavenet,flyv"), ["brands=wavenet,flyv"]);
  });
});

describe("samePageHash：点击的链接是否只在当前页面内跳到锚点", () => {
  const here = { origin: "https://example.test", pathname: "/ranking/" };

  it("同源、同路径、带锚点：返回锚点", () => {
    assert.equal(samePageHash("https://example.test/ranking/#faq", here), "#faq");
    assert.equal(samePageHash("https://example.test/ranking/?a=1#faq", here), "#faq");
  });

  it("没有锚点、路径不同、跨站、无法解析的地址：null", () => {
    assert.equal(samePageHash("https://example.test/ranking/", here), null);
    assert.equal(samePageHash("https://example.test/ranking/#", here), null);
    assert.equal(samePageHash("https://example.test/#scenarios", here), null);
    assert.equal(samePageHash("https://example.test/ranking#faq", here), null);
    assert.equal(samePageHash("https://other.test/ranking/#faq", here), null);
    assert.equal(samePageHash("javascript:void(0)", here), null);
    assert.equal(samePageHash("not a url", here), null);
  });
});

describe("isScrollKey：会滚动页面的按键", () => {
  it("方向上下、翻页、Home / End、空格算；Tab、Enter、左右方向不算", () => {
    for (const key of ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]) assert.equal(isScrollKey(key), true, key);
    for (const key of ["Tab", "Enter", "ArrowLeft", "ArrowRight", "a"]) assert.equal(isScrollKey(key), false, key);
  });
});

describe("landingVerdict：一轮测量的结论", () => {
  const at = (offset: number, scrollTop = 5000, maxScrollTop = 20000): LandingSample => ({ offset, scrollTop, maxScrollTop });

  it("偏差在 2px 以内算到位", () => {
    assert.equal(landingVerdict(at(0)), "ok");
    assert.equal(landingVerdict(at(2)), "ok");
    assert.equal(landingVerdict(at(-2)), "ok");
  });

  it("偏差更大时重新对齐", () => {
    assert.equal(landingVerdict(at(3)), "fix");
    assert.equal(landingVerdict(at(-12)), "fix");
    assert.equal(landingVerdict(at(2529)), "fix");
  });

  it("已经滚到底（目标还在下面）或滚到顶（目标还在上面）：到不了，不再对齐", () => {
    assert.equal(landingVerdict(at(300, 20000, 20000)), "stuck");
    assert.equal(landingVerdict(at(-23, 0)), "stuck");
    assert.equal(landingVerdict(at(300, 0)), "fix");
  });
});

/** 假的取帧与测量：每次 tick() 推进一轮；offset 由测试改写，realign 把它归零 */
function harness(limits: Partial<LandingLimits> = {}) {
  const state = {
    offset: 0,
    scrollTop: 5000,
    maxScrollTop: 20000,
    gone: false,
    samples: 0,
    realigns: 0,
    pending: null as (() => void) | null,
    cancelledFrames: 0,
    ended: [] as LandingEnd[],
  };
  const loop = startLandingLoop(
    {
      afterTwoFrames(cb) {
        state.pending = cb;
        return () => {
          state.cancelledFrames += 1;
          state.pending = null;
        };
      },
      sample() {
        state.samples += 1;
        return state.gone ? null : { offset: state.offset, scrollTop: state.scrollTop, maxScrollTop: state.maxScrollTop };
      },
      realign() {
        state.realigns += 1;
        state.offset = 0;
      },
      onEnd(reason) {
        state.ended.push(reason);
      },
    },
    limits,
  );
  const tick = () => {
    const cb = state.pending;
    assert.ok(cb, "没有等待中的一轮");
    state.pending = null;
    cb();
  };
  return { state, loop, tick };
}

describe("startLandingLoop：跳转之后的校正循环", () => {
  it("开始时不测量，等两帧之后才量第一次", () => {
    const { state } = harness();
    assert.equal(state.samples, 0);
    assert.ok(state.pending);
  });

  it("一直到位：不对齐，连续几轮到位后结束", () => {
    const { state, tick } = harness();
    for (let i = 0; i < LANDING_STABLE_ROUNDS; i++) tick();
    assert.equal(state.realigns, 0);
    assert.deepEqual(state.ended, ["stable"]);
    assert.equal(state.pending, null);
  });

  it("淡入动画的 -12px 与相邻区块渲染后的偏移都重新对齐，之后稳定才结束", () => {
    const { state, tick } = harness();
    state.offset = -12;
    tick();
    assert.equal(state.realigns, 1);
    state.offset = 2529; // 目标上方的区块渲染，高度从占位换成真实值
    tick();
    assert.equal(state.realigns, 2);
    for (let i = 0; i < LANDING_STABLE_ROUNDS; i++) tick();
    assert.deepEqual(state.ended, ["stable"]);
    assert.equal(state.realigns, 2);
  });

  it("对齐不起作用时最多对齐 maxFixes 次就停", () => {
    const { state, tick } = harness();
    state.offset = 500;
    const stubborn = () => {
      state.offset = 500;
    };
    for (let i = 0; i < 20 && state.ended.length === 0; i++) {
      tick();
      stubborn();
    }
    assert.equal(state.realigns, LANDING_MAX_FIXES);
    assert.deepEqual(state.ended, ["limit"]);
  });

  it("检查轮数有上限", () => {
    const { state, tick } = harness({ maxRounds: 4, maxFixes: 100 });
    for (let i = 0; i < 10 && state.ended.length === 0; i++) {
      state.offset = 500;
      tick();
    }
    assert.equal(state.samples, 4);
    assert.deepEqual(state.ended, ["limit"]);
  });

  it("滚到底也到不了：不对齐，位置不再变化后结束", () => {
    const { state, tick } = harness();
    state.offset = 300;
    state.scrollTop = state.maxScrollTop;
    for (let i = 0; i < LANDING_STABLE_ROUNDS; i++) tick();
    assert.equal(state.realigns, 0);
    assert.deepEqual(state.ended, ["stuck"]);
  });

  it("目标不在页面上了：结束", () => {
    const { state, tick } = harness();
    state.gone = true;
    tick();
    assert.deepEqual(state.ended, ["gone"]);
    assert.equal(state.pending, null);
  });

  it("有区块开始渲染时重新累计稳定轮数", () => {
    const { state, loop, tick } = harness();
    tick();
    tick();
    loop.invalidate();
    for (let i = 0; i < LANDING_STABLE_ROUNDS - 1; i++) tick();
    assert.deepEqual(state.ended, []);
    tick();
    assert.deepEqual(state.ended, ["stable"]);
    assert.equal(state.samples, 2 + LANDING_STABLE_ROUNDS);
  });

  it("取消后不再测量、不再对齐，等待中的帧被取消；重复取消只结束一次", () => {
    const { state, loop } = harness();
    loop.cancel();
    loop.cancel();
    assert.deepEqual(state.ended, ["cancelled"]);
    assert.equal(state.cancelledFrames, 1);
    assert.equal(state.pending, null);
    assert.equal(state.samples, 0);
  });
});
