/**
 * 关联博客链接（2026-12-06 站长要求）：
 *  - 只在首页放一处，不做全站互链；
 *  - 原生 <a>、新窗口打开、rel="nofollow noopener"；
 *  - 写明同一站长运营，不写第三方认证之类的关系。
 * 运行：npx tsx --test tests/related-blog.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { RELATED_BLOG } from "../lib/site";

const ROOT = path.join(__dirname, "..");

/** app/、components/、lib/ 下的全部源码 */
function sources(): { rel: string; text: string }[] {
  const out: { rel: string; text: string }[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (/\.(tsx?|mdx?)$/.test(e.name)) out.push({ rel, text: fs.readFileSync(path.join(ROOT, rel), "utf8") });
    }
  };
  for (const d of ["app", "components", "lib", "content"]) walk(d);
  return out;
}

describe("关联博客链接只在首页出现一次", () => {
  const all = sources();
  const component = fs.readFileSync(path.join(ROOT, "components/home/RelatedBlog.tsx"), "utf8");

  it("链接地址只在 lib/site.ts 定义，组件只在首页使用一次", () => {
    assert.equal(RELATED_BLOG.url, "https://jichangshice.com.cn/");
    const urlFiles = all.filter((f) => f.text.includes("jichangshice.com.cn")).map((f) => f.rel);
    assert.deepEqual(urlFiles, ["lib/site.ts"]);
    const users = all.filter((f) => /<RelatedBlog\s*\/>/.test(f.text)).map((f) => f.rel);
    assert.deepEqual(users, ["app/page.tsx"]);
    assert.equal((component.match(/href=\{RELATED_BLOG\.url\}/g) ?? []).length, 1);
  });

  it("原生 <a>、新窗口打开、rel 为 nofollow noopener", () => {
    assert.equal(RELATED_BLOG.rel, "nofollow noopener");
    assert.match(component, /<a href=\{RELATED_BLOG\.url\} target="_blank" rel=\{RELATED_BLOG\.rel\}/);
  });

  it("写明同一站长运营，不写认证关系", () => {
    assert.ok(component.includes("同一站长运营的关联研究博客。"));
    // 只看页面上显示的文字：去掉注释再检查
    const visible = component.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\/.*$/gm, "");
    assert.doesNotMatch(visible, /认证|官方合作|权威/);
  });
});
