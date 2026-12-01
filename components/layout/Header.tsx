"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import { MAIN_NAV, SITE_NAME, SITE_NAME_EN } from "@/lib/site";

// 审计 PF-02：导航链接只在悬停、聚焦或触摸时预取；指向首页与当前页面的链接不预取
import { IntentLink as Link } from "./IntentLink";
import { SocialLinks } from "./SocialLinks";

import { Logo } from "./Logo";

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true });
  return () => window.removeEventListener("scroll", callback);
}

export function Header() {
  const pathname = usePathname();
  // 导航栏滚动状态：订阅外部滚动事件，服务端快照为未滚动
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 12,
    () => false,
  );
  const [open, setOpen] = useState(false);
  // 路由变化时关闭移动端菜单（渲染期间调整状态，避免在 effect 中 setState）
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // 菜单展开时：Esc 收起并把焦点还给「菜单」按钮；点页头以外的地方收起菜单（审计 UI 小问题）
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header ref={headerRef} className={`site-header ${scrolled ? "is-scrolled" : ""}`}>
      <div className="container-x flex h-16 items-center justify-between gap-4 lg:gap-3 xl:gap-4">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg" title="返回首页">
          <Logo />
          <span className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-text">{SITE_NAME}</span>
            <span className="mt-0.5 text-[10px] font-medium tracking-[0.2em] text-muted uppercase">{SITE_NAME_EN}</span>
          </span>
        </Link>

        {/*
         * 主导航有 10 项（含「对比文章」，审计 KW-02）：1024–1279px 收窄内边距（链接 px-2、项间距 0、整行间距 lg:gap-3），避免页头横向溢出。
         * 设计阶段在 1024×800 量过：页头一行可用 945px；按九项的实测宽度推算，十项用这里的间距约占 925px，Logo 保持 198px；
         * 1280px 起恢复原来的间距（十项约 1168/1201px）。增减导航项要重新测量；放不下时的备选做法是 1280px 以下隐藏「首页」一项（Logo 本身就链接首页）。
         */}
        <nav aria-label="主导航" className="hidden lg:block">
          <ul className="flex items-center lg:gap-0 xl:gap-1">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`rounded-lg px-2 py-2 text-[13px] font-medium whitespace-nowrap transition-colors xl:px-3 xl:text-sm ${
                    isActive(item.href) ? "bg-surface-hover text-text" : "text-muted hover:bg-surface-hover/70 hover:text-text"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/compare/" className="btn-primary btn-sm hidden whitespace-nowrap sm:inline-flex lg:hidden xl:inline-flex">
            开始比较
          </Link>
          {/* 社群图标：窄屏放进下面的移动端菜单，避免和「菜单」按钮挤在一起 */}
          <SocialLinks className="hidden sm:flex" size={36} />
          <button
            ref={buttonRef}
            type="button"
            className="btn-secondary btn-sm lg:hidden"
            aria-label={open ? "关闭菜单" : "打开菜单"}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((v) => !v)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
            菜单
          </button>
        </div>
      </div>

      {/* 横屏或矮窗口时菜单在视口内滚动，所有入口都能到达（审计 UI-03） */}
      <div
        id={menuId}
        hidden={!open}
        className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-border bg-bg/95 backdrop-blur lg:hidden"
      >
        <nav aria-label="移动端导航" className="container-x py-3">
          <ul className="grid gap-1">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`flex items-center justify-between rounded-lg px-3 py-3 text-base font-medium ${
                    isActive(item.href) ? "bg-surface-hover text-text" : "text-muted hover:bg-surface-hover hover:text-text"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.description ? <span className="text-xs text-muted/70">{item.description}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-3 border-t border-border/70 pt-3 sm:hidden">
            <span className="text-xs text-muted">加入社群</span>
            <SocialLinks size={40} />
          </div>
        </nav>
      </div>
    </header>
  );
}
