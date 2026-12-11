import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "页面不存在（404）",
  // 404 页面自己的描述，不再沿用首页的描述（2026-12-11 审计）
  description: "你访问的页面不存在或已被移除。可以从首页、机场品牌大全、套餐价格表或选购指南重新查找。",
  robots: { index: false, follow: false },
};

/**
 * 真正的 404：Next.js 对 not-found 页面返回 HTTP 404 状态码。
 * /brands/、/guides/、/articles/、/speedtests/ 下的未知地址（含下线品牌、未发布的文章、大小写不同的地址）
 * 因为设了 dynamicParams = false，也直接显示这一页，HTML 里有页头、H1 与页脚，不依赖 JS（审计 TS-04）。
 */
export default function NotFound() {
  return (
    <div className="container-x flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="section-kicker">404</p>
      <h1 className="text-3xl font-bold sm:text-4xl">这个页面不存在或已被移除</h1>
      <p className="mt-4 max-w-md text-muted">
        你访问的地址可能已更改，或者对应的品牌已下线、文章尚未发布。可以从下面的入口继续浏览，或回到首页重新开始比较。
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {/* 审计 PF-02：404 页的入口一律不预取（指向首页的链接与页头、页脚的规则一致） */}
        <Link href="/" prefetch={false} className="btn-primary">
          返回首页
        </Link>
        <Link href="/brands/" prefetch={false} className="btn-secondary">
          品牌百科
        </Link>
        <Link href="/compare/" prefetch={false} className="btn-secondary">
          机场对比
        </Link>
        <Link href="/articles/" prefetch={false} className="btn-secondary">
          对比文章
        </Link>
        <Link href="/guides/" prefetch={false} className="btn-secondary">
          选购指南
        </Link>
      </div>
    </div>
  );
}
