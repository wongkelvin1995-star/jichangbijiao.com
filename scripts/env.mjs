// 供 scripts/ 使用的 .env 加载。Next.js 只在 next dev / build / start 里自己加载 .env*，
// 单独运行的脚本（prebuild 的 write-indexnow-key、indexnow、moderate）要自己加载。
// 这里直接用 next 自带的 @next/env，文件顺序与 next build 完全相同（审计 BG-01）：
//   生产模式（默认）：.env.production.local > .env.local > .env.production > .env
//   开发模式：        .env.development.local > .env.local > .env.development > .env
//   NODE_ENV=test：   .env.test.local > .env.test > .env（与 Next 一样不读 .env.local）
// 已在 shell、托管平台或 Docker ENV 里设置的变量优先，文件里的值不会覆盖它们。
// 为什么默认按生产：prebuild 和 IndexNow 提交都是为生产构建服务的，而 npm 脚本运行时 NODE_ENV 通常没有设置；
// 以前按 development 处理，只读到 .env.development，写在 .env.production.local 的 INDEXNOW_KEY 永远读不到。
// 要读开发配置时设置 NODE_ENV=development，或调用 loadEnv({ dev: true })。
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
/** @type {typeof import("@next/env")} */
const nextEnv = require("@next/env");

/**
 * 加载 .env 文件到 process.env。
 * @param {string | { cwd?: string; dev?: boolean }} [options] 也接受旧写法 loadEnv(cwd)
 * @returns {{ mode: "production" | "development" | "test"; files: string[] }} 实际读到的文件名（只有文件名，不含变量值）
 */
export function loadEnv(options = {}) {
  const opts = typeof options === "string" ? { cwd: options } : options;
  const cwd = opts.cwd ?? process.cwd();
  const dev = opts.dev ?? process.env.NODE_ENV === "development";
  const mode = process.env.NODE_ENV === "test" ? "test" : dev ? "development" : "production";
  const { loadedEnvFiles } = nextEnv.loadEnvConfig(cwd, dev);
  return { mode, files: loadedEnvFiles.map((f) => f.path) };
}

/**
 * 日志用：本次按什么模式、读到了哪些文件（不输出任何变量值）
 * @param {{ mode: string; files: string[] }} loaded loadEnv() 的返回值
 */
export function describeLoadedEnv({ mode, files }) {
  const label = { production: "生产", development: "开发", test: "测试" }[mode] ?? mode;
  return `${label}模式，${files.length ? `读取了 ${files.join("、")}` : "没有找到 .env 文件，只用当前进程里的环境变量"}`;
}
