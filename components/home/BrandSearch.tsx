"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";

export interface BrandSearchItem {
  slug: string;
  name: string;
  nameEn: string | null;
  aliases: string[];
  isExample: boolean;
}

/**
 * 品牌搜索框：纯客户端匹配收录品牌；回车进入品牌页，未匹配时进入品牌列表并携带关键词。
 */
export function BrandSearch({ brands }: { brands: BrandSearchItem[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return brands
      .filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          (b.nameEn ?? "").toLowerCase().includes(q) ||
          b.aliases.some((a) => a.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [brands, query]);

  const go = (slug?: string) => {
    if (slug) {
      router.push(`/brands/${slug}/`);
    } else {
      router.push(`/brands/#list`);
    }
  };

  return (
    <form
      role="search"
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        go(matches[active]?.slug ?? matches[0]?.slug);
      }}
    >
      <label htmlFor={`${listId}-input`} className="label">
        搜索机场品牌
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <svg
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            id={`${listId}-input`}
            type="search"
            className="input pl-10"
            placeholder="输入品牌名，如 灵动云"
            value={query}
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-controls={`${listId}-list`}
            aria-expanded={matches.length > 0}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, Math.max(matches.length - 1, 0)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Escape") {
                setQuery("");
              }
            }}
          />
        </div>
        <button type="submit" className="btn-secondary shrink-0">
          查找
        </button>
      </div>

      {query.trim() ? (
        <ul
          id={`${listId}-list`}
          role="listbox"
          aria-label="匹配的品牌"
          className="card absolute right-0 left-0 z-20 mt-2 max-h-72 overflow-auto p-1.5"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted">未收录“{query.trim()}”。可以通过页面底部的反馈入口建议新增品牌。</li>
          ) : (
            matches.map((b, i) => (
              <li key={b.slug} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm ${
                    i === active ? "bg-surface-hover text-text" : "text-slate-200 hover:bg-surface-hover"
                  }`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(b.slug)}
                >
                  <span>
                    {b.name}
                    {b.nameEn ? <span className="ml-1.5 text-muted">{b.nameEn}</span> : null}
                  </span>
                  {b.isExample ? <span className="badge-secondary">演示</span> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </form>
  );
}
