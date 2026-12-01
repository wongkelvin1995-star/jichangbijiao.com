"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { FLOATING_NAV_STORAGE_KEY } from "@/lib/local-storage-keys";
import { MAIN_NAV } from "@/lib/site";

// 审计 PF-02：面板里的链接只在悬停、聚焦或触摸时预取；指向首页与当前页面的链接不预取
import { IntentLink as Link } from "./IntentLink";

/**
 * 右下角的浮动导航按钮：点一下展开站内导航，按住可以拖到屏幕任意位置。
 *
 * 几个要点：
 *  - 鼠标与触摸统一走 Pointer 事件，按钮上加 touch-action: none，手机上拖动不会带着页面一起滚。
 *  - 指针移动不超过 CLICK_SLOP 像素就算「点一下」，超过就算「拖一下」，拖完不会误触发展开。
 *  - 位置记在 localStorage 里，刷新后还在原地；读不到就回到右下角默认位置。
 *  - 顶部留出导航栏的高度，拖到最上面也不会被吸顶的页头盖住。
 *  - 这是对页头与页脚导航的补充，不是替代：同样的链接在服务端 HTML 里本来就有，
 *    面板收起时不渲染，不影响抓取。
 */

/** 按钮边长（像素） */
const SIZE = 52;
/** 距离视口左右与下边缘的最小留白 */
const MARGIN = 16;
/** 距离视口上边缘的最小留白：要避开高 4rem 的吸顶页头 */
const MARGIN_TOP = 76;
/** 指针移动的总距离不超过这个值就算点击，不算拖动 */
const CLICK_SLOP = 6;
/** 键名也写在隐私政策里，统一放在 lib/local-storage-keys.ts（审计 SC-03） */
const STORE_KEY = FLOATING_NAV_STORAGE_KEY;
/** 吸顶页头高 4rem（64px）：面板向上展开时最多到页头下方 8px，不伸进页头底下（页头 z-40 盖在面板上） */
const PANEL_TOP_LIMIT = 72;
/** 面板与按钮的间隔，与 mb-3 / mt-3 一致 */
const PANEL_GAP = 12;
/** 面板至少保留的高度，其余靠面板内滚动 */
const PANEL_MIN_HEIGHT = 160;

interface Pos {
  x: number;
  y: number;
}

function clampPos(x: number, y: number): Pos {
  const maxX = Math.max(MARGIN, window.innerWidth - SIZE - MARGIN);
  const maxY = Math.max(MARGIN_TOP, window.innerHeight - SIZE - MARGIN);
  return {
    x: Math.min(Math.max(x, MARGIN), maxX),
    y: Math.min(Math.max(y, MARGIN_TOP), maxY),
  };
}

function savePos(p: Pos) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ x: Math.round(p.x), y: Math.round(p.y) }));
  } catch {
    // 隐私模式或禁用存储时忽略：位置只是便利功能，丢了不影响使用
  }
}

