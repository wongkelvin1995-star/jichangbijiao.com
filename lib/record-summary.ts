/**
 * 测速与检测记录页的「记录摘要」（审计 TS-12；站长 2026-11-26 决定：16 个记录页保留索引，每页加一段只由这条记录的数据生成的摘要）。
 * 只读这一条记录：节点数与地区分布、读数区间、异常读数、测试时段（三类时段见 lib/record-context.ts，时段只在这里写一次）。
 * 不引用别的记录，不写解读、不下结论、不推荐；品牌方或第三方提供的记录，页面上另有「品牌方提供 · 本站未复测」的标注。
 * 纯函数，服务端组件与测试都可以直接使用。
 */
import { formatSpeed, isUnlocked, regionsPresent, roundHalfUp, stat, summarizeBatchByRegion, testedDateText, type TestedTimeFields } from "./field-tests";
import { RECORD_TIME_SLOT_TEXT, recordBeijingTime, recordTimeSlot } from "./record-context";
import { regionLabel } from "./regions";
import type { FieldTest, NodeBatchTest, NodeUnlockTest, RegionCode, RegionLatencyTest, SpeedTestRecord } from "./types";

/** 列出节点名时最多写几个，其余写「等 N 个」 */
const MAX_NAMES = 3;

export interface RecordSummary {
  /** 「记录摘要」一节的句子，按顺序直接拼成一段 */
  sentences: string[];
  /** meta description 用的短句，不含品牌名与记录名称（调用方在前面加上） */
  brief: string;
}

function quoteNames(names: readonly string[]): string {
  const shown = names
    .slice(0, MAX_NAMES)
    .map((n) => `「${n}」`)
    .join("、");
  return names.length > MAX_NAMES ? `${shown}等 ${names.length} 个` : shown;
}

function ms(v: number): string {
  return `${Number.isInteger(v) ? v : roundHalfUp(v, 1)} ms`;
}

/** 测试日期（北京时间）；只知道范围时写范围；没有测试时间时写「日期未公开」 */
function dateOf(testedAt: string | null, t?: TestedTimeFields): string {
  if (t?.testedDateTo) return testedDateText(t) ?? "日期未公开";
  return recordBeijingTime(testedAt)?.date ?? "日期未公开";
}

/** 「共 58 个节点，分布在 7 个地区：香港 20、日本 10……」，地区按站内统一顺序 */
function distribution(nodes: readonly { region: RegionCode }[]): string {
  const regions = regionsPresent([...nodes]);
  const parts = regions.map((r) => `${regionLabel(r)} ${nodes.filter((n) => n.region === r).length}`);
  return `共 ${nodes.length} 个节点，分布在 ${regions.length} 个地区：${parts.join("、")}`;
}

/** 测试时间与时段：日期与时刻按北京时间（lib/record-context.ts 的 recordBeijingTime），时段按 /methodology/#timing 的三类 */
function timeSentence(testedAt: string | null, t?: TestedTimeFields): string {
  const when = recordBeijingTime(testedAt);
  if (!when) return "测试时间未公开。";
  const slot = recordTimeSlot(testedAt);
  const range = t?.testedDateTo && t.testedDateTo !== when.date;
  const date = range ? `${testedDateText(t!)}的某一天（具体日期未提供）` : when.date;
  if (!when.time || !slot) return `测于 ${date}，记录里没有具体时刻。`;
  // 时间段（例如 20:00–21:00）按开始时刻归入时段；图上写的一小时都在同一个时段里
  const time = t?.testedTimeTo ? `${when.time}–${t.testedTimeTo}` : when.time;
  return range
    ? `测于 ${date}，北京时间 ${time}，按本站的时段划分属于${RECORD_TIME_SLOT_TEXT[slot]}。`
    : `测于 ${date} ${time}（北京时间），按本站的时段划分属于${RECORD_TIME_SLOT_TEXT[slot]}。`;
}

