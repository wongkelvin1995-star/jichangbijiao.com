// 审计 PF-02：场景卡片的链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { SCENARIOS, type Scenario } from "@/lib/scenarios";

const ICONS: Record<Scenario["icon"], React.ReactNode> = {
  wallet: <path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm13 5h5" />,
  globe: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />,
  tv: <path d="M3 6h18v11H3zM8 21h8M12 17v4" />,
  sparkles: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
  briefcase: <path d="M3 8h18v11H3zM9 8V5h6v3M3 13h18" />,
  devices: <path d="M3 5h12v9H3zM17 9h4v10h-4zM6 18h6" />,
  bolt: <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" />,
  // Lucide Gamepad2
  gamepad: (
    <>
      <line x1="6" x2="10" y1="11" y2="11" />
      <line x1="8" x2="8" y1="9" y2="13" />
      <line x1="15" x2="15.01" y1="12" y2="12" />
      <line x1="18" x2="18.01" y1="10" y2="10" />
      <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258a4 4 0 0 0-3.995-3.742z" />
    </>
  ),
};

export function ScenarioNav({ available }: { available: Set<string> }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {SCENARIOS.map((s) => {
        const ok = available.has(s.id);
        return (
          <li key={s.id}>
            <Link
              href={ok ? `/guides/${s.slug}/` : "/guides/"}
              className="card card-hover flex h-full flex-col p-5"
              aria-disabled={!ok}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {ICONS[s.icon]}
                  </svg>
                </span>
                <span className="min-w-0">
                  {s.category ? (
                    <span className="block text-xs font-semibold tracking-[0.18em] text-accent uppercase">{s.category}</span>
                  ) : null}
                  <span className="block text-base leading-6 font-semibold text-text">{s.label}</span>
                </span>
              </div>
              <p className="mt-3 flex-1 text-sm leading-6 text-muted">{s.summary}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {s.keyMetrics.map((m) => (
                  <span key={m} className="badge-neutral">
                    {m}
                  </span>
                ))}
              </div>
              <span className="mt-4 text-sm font-medium text-primary">{ok ? "阅读专题 →" : "专题整理中"}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
