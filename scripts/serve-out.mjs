/**
 * 本地预览静态导出的结果：把 out/ 目录按静态托管的规则发出去（目录取 index.html，找不到的地址返回 404.html）。
 * 只用于在本机查看构建结果，不是线上的服务器；public/_redirects 与 _headers 由托管平台处理，这里不模拟。
 * 用法：node scripts/serve-out.mjs [端口]（默认 3001）；先运行 npm run build。
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.join(process.cwd(), "out");
const port = Number(process.argv[2] ?? process.env.PORT ?? 3001);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

if (!fs.existsSync(root)) {
  console.error("没有找到 out/ 目录，先运行 npm run build。");
  process.exit(1);
}

http
  .createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    let file = path.join(root, pathname);
    // 不允许跳出 out/ 目录
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      // 与静态托管一致：目录地址不带斜杠时先跳到带斜杠的地址
      if (!pathname.endsWith("/")) {
        res.writeHead(308, { Location: `${pathname}/` }).end();
        return;
      }
      file = path.join(file, "index.html");
    }
    let status = 200;
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      file = path.join(root, "404.html");
      status = 404;
    }
    res.writeHead(status, { "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, "127.0.0.1", () => console.log(`静态预览：http://localhost:${port}`));
