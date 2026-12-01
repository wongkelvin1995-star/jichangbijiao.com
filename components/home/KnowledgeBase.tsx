// 审计 PF-02：术语链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { GLOSSARY } from "@/lib/glossary";

export function KnowledgeBase() {
  const groups = [...new Set(GLOSSARY.map((g) => g.group))];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      {groups.map((group) => (
        <div key={group} className="card p-5">
          <h3 className="text-sm font-semibold tracking-wide text-primary">{group}</h3>
          <ul className="mt-3 divide-y divide-border/70">
            {GLOSSARY.filter((g) => g.group === group).map((g) => (
              <li key={g.id} className="py-2.5">
                <Link href={`/guides/glossary/#${g.id}`} className="group flex items-start justify-between gap-4">
                  <span>
                    <span className="font-semibold text-text group-hover:text-primary">{g.term}</span>
                    <span className="mt-0.5 block text-sm leading-6 text-muted">{g.short}</span>
                  </span>
                  <span aria-hidden="true" className="mt-1 text-muted group-hover:text-primary">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
