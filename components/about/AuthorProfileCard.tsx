import { AUTHOR, AUTHOR_ANCHOR_ID, RESEARCH_DIRECTIONS } from "@/lib/author";
import { SITE_URL } from "@/lib/site";

import { ABOUT_TEXT } from "./AboutSection";
import { AuthorAvatar } from "./AuthorAvatar";

/**
 * 关于页的作者档案卡片（站长 2026-12-01）。文章署名的链接跳到这里（/about/#author）。
 * 分四组：作者信息、个人简介、研究方向、网站地址。内容全部来自 lib/author.ts，只有站长给出的事实，
 * 没有学历、认证、获奖、测试经历和联系方式。
 */
export function AuthorProfileCard() {
  const facts: { label: string; value: string }[] = [
    { label: "姓名", value: AUTHOR.name },
    { label: "英文名", value: AUTHOR.nameEn },
    { label: "身份", value: AUTHOR.role },
    { label: "地区", value: AUTHOR.region },
    { label: "接触机场领域", value: AUTHOR.since },
    { label: "所属网站", value: AUTHOR.site },
  ];
  return (
    <section id={AUTHOR_ANCHOR_ID} aria-labelledby="author-heading" className="card scroll-mt-24 overflow-hidden border-primary/30">
      <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* 作者信息 */}
        <div className="border-b border-border p-5 sm:p-7 lg:border-r lg:border-b-0 lg:p-8">
          <p className="section-kicker">02 · 作者档案</p>
          <div className="flex items-center gap-4">
            <AuthorAvatar />
            <div className="min-w-0">
              <h2 id="author-heading" className="text-xl leading-snug font-bold tracking-tight sm:text-2xl">
                关于作者 · {AUTHOR.displayName}
              </h2>
              <p className="mt-1 text-sm text-muted">{AUTHOR.role}</p>
            </div>
          </div>
          <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {facts.map((f) => (
              <div key={f.label} className="border-t border-border/70 pt-3">
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className="mt-1 font-medium break-words text-text">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="p-5 sm:p-7 lg:p-8">
          {/* 个人简介 */}
          <h3 className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">个人简介</h3>
          <div className={`mt-3 space-y-3 ${ABOUT_TEXT}`}>
            {AUTHOR.bio.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>

          {/* 研究方向 */}
          <h3 className="mt-6 text-xs font-semibold tracking-[0.18em] text-muted uppercase">研究方向</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {RESEARCH_DIRECTIONS.map((d) => (
              <li key={d.title} className="badge-primary">
                {d.title}
              </li>
            ))}
          </ul>

          {/* 网站地址 */}
          <h3 className="mt-6 text-xs font-semibold tracking-[0.18em] text-muted uppercase">网站地址</h3>
          <p className="mt-2 text-sm">
            <a href={`${SITE_URL}/`} className="link-inline font-mono break-all">
              {SITE_URL}/
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
