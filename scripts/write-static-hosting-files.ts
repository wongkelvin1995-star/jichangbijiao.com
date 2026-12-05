/**
 * 手动重写静态托管用的 public/_redirects、public/_headers（与 IndexNow 密钥文件）。
 * 正常构建不需要运行它：next build 的配置阶段已经会写（next.config.ts 的 writeStaticHostingFiles），
 * 这样托管平台的构建命令是 npm run build 还是 npx next build 都一样。
 * 站点环境按 next.config.ts 的 resolveSiteEnv 判断。
 * 用法：tsx scripts/write-static-hosting-files.ts
 */
import path from "node:path";

import { resolveSiteEnv, writeStaticHostingFiles } from "../next.config";

writeStaticHostingFiles(path.join(process.cwd(), "public"), resolveSiteEnv().value === "production");
