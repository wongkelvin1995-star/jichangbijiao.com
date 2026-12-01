"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { hashIdCandidates, isScrollKey, samePageHash, startLandingLoop } from "@/lib/anchor-reanchor";

/** 恢复延后渲染之前等多久：足够浏览器排完整页并恢复滚动位置 */
const RESTORE_MS = 1500;

/** 读者自己开始滚动的输入：出现任何一个（键盘只算滚动键），落点校正立即停止 */
const INPUT_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** 整页打开之前读者就动过页面的迹象（Event Timing 的累计次数）；滚轮不在统计范围内 */
const EARLY_INPUT_EVENTS = ["pointerdown", "touchstart", "keydown"] as const;

/** 正在校正的落点：同一时间只有一个；新的跳转开始、读者自己滚动、换页或组件卸载时停止 */
let landing: { target: Element; stop: () => void } | null = null;

function stopLanding(): void {
  landing?.stop();
  landing = null;
}

/** 锚点指向的元素：先按原样找 id，再按解码后的 id 找；锚点不是元素 id（例如 #brands=…）时返回 null */
function findHashTarget(hash: string): HTMLElement | null {
  for (const id of hashIdCandidates(hash)) {
    const el = document.getElementById(id);
    if (el) return el;
  }
  return null;
}

/**
 * 跳到锚点之后校正落点（循环本身见 lib/anchor-reanchor.ts）：每隔两帧量一次目标顶边与它的 scroll-margin-top 位置，
 * 偏了就 scrollIntoView 重新对齐，稳定后停止；读者滚动、点击、触摸或按滚动键时立即停止，不和读者抢滚动。
 * 只在直接跳转（scroll-behavior:auto，即有延后渲染区块）的页面运行：平滑滚动的页面没有延后渲染，落点本来就准，
 * 平滑滚动途中量到的位置也会被误当成偏差。
 */
function land(hash: string): void {
  const target = findHashTarget(hash);
  if (!target) return;
  const root = document.documentElement;
  if (getComputedStyle(root).scrollBehavior === "smooth") return;
  if (landing?.target === target) return;
  stopLanding();

  const scroller = document.scrollingElement ?? root;
  let frame = 0;
  const onInput = (event: Event) => {
    if (event.type !== "keydown" || isScrollKey((event as KeyboardEvent).key)) loop.cancel();
  };
  // 校正期间又有区块开始渲染（高度从占位换成真实值）：之前的「到位」不算数，再多看几轮
  const onRender = (event: Event) => {
    if ((event as Event & { skipped?: boolean }).skipped === false) loop.invalidate();
  };
  const loop = startLandingLoop({
    afterTwoFrames(cb) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(cb);
      });
      return () => cancelAnimationFrame(frame);
    },
    sample() {
      if (!target.isConnected || target.getClientRects().length === 0) return null;
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      const padding = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      return {
        offset: target.getBoundingClientRect().top - margin - padding,
        scrollTop: scroller.scrollTop,
        maxScrollTop: scroller.scrollHeight - scroller.clientHeight,
      };
    },
    realign() {
      target.scrollIntoView({ block: "start" });
    },
    onEnd() {
      for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, { capture: true });
      document.removeEventListener("contentvisibilityautostatechange", onRender, { capture: true });
      if (landing?.target === target) landing = null;
    },
  });
  for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, { capture: true, passive: true });
  document.addEventListener("contentvisibilityautostatechange", onRender, { capture: true });
  landing = { target, stop: () => loop.cancel() };
}

/** 整页打开（不是浏览器自己恢复滚动位置的刷新或前进后退），而且在脚本接管之前读者还没有点击、触摸或按键 */
function untouchedArrival(): boolean {
  const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (entry && (entry.type === "reload" || entry.type === "back_forward")) return false;
  const counts = "eventCounts" in performance ? performance.eventCounts : null;
  return !counts || EARLY_INPUT_EVENTS.every((type) => !counts.get(type));
}

