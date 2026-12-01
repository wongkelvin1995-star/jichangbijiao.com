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
 * 隐私政策的每一条都要与实现一致（审计 SC-03、SC-04）：IP 只保存 HMAC 哈希（lib/feedback-store.ts）；
 * 本地存储的键来自 lib/local-storage-keys.ts；只有品牌页展示审核通过的反馈（lib/feedback-display.ts）；
 * 180 天按提交日期计算（scripts/moderate.ts）。tests/privacy-claims.test.ts 检查这几处。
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
            <strong>访问日志：</strong>托管服务器可能记录 IP 地址、访问时间、请求路径与浏览器 User-Agent，用于安全防护与故障排查。
          </li>
          <li>
            <strong>读者反馈表单：</strong>
            你填写的反馈内容、可选的公开署名与可选的联系方式。为了限制提交频率、识别重复滥用，系统还保存两项技术信息：IP 地址的哈希值（用只保存在服务器上的密钥做 HMAC-SHA256，只保留前 24 位；不保存原始 IP，没有这把密钥无法由哈希反查 IP），以及浏览器 User-Agent 的前 200 个字符。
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
          <li>联系方式仅用于就你提交的反馈进行沟通，不会公开，也不会用于营销。</li>
          <li>IP 哈希与 User-Agent 只用于限制提交频率、识别重复滥用，不公开，也不用于识别个人身份。</li>
          <li>
            在品牌页提交的反馈，审核通过后连同署名在该品牌页的「读者反馈」区公开展示；在其他页面（首页、指南、对比文章、测速记录、联系页）提交的反馈只用于纠错和改进，不在页面上展示，采纳的纠错会写进
            <Link href="/updates/">更新记录</Link>。已公开的反馈，你可以要求删除。
          </li>
        </ul>

        <h2>保存期限</h2>
        <ul>
          <li>待审核与已拒绝的反馈，自提交之日起最多保存 180 天，到期删除。</li>
          <li>审核通过并公开的反馈在你要求删除前保留；公开的内容不含联系方式、IP 哈希与 User-Agent。</li>
          <li>访问日志按托管服务商的默认策略轮转。</li>
        </ul>

        <h2>第三方服务</h2>
        <p>网站托管在第三方服务器上；若使用 CDN，CDN 服务商可能处理访问日志。我们不会把反馈内容或联系方式出售或提供给任何第三方。</p>

        <h2>你的权利</h2>
        <p>
          你可以随时要求查看、更正或删除你提交的反馈与联系方式。请通过 <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> 或<Link href="/contact/">联系方式</Link>页面提出。
        </p>

        <h2>安全</h2>
        <p>反馈数据保存在服务器的受限目录中，不在公开页面暴露；IP 哈希用的密钥与其他敏感配置只存在于服务器环境变量，不会出现在前端代码中。</p>
      </div>
    </>
  );
}
