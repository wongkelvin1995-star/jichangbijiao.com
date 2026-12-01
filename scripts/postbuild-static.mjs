/**
 * 静态导出之后的收尾（package.json 的 postbuild）：
 * Next 把默认分享图导出成没有扩展名的文件 out/opengraph-image，静态托管按扩展名判断类型，没有扩展名就不会当成图片发出去。
 * 这里把它复制为 out/og.png；页面的 og:image 指向 /og.png（lib/seo.ts 的 DEFAULT_OG_IMAGE）。
 */
import fs from "node:fs";
import path from "node:path";

const out = path.join(process.cwd(), "out");
const src = path.join(out, "opengraph-image");
if (!fs.existsSync(src)) {
  console.error("[static] 没有找到 out/opengraph-image，分享图没有生成。");
  process.exit(1);
}
fs.copyFileSync(src, path.join(out, "og.png"));
console.log("[static] 分享图已复制为 out/og.png");