function regionLatencySummary(t: RegionLatencyTest): RecordSummary {
  const total = t.regions.reduce((n, r) => n + r.nodes, 0);
  const responded = t.regions.reduce((n, r) => n + r.responded, 0);
  const ordered = regionsPresent(t.regions).map((code) => t.regions.find((r) => r.region === code)!);
  const s = [`这份记录共 ${total} 个节点，分布在 ${ordered.length} 个地区：${ordered.map((r) => `${regionLabel(r.region)} ${r.nodes}`).join("、")}。`];
  const withAvg = ordered.filter((r) => r.avgMs !== null);
  if (withAvg.length) {
    const lo = extreme(withAvg, (r) => r.avgMs!, (r) => regionLabel(r.region), "min");
    const hi = extreme(withAvg, (r) => r.avgMs!, (r) => regionLabel(r.region), "max");
    const mins = ordered.filter((r) => r.minMs !== null).map((r) => r.minMs!);
    const maxs = ordered.filter((r) => r.maxMs !== null).map((r) => r.maxMs!);
    s.push(
      `有读数的 ${responded} 个节点里，地区平均延迟最低的是${lo.labels} ${ms(lo.value)}，最高的是${hi.labels} ${ms(hi.value)}；单个节点的延迟在 ${ms(Math.min(...mins))} 到 ${ms(Math.max(...maxs))} 之间。`,
    );
  }
  s.push(t.timeoutNodes.length ? `超时的节点 ${t.timeoutNodes.length} 个：${quoteNames(t.timeoutNodes)}。` : "没有超时的节点。");
  s.push(timeSentence(t.testedAt, t));
  return { sentences: s, brief: `${dateOf(t.testedAt, t)} 测 ${total} 个节点的延迟${t.timeoutNodes.length ? `，${t.timeoutNodes.length} 个超时` : ""}` };
}

function speedTestSummary(t: SpeedTestRecord): RecordSummary {
  const label = (x: SpeedTestRecord["servers"][number]) => `${regionLabel(x.region)}（${x.location}）`;
  const s = [`这份记录用 ${t.testTool} 测了 ${t.servers.length} 个测速服务器：${t.servers.map(label).join("、")}。`];
  const mbps = (v: number) => `${Number.isInteger(v) ? v : roundHalfUp(v, 1)} Mbps`;
  const down = t.servers.filter((x) => x.downloadMbps !== null);
  const up = t.servers.filter((x) => x.uploadMbps !== null);
  const lat = t.servers.filter((x) => x.latencyMs !== null);
  const reg = (x: SpeedTestRecord["servers"][number]) => regionLabel(x.region);
  if (down.length) {
    const hi = extreme(down, (x) => x.downloadMbps!, reg, "max");
    const lo = extreme(down, (x) => x.downloadMbps!, reg, "min");
    s.push(`下载速度最高是${hi.labels} ${mbps(hi.value)}，最低是${lo.labels} ${mbps(lo.value)}。`);
  }
  if (up.length) {
    const hi = extreme(up, (x) => x.uploadMbps!, reg, "max");
    const lo = extreme(up, (x) => x.uploadMbps!, reg, "min");
    s.push(`上传速度最高是${hi.labels} ${mbps(hi.value)}，最低是${lo.labels} ${mbps(lo.value)}。`);
  }
  if (lat.length) {
    const lo = extreme(lat, (x) => x.latencyMs!, reg, "min");
    const hi = extreme(lat, (x) => x.latencyMs!, reg, "max");
    s.push(`延迟最低是${lo.labels} ${ms(lo.value)}，最高是${hi.labels} ${ms(hi.value)}。`);
  }
  const zeroLoss = t.servers.filter((x) => x.lossPct === 0).map(reg);
  const noLoss = t.servers.filter((x) => x.lossPct === null).map(reg);
  const lossy = t.servers.filter((x) => x.lossPct !== null && x.lossPct > 0).map((x) => `${reg(x)} ${x.lossPct}%`);
  const lossParts = [zeroLoss.length ? `${zeroLoss.join("、")}为 0%` : "", lossy.join("、"), noLoss.length ? `${noLoss.join("、")}没有测出` : ""].filter(Boolean);
  if (lossParts.length) s.push(`丢包率：${lossParts.join("，")}。`);
  s.push(timeSentence(t.testedAt, t));
  const brief = `${dateOf(t.testedAt, t)} 测 ${t.servers.length} 个服务器${down.length ? `，下载 ${mbps(Math.min(...down.map((x) => x.downloadMbps!)))} 至 ${mbps(Math.max(...down.map((x) => x.downloadMbps!)))}` : ""}`;
  return { sentences: s, brief };
}

/** 取最大或最小的值，并列的地区都列出来 */
function extreme<T>(rows: readonly T[], value: (r: T) => number, label: (r: T) => string, pick: "max" | "min"): { value: number; labels: string } {
  const v = pick === "max" ? Math.max(...rows.map(value)) : Math.min(...rows.map(value));
  return { value: v, labels: rows.filter((r) => value(r) === v).map(label).join("、") };
}

