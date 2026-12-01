import { NO_DATA_LABEL } from "@/lib/format";

export interface BrandHistoryItem {
  /** YYYY、YYYY-MM 或 YYYY-MM-DD，按录入的精度显示 */
  date: string;
  title: string;
  detail: string | null;
  /** 这条记录的来源（已按 sourceIds 解析） */
  sources: { id: string; title: string; url: string | null }[];
}

/**
 * 品牌故事与发展记录：成立时间单独一行（取自品牌资料），发展记录按时间排成时间线。
 * 只显示录入时带来源的事件；没有就照实写“暂无可核实”，不补写任何事件。
 */
export function BrandHistoryBlock({ founded, events }: { founded: string | null; events: BrandHistoryItem[] }) {
  if (!founded && !events.length) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-bg/40 px-4 py-3.5 text-sm leading-6 text-muted">
        暂无可核实的品牌成立时间与完整发展记录。
      </p>
    );
  }

  return (
    <div className="card p-5 sm:p-6">
      <p className="text-sm leading-6 text-slate-200">
        {founded ? (
          <>成立时间：{founded}（据品牌资料记载）</>
        ) : (
          <>
            成立时间：<span className="no-data">{NO_DATA_LABEL}</span>
          </>
        )}
      </p>

      {events.length ? (
        <ol className="mt-5 ml-1.5 space-y-6 border-l border-border pl-6">
          {events.map((event) => (
            <li key={`${event.date}-${event.title}`} className="relative">
              <span
                aria-hidden="true"
                className="absolute top-1.5 -left-[29.5px] h-2.5 w-2.5 rounded-full border-2 border-primary bg-bg"
              />
              <time dateTime={event.date} className="tnum text-xs font-semibold tracking-wide text-primary">
                {event.date}
              </time>
              <h3 className="mt-1 text-base leading-6 font-semibold">{event.title}</h3>
              {event.detail ? <p className="mt-1.5 text-sm leading-6 text-slate-300">{event.detail}</p> : null}
              {event.sources.length ? (
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  来源：
                  {event.sources.map((s, i) => (
                    <span key={s.id}>
                      {i > 0 ? "；" : null}
                      {s.url ? (
                        <a href={s.url} target="_blank" rel="nofollow noopener noreferrer" className="link-inline break-words">
                          {s.title}
                        </a>
                      ) : (
                        s.title
                      )}
                    </span>
                  ))}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 border-t border-border/60 pt-3 text-sm leading-6 text-muted">暂无可核实的完整发展记录。</p>
      )}
    </div>
  );
}
