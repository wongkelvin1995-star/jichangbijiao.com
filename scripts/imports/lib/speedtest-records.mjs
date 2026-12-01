/**
 * 测速记录导入的纯转换逻辑：把 CSV / JSON 里的一行读图或测速记录，转换成
 * data/speedtests.json 的记录格式（lib/types.ts 的 SpeedTest、lib/schemas.ts 的 speedTestSchema）。
 *
 * 这个文件不读文件、不写文件、不打印，只做解析、校验与格式转换，方便单元测试：
 *   npx tsx --test tests/speedtests-import.test.ts
 * 命令行部分在 scripts/imports/speedtests-import.mjs。
 *
 * 原则（与 /methodology/ 公布的规则一致）：
 *  - 缺失值是 null，不是 0。延迟、下载、上传写 0 一律当成占位符处理，直接报错。
 *  - 只有核验状态为 verified、有凭证、而且至少有一项读数的记录才会生成 published，其余为 draft。
 *  - 这里只做格式转换，不改动任何读数。
 */

/** 地区代码，与 lib/types.ts 的 RegionCode 一一对应（改动时两边要一起改） */
export const REGION_CODES = ["HK", "JP", "SG", "TW", "US", "KR", "EU", "MY", "VN", "PH", "TH", "IN", "AR", "TR", "BR", "RU"];

/** 核验状态，与 lib/types.ts 的 VerificationStatus 一致 */
export const VERIFICATION_STATUSES = ["verified", "pending", "unverified", "outdated"];

/** 时段取值，与 lib/types.ts 的 SpeedTest.timeOfDay 一致 */
export const TIME_OF_DAY_VALUES = ["off_peak", "peak", "other"];

/** 晚高峰的北京时间整点（20:00–23:00），没有填 timeOfDay 时据此推导 */
export const PEAK_HOURS = [20, 21, 22];

/** 本批记录采用的方法版本，写入每条记录的 methodologyVersion */
export const METHODOLOGY_VERSION = "v1";

/** CSV / JSON 必须提供的字段名 */
export const REQUIRED_COLUMNS = [
  "brandId",
  "region",
  "nodeName",
  "testDate",
  "testLocation",
  "isp",
  "tool",
  "latencyMs",
  "jitterMs",
  "packetLossPercent",
  "downloadMbps",
  "uploadMbps",
  "sampleCount",
  "evidenceUrl",
  "verificationStatus",
];

/** 可以省略的字段名 */
export const OPTIONAL_COLUMNS = ["timeOfDay", "clientApp", "protocol", "notes"];

/** 模板文件的表头顺序 */
export const CSV_COLUMNS = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS];

const BEIJING_OFFSET_MS = 8 * 3_600_000;

// ---------- CSV ----------

/**
 * 解析 CSV 文本，返回每行一个对象（键为表头列名）。
 * 支持双引号包裹的字段：字段里可以有逗号、换行与两个连写的双引号（""）。
 * 空单元格一律转成 null；没有引号的单元格会去掉首尾空白。
 *
 * @param {string} text CSV 全文（允许带 BOM、CRLF）
 * @returns {Record<string, string | null>[]}
 */
export function parseCsv(text) {
  const src = String(text).replace(/^﻿/, "");
  /** @type {{ cells: string[]; line: number }[]} */
  const table = [];
  /** @type {string[]} */
  let cells = [];
  let field = "";
  let quoted = false;
  let wasQuoted = false;
  let line = 1;
  let rowLine = 1;

  const endField = () => {
    cells.push(wasQuoted ? field : field.trim());
    field = "";
    wasQuoted = false;
  };
  const endRow = () => {
    endField();
    table.push({ cells, line: rowLine });
    cells = [];
  };

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        if (ch === "\n") line += 1;
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "") {
      quoted = true;
      wasQuoted = true;
      continue;
    }
    if (ch === ",") {
      endField();
      continue;
    }
    if (ch === "\r") continue;
    if (ch === "\n") {
      endRow();
      line += 1;
      rowLine = line;
      continue;
    }
    field += ch;
  }
  if (quoted) throw new Error("CSV 里有没有闭合的双引号，请检查引号是否成对");
  endRow();

  const rows = table.filter((r) => r.cells.some((c) => c !== ""));
  if (!rows.length) throw new Error("CSV 内容为空，至少要有表头和一行记录");
  const header = rows[0];
  const columns = header.cells.map((c) => c.trim());
  if (columns.some((c) => c === "")) throw new Error(`CSV 第 ${header.line} 行的表头有空列名`);
  const duplicate = columns.find((c, i) => columns.indexOf(c) !== i);
  if (duplicate) throw new Error(`CSV 表头里的列名 ${duplicate} 出现了两次`);

  return rows.slice(1).map((row) => {
    if (row.cells.length !== columns.length) {
      throw new Error(`CSV 第 ${row.line} 行有 ${row.cells.length} 个单元格，表头有 ${columns.length} 列，请检查逗号或引号`);
    }
    /** @type {Record<string, string | null>} */
    const out = {};
    columns.forEach((name, i) => {
      const value = row.cells[i];
      out[name] = value === "" ? null : value;
    });
    return out;
  });
}

