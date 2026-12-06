import { RELATED_BLOG } from "@/lib/site";

import styles from "./RelatedBlog.module.css";

/**
 * 首页正文结束后、页脚之前的「延伸阅读」：链接到同一站长运营的关联博客（2026-12-06 站长要求）。
 *  - 全站只有首页这一处，原生 <a>，新窗口打开，rel="nofollow noopener"（lib/site.ts 的 RELATED_BLOG）；
 *  - 写明是同一站长运营，不写两站之间任何第三方认证关系；
 *  - 服务端组件，文字与链接直接输出在 HTML 里。
 */
export function RelatedBlog() {
  return (
    <section aria-labelledby="related-reading-heading" className={`container-x pb-14 ${styles.wrap}`}>
      <h2 id="related-reading-heading" className={`${styles.heading} text-text`}>
        延伸阅读 · 网络性能研究
      </h2>
      <div className="card mt-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h3 className={`${styles.title} text-text`}>
            {RELATED_BLOG.name} | {RELATED_BLOG.nameEn}
          </h3>
          <p className={`${styles.desc} mt-2 text-slate-300`}>
            套餐价格并非选择机场的唯一标准。通过真实节点测速、网络延迟及性能测试档案，进一步了解不同机场的实际网络表现，为套餐选购提供参考。
          </p>
          <p className={`${styles.note} mt-1 text-muted`}>同一站长运营的关联研究博客。</p>
        </div>
        <a href={RELATED_BLOG.url} target="_blank" rel={RELATED_BLOG.rel} className="btn-secondary shrink-0 self-start whitespace-nowrap sm:self-center">
          查看机场实测
          <span aria-hidden="true">↗</span>
          <span className="sr-only">（新窗口打开）</span>
        </a>
      </div>
    </section>
  );
}
