/**
 * 生成站点图标（审计 BG-10、TS-10）：从 app/icon.svg 渲染 favicon.ico（16/32/48，PNG 编码的 ICO）、apple-icon.png（180×180，底色 #070D1B，iOS 不支持透明底）、
 * public/logo.png（512×512，Organization logo）与 public/apple-touch-icon.png（同 apple-icon，给直接请求默认路径的客户端）；
 * 图形与 icon.svg 完全相同；改了 icon.svg 后重新运行并提交生成的文件；依赖 Next 自带的 sharp，不联网。
 * 同一个 icon.svg 与同一版 sharp 重复运行，输出逐字节相同。
 * 用法：node scripts/generate-site-icons.mjs
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const SOURCE = "app/icon.svg";
/** 与 app/layout.tsx 的 viewport.themeColor 相同的深色底 */
const APPLE_BACKGROUND = "#070D1B";
/** icon.svg 的设计尺寸（viewBox 48×48） */
const SVG_SIZE = 48;

const svg = fs.readFileSync(path.join(root, SOURCE));

/** 按目标尺寸提高渲染密度，直接在这个尺寸上栅格化，不先渲染小图再放大 */
async function render(size, background) {
  let image = sharp(svg, { density: Math.ceil((72 * size) / SVG_SIZE) }).resize(size, size);
  if (background) image = image.flatten({ background });
  return image.png().toBuffer();
}

/** 手工拼 ICO：6 字节文件头 + 每帧 16 字节目录项 + 各帧 PNG 原样存放（Windows Vista 起支持 PNG 编码的帧） */
function buildIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // 保留
  header.writeUInt16LE(1, 2); // 类型：1 = 图标
  header.writeUInt16LE(frames.length, 4);
  const directory = Buffer.alloc(16 * frames.length);
  let offset = header.length + directory.length;
  frames.forEach(({ size, png }, i) => {
    const o = i * 16;
    directory.writeUInt8(size >= 256 ? 0 : size, o); // 宽（256 写 0）
    directory.writeUInt8(size >= 256 ? 0 : size, o + 1); // 高
    directory.writeUInt8(0, o + 2); // 调色板颜色数
    directory.writeUInt8(0, o + 3); // 保留
    directory.writeUInt16LE(1, o + 4); // 色彩平面数
    directory.writeUInt16LE(32, o + 6); // 每像素位数
    directory.writeUInt32LE(png.length, o + 8); // 这一帧的字节数
    directory.writeUInt32LE(offset, o + 12); // 这一帧在文件里的位置
    offset += png.length;
  });
  return Buffer.concat([header, directory, ...frames.map((f) => f.png)]);
}

function write(rel, buffer) {
  fs.writeFileSync(path.join(root, rel), buffer);
  console.log(`✔ ${rel}（${buffer.length} 字节）`);
}

const icoFrames = [];
for (const size of [16, 32, 48]) icoFrames.push({ size, png: await render(size) });
write("app/favicon.ico", buildIco(icoFrames));

const apple = await render(180, APPLE_BACKGROUND);
write("app/apple-icon.png", apple);
write("public/apple-touch-icon.png", apple);
write("public/logo.png", await render(512));
