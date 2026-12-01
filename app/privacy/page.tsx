import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { LOCAL_STORAGE_ENTRIES } from "@/lib/local-storage-keys";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { buildMetadata, webPageJsonLd } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/site";

const SEO = {
  title: "隐私政策：我们收集什么、如何使用与保存",
  description: "机场比较平台的隐私政策：说明访问日志、读者反馈表单收集的信息、浏览器本地存储、保存期限、第三方服务以及你可以行使的权利。",
  path: "/privacy/",
};

export const metadata: Metadata = buildMetadata(SEO);

/**
 * 隐私政策的每一条都要与实现一致（审计 SC-03、SC-04）。2026-12-01 起网站是纯静态页面，没有接收表单的服务器：
 * 反馈用邮件发送（components/feedback/FeedbackForm.tsx 只生成邮件草稿），本站不再保存 IP 哈希与 User-Agent。
 * 本地存储的键来自 lib/local-storage-keys.ts。tests/privacy-claims.test.ts 检查这几处。
 * 页面日期与 sitemap 的 lastmod 用同一个函数（审计 TS-05、TS-10）。
 */
export default function PrivacyPage() {
  const modified = getStaticPageLastModified(SEO.path);
  return (
    <>
      <JsonLd data={webPageJsonLd({ ...SEO, modifiedTime: modified })} />
      <PageHeader breadcrumbs={[{ name: "隐私政策", path: "/privacy/" }]} kicker="Privacy · 隐私政策" title="隐私政策" description={`最近更新：${modified}。`} />
      <div className="container-x prose-article max-w-3xl pb-8">
        <h2>我们收集的信息</h2>
        <ul>
          <li>
            <strong>访问日志：</strong>托管服务商（含 CDN）可能记录 IP 地址、访问时间、请求路径与浏览器 User-Agent，用于安全防护与故障排查。
          </li>
          <li>
            <strong>读者反馈：</strong>
            反馈、纠错与举报用邮件发送。页面上的反馈框不向本站提交任何内容，只在你的邮件程序里生成一封邮件，由你自己决定是否发出。你发来邮件后，我们收到的是邮件内容和你的邮箱地址。
          </li>
          <li>
            <strong>本站不使用</strong>第三方广告追踪、统计脚本、社交插件或跨站 Cookie。如未来接入网站分析工具，会在本页更新说明。
          </li>
        </ul>

        <h2>浏览器本地存储</h2>
        <p>
          下面几项功能会用浏览器的 localStorage 在你的设备上保存少量设置。这些内容只留在你自己的浏览器里，不会发送到本站服务器；清除浏览器里本站的网站数据即可删除。
        </p>
        <ul>
          {LOCAL_STORAGE_ENTRIES.map((e) => (
            <li key={e.key}>
              <code>{e.key}</code>：{e.purpose}。
            </li>
          ))}
        </ul>

        <h2>我们如何使用</h2>
        <ul>
          <li>审核与回复反馈，核实纠错内容并更新数据。</li>
          <li>你的邮箱地址仅用于就你的来信进行沟通，不会公开，也不会用于营销。</li>
          <li>
            来信默认不公开展示，只用于纠错和改进；采纳的纠错会写进
            <Link href="/updates/">更新记录</Link>。只有在征得你同意之后，针对某个品牌的反馈才会在该品牌页的「读者反馈」区公开展示；已公开的反馈，你可以要求删除。
          </li>
        </ul>

        <h2>保存期限</h2>
        <ul>
          <li>来信保存在邮箱里，处理完毕后最多保留 180 天；你可以随时要求提前删除。</li>
          <li>审核通过并公开的反馈在你要求删除前保留；公开的内容不含你的邮箱地址。</li>
          <li>访问日志按托管服务商的默认策略轮转。</li>
        </ul>

        <h2>第三方服务</h2>
        <p>网站托管在第三方的静态托管与 CDN 服务上，服务商可能处理访问日志；邮件由邮箱服务商收发。我们不会把反馈内容或联系方式出售或提供给任何第三方。</p>

        <h2>你的权利</h2>
        <p>
          你可以随时要求查看、更正或删除你发来的反馈与联系方式。请通过 <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> 或<Link href="/contact/">联系方式</Link>页面提出。
        </p>

        <h2>安全</h2>
        <p>网站是构建时生成的静态页面，没有接收和保存读者数据的服务器程序；来信只保存在邮箱里，不在公开页面暴露。</p>
      </div>
    </>
  );
}
