"use client";

import type { CSSProperties } from "react";

/**
 * 根布局本身出错时的兜底页面（审计 SC-07）。它替换整个根布局，所以自己写 <html> 与 <body>；
 * globals.css 在这里不生效，颜色与排版用内联样式（取自 globals.css 的设计令牌）。
 * 不显示错误详情，只给重试和三个入口（整页跳转，不走客户端路由）。
 */

const COLORS = {
  bg: "#070d1b",
  text: "#f8fafc",
  muted: "#a8b7ce",
  primary: "#36c5f0",
  onPrimary: "#06121f",
  border: "#253754",
  surface: "#111d31",
};

const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

/** 2.75rem 高的按钮样式：重试按钮与三个入口共用 */
const pill: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  boxSizing: "border-box",
  minHeight: "2.75rem",
  padding: "0 1.25rem",
  borderRadius: "0.75rem",
  border: `1px solid ${COLORS.border}`,
  background: COLORS.surface,
  color: COLORS.text,
  fontFamily: "inherit",
  fontSize: "0.875rem",
  fontWeight: 600,
  textDecoration: "none",
  cursor: "pointer",
};

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: COLORS.bg,
          color: COLORS.text,
          fontFamily: FONT,
        }}
      >
        <title>网站暂时出了问题｜机场比较</title>
        <meta name="robots" content="noindex" />
        <main style={{ maxWidth: "32rem", padding: "2rem 1rem", textAlign: "center" }}>
          <h1 style={{ margin: 0, fontSize: "1.875rem", fontWeight: 700 }}>网站暂时出了问题</h1>
          <p style={{ marginTop: "1rem", color: COLORS.muted, lineHeight: 1.7 }}>页面没能正常加载。可以重试一次，或者从下面的入口重新打开。</p>
          <div style={{ marginTop: "2rem", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0.75rem" }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{ ...pill, background: COLORS.primary, border: `1px solid ${COLORS.primary}`, color: COLORS.onPrimary }}
            >
              重试
            </button>
            {/* 根布局坏了，客户端路由也不可靠：有意用普通链接整页重新加载，不用 next/link */}
            {/* eslint-disable @next/next/no-html-link-for-pages -- 整页跳转是有意的，见上一行 */}
            <a href="/" style={pill}>
              返回首页
            </a>
            <a href="/compare/" style={pill}>
              机场对比
            </a>
            <a href="/guides/" style={pill}>
              选购指南
            </a>
            {/* eslint-enable @next/next/no-html-link-for-pages */}
          </div>
        </main>
      </body>
    </html>
  );
}