/** 检查表头：missing 是缺少的必填列，unknown 是本脚本不认识的列（只提示，不影响导入） */
export function checkColumns(columns) {
  const present = new Set(columns);
  const known = new Set(CSV_COLUMNS);
  return {
    missing: REQUIRED_COLUMNS.filter((c) => !present.has(c)),
    unknown: columns.filter((c) => !known.has(c)),
  };
}

// ---------- 单元格取值 ----------

function text(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === "" ? null : s;
}

/**
 * 数值单元格：空 → null；不能解析、是负数的一律报错。
 * @param {unknown} value
 * @param {string} field 字段名，用于报错
 * @param {string} label 这一行的说明，用于报错
 */
function num(value, field, label) {
  const s = text(value);
  if (s === null) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`${label}：${field} 的值 ${s} 不是数字；没有读数请留空，不要写 0 或占位符`);
  if (n < 0) throw new Error(`${label}：${field} 是负数（${n}），请对照原始记录核对`);
  return n;
}

/** 延迟、下载、上传：0 是占位符，不是读数 */
function reading(value, field, label) {
  const n = num(value, field, label);
  if (n === 0) throw new Error(`${label}：${field} 写成了 0。0 在这里是占位符，没有读数请把这一格留空（导入后显示“暂无可核实数据”）`);
  return n;
}

function oneOf(value, allowed, field, label) {
  const s = text(value);
  if (s === null) return null;
  if (!allowed.includes(s)) throw new Error(`${label}：${field} 的值 ${s} 不在允许的取值内（${allowed.join(" / ")}）`);
  return s;
}

// ---------- 测试时间 ----------

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?\s*(Z|[+-]\d{2}:?\d{2})?$/;

function pad(n, width = 2) {
  return String(n).padStart(width, "0");
}

/**
 * 解析 testDate：
 *  - 接受 2026-11-14、2026-11-14 21:10、2026-11-14T21:10:00、以及带 Z 或 +08:00 / +0800 时区的写法；
 *  - 没有写时区时按北京时间处理，补上 +08:00；没有写时间时按 00:00 处理；
 *  - id 里的日期与时分、以及晚高峰判断，都换算到北京时间（UTC+8）。
 *
 * @param {unknown} value
 * @param {string} label
 * @returns {{ iso: string; beijingHour: number; idDate: string; idTime: string }}
 */
