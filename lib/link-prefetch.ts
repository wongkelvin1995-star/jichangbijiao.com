/**
 * 站内链接预取的判断（审计 PF-02）。纯函数，不依赖 React 与 Next，服务端、浏览器和测试里都能直接调用。
 *
 * 配合 components/layout/IntentLink.tsx 使用：链接进入视口时不预取，读者悬停、聚焦或触摸时才预取；
 * 指向首页或当前页面的链接永远不预取。
 */

/** href 的路径部分：去掉 ? 之后的查询与 # 之后的锚点；只有锚点或查询的 href 得到空字符串 */
export function hrefPath(href: string): string {
  const cut = href.search(/[?#]/);
  return cut >= 0 ? href.slice(0, cut) : href;
}

/** 去掉结尾斜杠再比较：/ranking 与 /ranking/ 是同一页（next.config 的 trailingSlash: true） */
const norm = (p: string) => p.replace(/\/+$/, "") || "/";

/** 指向首页：/、/#…、/?… */
export function isHomeHref(href: string): boolean {
  const p = hrefPath(href);
  return p !== "" && norm(p) === "/";
}

/**
 * 指向当前页面：只有锚点或空的 href 也算，查询部分不看。
 * pathname 为 null（不在 App Router 里渲染，例如测试里直接渲染组件）时，带路径的 href 一律不算当前页面。
 */
export function isSamePage(href: string, pathname: string | null): boolean {
  const p = hrefPath(href);
  if (p === "") return true;
  if (!p.startsWith("/")) return false;
  return pathname !== null && norm(p) === norm(pathname);
}
