"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 统计数字渐显：服务端直接输出最终值（可抓取、无 CLS），
 * 客户端挂载后在 prefers-reduced-motion 未启用时做一次短暂的数字递增动画。
 */
export function StatCounter({ value, className = "", duration = 900 }: { value: number; className?: string; duration?: number }) {
  const [display, setDisplay] = useState(value);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (value <= 0) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return (
    <span ref={ref} className={className} aria-label={String(value)}>
      {display.toLocaleString("zh-CN")}
    </span>
  );
}
