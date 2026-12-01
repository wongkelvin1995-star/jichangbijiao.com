/**
 * 品牌图标的 96×96 小图（审计 PF-06）：
 *  - data/brand-icons.json 里的每个图标都有对应的小图 public/brand-icons/96/<slug>.webp：不超过 3 KB，WebP 头里的尺寸是 96×96；
 *  - 96 目录里没有清单之外的文件；
 *  - lib/brand-icon-src.ts 按显示尺寸选文件：显示边长不超过 48（底座 60px 以下）用小图，更大的仍用 192×192 原图，其他路径原样返回。
 * 小图由 scripts/imports/2026-11-26-brand-icons-96.mjs 生成；这里只读文件，不重新生成。
 * 运行：npx tsx --test tests/brand-icons-small.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import brandIconsJson from "../data/brand-icons.json";
import { brandIconSrc, SMALL_BRAND_ICON_DIR, SMALL_BRAND_ICON_MAX_DISPLAY } from "../lib/brand-icon-src";

const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const SMALL_DIR = path.join(PUBLIC_DIR, "brand-icons", "96");
const MAX_BYTES = 3072;
const REGENERATE = "运行 node scripts/imports/2026-11-26-brand-icons-96.mjs 重新生成";

const icons = brandIconsJson as { brandId: string; src: string; width: number; height: number }[];

/** 从 WebP 文件头读出画布尺寸：有透明通道的有损图是 VP8X，另有无损 VP8L 与简单有损 VP8 两种 */
function webpSize(buf: Buffer): { width: number; height: number } {
  assert.equal(buf.toString("ascii", 0, 4), "RIFF", "不是 RIFF 文件");
  assert.equal(buf.toString("ascii", 8, 12), "WEBP", "不是 WebP 文件");
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  throw new Error(`不认识的 WebP 数据块：${JSON.stringify(chunk)}`);
}

describe("96×96 小图文件", () => {
  it("data/brand-icons.json 有图标记录", () => {
    assert.ok(icons.length > 0);
  });

  for (const icon of icons) {
    it(`${icon.brandId}：小图存在、不超过 3 KB、尺寸 96×96`, () => {
      const small = brandIconSrc(icon.src, 40);
      assert.ok(small.startsWith(SMALL_BRAND_ICON_DIR), `${icon.src} 没有换成小图路径：${small}`);
      const file = path.join(PUBLIC_DIR, ...small.split("/").filter(Boolean));
      assert.ok(fs.existsSync(file), `缺少 public${small}，${REGENERATE}`);
      const buf = fs.readFileSync(file);
      assert.ok(buf.length <= MAX_BYTES, `public${small} 有 ${buf.length} 字节，超过 ${MAX_BYTES}`);
      assert.deepEqual(webpSize(buf), { width: 96, height: 96 }, `public${small} 的尺寸不是 96×96`);
    });
  }

  it("96 目录里只有清单里的图标（没有遗留文件）", () => {
    const expected = icons.map((i) => path.posix.basename(brandIconSrc(i.src, 40))).sort();
    const actual = fs.readdirSync(SMALL_DIR).sort();
    assert.deepEqual(actual, expected, `public/brand-icons/96/ 与 data/brand-icons.json 对不上，${REGENERATE}`);
  });
});

describe("brandIconSrc：按显示尺寸选文件", () => {
  it("阈值是 48 CSS px：底座 60px 的图标（显示 48）用小图，底座 72px（显示 58）用原图", () => {
    assert.equal(SMALL_BRAND_ICON_MAX_DISPLAY, 48);
    assert.equal(brandIconSrc("/brand-icons/lingdongyun.webp", 48), "/brand-icons/96/lingdongyun.webp");
    assert.equal(brandIconSrc("/brand-icons/lingdongyun.webp", 58), "/brand-icons/lingdongyun.webp");
    assert.equal(brandIconSrc("/brand-icons/muguang-jiasu.webp", 20), "/brand-icons/96/muguang-jiasu.webp");
  });

  it("不是 /brand-icons/<slug>.webp 的路径原样返回", () => {
    assert.equal(brandIconSrc("/brand-icons/fly.svg", 20), "/brand-icons/fly.svg");
    assert.equal(brandIconSrc("/brand-icons/96/lingdongyun.webp", 20), "/brand-icons/96/lingdongyun.webp");
    assert.equal(brandIconSrc("/logos/lingdongyun.webp", 20), "/logos/lingdongyun.webp");
    assert.equal(brandIconSrc("https://example.com/brand-icons/a.webp", 20), "https://example.com/brand-icons/a.webp");
  });
});
