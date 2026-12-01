"use client";

import Link from "next/link";

/**
 * 页面运行出错时的兜底（审计 SC-07）。显示在根布局里（页头、页脚照常），只给重试和三个入口，不显示错误详情：
 * 生产环境里服务端错误的 message 已被 Next 换成通用文字，这里只露出能对照服务器日志的错误编号（digest）。
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error && typeof (error as { digest?: unknown }).digest === "string"
      ? (error as { digest: string }).digest
      : null;
  return (
    <div className="container-x flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="section-kicker">页面出错</p>
      <h1 className="text-3xl font-bold sm:text-4xl">页面暂时无法显示</h1>
      <p className="mt-4 max-w-md text-muted">加载这个页面时出了问题，可能只是暂时的。可以重试一次，或者从下面的入口继续浏览。</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-primary" onClick={() => retry()}>
          重试
        </button>
        {/* 审计 PF-02：指向首页的链接不预取；出错页上的入口也都不预取 */}
        <Link href="/" prefetch={false} className="btn-secondary">
          返回首页
        </Link>
        <Link href="/compare/" prefetch={false} className="btn-secondary">
          机场对比
        </Link>
        <Link href="/guides/" prefetch={false} className="btn-secondary">
          选购指南
        </Link>
      </div>
      {digest ? (
        <p className="mt-6 text-xs text-muted">
          错误编号：<span className="font-mono">{digest}</span>（反馈问题时可以附上）
        </p>
      ) : null}
    </div>
  );
}
