/**
 * 页内锚点的落点校正（审计 B-01 / D-01 / E-R1），由 components/layout/CvRestoreGuard.tsx 使用。
 *
 * 首屏以下的区块延后渲染（globals.css 的 .cv-auto / .cv-card）时，浏览器或 Next 跳到锚点后，
 * 目标附近的区块才开始渲染，高度从占位估计换成真实高度，目标被推开几百到几千像素，滚动锚定补偿不了。
 * 解决办法是跳转之后再对齐几次：每隔两帧量一次目标的位置，偏了就重新对齐，连续几轮都到位就停。
 *
 * 这个文件只放与 DOM 无关的部分：链接与锚点的判断，以及上面那个循环本身。
 * 循环用到的取帧、测量与滚动都由调用方传入，测试里换成假的（tests/anchor-reanchor.test.ts）。
 */

/** 落点允许的误差（CSS px）：目标顶边与它应在的位置相差不超过这个值，就算到位 */
export const LANDING_TOLERANCE_PX = 2;
/** 最多重新对齐几次 */
export const LANDING_MAX_FIXES = 5;
/** 连续几轮都到位才算稳定，结束循环 */
export const LANDING_STABLE_ROUNDS = 3;
/** 最多检查几轮（每轮隔两帧）：到了这个数无论如何都结束 */
export const LANDING_MAX_ROUNDS = 20;

/** 会让页面滚动的按键：读者按下这些键，说明在自己滚动，校正立即停止 */
const SCROLL_KEYS: ReadonlySet<string> = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Spacebar"]);

export function isScrollKey(key: string): boolean {
  return SCROLL_KEYS.has(key);
}

/**
 * 锚点对应的元素 id 候选：先按原样，再按百分号解码后的写法（中文标题生成的 id 在地址里是编码过的），
 * 与浏览器查找锚点目标的顺序一致。空锚点返回空数组；不是合法编码时只用原样。
 */
export function hashIdCandidates(hash: string): string[] {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return [];
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return [raw];
  }
  return decoded === raw ? [raw] : [raw, decoded];
}

/**
 * 点击的链接是否只在当前页面内跳到某个锚点：同源、路径相同（查询部分不看）、锚点不为空时返回锚点（带 #），否则返回 null。
 * href 用链接解析后的绝对地址（a.href），current 传 window.location。
 */
export function samePageHash(href: string, current: { origin: string; pathname: string }): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.origin !== current.origin || url.pathname !== current.pathname) return null;
  return url.hash.length > 1 ? url.hash : null;
}

/** 量一次落点 */
export interface LandingSample {
  /** 目标顶边减去它应在的位置（scroll-margin-top 加滚动容器的 scroll-padding-top）；正数表示目标在应在位置的下方 */
  offset: number;
  /** 页面当前的滚动位置与最大滚动位置 */
  scrollTop: number;
  maxScrollTop: number;
}

/** ok：到位；fix：需要重新对齐；stuck：偏了，但页面已经滚到顶端或底端，再对齐也到不了 */
export type LandingVerdict = "ok" | "fix" | "stuck";

export function landingVerdict(sample: LandingSample, tolerance: number = LANDING_TOLERANCE_PX): LandingVerdict {
  if (Math.abs(sample.offset) <= tolerance) return "ok";
  const blocked = sample.offset > 0 ? sample.scrollTop >= sample.maxScrollTop - 1 : sample.scrollTop <= 0;
  return blocked ? "stuck" : "fix";
}

/** 循环为什么结束：stable 到位并稳定，stuck 到不了但也不再变化，limit 到了次数上限，gone 目标不在页面上了，cancelled 被取消 */
export type LandingEnd = "stable" | "stuck" | "limit" | "gone" | "cancelled";

export interface LandingLoopDeps {
  /** 隔两帧（两次 requestAnimationFrame）后调用 cb；返回取消函数 */
  afterTwoFrames(cb: () => void): () => void;
  /** 量一次；目标已经不在页面上或没有布局盒时返回 null */
  sample(): LandingSample | null;
  /** 重新对齐（scrollIntoView） */
  realign(): void;
  /** 循环结束时调用一次 */
  onEnd?(reason: LandingEnd): void;
}

export interface LandingLimits {
  tolerance: number;
  maxFixes: number;
  stableRounds: number;
  maxRounds: number;
}

const DEFAULT_LIMITS: LandingLimits = {
  tolerance: LANDING_TOLERANCE_PX,
  maxFixes: LANDING_MAX_FIXES,
  stableRounds: LANDING_STABLE_ROUNDS,
  maxRounds: LANDING_MAX_ROUNDS,
};

export interface LandingLoop {
  /** 有延后渲染的区块刚开始渲染：之前累计的「到位」不算数，重新累计 */
  invalidate(): void;
  /** 立即停止（读者自己滚动、换了跳转目标、组件卸载） */
  cancel(): void;
}

/**
 * 跳转之后的校正循环：每隔两帧量一次，偏差超过容差就重新对齐（最多 maxFixes 次），
 * 连续 stableRounds 轮到位（或者到不了但位置不再需要改）就结束；最多检查 maxRounds 轮。
 * 第一次测量在调用之后两帧，浏览器或 Next 的跳转已经完成，滚动驱动的淡入动画也已按新位置更新。
 */
export function startLandingLoop(deps: LandingLoopDeps, limits: Partial<LandingLimits> = {}): LandingLoop {
  const { tolerance, maxFixes, stableRounds, maxRounds } = { ...DEFAULT_LIMITS, ...limits };
  let rounds = 0;
  let fixes = 0;
  let steady = 0;
  let ended = false;
  let cancelFrames: (() => void) | null = null;

  const end = (reason: LandingEnd) => {
    if (ended) return;
    ended = true;
    cancelFrames?.();
    cancelFrames = null;
    deps.onEnd?.(reason);
  };

  const round = () => {
    cancelFrames = null;
    if (ended) return;
    rounds += 1;
    const sample = deps.sample();
    if (!sample) return end("gone");
    const verdict = landingVerdict(sample, tolerance);
    if (verdict === "fix") {
      if (fixes >= maxFixes) return end("limit");
      fixes += 1;
      steady = 0;
      deps.realign();
    } else {
      steady += 1;
      if (steady >= stableRounds) return end(verdict === "ok" ? "stable" : "stuck");
    }
    if (rounds >= maxRounds) return end("limit");
    cancelFrames = deps.afterTwoFrames(round);
  };

  cancelFrames = deps.afterTwoFrames(round);
  return {
    invalidate() {
      steady = 0;
    },
    cancel() {
      end("cancelled");
    },
  };
}
