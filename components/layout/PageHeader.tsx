import type { ReactNode } from "react";

import type { BreadcrumbItem } from "@/lib/seo";

import { Breadcrumbs } from "./Breadcrumbs";

export function PageHeader({
  breadcrumbs,
  kicker,
  title,
  description,
  aside,
  children,
}: {
  breadcrumbs: BreadcrumbItem[];
  kicker?: string;
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="container-x pt-8 pb-6 sm:pt-10">
      <Breadcrumbs items={breadcrumbs} />
      <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          {kicker ? <p className="section-kicker">{kicker}</p> : null}
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15]">{title}</h1>
          {description ? <div className="mt-4 text-base leading-7 text-muted sm:text-lg">{description}</div> : null}
          {children}
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
    </div>
  );
}
