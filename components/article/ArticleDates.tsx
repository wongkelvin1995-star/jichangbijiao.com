import { AUTHOR, AUTHOR_PATH } from "@/lib/author";

import { AuthorAvatar } from "../about/AuthorAvatar";
// 审计 PF-02：站内链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "../layout/IntentLink";

/**
 * 文章页的日期与署名（审计 BG-07、SC-06、CC-14；作者署名为站长 2026-12-01 决定）：
 * 日期一律包在 <time dateTime> 里，作者链接到关于页的作者档案（/about/#author）。
 * 服务端组件，指南模板（ArticleLayout）与对比文章模板（ComparisonArticleLayout）共用。
 * 品牌档案页不用这里的署名：那里仍是「机场比较编辑部」（components/brand/detail/BrandHero.tsx）。
 */

/** 「标签 + 日期」：日期写成 <time dateTime="YYYY-MM-DD">；className 默认 tnum（等宽数字），放进句子里时传空字符串 */
export function DateStamp({ label, date, className = "tnum" }: { label: string; date: string; className?: string }) {
  return (
    <span className={className || undefined}>
      {label} <time dateTime={date}>{date}</time>
    </span>
  );
}

/**
 * 「作者：凯文 Kevin · 所属平台：Airport Compare Lab」，作者名链接到关于页的作者档案。
 * 指南与对比文章都由作者本人署名，所以不接收参数，姓名只从 lib/author.ts 读；发布与更新日期由模板用 DateStamp 写在旁边。
 */
export function AuthorByline() {
  return (
    <span>
      作者：
      <Link href={AUTHOR_PATH} className="link-inline">
        {AUTHOR.displayName}
      </Link>{" "}
      · 所属平台：{AUTHOR.platform}
    </span>
  );
}

/**
 * 文章底部的作者介绍：字母头像、姓名（链接到作者档案）、身份、一句简介和「更多文章」入口。
 * moreHref 指南传 /guides/，对比文章传 /articles/。简介取 lib/author.ts 里站长提供的原文第二段，不另写。
 */
export function AuthorBox({ moreHref, moreLabel }: { moreHref: string; moreLabel: string }) {
  return (
    <aside aria-label="关于作者" className="card mt-12 flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:gap-5">
      <AuthorAvatar size={56} />
      <div className="min-w-0">
        <p className="text-xs text-muted">关于作者</p>
        <p className="mt-0.5 text-base font-semibold text-text">
          <Link href={AUTHOR_PATH} className="hover:text-primary">
            {AUTHOR.displayName}
          </Link>
          <span className="ml-2 text-sm font-normal text-muted">
            {AUTHOR.role} · {AUTHOR.platform}
          </span>
        </p>
        <p className="mt-2 text-sm leading-6 text-muted">{AUTHOR.bio[1]}</p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link href={AUTHOR_PATH} className="link-inline">
            查看作者档案
          </Link>
          <Link href={moreHref} className="link-inline">
            更多文章<span className="sr-only">：</span>
            <span className="sr-only">{moreLabel}</span>
          </Link>
        </p>
      </div>
    </aside>
  );
}
