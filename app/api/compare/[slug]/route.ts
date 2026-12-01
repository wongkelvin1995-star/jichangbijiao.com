import { NextResponse } from "next/server";

import { getCompareBrandBySlug, getCompareBrandSlugs } from "@/lib/home-compare-views";

/**
 * 比较工具按需载入的品牌资料（审计 PF-01）：每个已发布品牌一份，构建时生成静态 JSON。
 * /compare/ 与首页双品牌比较换到默认组合以外的品牌时请求这里（lib/compare-brand.ts）。
 *  - 在 /api/ 下：robots.txt 已禁止抓取，响应另带 X-Robots-Tag: noindex；页面不用 <a> 链接它，也不进 sitemap；
 *  - 只导出 GET：有其他方法时无法静态生成；
 *  - dynamicParams = false：不在列表里的 slug 由 Next 直接返回 404，下面的 404 分支只是兜底。
 */
export const runtime = "nodejs";
export const dynamic = "force-static";
export const dynamicParams = false;

const NOINDEX = { "X-Robots-Tag": "noindex" };

export function generateStaticParams(): { slug: string }[] {
  return getCompareBrandSlugs().map((slug) => ({ slug }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = getCompareBrandBySlug(slug);
  return brand
    ? NextResponse.json(brand, { headers: NOINDEX })
    : NextResponse.json({ error: "not_found" }, { status: 404, headers: NOINDEX });
}
