/**
 * 2026-12-11 品牌方测速汇总图的展示版本（站长 2026-12-11 提供，要求放进对应的记录页）。
 *
 * 原图在 scripts/imports/raw/_pasted-2026-12-11/（不进版本库）。这里按站长的要求与本站的收录规则加工后写到
 * public/evidence/field-tests/<记录 slug>.webp：
 *  - 去掉图上的外站文字「机场节点数据中心 | jichangjiedian.blog」与页脚的网址（站长要求删除）：
 *    页眉用正下方一行背景像素拉伸覆盖，页脚用旁边的背景色覆盖；
 *  - 裁掉「时段使用匹配 & 适合购买人群建议」整块：那是对品牌与人群的评价，本站不收录品牌方的结论；
 *  - Cloudflare 测速图遮掉每个节点的星级评分和「综合最优」「亚太稳定」「高速近节点」这类评价标签。
 * 图上的测量数字、测试时段与底部的说明文字原样保留。记录页在图下注明「品牌方提供 · 本站未复测」与加工方式。
 *
 * 可重复运行：同一份原图得到同样的输出（同一版 sharp）。
 * 运行：node scripts/imports/2026-12-11-brand-speed-images.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const sharp = createRequire(path.join(root, "package.json"))("sharp");
const RAW = path.join(root, "scripts/imports/raw/_pasted-2026-12-11");
const OUT = path.join(root, "public/evidence/field-tests");

/**
 * fills：要盖掉的矩形。stretch 用 sampleY 那一行的像素纵向拉伸（渐变背景用）；color 用 (sampleX, sampleY) 一点的颜色填满。
 * keep：保留的纵向区间 [起, 止)，按顺序上下拼接。
 */
const JOBS = [
  {
    raw: "muguang-jiasu-latency.webp",
    out: "muguang-jiasu-region-latency-2026-11-29-12-05.webp",
    fills: [
      { x: 607, y: 99, w: 385, h: 44, stretch: true, sampleY: 152 },
      { x: 1070, y: 1890, w: 210, h: 48, sampleX: 1060, sampleY: 1914 },
    ],
    keep: [[0, 1452], [1856, 2000]],
  },
  {
    raw: "yinxingren-latency.webp",
    out: "yinxingren-region-latency-2026-11-29-12-05.webp",
    fills: [
      { x: 609, y: 99, w: 385, h: 44, stretch: true, sampleY: 152 },
      { x: 1074, y: 1889, w: 210, h: 48, sampleX: 1064, sampleY: 1913 },
    ],
    keep: [[0, 1420], [1850, 2000]],
  },
  {
    raw: "feimaoyun-latency.webp",
    out: "feimaoyun-region-latency-2026-11-29-12-05.webp",
    fills: [
      { x: 637, y: 104, w: 410, h: 46, stretch: true, sampleY: 162 },
      { x: 1126, y: 1884, w: 232, h: 50, sampleX: 1118, sampleY: 1942 },
    ],
    keep: [[0, 1392], [1845, 2000]],
  },
  {
    raw: "tiziyun-latency.webp",
    out: "tiziyun-region-latency-2026-11-29-12-05.webp",
    fills: [
      { x: 571, y: 99, w: 385, h: 44, stretch: true, sampleY: 152 },
      { x: 1074, y: 1891, w: 210, h: 46, sampleX: 1064, sampleY: 1914 },
    ],
    keep: [[0, 1450], [1858, 2000]],
  },
  {
    raw: "flyv-latency.webp",
    out: "flyv-region-latency-2026-11-29-12-05.webp",
    fills: [
      { x: 606, y: 99, w: 385, h: 44, stretch: true, sampleY: 152 },
      { x: 1074, y: 1895, w: 210, h: 48, sampleX: 1064, sampleY: 1919 },
    ],
    keep: [[0, 1392], [1857, 2000]],
  },
  {
    raw: "lingdongyun-latency.webp",
    out: "lingdongyun-node-latency-2026-11-29.webp",
    fills: [
      { x: 1086, y: 100, w: 230, h: 44, stretch: true, sampleY: 158 },
      { x: 1598, y: 1886, w: 236, h: 52, sampleX: 1590, sampleY: 1945 },
    ],
    keep: [[0, 1436], [1846, 2000]],
  },
  {
    raw: "lingdongyun-cloudflare.webp",
    out: "lingdongyun-speed-test-2026-11-30.webp",
    // 四个节点卡片底部的星级评分行（流媒体 / 游戏 / 视频通话）与三个评价标签；「北美节点」只是地区说明，保留
    fills: [
      { x: 80, y: 852, w: 802, h: 84, sampleX: 100, sampleY: 846 },
      { x: 966, y: 852, w: 802, h: 84, sampleX: 986, sampleY: 846 },
      { x: 80, y: 1470, w: 802, h: 84, sampleX: 100, sampleY: 1464 },
      { x: 966, y: 1470, w: 802, h: 84, sampleX: 986, sampleY: 1464 },
      { x: 776, y: 404, w: 108, h: 42, sampleX: 640, sampleY: 425 },
      { x: 1661, y: 404, w: 108, h: 42, sampleX: 1530, sampleY: 425 },
      { x: 1650, y: 1021, w: 122, h: 42, sampleX: 1530, sampleY: 1042 },
      // 顶部「最低平均延迟」卡片里的「新加坡极速响应」标签
      { x: 1190, y: 262, w: 150, h: 38, sampleX: 1160, sampleY: 300 },
    ],
    keep: null,
  },
];

async function processJob(job) {
  const src = path.join(RAW, job.raw);
  let buf = await sharp(src).png().toBuffer();
  const { width, height } = await sharp(buf).metadata();
  const overlays = [];
  for (const f of job.fills) {
    if (f.stretch) {
      const row = await sharp(buf).extract({ left: f.x, top: f.sampleY, width: f.w, height: 1 }).toBuffer();
      overlays.push({ input: await sharp(row).resize(f.w, f.h, { fit: "fill", kernel: "nearest" }).png().toBuffer(), left: f.x, top: f.y });
    } else {
      const { data } = await sharp(buf).extract({ left: f.sampleX, top: f.sampleY, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
      overlays.push({
        input: { create: { width: f.w, height: f.h, channels: 3, background: { r: data[0], g: data[1], b: data[2] } } },
        left: f.x,
        top: f.y,
      });
    }
  }
  if (overlays.length) buf = await sharp(buf).composite(overlays).png().toBuffer();
  if (job.keep) {
    const parts = [];
    for (const [y0, y1] of job.keep) parts.push({ input: await sharp(buf).extract({ left: 0, top: y0, width, height: y1 - y0 }).png().toBuffer(), top: 0, h: y1 - y0 });
    const total = parts.reduce((n, p) => n + p.h, 0);
    let top = 0;
    const layers = parts.map((p) => {
      const layer = { input: p.input, left: 0, top };
      top += p.h;
      return layer;
    });
    buf = await sharp({ create: { width, height: total, channels: 3, background: "#ffffff" } }).composite(layers).png().toBuffer();
  }
  fs.mkdirSync(OUT, { recursive: true });
  const out = path.join(OUT, job.out);
  await sharp(buf).webp({ quality: 82, effort: 6 }).toFile(out);
  const meta = await sharp(out).metadata();
  console.log(`✔ ${job.out}：${meta.width}×${meta.height}，${Math.round(fs.statSync(out).size / 1024)} KB（原图 ${width}×${height}）`);
}

const only = process.argv[2];
for (const job of JOBS) if (!only || job.out.startsWith(only)) await processJob(job);
