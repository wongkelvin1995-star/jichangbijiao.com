import type { Metadata } from "next";
import Link from "next/link";

import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { buildMetadata, webPageJsonLd } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/site";

const SEO = {
  title: "联系方式：反馈、纠错、举报与商务合作",
  description: "联系机场比较平台：用邮件提交使用反馈、数据纠错或举报，提供品牌套餐资料与测速报告，或洽谈需要明确披露的商业合作。来信由编辑人工处理，采纳的纠错写进更新记录。",
  path: "/contact/",
};

export const metadata: Metadata = buildMetadata(SEO);

export default function ContactPage() {
  return (
    <>
      {/* dateModified 与 sitemap 的 lastmod 用同一个函数（审计 TS-05、TS-10） */}
      <JsonLd data={webPageJsonLd({ ...SEO, modifiedTime: getStaticPageLastModified(SEO.path) })} />
      <PageHeader
        breadcrumbs={[{ name: "联系方式", path: "/contact/" }]}
        kicker="Contact · 联系我们"
        title="联系方式"
        description="反馈、纠错、举报、资料提交与商务合作都用邮件联系；下方的反馈框可以帮你写好邮件。"
      />
      <div className="container-x grid gap-8 pb-8 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <div className="card p-6">
            <h2 className="text-lg font-semibold">邮箱</h2>
            <p className="mt-2 text-sm text-muted">
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline">
                {CONTACT_EMAIL}
              </a>
            </p>
            <ul className="mt-4 space-y-2 text-sm leading-6 text-muted" style={{ listStyle: "disc", paddingLeft: "1.25rem" }}>
              <li>
                <strong className="text-slate-200">品牌资料与测速报告：</strong>欢迎提供套餐截图、CSV/JSON 数据或测速报告；我们会优先解析用户提供的资料并在核实后导入。
              </li>
              <li>
                <strong className="text-slate-200">数据纠错：</strong>请注明页面地址、正确数据、来源链接与截图日期。
              </li>
              <li>
                <strong className="text-slate-200">商务合作：</strong>赞助位与推广链接需明确标识并披露，且不影响评分，详见
                <Link href="/disclosure/" className="link-inline ml-1">
                  商业推广声明
                </Link>
                。
              </li>
            </ul>
          </div>
          <div className="card p-6 text-sm leading-6 text-muted">
            <h2 className="text-lg font-semibold text-text">处理流程</h2>
            <ol className="mt-2 space-y-1" style={{ listStyle: "decimal", paddingLeft: "1.25rem" }}>
              <li>来信由编辑人工处理（不自动公开）。</li>
              <li>编辑核对来源；纠错采纳后更新数据并写入更新记录。</li>
              {/* 只有品牌页有「读者反馈」展示区（lib/feedback-display.ts，审计 SC-04）；公开展示需要来信人同意 */}
              <li>来信默认不公开展示，采纳的纠错会写进更新记录；针对某个品牌的反馈，征得你同意后才会在该品牌页的「读者反馈」区展示。你的邮箱地址一律不公开。</li>
            </ol>
          </div>
        </div>
        <FeedbackForm targetType="site" targetId="contact" targetLabel="站点" />
      </div>
    </>
  );
}
