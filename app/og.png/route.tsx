import { ImageResponse } from "next/og";

// 构建时生成，导出为 out/og.png
export const dynamic = "force-static";

const size = { width: 1200, height: 630 };

/**
 * 默认 Open Graph 图片（构建时生成，地址 /og.png）。
 * 2026-12-05 起是路由文件而不是 opengraph-image 文件约定：后者导出的文件没有扩展名，静态托管不会当成图片发出去，
 * 原来靠 npm 的 postbuild 复制成 og.png，但托管平台直接运行 next build 时 postbuild 不运行，线上 /og.png 是 404。
 * 默认字体不含中文字形，因此仅使用英文与数字，避免渲染为方块；如需中文请替换为设计稿 PNG。
 * 各页面通过 lib/seo.ts 的 DEFAULT_OG_IMAGE 引用它（带宽高、类型与 alt：OG_IMAGE_ALT）。
 */
export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background: "linear-gradient(135deg, #080F1E 0%, #111D30 60%, #192A43 100%)",
          color: "#F8FAFC",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 56 }}>
            <div style={{ width: 18, height: 24, background: "#38BDF8", borderRadius: 4 }} />
            <div style={{ width: 18, height: 40, background: "#5FA9F5", borderRadius: 4 }} />
            <div style={{ width: 18, height: 56, background: "#8B5CF6", borderRadius: 4 }} />
          </div>
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 2 }}>AIRPORT COMPARE LAB</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1 }}>Compare prices, speed and stability.</div>
          <div style={{ fontSize: 30, color: "#94A3B8" }}>Plans · Cost per GB · Node speed tests · 2026</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#38BDF8" }}>
          <div>jichangbijiao.com</div>
          <div style={{ color: "#94A3B8" }}>Data with sources and verification dates</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
