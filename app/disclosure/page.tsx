import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { getBrands } from "@/lib/data";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { buildMetadata, webPageJsonLd } from "@/lib/seo";

const SEO = {
  title: "商业推广声明：赞助、联盟链接与评分独立性",
  description: "机场比较平台的商业推广声明：说明赞助位与联盟推广链接的标识方式、当前存在的商业关系，以及评分、排序与数据不受商业合作影响的保障机制。",
  path: "/disclosure/",
};

export const metadata: Metadata = buildMetadata(SEO);

export default function DisclosurePage() {
  const brands = getBrands({ includeExamples: false });
  const sponsored = brands.filter((b) => b.sponsored);
  const affiliate = brands.filter((b) => b.purchaseLinkType === "affiliate");
  // 页面日期与 sitemap lastmod、WebPage dateModified 用同一个函数（审计 TS-05、TS-10）
  const modified = getStaticPageLastModified("/disclosure/");

  return (
    <>
      <JsonLd data={webPageJsonLd({ ...SEO, modifiedTime: modified })} />
      <PageHeader
        breadcrumbs={[{ name: "商业推广声明", path: "/disclosure/" }]}
        kicker="Disclosure · 商业披露"
        title="商业推广声明"
        description="我们允许通过真实的合作链接或赞助位获得收入，但要求明确标识、如实披露，并与客观数据、评分和排序完全隔离。"
      />
      <div className="container-x prose-article max-w-3xl pb-8">
        <h2>当前的商业关系</h2>
        <div className="table-wrap my-6">
          <table>
            <thead>
              <tr>
                <th>类型</th>
                <th>当前状态</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>赞助位（付费展示）</td>
                <td>{sponsored.length ? sponsored.map((b) => b.name).join("、") : "目前没有任何赞助品牌"}</td>
              </tr>
              <tr>
                <td>联盟推广链接（购买后可能获得返佣）</td>
                <td>{affiliate.length ? affiliate.map((b) => b.name).join("、") : "目前没有任何联盟推广链接"}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>以上信息由品牌数据文件自动生成，新增商业关系时会同步更新本页与更新记录。</p>

        <h2>标识方式</h2>
        <ul>
          <li>赞助品牌在列表、比较表与排行榜中显示“赞助”标识。</li>
          {/* 推广链接的 rel 全站统一为 sponsored nofollow noopener，不带 noreferrer，以便推广归因（站长 2026-11-26 决定） */}
          <li>联盟推广链接的按钮注明“推广链接”，并使用 <code>rel=&quot;sponsored nofollow noopener&quot;</code> 属性。</li>
          <li>
            品牌页与品牌对比文章里出现的优惠码属于推广信息：品牌页放在标注“推广信息”的独立区块中，对比文章放在标题带“推广信息”的提示框里；含优惠码的问答在问题前标注“推广信息”，不写进结构化数据。折扣与适用范围来自品牌提供的资料，实付金额以结算页为准。
          </li>
          <li>品牌提供的宣传资料（优势、适合人群、流媒体与 AI 支持）在品牌页标注为“品牌自述，未经本站核实”，不参与评分。</li>
          <li>外部购买链接必须与实际品牌对应；缺少有效链接时不展示任何购买入口，不会用搜索页或第三方链接代替。</li>
        </ul>

        <h2>评分独立性保障</h2>
        <ul>
          <li>
            综合分只读取测速记录、套餐与编辑评估字段；资料面排名的资料分只读已核实的月付套餐与品牌档案里的订阅链接政策。两者都不读取 <code>sponsored</code>、<code>purchaseUrl</code>、
            <code>promo</code>、<code>displayOrder</code> 等商业与展示字段。
          </li>
          <li>
            排行榜只按公开的规则排序：有综合分时按综合分；综合分暂不计算期间按「资料面排名」的资料分，它只读月付套餐标价与订阅链接政策，不含实测。两种情况下，赞助、推广链接、优惠码与收录顺序都不参与计分，也不用来决定并列品牌的先后。
          </li>
          <li>品牌列表、筛选与比较工具的默认顺序是平台收录顺序，由站长设定，不代表推荐程度，也不参与评分。</li>
          <li>商业合作方不能预览、修改或要求删除实测数据与编辑评估。</li>
        </ul>

        <h2>内容类型的区分</h2>
        <p>
          平台严格区分品牌官方公开资料、平台独立整理的数据、实际测试数据、用户提交的反馈与商业合作内容，具体标注规则见
          <Link href="/methodology/">评分方法与数据透明度</Link>。没有证据的宣传内容不会被写成实测结论。
        </p>

        <h2>联系</h2>
        <p>
          对披露内容有疑问，或希望举报未标识的推广，请通过<Link href="/contact/">联系方式</Link>页面提交。最近更新：{modified}。
        </p>
      </div>
    </>
  );
}
