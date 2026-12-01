import type { MetadataRoute } from "next";

import { IS_PRODUCTION_SITE, SITE_URL } from "@/lib/site";

// 静态导出要求这类生成文件声明为构建时生成
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  // 开发/预览环境：禁止一切抓取，避免被收录
  if (!IS_PRODUCTION_SITE) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // 只挡 API。/_next/ 下是页面渲染要用的 CSS、JS 和图片，Bing 渲染页面时要能取到，不能屏蔽（审计 TS-01）
        disallow: ["/api/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
