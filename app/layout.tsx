import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { CompareTray } from "@/components/compare/CompareTray";
import { BackgroundGlow } from "@/components/layout/BackgroundGlow";
import { CvRestoreGuard } from "@/components/layout/CvRestoreGuard";
import { FloatingNav } from "@/components/layout/FloatingNav";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPublishedGuides } from "@/lib/articles";
import { getSiteStats } from "@/lib/data";
import { featuredGuideLinks } from "@/lib/guide-topics";
import { getHomeSeo } from "@/lib/home-seo";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo";
import { IS_PRODUCTION_SITE, SITE_NAME, SITE_URL } from "@/lib/site";
import { getBrandSummaries } from "@/lib/view-models";

import "./globals.css";

const bingVerification = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;

// 默认 Title 与描述沿用首页的（品牌数现算，见 lib/home-seo.ts）
const HOME = getHomeSeo();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: HOME.title,
    template: `%s｜${SITE_NAME}`,
  },
  description: HOME.description,
  applicationName: SITE_NAME,
  robots: IS_PRODUCTION_SITE ? { index: true, follow: true } : { index: false, follow: false },
  // 图标走文件约定：app/favicon.ico、app/icon.svg、app/apple-icon.png（审计 BG-10）；这里写了 icons 的话 Next 不再输出 apple-icon
  ...(bingVerification ? { verification: { other: { "msvalidate.01": [bingVerification] } } } : {}),
};

export const viewport: Viewport = {
  themeColor: "#070D1B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const stats = getSiteStats();
  // 页脚「精选指南」：每个指南主题的代表文章，不随文章的更新日期轮换（审计 KW-10）
  const featuredGuides = featuredGuideLinks(getPublishedGuides());

  return (
    // data-scroll-behavior：让 Next 在路由切换时暂时关闭全局平滑滚动，新页面直接从顶部打开（审计 UI-01）
    <html lang="zh-CN" data-scroll-behavior="smooth">
      <body className="min-h-screen flex flex-col">
        <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
        <a href="#main" className="skip-link">
          跳到主要内容
        </a>
        <BackgroundGlow />
        <Header />
        <main id="main" className="flex-1">
          {children}
        </main>
        <Footer lastUpdated={stats.lastDataUpdate} articleLinks={featuredGuides} />
        <CompareTray brands={getBrandSummaries().map((b) => ({ slug: b.slug, name: b.name, icon: b.icon }))} />
        <FloatingNav />
        {/* 前进 / 后退回到有延后渲染区块的页面时先按真实高度排版；跳到页内锚点后校正落点（审计 PF-03、B-01 / D-01） */}
        <CvRestoreGuard />
      </body>
    </html>
  );
}
