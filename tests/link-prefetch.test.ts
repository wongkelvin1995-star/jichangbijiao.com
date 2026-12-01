/**
 * 站内链接的预取规则（审计 PF-02）。
 *  - lib/link-prefetch.ts：哪些 href 指向首页、哪些指向当前页面（这两类链接永远不预取）；
 *  - components/layout/IntentLink.tsx：只改预取时机，服务端输出的 HTML 必须与 next/link 相同，
 *    抓取与无脚本访问看到的是同一个 <a href>；不在 App Router 里渲染时（usePathname 为 null）也能正常输出；
 *  - 页头、页脚、面包屑、浮动导航与文章正文链接都走 IntentLink，404 页的「返回首页」不预取。
 * 运行：npx tsx --test tests/link-prefetch.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import Link from "next/link";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { IntentLink } from "../components/layout/IntentLink";
import { hrefPath, isHomeHref, isSamePage } from "../lib/link-prefetch";

describe("hrefPath：去掉查询与锚点", () => {
  it("只保留路径部分；只有锚点或查询时为空字符串", () => {
    assert.equal(hrefPath("/ranking/?a=1#x"), "/ranking/");
    assert.equal(hrefPath("/brands/#list"), "/brands/");
    assert.equal(hrefPath("#x"), "");
    assert.equal(hrefPath("?a=1"), "");
    assert.equal(hrefPath(""), "");
  });
});

describe("isHomeHref：指向首页的链接", () => {
  it("/、/#…、/?… 都算首页", () => {
    assert.equal(isHomeHref("/"), true);
    assert.equal(isHomeHref("/#filter"), true);
    assert.equal(isHomeHref("/?a=1"), true);
  });

  it("其他页面、只有锚点、空 href 与站外地址都不算", () => {
    assert.equal(isHomeHref("/ranking/"), false);
    assert.equal(isHomeHref("#x"), false);
    assert.equal(isHomeHref(""), false);
    assert.equal(isHomeHref("https://x/"), false);
  });
});

describe("isSamePage：指向当前页面的链接", () => {
  it("只有锚点、同一路径（有无结尾斜杠、带锚点都算）、首页链接在首页上，都是当前页面", () => {
    assert.equal(isSamePage("#x", "/a/"), true);
    assert.equal(isSamePage("/ranking/", "/ranking/"), true);
    assert.equal(isSamePage("/ranking", "/ranking/"), true);
    assert.equal(isSamePage("/ranking/#y", "/ranking/"), true);
    assert.equal(isSamePage("/", "/"), true);
  });

  it("上一级或下一级路径不是当前页面", () => {
    assert.equal(isSamePage("/brands/", "/brands/x/"), false);
    assert.equal(isSamePage("/brands/x/", "/brands/"), false);
  });

  it("查询部分不看：只有查询的 href 也指向当前页面", () => {
    assert.equal(isSamePage("?a=1", "/pricing/"), true);
    assert.equal(isSamePage("/pricing/?a=1", "/pricing/"), true);
  });

  it("站外地址与相对路径不算；不在 App Router 里（pathname 为 null）时只有锚点算", () => {
    assert.equal(isSamePage("https://x/ranking/", "/ranking/"), false);
    assert.equal(isSamePage("ranking/", "/ranking/"), false);
    assert.equal(isSamePage("/ranking/", null), false);
    assert.equal(isSamePage("#x", null), true);
  });
});

describe("IntentLink 的服务端输出", () => {
  const cases: { href: string; props: Record<string, string>; text: string }[] = [
    { href: "/ranking/", props: { className: "text-sm text-muted hover:text-primary" }, text: "机场排行榜" },
    { href: "/", props: { className: "btn-primary", title: "返回首页" }, text: "返回首页" },
    { href: "/brands/#list", props: { "aria-current": "page" }, text: "品牌百科" },
    { href: "#faq", props: {}, text: "常见问题" },
  ];

  // 这里拿 next/link 自己的输出作对照，不写死 href 的字面值：结尾斜杠由构建时的 trailingSlash 配置决定，
  // 测试里直接加载的 next/link 不知道这个配置，会去掉结尾斜杠；IntentLink 原样交给 next/link，两边始终一致
  it("与 next/link 输出同一个 <a>：href、class 与其余属性不变，没有多出的包裹元素", () => {
    for (const c of cases) {
      const intent = renderToStaticMarkup(createElement(IntentLink, { href: c.href, ...c.props }, c.text));
      const plain = renderToStaticMarkup(createElement(Link, { href: c.href, ...c.props }, c.text));
      assert.equal(intent, plain, c.href);
      assert.match(intent, /^<a [^>]*href="[^"]+"[^>]*>[^<]+<\/a>$/, intent);
      for (const [name, value] of Object.entries(c.props)) assert.ok(intent.includes(`${name === "className" ? "class" : name}="${value}"`), `${c.href} 缺少 ${name}`);
    }
  });
});

describe("站点框架里的链接走 IntentLink（不随视口成批预取）", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), ...p), "utf8");

  it("页头、页脚、面包屑、浮动导航与文章正文的站内链接不直接用 next/link", () => {
    for (const file of ["Header.tsx", "Footer.tsx", "Breadcrumbs.tsx", "FloatingNav.tsx"]) {
      const src = read("components", "layout", file);
      assert.doesNotMatch(src, /from "next\/link"/, file);
      assert.match(src, /import \{ IntentLink as Link \} from "\.\/IntentLink"/, file);
    }
    const mdx = read("components", "article", "mdx-components.tsx");
    assert.doesNotMatch(mdx, /from "next\/link"/);
    assert.match(mdx, /<IntentLink href=\{href\}/);
  });

  it("404 页的「返回首页」不预取", () => {
    assert.match(read("app", "not-found.tsx"), /<Link href="\/" prefetch=\{false\}/);
  });
});
