// 构建前执行（npm run build 的 prebuild）：根据 INDEXNOW_KEY 生成 public/<key>.txt，供 IndexNow 校验站点所有权。
// 环境变量按生产构建的规则加载（scripts/env.mjs，与 next build 相同），所以密钥写在 .env.production.local 里也能读到。
// 生产构建（NEXT_PUBLIC_SITE_ENV=production）缺少密钥时报错并中止构建（站长 2026-11-26 决定）；其他构建只提示跳过。
// 日志只说明有没有生成，不输出密钥本身。
import fs from "node:fs";
import path from "node:path";

import { describeLoadedEnv, loadEnv } from "./env.mjs";

const loaded = loadEnv();
console.log(`[indexnow] 环境变量：${describeLoadedEnv(loaded)}`);

const publicDir = path.join(process.cwd(), "public");
fs.mkdirSync(publicDir, { recursive: true });

// 清理之前生成的密钥文件：只删 public/ 根目录下「内容与文件名（去掉 .txt）完全相同」的 .txt，这正是本脚本写出的格式；
// security.txt 之类手工放进来的文件内容不同，不会被误删（审计 BG-11）
for (const file of fs.readdirSync(publicDir)) {
  const match = /^([a-zA-Z0-9-]{8,128})\.txt$/.exec(file);
  if (!match) continue;
  const full = path.join(publicDir, file);
  try {
    if (fs.statSync(full).isFile() && fs.readFileSync(full, "utf8").trim() === match[1]) fs.unlinkSync(full);
  } catch {
    // 读不到就不删
  }
}

const key = process.env.INDEXNOW_KEY;
if (!key) {
  if (process.env.NEXT_PUBLIC_SITE_ENV === "production") {
    console.error(
      [
        "",
        "[indexnow] ==================== 错误 ====================",
        "[indexnow] 这是生产构建（NEXT_PUBLIC_SITE_ENV=production），但没有读到 INDEXNOW_KEY，构建中止。",
        "[indexnow] 没有密钥文件，部署后 Bing 校验不到密钥，IndexNow 提交都会无效。",
        `[indexnow] 本次读取的环境：${describeLoadedEnv(loaded)}。`,
        "[indexnow] 处理：在构建环境（shell、托管平台或 Docker ARG/ENV）设置 INDEXNOW_KEY，",
        "[indexnow]       或写进 .env.production.local，然后重新构建。预览构建不要把 NEXT_PUBLIC_SITE_ENV 设为 production。",
        "[indexnow] ================================================",
        "",
      ].join("\n"),
    );
    process.exit(1);
  }
  console.log("[indexnow] 未设置 INDEXNOW_KEY，跳过密钥文件生成（非生产构建；IndexNow 提交将不可用）。");
  process.exit(0);
}
if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
  console.error("[indexnow] INDEXNOW_KEY 不合法：需要 8–128 位字母、数字或连字符。");
  process.exit(1);
}
fs.writeFileSync(path.join(publicDir, `${key}.txt`), key, "utf8");
console.log(`[indexnow] 已生成密钥文件 public/<INDEXNOW_KEY>.txt（${key.length} 位；日志不显示密钥本身）。`);
