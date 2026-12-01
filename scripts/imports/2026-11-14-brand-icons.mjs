/**
 * 品牌图标导入（2026-11-14）。
 *
 * 来源：站长 2026-11-14 在对话里按收录顺序提供的 19 张 512×512 透明底 PNG，
 * 原图存放在 scripts/imports/raw/brand-icons-2026-11-14/，文件名为“收录序号-品牌 ID.png”。
 *
 * 处理：只裁掉四周的透明留白并缩小到 192×192，不改颜色与图形，输出 WebP 到 public/brand-icons/，
 * 同时生成 data/brand-icons.json。重复运行结果一致；新增品牌图标时把原图放进 raw 目录后重新运行。
 *
 * 用法：node scripts/imports/2026-11-14-brand-icons.mjs
 * 依赖：sharp（随 Next.js 一起安装，不是本项目的直接依赖）。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
const sharp = require("sharp");

const RAW_DIR = path.join(root, "scripts/imports/raw/brand-icons-2026-11-14");
const OUT_DIR = path.join(root, "public/brand-icons");
const DATA_FILE = path.join(root, "data/brand-icons.json");
const SIZE = 192;
/** 图形四周保留的留白，占边长的比例 */
const PADDING = 0.06;
const PROVIDED_AT = "2026-11-14";
const NOTE = "站长 2026-11-14 提供的站内品牌图标";
/** 之后补交的图标：提供日期与说明单独写（原图同样放在 raw 目录里） */
const LATER = {
  tiziyun: { providedAt: "2026-12-01", note: "站长 2026-12-01 提供的品牌 LOGO，按要求只取图形部分、不带文字" },
};

const brands = JSON.parse(fs.readFileSync(path.join(root, "data/brands.json"), "utf8"));
const brandById = new Map(brands.map((b) => [b.id, b]));

/** 找出不透明像素的外接矩形 */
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

const files = fs.readdirSync(RAW_DIR).filter((f) => /^\d{2}-[a-z0-9-]+\.png$/.test(f)).sort();
if (!files.length) throw new Error(`没有找到图标原图：${RAW_DIR}`);
fs.mkdirSync(OUT_DIR, { recursive: true });

const records = [];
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
  const out = path.join(OUT_DIR, `${brand.slug}.webp`);
  await sharp({ create: { width: canvas, height: canvas, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: cropped, left: pad + Math.floor((side - box.width) / 2), top: pad + Math.floor((side - box.height) / 2) }])
    .png()
    .toBuffer()
    .then((buf) => sharp(buf).resize(SIZE, SIZE, { kernel: "lanczos3" }).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(out));
  records.push({
    brandId,
    src: `/brand-icons/${brand.slug}.webp`,
    width: SIZE,
    height: SIZE,
    kind: "site_icon",
    providedAt: LATER[brandId]?.providedAt ?? PROVIDED_AT,
    note: LATER[brandId]?.note ?? NOTE,
  });
  console.log(`✔ ${file} → public/brand-icons/${brand.slug}.webp (${fs.statSync(out).size} bytes)`);
}

// 按品牌收录顺序写出，便于比对
records.sort((a, b) => (brandById.get(a.brandId).displayOrder ?? 999) - (brandById.get(b.brandId).displayOrder ?? 999));
fs.writeFileSync(DATA_FILE, `${JSON.stringify(records, null, 2)}\n`, "utf8");
console.log(`✔ 写入 data/brand-icons.json：${records.length} 个品牌图标`);

const missing = brands.filter((b) => b.status === "published" && !records.some((r) => r.brandId === b.id)).map((b) => b.id);
if (missing.length) console.log(`提示：以下已发布品牌还没有图标，页面会显示名称首字：${missing.join("、")}`);
