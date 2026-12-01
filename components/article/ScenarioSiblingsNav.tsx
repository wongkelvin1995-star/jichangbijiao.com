import { getPublishedGuides } from "@/lib/articles";
import { SCENARIOS } from "@/lib/scenarios";

// 审计 PF-02：只在悬停、聚焦或触摸时预取
import { IntentLink } from "../layout/IntentLink";

/**
 * 场景页底部的「其他使用场景」（服务端组件，审计 KW-08）：列出 lib/scenarios.ts 里其余已经有已发布指南的场景，
 * 场景页之间互相链接，不用回到首页再找。顺序与 lib/scenarios.ts 相同；指南页在 ArticleLayout 的 after 位置放它。
 */
export function ScenarioSiblingsNav({ currentSlug }: { currentSlug: string }) {
  const guides = new Map(getPublishedGuides().map((g) => [g.frontmatter.slug, g] as const));
  const items = SCENARIOS.flatMap((s) => {
    const guide = s.slug === currentSlug ? undefined : guides.get(s.slug);
    return guide ? [{ scenario: s, title: guide.frontmatter.title }] : [];
  });
  if (!items.length) return null;

  return (
    <nav aria-labelledby="scenario-siblings" className="mt-14">
      <h2 id="scenario-siblings" className="text-xl font-bold">
        其他使用场景
      </h2>
      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        {items.map(({ scenario, title }) => (
          <li key={scenario.id}>
            <IntentLink href={`/guides/${scenario.slug}/`} className="link-inline">
              {title}
            </IntentLink>
            <span className="text-xs text-muted"> · {scenario.label}</span>
          </li>
        ))}
      </ul>
    </nav>
  );
}
