import { NextResponse } from "next/server";

import { getFilterPlansPayload } from "@/lib/home-compare-views";

/**
 * 首页智能筛选按需载入的套餐资料（审计 PF-01）：全部已发布品牌的套餐，每个套餐只带筛选与排序用到的 11 个字段，
 * 构建时生成静态 JSON。读者表现出使用筛选器的意图、或选了套餐层面的条件时才请求（components/home/useFilterPlans.ts）。
 * 在 /api/ 下：robots.txt 已禁止抓取，响应另带 X-Robots-Tag: noindex；页面不用 <a> 链接它，也不进 sitemap。
 * 只导出 GET：有其他方法时无法静态生成。
 */
export const runtime = "nodejs";
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(getFilterPlansPayload(), { headers: { "X-Robots-Tag": "noindex" } });
}