function batchSummary(t: NodeBatchTest): RecordSummary {
  const unit = t.speedUnit;
  const rows = summarizeBatchByRegion(t);
  const s = [`这份记录${distribution(t.nodes)}。`];
  let brief = `${dateOf(t.testedAt)} 测 ${t.nodes.length} 个节点、${rows.length} 个地区`;

  const speedRows = rows.filter((r) => r.avgSpeed);
  if (speedRows.length) {
    const hi = extreme(speedRows, (r) => r.avgSpeed!.median, (r) => regionLabel(r.region), "max");
    const lo = extreme(speedRows, (r) => r.avgSpeed!.median, (r) => regionLabel(r.region), "min");
    s.push(
      speedRows.length === 1
        ? `平均速度的中位数是 ${formatSpeed(hi.value, unit)}。`
        : `各地区平均速度的中位数，最高是${hi.labels} ${formatSpeed(hi.value, unit)}，最低是${lo.labels} ${formatSpeed(lo.value, unit)}。`,
    );
    brief += `，地区平均速度中位数 ${formatSpeed(lo.value, unit)} 至 ${formatSpeed(hi.value, unit)}`;
  }

  // TLS RTT 按地区全部有读数的节点统计（速度为 0 的节点也算，与 summarizeBatchByRegion 一致，审计 CC-20）
  const tlsRows = rows.filter((r) => r.tlsRtt);
  if (tlsRows.length > 1) {
    const hi = extreme(tlsRows, (r) => r.tlsRtt!.median, (r) => regionLabel(r.region), "max");
    const lo = extreme(tlsRows, (r) => r.tlsRtt!.median, (r) => regionLabel(r.region), "min");
    s.push(`TLS RTT 的地区中位数在 ${ms(lo.value)}（${lo.labels}）到 ${ms(hi.value)}（${hi.labels}）之间。`);
  }

  // 异常读数：与表格同一个口径——速度为 0 或没有读数的节点单独计数，0.1 MB/s 以下的读数改用 KB/s 显示
  const zero = t.nodes.filter((n) => !(typeof n.avgSpeed === "number" && n.avgSpeed > 0)).map((n) => n.name);
  const slow = t.nodes.filter((n) => typeof n.avgSpeed === "number" && n.avgSpeed > 0 && unit === "MB/s" && n.avgSpeed < 0.1);
  const noTls = t.nodes.filter((n) => n.tlsRttMs === null).length;
  const notes: string[] = [];
  if (zero.length) notes.push(`速度为 0 或没有读数的节点 ${zero.length} 个：${quoteNames(zero)}`);
  if (slow.length) {
    const shown = slow
      .slice(0, MAX_NAMES)
      .map((n) => `「${n.name}」${formatSpeed(n.avgSpeed, unit)}`)
      .join("、");
    notes.push(`平均速度低于 0.1 MB/s 的节点 ${slow.length} 个：${shown}${slow.length > MAX_NAMES ? `等 ${slow.length} 个` : ""}`);
  }
  if (noTls) notes.push(`没有 TLS RTT 读数的节点 ${noTls} 个`);
  s.push(notes.length ? `${notes.join("；")}。` : "没有速度为 0 或低于 0.1 MB/s 的节点。");
  if (zero.length) brief += `，${zero.length} 个节点速度为 0`;

  s.push(timeSentence(t.testedAt));
  return { sentences: s, brief };
}

