/**
 * 隐私政策与反馈说明要和实现一致（审计 SC-03、SC-04）：
 *  - 本地存储：app/、components/、lib/ 里读写 localStorage 的源文件只有三个，键名都在 lib/local-storage-keys.ts 的清单里，
 *    清单里的键不重复；不用 sessionStorage、Cookie 或 IndexedDB；
 *  - 反馈展示：只有品牌页渲染审核通过的反馈（getApprovedReviews 只按 "brand" 调用），
 *    targetType="brand" 的反馈表单只放在品牌页；提交成功的提示按这个规则区分品牌页与其他页面；
 *  - 页面文字：/privacy/ 逐条列出本地存储的键、写明 HMAC-SHA256 与「自提交之日起最多保存 180 天」、不再说 IP 哈希「不可逆」；
 *    /contact/ 的处理流程不再说所有反馈都公开展示。
 * 读源文件、调用纯函数，并在 Node 里渲染 /privacy/ 与 /contact/ 两页（只看文字，不加载样式）。
 * 运行：npx tsx --test tests/privacy-claims.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as ContactPageModule from "../app/contact/page";
import type * as PrivacyPageModule from "../app/privacy/page";
import { feedbackReceivedMessage, REVIEW_TARGETS_SHOWN_PUBLICLY } from "../lib/feedback-display";
import { LOCAL_STORAGE_ENTRIES } from "../lib/local-storage-keys";
import type { ReviewTarget } from "../lib/types";

// 两个页面经由 lib/page-dates.ts 读更新记录，它第一行是 import "server-only"：这个标记包只允许在服务端组件里加载，
// 在 Node 里直接加载会抛错。先把它换成空模块再加载；每个测试文件在单独的进程里运行，不影响别的测试。
const localRequire = createRequire(__filename);
const serverOnly = localRequire.resolve("server-only");
localRequire.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeModule;
// 页面经由的组件可能引入 CSS Module，Node 没有 CSS 加载器；这里只看文字，把 .css 换成空对象
localRequire.extensions[".css"] = (m) => {
  m.exports = {};
};
const { default: PrivacyPage } = localRequire("../app/privacy/page") as typeof PrivacyPageModule;
const { default: ContactPage } = localRequire("../app/contact/page") as typeof ContactPageModule;

const ROOT = path.resolve(__dirname, "..");

/** 目录下全部 .ts / .tsx 源文件，返回以 / 分隔的相对路径 */
function sourceFiles(...dirs: string[]): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(entry.name)) out.push(rel);
    }
  };
  for (const dir of dirs) walk(dir);
  return out.sort();
}

const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const SOURCES = sourceFiles("app", "components", "lib").map((rel) => ({ rel, text: read(rel) }));

