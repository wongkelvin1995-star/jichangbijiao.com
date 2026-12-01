/**
 * 品牌图标的 96×96 小图（2026-11-26，审计 PF-06）。
 *
 * 列表、卡片里的品牌图标显示边长不超过 48 CSS px（2 倍屏 96 像素），原来都下载 192×192 的图（4–14 KB）。
 * 这里从同一批原图（scripts/imports/raw/brand-icons-2026-11-14/）生成 96×96 的 WebP，写到 public/brand-icons/96/<slug>.webp；
 * 组件按路径约定选用（lib/brand-icon-src.ts），不改 data/*.json。裁边与 6% 留白和 2026-11-14 的脚本相同。
 *
 * 每个文件不超过 3 KB：quality 从 85 起每次降 5，取第一个不超过 3072 字节的结果；降到 50 仍超过就报错退出、一个文件都不写。
 * alphaQuality 60：边缘透明度在 96 像素下看不出差别，体积能省一半。
 * 重复运行结果一致（同一版 sharp）：内容没变的文件不改写。
 * 新增或替换图标原图后，先运行 2026-11-14 的脚本，再运行本脚本。
 *
 * 用法：node scripts/imports/2026-11-26-brand-icons-96.mjs
 * 依赖：sharp（随 Next.js 一起安装，不是本项目的直接依赖）。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
const sharp = require("sharp");

const RAW_DIR = path.join(root, "scripts/imports/raw/brand-icons-2026-11-14");
const OUT_DIR = path.join(root, "public/brand-icons/96");
const SIZE = 96;
/** 图形四周保留的留白，占边长的比例（与 2026-11-14 的脚本相同） */
const PADDING = 0.06;
/** 每个小图的体积上限（字节） */
const MAX_BYTES = 3072;
const START_QUALITY = 85;
const MIN_QUALITY = 50;
const QUALITY_STEP = 5;

const brands = JSON.parse(fs.readFileSync(path.join(root, "data/brands.json"), "utf8"));
const brandById = new Map(brands.map((b) => [b.id, b]));

/** 找出不透明像素的外接矩形（与 2026-11-14 的脚本相同） */
async function contentBox(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error(`${path.basename(file)} 是全透明的图片`);
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** 96×96 的 WebP：alphaQuality 60、effort 6 */
function encode(resized, quality) {
  return sharp(resized).webp({ quality, alphaQuality: 60, effort: 6 }).toBuffer();
}

const files = fs.readdirSync(RAW_DIR).filter((f) => /^\d{2}-[a-z0-9-]+\.png$/.test(f)).sort();
if (!files.length) throw new Error(`没有找到图标原图：${RAW_DIR}`);

// 先全部生成在内存里：有一个压不到 3 KB 就整批不写
const results = [];
for (const file of files) {
  const brandId = file.replace(/^\d{2}-/, "").replace(/\.png$/, "");
  const brand = brandById.get(brandId);
  if (!brand) throw new Error(`${file} 对应的品牌 ${brandId} 不在 data/brands.json 中`);
  const src = path.join(RAW_DIR, file);
  const box = await contentBox(src);
  const side = Math.max(box.width, box.height);
  const pad = Math.round(side * PADDING);
  const canvas = side + pad * 2;
  const cropped = await sharp(src).extract(box).toBuffer();
  // 裁边后放到透明的正方形画布中间，四周留白，做法与 2026-11-14 的脚本相同
  const padded = await sharp({ create: { width: canvas, height: canvas, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: cropped, left: pad + Math.floor((side - box.width) / 2), top: pad + Math.floor((side - box.height) / 2) }])
    .png()
    .toBuffer();
  const resized = await sharp(padded).resize(SIZE, SIZE, { kernel: "lanczos3" }).png().toBuffer();
  let quality = START_QUALITY;
  let buf = await encode(resized, quality);
  while (buf.length > MAX_BYTES && quality > MIN_QUALITY) {
    quality -= QUALITY_STEP;
    buf = await encode(resized, quality);
  }
  results.push({ file, slug: brand.slug, buf, quality });
}

const tooBig = results.filter((r) => r.buf.length > MAX_BYTES);
if (tooBig.length) {
  console.error(
    `以下图标压不到 3 KB，没有写入任何文件：${tooBig.map((r) => `${r.file}（quality ${r.quality}，${r.buf.length} 字节）`).join("、")}`,
  );
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
let total = 0;
let written = 0;
for (const { file, slug, buf, quality } of results) {
  const out = path.join(OUT_DIR, `${slug}.webp`);
  const same = fs.existsSync(out) && fs.readFileSync(out).equals(buf);
  if (!same) {
    fs.writeFileSync(out, buf);
    written += 1;
  }
  total += buf.length;
  console.log(`✔ ${file} → public/brand-icons/96/${slug}.webp（quality ${quality}，${buf.length} 字节）${same ? "：与现有文件相同，未改写" : ""}`);
}
console.log(`✔ 共 ${results.length} 个小图，合计 ${total} 字节；本次写入 ${written} 个，${results.length - written} 个未变化`);