export function parseTestDate(value, label = "记录") {
  const s = text(value);
  if (s === null) throw new Error(`${label}：testDate 是空的，每条记录都必须写明测试时间`);
  const m = DATE_RE.exec(s);
  if (!m) throw new Error(`${label}：无法识别的测试时间 ${s}，请写成 2026-11-14 或 2026-11-14 21:10 或 2026-11-14T21:10:00+08:00`);
  const [, year, month, day, hour = "00", minute = "00", second = "00"] = m;
  const rawZone = m[7];
  const zone = rawZone === undefined ? "+08:00" : rawZone === "Z" ? "Z" : rawZone.length === 5 ? `${rawZone.slice(0, 3)}:${rawZone.slice(3)}` : rawZone;
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}${zone}`;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error(`${label}：无法识别的测试时间 ${s}`);
  // 2026-02-30、25:00 这类不存在的时间点：换算回当地时间后对不上原文就报错
  const local = new Date(ms + (zone === "Z" ? 0 : offsetMs(zone)));
  if (local.getUTCMonth() + 1 !== Number(month) || local.getUTCDate() !== Number(day) || local.getUTCHours() !== Number(hour)) {
    throw new Error(`${label}：测试时间 ${s} 里的日期或时间不存在，请核对`);
  }
  const beijing = new Date(ms + BEIJING_OFFSET_MS);
  return {
    iso,
    beijingHour: beijing.getUTCHours(),
    idDate: `${beijing.getUTCFullYear()}-${pad(beijing.getUTCMonth() + 1)}-${pad(beijing.getUTCDate())}`,
    idTime: `${pad(beijing.getUTCHours())}${pad(beijing.getUTCMinutes())}`,
  };
}

function offsetMs(zone) {
  const sign = zone.startsWith("-") ? -1 : 1;
  const [h, min] = zone.slice(1).split(":");
  return sign * (Number(h) * 3_600_000 + Number(min) * 60_000);
}

// ---------- 记录转换 ----------

/** 凭证类型按文件扩展名判断；判断不出来的按截图处理 */
export function evidenceType(url) {
  const clean = String(url).split(/[?#]/)[0].toLowerCase();
  if (/\.(csv|tsv)$/.test(clean)) return "csv";
  if (/\.(txt|log|json)$/.test(clean)) return "log";
  if (/\.(mp4|webm|mov)$/.test(clean)) return "video";
  return "screenshot";
}

/**
 * 校验并归一化一行原始记录。任何不合规的地方都直接抛错，错误信息里带上这一行的说明。
 *
 * @param {Record<string, unknown>} raw 一行原始记录（CSV 行对象或 JSON 数组里的一项）
 * @param {{ brandIds: Iterable<string>; regions?: string[]; label?: string }} options
 */
export function normaliseRecord(raw, options) {
  const { brandIds, regions = REGION_CODES, label: rowLabel = "记录" } = options ?? {};
  if (!brandIds) throw new Error("normaliseRecord 需要 brandIds（data/brands.json 里的品牌 id 清单）");
  if (!raw || typeof raw !== "object") throw new Error(`${rowLabel}：记录不是一个对象`);
  const ids = brandIds instanceof Set ? brandIds : new Set(brandIds);

  const brandId = text(raw.brandId);
  const regionRaw = text(raw.region);
  const label = `${rowLabel}（brandId=${brandId ?? "空"}，region=${regionRaw ?? "空"}，testDate=${text(raw.testDate) ?? "空"}）`;

  if (brandId === null) throw new Error(`${label}：brandId 是空的`);
  if (!ids.has(brandId)) throw new Error(`${label}：data/brands.json 里没有品牌 ${brandId}，请先录入品牌再导入测速记录`);

  if (regionRaw === null) throw new Error(`${label}：region 是空的`);
  const region = regionRaw.toUpperCase();
  if (!regions.includes(region)) throw new Error(`${label}：不认识的地区代码 ${regionRaw}，可用的地区是 ${regions.join(" / ")}`);

  const when = parseTestDate(raw.testDate, label);

  const latencyMs = reading(raw.latencyMs, "latencyMs", label);
  const downloadMbps = reading(raw.downloadMbps, "downloadMbps", label);
  const uploadMbps = reading(raw.uploadMbps, "uploadMbps", label);
  const jitterMs = num(raw.jitterMs, "jitterMs", label);
  const packetLossPct = num(raw.packetLossPercent, "packetLossPercent", label);
  if (packetLossPct !== null && packetLossPct > 100) {
    throw new Error(`${label}：packetLossPercent 是 ${packetLossPct}，丢包率只能在 0 到 100 之间`);
  }
  const sampleCount = num(raw.sampleCount, "sampleCount", label);
  if (sampleCount !== null && (!Number.isInteger(sampleCount) || sampleCount === 0)) {
    throw new Error(`${label}：sampleCount 是 ${sampleCount}，采样次数要写大于 0 的整数，不清楚就留空`);
  }

  const testLocation = text(raw.testLocation);
  const isp = text(raw.isp);
  if (testLocation === null && isp === null) {
    throw new Error(`${label}：testLocation 与 isp 至少要填一项，否则组不出测试网络，记录不能公开`);
  }
  const testTool = text(raw.tool);
  if (testTool === null) throw new Error(`${label}：tool 是空的，每条记录都要写明测试工具`);

  const timeOfDay = oneOf(raw.timeOfDay, TIME_OF_DAY_VALUES, "timeOfDay", label) ?? (PEAK_HOURS.includes(when.beijingHour) ? "peak" : "off_peak");
  const verificationStatus = oneOf(raw.verificationStatus, VERIFICATION_STATUSES, "verificationStatus", label);

  return {
    brandId,
    region,
    nodeName: text(raw.nodeName),
    testedAt: when.iso,
    idDate: when.idDate,
    idTime: when.idTime,
    timeOfDay,
    latencyMs,
    jitterMs,
    downloadMbps,
    uploadMbps,
    packetLossPct,
    testLocation,
    isp,
    /** 测试网络由测试地点与运营商拼成，例如“上海 · 中国电信” */
    testNetwork: [testLocation, isp].filter((v) => v !== null).join(" · "),
    testTool,
    clientApp: text(raw.clientApp),
    protocol: text(raw.protocol),
    sampleCount,
    evidenceUrl: text(raw.evidenceUrl),
    verificationStatus,
    notes: text(raw.notes),
  };
}

/**
 * 归一化之后的记录 → data/speedtests.json 的一条 SpeedTest。
 * 只有核验状态为 verified、有凭证、且延迟与下载不是同时为空时才生成 published。
 *
 * @param {ReturnType<typeof normaliseRecord>} record
 */
export function toSpeedTest(record) {
  const id = `st-${record.brandId}-${record.region.toLowerCase()}-${record.idDate}-${record.idTime}`;
  const evidence = record.evidenceUrl === null ? [] : [{ type: evidenceType(record.evidenceUrl), path: record.evidenceUrl, note: null }];
  const hasReading = record.latencyMs !== null || record.downloadMbps !== null;
  const status = record.verificationStatus === "verified" && evidence.length > 0 && hasReading ? "published" : "draft";
  return {
    id,
    slug: id.replace(/^st-/, ""),
    brandId: record.brandId,
    region: record.region,
    nodeName: record.nodeName,
    testedAt: record.testedAt,
    timeOfDay: record.timeOfDay,
    latencyMs: record.latencyMs,
    jitterMs: record.jitterMs,
    downloadMbps: record.downloadMbps,
    uploadMbps: record.uploadMbps,
    packetLossPct: record.packetLossPct,
    testNetwork: record.testNetwork,
    testTool: record.testTool,
    clientApp: record.clientApp,
    protocol: record.protocol,
    testLocation: record.testLocation,
    isp: record.isp,
    sampleCount: record.sampleCount,
    ...(record.verificationStatus === null ? {} : { verificationStatus: record.verificationStatus }),
    evidence,
    methodologyVersion: METHODOLOGY_VERSION,
    notes: record.notes,
    status,
  };
}

/**
 * 一整批原始记录 → SpeedTest 列表。id 重复时报错（同一品牌、同一地区、同一分钟只能有一条记录）。
 *
 * @param {Record<string, unknown>[]} rows
 * @param {{ brandIds: Iterable<string>; regions?: string[]; labelOf?: (index: number) => string }} options
 */
export function buildSpeedTests(rows, options) {
  const { labelOf = (i) => `第 ${i + 1} 条记录`, ...rest } = options ?? {};
  const out = [];
  const seen = new Map();
  rows.forEach((raw, i) => {
    const record = toSpeedTest(normaliseRecord(raw, { ...rest, label: labelOf(i) }));
    if (seen.has(record.id)) {
      throw new Error(`${labelOf(i)} 与 ${seen.get(record.id)} 生成了相同的 id ${record.id}，同一品牌同一地区同一分钟只能有一条记录`);
    }
    seen.set(record.id, labelOf(i));
    out.push(record);
  });
  return out;
}

/**
 * 按 id 合并进现有记录：已有同 id 的替换（保持原位置），没有的追加在末尾。
 * 不改动传入的数组。
 *
 * @param {{ id: string }[]} existing
 * @param {{ id: string }[]} incoming
 */
export function mergeById(existing, incoming) {
  const merged = existing.slice();
  const indexById = new Map(merged.map((r, i) => [r.id, i]));
  const replaced = [];
  const added = [];
  for (const record of incoming) {
    const at = indexById.get(record.id);
    if (at === undefined) {
      indexById.set(record.id, merged.length);
      merged.push(record);
      added.push(record.id);
    } else {
      merged[at] = record;
      replaced.push(record.id);
    }
  }
  return { merged, added, replaced };
}