describe("浏览器本地存储", () => {
  it("读写 localStorage 的源文件只有比较清单、最近比较与快捷导航三个", () => {
    const users = SOURCES.filter((f) => /\b(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem|clear)\b/.test(f.text)).map((f) => f.rel);
    assert.deepEqual(users, ["components/compare/RecentComparisons.tsx", "components/layout/FloatingNav.tsx", "lib/compare-store.ts"]);
  });

  it("不用 sessionStorage、Cookie 或 IndexedDB", () => {
    for (const { rel, text } of SOURCES) {
      assert.ok(!/\bsessionStorage\s*[.[]/.test(text), `${rel} 用到了 sessionStorage，隐私政策没有写`);
      assert.ok(!/\bdocument\.cookie\b/.test(text), `${rel} 读写了 Cookie，隐私政策没有写`);
      assert.ok(!/\bindexedDB\b/.test(text), `${rel} 用到了 IndexedDB，隐私政策没有写`);
    }
  });

  it("清单里的键不重复，每一项都写了用途", () => {
    const keys = LOCAL_STORAGE_ENTRIES.map((e) => e.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const e of LOCAL_STORAGE_ENTRIES) assert.ok(e.purpose.trim().length > 0, e.key);
  });

  it("源码里出现的本地存储键名都在清单里", () => {
    const listed = new Set(LOCAL_STORAGE_ENTRIES.map((e) => e.key));
    for (const { rel, text } of SOURCES) {
      for (const m of text.matchAll(/["'`](jcbj?[.:][A-Za-z0-9.:_-]+)["'`]/g)) {
        assert.ok(listed.has(m[1]), `${rel} 里的键 ${m[1]} 不在 lib/local-storage-keys.ts 的清单里`);
      }
    }
  });
});

describe("/privacy/ 的文字与实现一致", () => {
  const html = renderToStaticMarkup(createElement(PrivacyPage));

  it("「浏览器本地存储」一节逐条列出清单里的键", () => {
    assert.ok(html.includes("浏览器本地存储"));
    for (const e of LOCAL_STORAGE_ENTRIES) assert.ok(html.includes(`<code>${e.key}</code>`), `隐私政策没有列出 ${e.key}`);
  });

  it("纯静态站点：反馈用邮件发送，不再声称保存 IP 哈希或 User-Agent（2026-12-01 起没有接收表单的服务器）", () => {
    assert.ok(html.includes("反馈、纠错与举报用邮件发送"));
    assert.ok(html.includes("不向本站提交任何内容"));
    assert.ok(!html.includes("HMAC"), "隐私政策还在说保存 IP 哈希");
    assert.ok(!html.includes("IP 哈希"), "隐私政策还在说保存 IP 哈希");
    assert.ok(!html.includes("不可逆"));
  });

  it("反馈框只生成邮件草稿：组件里没有向本站发请求的代码", () => {
    const form = SOURCES.find((f) => f.rel === "components/feedback/FeedbackForm.tsx");
    assert.ok(form, "没有找到 components/feedback/FeedbackForm.tsx");
    assert.ok(!/\bfetch\(/.test(form.text), "反馈框还在向服务器提交");
    assert.ok(form.text.includes("mailto:"));
  });

  it("保存期限：来信处理完毕后最多保留 180 天", () => {
    assert.ok(html.includes("处理完毕后最多保留 180 天"));
  });

  it("展示规则：来信默认不公开，征得同意后才在品牌页展示", () => {
    assert.ok(html.includes("来信默认不公开展示"));
    assert.ok(html.includes("征得你同意"));
  });
});

describe("读者反馈在哪里公开展示", () => {
  const TARGETS: ReviewTarget[] = ["brand", "article", "comparison", "speedtest", "site"];

  it("只有品牌页公开展示审核通过的反馈", () => {
    assert.deepEqual([...REVIEW_TARGETS_SHOWN_PUBLICLY], ["brand"]);
  });

  it("页面上读取审核通过的反馈时，类型都在公开展示的清单里", () => {
    const calls = SOURCES.filter((f) => f.rel.startsWith("app/") || f.rel.startsWith("components/")).flatMap((f) =>
      [...f.text.matchAll(/\bgetApprovedReviews\(\s*([^,)]*)/g)].map((m) => ({ rel: f.rel, arg: m[1].trim() })),
    );
    assert.ok(calls.length > 0, "没有找到 getApprovedReviews 的调用");
    for (const { rel, arg } of calls) {
      const literal = /^"([a-z]+)"$/.exec(arg)?.[1];
      assert.ok(literal, `${rel}：getApprovedReviews 的第一个参数要写成字面量，才能确认只展示哪类反馈（实际是 ${arg || "空"}）`);
      assert.ok((REVIEW_TARGETS_SHOWN_PUBLICLY as readonly string[]).includes(literal), `${rel} 展示了 ${literal} 类反馈，提示与隐私政策都要改`);
    }
  });

  it("targetType=\"brand\" 的反馈表单只放在品牌页（app/brands/[slug]/ 或品牌页的组件里）", () => {
    const files = SOURCES.filter((f) => /targetType="brand"/.test(f.text)).map((f) => f.rel);
    assert.ok(files.length > 0, "没有找到品牌页的反馈表单");
    for (const rel of files) {
      assert.ok(rel.startsWith("app/brands/[slug]/") || rel.startsWith("components/brand/"), `${rel} 放了 targetType="brand" 的反馈表单，提示里的「本品牌页」就不对了`);
    }
  });

  it("/contact/ 的处理流程：不再说所有反馈都公开展示，写明来信默认不公开、同意后才在品牌页展示", () => {
    const html = renderToStaticMarkup(createElement(ContactPage));
    assert.ok(!html.includes("审核通过的反馈以“读者反馈 · 已审核”公开展示"), "联系页还在说所有反馈都公开展示");
    assert.ok(html.includes("来信默认不公开展示"), "联系页缺少来信默认不公开的说明");
    assert.ok(html.includes("征得你同意"));
  });

  it("提交成功的提示：品牌页说会在本品牌页展示，其他页面说不在页面上展示，都带编号", () => {
    for (const target of TARGETS) {
      const message = feedbackReceivedMessage(target, "fb-20261126-abc123");
      assert.ok(message.includes("编号 fb-20261126-abc123"), `${target}：${message}`);
      if (target === "brand") {
        assert.ok(message.includes("本品牌页"), message);
        assert.ok(!message.includes("不在页面上公开展示"), message);
      } else {
        assert.ok(message.includes("不在页面上公开展示"), `${target}：${message}`);
        assert.ok(!message.includes("本品牌页"), `${target}：${message}`);
      }
    }
  });
});
