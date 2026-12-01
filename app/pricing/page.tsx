import type { Metadata } from "next";
import Link from "next/link";

import { PricingTable } from "@/components/home/PricingTable";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { FaqList } from "@/components/ui/FaqList";
import { articleUrl, getGuideBySlug } from "@/lib/articles";
import { getPageLastModified, getPlans } from "@/lib/data";
import { buildMetadata, faqJsonLd, webPageJsonLd } from "@/lib/seo";
import type { ArticleFaq } from "@/lib/types";
import { getAllPlanViews } from "@/lib/view-models";

const SEO = {
  title: "机场价格表：按计费周期分类的套餐价格与每 GB 成本",
  description: "机场套餐价格总表：按月付、季付、年付与一次性套餐分类，显示实际付款金额、换算月均价格、流量额度、每 GB 成本、设备限制与核实状态，支持表格与卡片视图。",
  path: "/pricing/",
};

export const metadata: Metadata = buildMetadata(SEO);

const PRICING_FAQ: ArticleFaq[] = [
  {
    q: "为什么价格表里只有部分品牌的套餐？",
    a: "价格表只展示经过编辑核对并记录来源（官网套餐页截图与日期）的套餐。待核实品牌的价格不会用估算值填充，核实后会自动出现。",
  },
  {
    q: "“月均价格”和“一次付款金额”有什么区别？",
    a: "一次付款金额是你实际支付的钱；月均价格 = 一次付款金额 ÷ 计费周期月数，只是方便比较的换算值。年付套餐需要一次性付清整年费用，页面始终同时显示两者。",
  },
  {
    q: "每 GB 成本是怎么算的？",
    a: "每 GB 成本 = 周期总价 ÷ 周期总流量。对于“每月重置”的套餐，周期总流量 = 月流量 × 周期月数；对于一次性流量包，周期总流量就是包内流量。",
  },
  {
    q: "价格会不会过期？",
    a: "每个套餐记录都有核实日期。超过平台规定有效期的记录会标记为“已过期”，并在下次核对时更新；你也可以在品牌页提交纠错。",
  },
];

/** 「延伸阅读」里的指南：标题读文章 frontmatter，改标题时这里跟着变；指南不存在或不可见时不列出 */
const FURTHER_READING_GUIDES = ["monthly-vs-annual-plans", "cost-per-gb-analysis", "traffic-and-device-limits"];

export default function PricingPage() {
  const plans = getAllPlanViews();
  const guides = FURTHER_READING_GUIDES.flatMap((slug) => {
    const article = getGuideBySlug(slug);
    return article ? [{ href: articleUrl(article), title: article.frontmatter.title }] : [];
  });
  // 页面上实际显示的套餐里最新的更新日期；下线品牌的套餐不在 plans 里，不会影响这个日期
  const shown = new Set(plans.map((p) => p.id));
  const latest = getPlans()
    .filter((p) => shown.has(p.id))
    .map((p) => p.updatedAt)
    .sort()
    .at(-1);

  return (
    <>
      {/* 修改时间：套餐数据的最新日期与更新记录取较晚的那个，与 sitemap 同一个函数 */}
      <JsonLd data={[webPageJsonLd({ ...SEO, modifiedTime: getPageLastModified("/pricing/", latest) }), faqJsonLd(PRICING_FAQ)]} />
      <PageHeader
        breadcrumbs={[{ name: "价格比较", path: "/pricing/" }]}
        kicker="Pricing · 价格比较"
        title="机场套餐价格总表"
        description="展示真实计费价格，明确区分月付、季付、年付与一次性套餐。年付换算的月均金额会同时显示实际付款周期与一次付款金额，避免误导。"
      />
      <div className="container-x pb-8">
        <PricingTable plans={plans} />

        {/* 价格表以下的区块延后排版与绘制、延后水合（审计 PF-03）；文字、标题与链接仍在服务端 HTML 里 */}
        <section className="mt-14 grid gap-8 lg:grid-cols-[1fr_1fr] cv-auto" aria-labelledby="pricing-faq">
          <div>
            <h2 id="pricing-faq" className="text-2xl font-bold">
              价格表怎么读
            </h2>
            <div className="mt-5">
              <FaqList items={PRICING_FAQ} />
            </div>
          </div>
          <div className="card h-fit p-6">
            <h2 className="text-lg font-semibold">延伸阅读</h2>
            {/* 列表里的链接不预取（审计 PF-02） */}
            <ul className="mt-3 space-y-2 text-sm">
              {guides.map((g) => (
                <li key={g.href}>
                  <Link href={g.href} prefetch={false} className="text-primary hover:underline">
                    {g.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/methodology/" prefetch={false} className="text-primary hover:underline">
                  评分方法与数据透明度
                </Link>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </>
  );
}
