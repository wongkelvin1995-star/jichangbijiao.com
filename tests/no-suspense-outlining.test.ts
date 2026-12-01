/**
 * 页面与组件里不用 <Suspense> 包正文（2026-11-25 构建实测的教训）。
 *
 * 静态预渲染时，较大的 Suspense 区块会被 React 移出原位：<main> 里只留 <template id="B:…"> 占位，
 * 正文放进 </main> 后面的 <div hidden id="S:…">，再靠内联脚本 $RC() 搬回来。
 * 结果是不运行脚本时正文看不到，抓取到的 <main> 里几乎没有正文（首页一度只剩 477 个字）。
 * 首屏以下的区块延后处理只用 CSS 的 content-visibility（.cv-auto / .cv-card），不改变 HTML。
 * 将来确有需要用 Suspense，先在构建后检查 HTML 里 $RC( 为 0，再把文件加进下面的白名单并写明原因。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const ROOT = path.join(__dirname, "..");
const DIRS = ["app", "components"];
/** 白名单：确认不会让正文移出原位的文件（目前没有） */
const ALLOWED = new Set<string>();

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.(tsx|ts|mdx)$/.test(e.name) ? [p] : [];
  });
}

describe("正文不放进 Suspense（静态 HTML 不被挪出原位）", () => {
  it("app/ 与 components/ 里没有 <Suspense> 元素", () => {
    const hits: string[] = [];
    for (const d of DIRS) {
      for (const file of walk(path.join(ROOT, d))) {
        const rel = path.relative(ROOT, file).replace(/\\/g, "/");
        if (ALLOWED.has(rel)) continue;
        const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
        lines.forEach((line, i) => {
          // 注释里提到 Suspense 不算，只拦 JSX 元素
          if (/<Suspense[\s>]/.test(line) && !/^\s*(\/\/|\*|\{\/\*)/.test(line)) hits.push(`${rel}:${i + 1}`);
        });
      }
    }
    assert.deepEqual(hits, [], `这些位置用了 <Suspense>，构建后的 HTML 可能把正文移到 </main> 后面：\n${hits.join("\n")}`);
  });
});
