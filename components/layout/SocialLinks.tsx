import { SOCIAL_LINKS } from "@/lib/site";

/**
 * 页头的社群图标（Telegram / GitHub）。
 *
 * 只渲染 lib/site.ts 里已经填了 url 的那几项：地址还没拿到的保持 null，
 * 宁可不显示，也不放一个点不开的占位链接。
 * 外链统一加 rel="noopener noreferrer"；这是本站自己的社群，不加 nofollow。
 */

const ICONS: Record<SocialId, React.ReactNode> = {
  telegram: (
    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
  ),
  github: (
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  ),
};

type SocialId = (typeof SOCIAL_LINKS)[number]["id"];

export function SocialLinks({ className = "", size = 36 }: { className?: string; size?: number }) {
  const shown = SOCIAL_LINKS.filter((s): s is typeof s & { url: string } => !!s.url);
  if (!shown.length) return null;

  return (
    <ul className={`flex items-center gap-1.5 ${className}`}>
      {shown.map((s) => (
        <li key={s.id}>
          <a
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            title={s.label}
            className="inline-flex items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors duration-200 hover:border-primary/50 hover:bg-surface-hover hover:text-text"
            style={{ width: size, height: size }}
          >
            <span className="sr-only">{s.label}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {ICONS[s.id]}
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