export function FloatingNav() {
  const pathname = usePathname();
  const panelId = useId();
  const [pos, setPos] = useState<Pos | null>(null);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [flip, setFlip] = useState({ up: true, right: true, maxHeight: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number; moved: number; lastX: number; lastY: number } | null>(null);

  // 读回上次拖到的位置。服务端渲染的是默认角落位置，所以要等挂载后再改。
  // 用 setTimeout 而不是 requestAnimationFrame：在后台标签页里 rAF 不会触发，
  // 用「在新标签页打开」进来的人就会看到按钮停在默认角落，而定时器照样会跑。
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORE_KEY);
        if (!raw) return;
        const p = JSON.parse(raw) as Partial<Pos>;
        if (typeof p?.x === "number" && typeof p?.y === "number") setPos(clampPos(p.x, p.y));
      } catch {
        // 存的内容坏了就当没存过
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // 视口变化后重新夹一次，避免窗口变小时按钮跑到屏幕外
  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clampPos(p.x, p.y) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // 展开时：Esc 关闭并把焦点还给按钮，点面板以外的地方也关闭
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btnRef.current?.focus();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  /** 切换面板。展开前先按按钮当前位置决定朝哪边开，在右半屏就右对齐 */
  const toggleOpen = () => {
    const willOpen = !open;
    if (willOpen) {
      const r = btnRef.current?.getBoundingClientRect();
      if (r) {
        // 按上下哪边空间大决定朝哪边开，并把面板高度限制在那一边（审计 UI-03：横屏手机上面板曾伸出视口顶端）
        const above = r.top - PANEL_GAP - PANEL_TOP_LIMIT;
        const below = window.innerHeight - r.bottom - PANEL_GAP - MARGIN;
        const up = above >= below;
        setFlip({ up, right: r.left > window.innerWidth / 2, maxHeight: Math.max(PANEL_MIN_HEIGHT, Math.floor(up ? above : below)) });
      }
    }
    setOpen(willOpen);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    drag.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, moved: 0, lastX: e.clientX, lastY: e.clientY };
    // 先把默认角落位置固化成坐标，否则第一次移动会从 right/bottom 跳到 left/top
    setPos(clampPos(rect.left, rect.top));
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    d.moved += Math.abs(e.clientX - d.lastX) + Math.abs(e.clientY - d.lastY);
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    // 还在点击容差内就先不动：否则按一下的手抖会把按钮带偏几像素
    if (d.moved <= CLICK_SLOP) return;
    setPos(clampPos(e.clientX - d.dx, e.clientY - d.dy));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!d) return;
    if (d.moved <= CLICK_SLOP) {
      toggleOpen();
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    savePos({ x: r.left, y: r.top });
  };

  // 键盘触发的 click（Enter / 空格）detail 为 0；鼠标抬起已经在 onPointerUp 里处理过，这里不能重复切换
  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) toggleOpen();
  };

  // 方向键也能挪动按钮，按住 Shift 一次挪得更远
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 48 : 16;
    const delta: Record<string, [number, number]> = {
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const move = delta[e.key];
    if (!move) return;
    e.preventDefault();
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const next = clampPos(r.left + move[0], r.top + move[1]);
    setPos(next);
    savePos(next);
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div
      ref={wrapRef}
      className={`fixed z-[35] print:hidden ${pos ? "" : "floating-nav-home"}`}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
    >
      {open ? (
        <div
          id={panelId}
          className={`absolute w-60 ${flip.up ? "bottom-full mb-3" : "top-full mt-3"} ${flip.right ? "right-0" : "left-0"}`}
        >
          {/* 用实底的 card 而不是半透明的 card-glass：菜单背后透出正文会影响可读性 */}
          {/* 高度限制在展开那一侧的可用空间里，放不下时在面板内滚动（审计 UI-03） */}
          <nav
            aria-label="快捷导航"
            className="card overflow-y-auto overscroll-contain p-2 shadow-[var(--shadow-glow)]"
            style={flip.maxHeight ? { maxHeight: flip.maxHeight } : undefined}
          >
            <p className="px-2.5 pt-1.5 pb-2 text-xs font-semibold tracking-[0.18em] text-muted uppercase">快捷导航</p>
            <ul className="grid gap-0.5">
              {MAIN_NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive(item.href) ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={`block rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                      isActive(item.href) ? "bg-surface-hover text-text" : "text-muted hover:bg-surface-hover/70 hover:text-text"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-1.5 border-t border-border/70 pt-1.5">
              <button
                type="button"
                className="block w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium text-muted transition-colors hover:bg-surface-hover/70 hover:text-text"
                onClick={() => {
                  // 系统要求减少动态效果时直接跳到顶部；之后把焦点交给正文开头，键盘与读屏用户不会落到 body（审计 UI-08）
                  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
                  setOpen(false);
                  const main = document.getElementById("main");
                  if (main) {
                    if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
                    main.focus({ preventScroll: true });
                  }
                }}
              >
                回到顶部
              </button>
            </div>
          </nav>
        </div>
      ) : null}

      <button
        ref={btnRef}
        type="button"
        aria-label={open ? "收起快捷导航" : "展开快捷导航"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="点按展开导航，按住可拖动；聚焦后方向键也能移动"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        onKeyDown={onKeyDown}
        className={`flex items-center justify-center rounded-full border border-white/10 text-text shadow-[var(--shadow-glow)] transition-[transform,box-shadow,background-color] duration-200 ${
          dragging ? "scale-105 cursor-grabbing" : "cursor-grab hover:scale-105"
        }`}
        style={{
          width: SIZE,
          height: SIZE,
          touchAction: "none",
          background: "radial-gradient(120% 120% at 30% 15%, rgba(54, 197, 240, 0.28), rgba(129, 140, 248, 0.22) 55%), #0f1c31",
        }}
      >
        {open ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M15.5 8.5l-2.1 5-5 2.1 2.1-5z" fill="currentColor" stroke="none" />
          </svg>
        )}
      </button>
    </div>
  );
}
