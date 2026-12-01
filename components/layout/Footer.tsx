import type { FeaturedGuideLink } from "@/lib/guide-topics";
import { CONTACT_EMAIL, FOOTER_NAV, SITE_NAME, SITE_NAME_EN, SITE_YEAR } from "@/lib/site";

// 审计 PF-02：页脚链接只在悬停、聚焦或触摸时预取；指向首页与当前页面的链接不预取
import { IntentLink as Link } from "./IntentLink";
import { Logo } from "./Logo";

/**
 * 站点页脚（审计 KW-09、KW-10）：站内链接只来自 FOOTER_NAV 与「精选指南」两处，同一个地址在页脚只出现一次；
 * 底栏不再重复列出商业推广声明、评分方法、隐私政策与更新记录，它们都在 FOOTER_NAV 里。
 * 「精选指南」由 app/layout.tsx 传入：每个指南主题的代表文章（lib/guide-topics.ts 的 featuredGuideLinks），不随文章的更新日期轮换。
 */
export function Footer({ lastUpdated, articleLinks }: { lastUpdated: string | null; articleLinks: FeaturedGuideLink[] }) {
  return (
    <footer className="mt-24 border-t border-border bg-[#060c19]">
      <div className="container-x py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.4fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <Logo />
              <p className="text-base leading-snug font-bold text-text">
                {SITE_NAME} · {SITE_NAME_EN}
              </p>
            </div>
            <div className="mt-4 max-w-sm space-y-3 text-sm leading-6 text-muted">
              <p>专注机场品牌资料、套餐价格、节点线路与网络服务的多维度比较。</p>
              <p>通过品牌档案、套餐分析、节点性能知识和交互式筛选工具，帮助用户更清晰地了解不同网络服务的特点与适用场景。</p>
              <p>我们重视数据透明度与内容准确性。可核验的信息注明来源及更新日期，缺少可靠依据的项目明确标记为「暂无可核实数据」。</p>
            </div>
            <p className="mt-4 text-sm text-muted">
              <strong className="font-semibold text-text">联系与纠错：</strong>
              <a className="text-slate-300 underline decoration-border underline-offset-4 hover:text-primary" href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
            </p>
          </div>

          {FOOTER_NAV.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="text-sm font-semibold text-text">{group.title}</h2>
              <ul className="mt-3 space-y-2">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="text-sm text-muted hover:text-primary">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <nav aria-label="精选指南">
            <h2 className="text-sm font-semibold text-text">精选指南</h2>
            <ul className="mt-3 space-y-2">
              {articleLinks.length === 0 ? <li className="text-sm text-muted">暂无已发布指南</li> : null}
              {articleLinks.map((a) => (
                <li key={a.href}>
                  <Link href={a.href} className="line-clamp-1 text-sm text-muted hover:text-primary">
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="divider my-8" />

        <div className="flex flex-col gap-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {SITE_YEAR} {SITE_NAME} · {SITE_NAME_EN}。本站内容仅供信息比较参考，请遵守所在地法律法规。
          </p>
          {lastUpdated ? <p className="tnum">数据最近更新：{lastUpdated}</p> : null}
        </div>
      </div>
    </footer>
  );
}
