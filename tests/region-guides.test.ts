/**
 * 节点性能实验室各地区“相关教程文章入口”的链接（lib/region-guides.ts 的 GUIDE_LINKS 与 REGION_GUIDES，审计 E-R5）：
 *  - 每条链接都指向 content/guides/ 里存在、已发布的指南，地址与 articleUrl 一致；
 *  - 链接文字是对应文章 frontmatter title 的副本，必须一字不差：文章改了标题而这里没跟着改，测试失败；
 *  - 各地区列出的每一条都按同样的规则核对（不只是 GUIDE_LINKS 里的），同一地区里不重复。
 * 期望值按 content/guides/*.mdx 现读，不写死标题。
 * 运行：npx tsx --test tests/region-guides.test.ts
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

import type * as ArticlesModule from "../lib/articles";
import { GUIDE_LINKS, REGION_GUIDES } from "../lib/region-guides";

// lib/articles.ts 第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，在 Node 里直接加载会抛错。
// 先把它换成空模块再加载（与 tests/data-blocks.test.ts 相同）；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
const { articleUrl, getGuides } = localRequire("../lib/articles") as typeof ArticlesModule;

/** 全部指南，含草稿、不含已下线的；是否已发布在下面逐条核对，不依赖运行环境的草稿可见性 */
const guides = getGuides({ includeDrafts: true });

function guideAt(href: string) {
  return guides.find((a) => articleUrl(a) === href);
}

/** 要核对的链接：GUIDE_LINKS 的每一条，加上各地区实际列出的每一条（同一个对象只核对一次） */
const links: { where: string; link: { title: string; href: string } }[] = [];
const seen = new Set<object>();
for (const [key, link] of Object.entries(GUIDE_LINKS)) {
  seen.add(link);
  links.push({ where: `GUIDE_LINKS.${key}`, link });
}
for (const region of REGION_GUIDES) {
  for (const link of region.guides) {
    if (seen.has(link)) continue;
    seen.add(link);
    links.push({ where: `REGION_GUIDES ${region.code}`, link });
  }
}

describe("各地区“相关教程文章入口”的链接（审计 E-R5）", () => {
  it("GUIDE_LINKS 不为空，各地区都列出了教程", () => {
    assert.ok(Object.keys(GUIDE_LINKS).length > 0);
    assert.ok(REGION_GUIDES.length > 0);
    for (const region of REGION_GUIDES) assert.ok(region.guides.length > 0, `${region.code} 没有列出教程`);
  });

  it("每条链接都指向 content/guides/ 里存在、已发布的指南", () => {
    for (const { where, link } of links) {
      assert.match(link.href, /^\/guides\/[a-z0-9-]+\/$/, `${where}：${link.href}`);
      const article = guideAt(link.href);
      assert.ok(article, `${where}：${link.href} 找不到对应的指南（文件不存在、slug 不一致或已下线）`);
      assert.equal(article.frontmatter.status, "published", `${where}：${link.href} 还没有发布`);
    }
  });

  it("链接文字与文章的 frontmatter title 一字不差", () => {
    for (const { where, link } of links) {
      assert.equal(link.title, guideAt(link.href)?.frontmatter.title, `${where}：${link.href} 的标题与文章不一致，按文章标题改 lib/region-guides.ts`);
    }
  });

  it("同一地区里不重复列出同一篇", () => {
    for (const region of REGION_GUIDES) {
      const hrefs = region.guides.map((g) => g.href);
      assert.deepEqual(
        hrefs.filter((h, i) => hrefs.indexOf(h) !== i),
        [],
        `${region.code} 有重复的链接`,
      );
    }
  });
});
