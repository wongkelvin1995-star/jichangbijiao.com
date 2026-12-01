import { breadcrumbJsonLd, type BreadcrumbItem } from "@/lib/seo";

import { JsonLd } from "../seo/JsonLd";
// 审计 PF-02：面包屑链接只在悬停、聚焦或触摸时预取；「首页」与当前页面不预取
import { IntentLink as Link } from "./IntentLink";

/** 面包屑：HTML 可见导航 + BreadcrumbList JSON-LD */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const all: BreadcrumbItem[] = [{ name: "首页", path: "/" }, ...items];
  return (
    <nav aria-label="面包屑" className="text-xs text-muted">
      <JsonLd data={breadcrumbJsonLd(all)} />
      <ol className="flex flex-wrap items-center gap-1.5">
        {all.map((item, i) => {
          const last = i === all.length - 1;
          return (
            <li key={item.path} className="flex items-center gap-1.5">
              {i > 0 ? (
                <span aria-hidden="true" className="text-muted/50">
                  /
                </span>
              ) : null}
              {last ? (
                <span aria-current="page" className="text-slate-300">
                  {item.name}
                </span>
              ) : (
                <Link href={item.path} className="hover:text-primary">
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