/**
 * 两件事，都与首屏以下区块的延后渲染（globals.css 的 .cv-auto / .cv-card）有关；不显示任何内容。
 *
 * 1. 浏览器前进 / 后退回到另一个页面时，暂时关闭延后渲染（globals.css 里的 html.cv-off），
 *    让整页先按真实高度排版，浏览器恢复的滚动位置才对得上原来看到的内容；过一会儿再恢复延后渲染，
 *    这时每个区块都渲染过一次，浏览器已记住真实高度，位置不会再变（审计 PF-03）。
 *    同一页面内的锚点前进后退不处理：页面没有重新渲染，记住的高度还在。
 * 2. 跳到页内锚点后校正落点（审计 B-01 / D-01 / E-R1，见上面的 land）。触发时机：
 *    点击指向当前页面锚点的链接（捕获阶段，早于 Next 的处理）、地址里的锚点变化（hashchange，前进后退除外）、
 *    带锚点整页打开（等 load 之后）或经 Next 切换到 /page/#id。锚点不指向元素时什么也不做；没有锚点时没有任何开销。
 *
 * 不支持延后渲染的浏览器（例如 Safari）里，cv-off 类没有效果，页面平滑滚动，落点校正也不运行。
 * 在 app/layout.tsx 里挂载一次，放在 <FloatingNav /> 后面。
 */
export function CvRestoreGuard() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  // 前进 / 后退换了页面：浏览器恢复原来的滚动位置，这次换页不按锚点校正
  const traversed = useRef(false);

  // 每次导航完成后记下当前页面的路径（用 location.pathname，带结尾斜杠，与 popstate 时读到的一致）；
  // 地址带锚点时校正落点：经 Next 换页马上开始；整页打开等 load 之后（之前浏览器自己会把目标保持在视口里），
  // 等待期间读者动了页面就不再校正
  useEffect(() => {
    const first = last.current === null;
    last.current = window.location.pathname;
    if (traversed.current) {
      traversed.current = false;
      return;
    }
    if (!window.location.hash) return;
    if (!first) {
      land(window.location.hash);
      return;
    }
    if (!untouchedArrival()) return;
    if (document.readyState === "complete") {
      land(window.location.hash);
      return;
    }
    function detach() {
      window.removeEventListener("load", onLoad);
      for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, { capture: true });
    }
    function onLoad() {
      detach();
      land(window.location.hash);
    }
    function onInput(event: Event) {
      if (event.type !== "keydown" || isScrollKey((event as KeyboardEvent).key)) detach();
    }
    window.addEventListener("load", onLoad);
    for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, { capture: true, passive: true });
    return detach;
  }, [pathname]);

  useEffect(() => {
    const root = document.documentElement;
    let timer = 0;
    const onPopState = () => {
      if (last.current === null || window.location.pathname === last.current) return;
      traversed.current = true;
      stopLanding();
      root.classList.add("cv-off");
      window.clearTimeout(timer);
      timer = window.setTimeout(() => root.classList.remove("cv-off"), RESTORE_MS);
    };
    // 捕获阶段注册：在 Next 路由处理 popstate、渲染上一页之前就加上类名
    window.addEventListener("popstate", onPopState, { capture: true });

    // 点击指向当前页面锚点的链接：普通 <a href="#…"> 由浏览器跳转，next/link 由 Next 跳转，两种都在跳转之后校正
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const hash = samePageHash(link.href, window.location);
      if (hash) land(hash);
    };
    document.addEventListener("click", onClick, { capture: true });

    // 前进 / 后退（Navigation API 的 traverse）由浏览器恢复原来的滚动位置：停止校正，随后的 hashchange 也不处理
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    let traversing = false;
    const onNavigate = (event: Event) => {
      traversing = (event as Event & { navigationType?: string }).navigationType === "traverse";
      if (traversing) stopLanding();
    };
    navigation?.addEventListener("navigate", onNavigate);

    // 地址里的锚点变了（地址栏输入、脚本修改）；换页途中（Next 还没渲染新页面）不处理，交给上面的路径 effect
    const onHashChange = () => {
      if (traversing || window.location.pathname !== last.current) return;
      land(window.location.hash);
    };
    window.addEventListener("hashchange", onHashChange);

    return () => {
      window.removeEventListener("popstate", onPopState, { capture: true });
      document.removeEventListener("click", onClick, { capture: true });
      navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("hashchange", onHashChange);
      window.clearTimeout(timer);
      root.classList.remove("cv-off");
      stopLanding();
    };
  }, []);

  return null;
}
