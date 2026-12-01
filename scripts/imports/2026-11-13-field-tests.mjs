/**
 * 2026-11-13：把站长提供的测速图读取记录（scripts/imports/raw/speedtests-*.json）生成 data/field-tests.json。
 *
 * 规则：
 *  - 读图记录里的数值按图中原样保存；这里只做格式转换，不改数值。
 *  - 一条记录同时具备测试时间、测试网络与凭证才生成为 published，否则为 draft（页面不显示）。
 *  - 没有写明测试方（conductedBy）的记录不生成，等站长确认来源后再补。
 *  - 读图记录里标了 hold 的记录一律为 draft，例如读数还没有对照原图复核。
 *
 * data/field-tests.json 完全由本脚本生成，可重复运行：node scripts/imports/2026-11-13-field-tests.mjs
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const rawDir = path.join(root, "scripts", "imports", "raw");

/** "550.88MB" → 550.88；"9.60KB" → 0.0096；"0.00B" → 0；"-" → null。统一换算成以 M 为单位的数值 */
function parseSpeed(text) {
  if (typeof text === "number") return text;
  if (text === null || text === undefined) return null;
  const s = String(text).trim();
  if (s === "-" || s === "") return null;
  const m = /^([\d.]+)\s*(GB|MB|KB|B)$/i.exec(s);
  if (!m) throw new Error(`无法解析速度读数：${text}`);
  const factor = { GB: 1000, MB: 1, KB: 1 / 1000, B: 1 / 1e6 }[m[2].toUpperCase()];
  return Math.round(Number(m[1]) * factor * 1e6) / 1e6;
}

function num(v) {
  if (v === null || v === undefined || v === "-" || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`无法解析数值：${v}`);
  return n;
}

function byColumns(columns, row) {
  return Object.fromEntries(columns.map((c, i) => [c, row[i]]));
}

function build(raw, t) {
  const base = {
    id: t.id,
    brandId: raw.brandId,
    kind: t.kind,
    conductedBy: t.conductedBy,
    testedAt: t.testedAt ?? null,
    testTool: t.testTool,
    testNetwork: t.testNetwork ?? null,
    clientApp: t.clientApp ?? null,
    protocol: t.protocol ?? null,
  };
  let body;
  if (t.kind === "node_batch") {
    body = {
      speedUnit: t.speedUnit,
      threads: t.threads ?? null,
      nodes: t.rows.map((row) => {
        const r = byColumns(t.columns, row);
        return {
          region: r.region,
          name: r.node,
          tlsRttMs: num(r.tlsRttMs),
          httpsMs: num(r.httpsMs),
          avgSpeed: parseSpeed(r.avgSpeed),
          maxSpeed: parseSpeed(r.maxSpeed),
          udpType: r.udpType ?? null,
        };
      }),
    };
  } else if (t.kind === "node_latency") {
    body = { nodes: t.nodes.map(([region, name, latencyMs]) => ({ region, name, latencyMs: num(latencyMs) })) };
  } else if (t.kind === "node_unlock") {
    // 两种写法：逐节点列出（nodes），或者“各地区默认结果 + 例外节点”（regionNodes / regionDefaults / exceptions），
    // 后者用于整张图同一地区结果完全一致的情况，避免重复抄写。
    const nodes = t.nodes
      ? t.nodes.map(([region, name, ...results]) => ({ region, name, results }))
      : t.regionNodes.flatMap(([region, names]) =>
          names.map((name) => ({ region, name, results: t.exceptions?.[name] ?? t.regionDefaults[region] })),
        );
    body = { services: t.services, nodes };
  } else if (t.kind === "connectivity") {
    body = {
      via: t.via ?? null,
      services: t.services.map(([name, category, reachable, latencyMs]) => ({ name, category, reachable, latencyMs: num(latencyMs) })),
    };
  } else if (t.kind === "exit_ip") {
    body = {
      region: t.region,
      nodeName: t.nodeName ?? null,
      asn: t.asn ?? null,
      org: t.org ?? null,
      location: t.location ?? null,
      ipSource: t.ipSource ?? null,
      ipType: t.ipType ?? null,
      purity: t.purity ?? null,
    };
  } else {
    throw new Error(`未知的记录类型：${t.kind}（${t.id}）`);
  }
  // 读数自检：最高速度不可能低于平均速度。出现这种情况说明抄录有误或原图有问题，直接报错，不生成数据。
  if (t.kind === "node_batch") {
    for (const n of body.nodes) {
      if (n.avgSpeed !== null && n.maxSpeed !== null && n.maxSpeed < n.avgSpeed) {
        throw new Error(`${t.id}：节点 ${n.name} 的最高速度 ${n.maxSpeed} 低于平均速度 ${n.avgSpeed}，请对照原图核对`);
      }
    }
    // 同一张图里不同节点的四项读数完全相同，几乎只可能是图片被复制粘贴过，或者抄串了行
    const seen = new Map();
    for (const n of body.nodes) {
      if (!n.avgSpeed) continue;
      const key = [n.tlsRttMs, n.httpsMs, n.avgSpeed, n.maxSpeed].join("|");
      if (seen.has(key)) throw new Error(`${t.id}：节点 ${seen.get(key)} 与 ${n.name} 的四项读数完全相同，请对照原图核对`);
      seen.set(key, n.name);
    }
  }
  const evidence = t.evidence ?? [];
  const complete = Boolean(base.testedAt && base.testNetwork && evidence.length);
  return { ...base, ...body, evidence, notes: t.notes ?? null, status: complete && !t.hold ? "published" : "draft" };
}

const files = fs
  .readdirSync(rawDir)
  .filter((f) => /^speedtests-.+\.json$/.test(f))
  .sort();
const out = [];
for (const file of files) {
  const raw = JSON.parse(fs.readFileSync(path.join(rawDir, file), "utf8"));
  for (const t of raw.fieldTests ?? []) {
    if (!t.conductedBy) {
      console.log(`  跳过 ${t.id}：测试方未确认`);
      continue;
    }
    const record = build(raw, t);
    out.push(record);
    const size = record.nodes ? `${record.nodes.length} 个节点` : record.services ? `${record.services.length} 个服务` : "1 个出口";
    console.log(`  ${record.status === "published" ? "公开" : "草稿"}  ${record.id}（${record.kind}，${size}）`);
  }
}

const ids = new Set();
for (const r of out) {
  if (ids.has(r.id)) throw new Error(`记录 id 重复：${r.id}`);
  ids.add(r.id);
}

fs.writeFileSync(path.join(root, "data", "field-tests.json"), `${JSON.stringify(out, null, 2)}\n`, "utf8");
console.log(`实测记录生成完成：共 ${out.length} 条，公开 ${out.filter((r) => r.status === "published").length} 条，草稿 ${out.filter((r) => r.status === "draft").length} 条`);