function unlockSummary(t: NodeUnlockTest): RecordSummary {
  const n = t.nodes.length;
  const s = [`这份记录${distribution(t.nodes)}；检测 ${t.services.length} 项服务：${t.services.join("、")}。`];
  const ok = t.services.map((_, i) => t.nodes.filter((x) => isUnlocked(x.results[i] ?? "")).length);
  const okList = t.services.map((sv, i) => `${sv} ${ok[i]}/${n}`).join("、");
  s.push(ok.every((k) => k === n) ? `${t.services.length} 项服务在全部 ${n} 个节点上都显示「解锁」。` : `显示「解锁」的节点数：${okList}。`);

  // 没有显示解锁的结果：同一个结果覆盖全部节点时合成一句，否则按地区列出（结果按工具输出原样引用）
  const misses: string[] = [];
  t.services.forEach((sv, i) => {
    const bad = t.nodes.filter((x) => !isUnlocked(x.results[i] ?? ""));
    if (!bad.length) return;
    const resultOf = (x: (typeof bad)[number]) => x.results[i] || "无结果";
    const values = [...new Set(bad.map(resultOf))];
    if (bad.length === n && values.length === 1) {
      misses.push(`${sv} 在全部 ${n} 个节点上为「${values[0]}」`);
      return;
    }
    const parts = regionsPresent(bad).flatMap((r) =>
      [...new Set(bad.filter((x) => x.region === r).map(resultOf))].map((v) => {
        const names = bad.filter((x) => x.region === r && resultOf(x) === v).map((x) => x.name);
        return `${regionLabel(r)} ${names.length} 个节点为「${v}」${names.length <= 2 ? `（${quoteNames(names)}）` : ""}`;
      }),
    );
    misses.push(`${sv}：${parts.join("，")}`);
  });
  if (misses.length) s.push(`没有显示解锁的结果：${misses.join("；")}。`);

  // 工具识别的地区（「解锁(XX)」里的代码）与节点所在地区不同的结果；欧洲节点按国家识别，无法与「欧洲」对应，不比较
  const mismatches: string[] = [];
  let tagged = false;
  t.services.forEach((sv, i) => {
    const counts = new Map<string, number>();
    for (const x of t.nodes) {
      const tag = /^解锁\(([A-Z]{2})\)/.exec((x.results[i] ?? "").trim())?.[1];
      if (!tag) continue;
      tagged = true;
      if (x.region === "EU" || tag === x.region) continue;
      const key = `${x.region}|${tag}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const [key, k] of counts) {
      const [region, tag] = key.split("|");
      mismatches.push(`${sv} 在${regionLabel(region as RegionCode)} ${k} 个节点上识别为 ${tag}`);
    }
  });
  if (mismatches.length) s.push(`工具识别的地区与节点所在地区不同的结果：${mismatches.join("；")}。`);
  else if (tagged) s.push("显示解锁的结果里，工具识别的地区都与节点所在地区一致。");

  s.push(timeSentence(t.testedAt));
  return { sentences: s, brief: `${dateOf(t.testedAt)} 检测 ${n} 个节点，显示解锁：${okList}` };
}

/** 一条记录的摘要；同一条记录每次得到同样的文字（不读当前日期，不依赖别的记录） */
export function buildRecordSummary(test: FieldTest): RecordSummary {
  switch (test.kind) {
    case "node_batch":
      return batchSummary(test);
    case "node_unlock":
      return unlockSummary(test);
    case "node_latency": {
      const all = stat(test.nodes.map((x) => x.latencyMs));
      const timeouts = test.nodes.filter((x) => x.latencyMs === null).length;
      const s = [`这份记录${distribution(test.nodes)}。`];
      if (all) s.push(`有读数的 ${all.count} 个节点延迟在 ${ms(all.min)} 到 ${ms(all.max)} 之间，中位数 ${ms(all.median)}。`);
      s.push(timeouts ? `超时或没有读数的节点 ${timeouts} 个。` : "没有超时的节点。", timeSentence(test.testedAt, test));
      return { sentences: s, brief: `${dateOf(test.testedAt, test)} 测 ${test.nodes.length} 个节点的延迟` };
    }
    case "region_latency":
      return regionLatencySummary(test);
    case "speed_test":
      return speedTestSummary(test);
    case "connectivity": {
      const okCount = test.services.filter((x) => x.reachable).length;
      const failed = test.services.filter((x) => !x.reachable).map((x) => x.name);
      const s = [`这份记录检测 ${test.services.length} 个网站，${okCount} 个可以打开${failed.length ? `，打不开的是${quoteNames(failed)}` : ""}。`, timeSentence(test.testedAt)];
      return { sentences: s, brief: `${dateOf(test.testedAt)} 检测 ${test.services.length} 个网站，${okCount} 个可以打开` };
    }
    case "exit_ip": {
      const facts = [test.location ? `出口位置读数为 ${test.location}` : null, test.asn ? `ASN 为 ${test.asn}` : null, test.org ? `所属网络为 ${test.org}` : null].filter(
        (x): x is string => x !== null,
      );
      const s = [`这份记录检测${regionLabel(test.region)}节点的出口 IP${facts.length ? `：${facts.join("，")}` : "，工具没有给出位置与 ASN 读数"}。`, timeSentence(test.testedAt)];
      return { sentences: s, brief: `${dateOf(test.testedAt)} 检测${regionLabel(test.region)}节点的出口 IP` };
    }
  }
}
