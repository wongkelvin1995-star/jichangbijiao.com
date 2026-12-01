import type { Metadata } from "next";
import Link from "next/link";

import { ComparisonCard } from "@/components/article/ComparisonCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { canShowDrafts } from "@/lib/articles";
import { ARTICLES_PATH, getAllComparisonEntries, getPublishedComparisonEntries } from "@/lib/comparisons";
import { getArticlesIndexLastModified } from "@/lib/page-dates";
import { buildMetadata, itemListJsonLd, webPageJsonLd } from "@/lib/seo";

const SEO = {
  title: "机场品牌深度对比与原创分析",
  description:
    "深入了解不同机场品牌在套餐价格、流量额度、线路类型、客户端兼容及服务政策方面的差异，通过有来源的原创分析，帮助用户找到适合自己的网络套餐。",
  path: ARTICLES_PATH,
};

export function generateMetadata(): Metadata {
  // 还没有任何已发布的对比文章时，这个列表页不开放索引，避免出现只有标题没有内容的页面
  return buildMetadata({ ...SEO, noindex: getPublishedComparisonEntries().length === 0 });
}

export default function ComparisonArticlesPage() {
  const published = getPublishedComparisonEntries();
  // 草稿与审核中的文章只在开发或预览环境列出，并且单独放一组，不和已发布的混在一起
  const unpublished = canShowDrafts() ? getAllComparisonEntries().filter((e) => e.status !== "published") : [];

  return (
    <>
      <JsonLd
        data={[
          // 修改时间：列表里文章的最新 updatedAt 与更新记录点名日期取较晚，与 sitemap 同一个函数（审计 TS-05、TS-10）
          webPageJsonLd({ ...SEO, modifiedTime: getArticlesIndexLastModified() }),
          published.length ? itemListJsonLd(SEO.title, published.map((e) => ({ name: e.title, path: e.path }))) : null,
        ]}
      />
      <PageHeader
        breadcrumbs={[{ name: "品牌深度对比", path: ARTICLES_PATH }]}
        kicker="Editorial Comparisons · Brand Insights"
        title="机场品牌深度对比与原创分析"
        description={SEO.description}
      />

      <div className="container-x space-y-14 pb-10">
        <section aria-labelledby="published-heading">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="published-heading" className="text-2xl font-bold">
                已发布的对比文章
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                每篇文章只比较两个品牌，写明资料整理日期与核验状态。文中的价格、流量与规则逐项对照品牌档案核对后才发布。
              </p>
            </div>
            <Link href="/compare/" className="btn-secondary btn-sm shrink-0">
              打开机场对比工具
            </Link>
          </div>

          {published.length ? (
            <ul className="mt-6 grid gap-5 md:grid-cols-2">
              {published.map((e) => (
                <ComparisonCard key={e.slug} entry={e} />
              ))}
            </ul>
          ) : (
            <div className="card mt-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-text">对比文章正在核对数据，核对完成后发布</p>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">
                  文章导入后会先逐项核对价格、流量、年付口径、协议与线路资料，和品牌档案有出入的地方记录下来并解决后才公开。在此之前可以先用对比工具并排查看任意两个品牌的已核验资料。
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Link href="/compare/" className="btn-primary btn-sm">
                  使用对比工具
                </Link>
                <Link href="/brands/" className="btn-secondary btn-sm">
                  浏览品牌百科
                </Link>
              </div>
            </div>
          )}
        </section>

        {unpublished.length ? (
          <section aria-labelledby="unpublished-heading">
            <h2 id="unpublished-heading" className="text-xl font-bold">
              未发布（仅预览环境可见）
            </h2>
            <p className="mt-2 text-sm text-warning/90">以下文章是草稿或正在审核，正式环境不会显示，也不会进入站点地图。</p>
            <ul className="mt-5 grid gap-5 md:grid-cols-2">
              {unpublished.map((e) => (
                <ComparisonCard key={e.slug} entry={e} preview />
              ))}
            </ul>
          </section>
        ) : null}

        <section className="grid gap-6 lg:grid-cols-2" aria-labelledby="policy-heading">
          <div className="card p-6">
            <h2 id="policy-heading" className="text-lg font-semibold">
              对比文章怎么写、怎么核对
            </h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-muted" style={{ listStyle: "disc", paddingLeft: "1.25rem" }}>
              <li>价格、流量、周期、协议、线路与设备资料，都要能在对应的品牌档案里找到已核验的数据。</li>
              <li>年付等长周期套餐同时写明一次付款金额与折算月价，一次性流量包不按月流量计算。</li>
              <li>品牌自己的说法写明“品牌自述”或“官方说明”，不写成本站的结论。</li>
              <li>本站没有公开实测记录的品牌，文章不评价速度与稳定性，也不给出速度排名。</li>
              <li>文章与品牌档案的数据有出入时，先记录差异并保持未发布，核对清楚后再发布。</li>
            </ul>
            <Link href="/methodology/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
              评分方法与数据透明度
            </Link>
          </div>
          <div className="card p-6">
            <h2 className="text-lg font-semibold">想比较其他品牌</h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              对比工具可以任选两个已收录的品牌，并排查看套餐价格、流量、每 GB 成本、节点地区、线路、协议与客户端支持，数据直接来自品牌档案。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/compare/" className="btn-secondary btn-sm">
                机场对比工具
              </Link>
              <Link href="/ranking/" className="btn-secondary btn-sm">
                机场排行榜
              </Link>
              <Link href="/pricing/" className="btn-secondary btn-sm">
                套餐价格总表
              </Link>
              <Link href="/guides/" className="btn-secondary btn-sm">
                选购指南
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
