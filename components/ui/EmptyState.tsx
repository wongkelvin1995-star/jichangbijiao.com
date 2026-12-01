import type { ReactNode } from "react";

export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-muted/60" aria-hidden="true">
        <path d="M4 7h16M4 12h10M4 17h7" />
        <circle cx="18" cy="16" r="3" />
        <path d="m20.5 18.5 2 2" />
      </svg>
      <p className="text-base font-semibold text-text">{title}</p>
      {description ? <div className="max-w-md text-sm leading-6 text-muted">{description}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
