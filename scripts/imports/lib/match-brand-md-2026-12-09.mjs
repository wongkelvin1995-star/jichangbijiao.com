/**
 * 把解析出的 MD 资料（parse-brand-md-2026-12-09.mjs）对到站内的品牌与套餐上。纯函数。
 * 套餐按「计费周期 + 名称」配对：名称去掉括号里的英文名、空格与「·」后比较，一方包含另一方也算；
 * 同名多个时用流量区分。配不上的两边都列出来，交给人工决定，不猜。
 */

const TIER = { period: "period", annual_lite: "annual_lite", one_time: "one_time", custom: "custom" };

export function normName(s) {
  return String(s)
    .replace(/（[^）]*）|\([^)]*\)/g, "")
    .replace(/[\s·•・\-—_]/g, "")
    .toLowerCase();
}

/** MD 名称 → 站内品牌 id（品牌名或别名，去掉「网络」「云」后缀也认） */
export function brandIdFor(mdName, brands) {
  const n = mdName.replace(/（.*）|\(.*\)/g, "").trim();
  const strip = (s) => s.replace(/网络$|云$/, "");
  const alias = { U1S1: "u1s1", 飞V: "flyv", 灵猫网络: "lingmao", 跨界云: "kuajie" };
  if (alias[n]) return alias[n];
  const b = brands.find((x) => x.name === n || (x.aliases ?? []).includes(n) || strip(x.name) === strip(n) || x.name.replace(/\s/g, "") === n.replace(/\s/g, ""));
  return b?.id ?? null;
}

/** 一个 MD 套餐的一个周期，在站内套餐里找对应的那一个 */
export function findPlan(sitePlans, mdPlan, cycle) {
  const name = normName(mdPlan.name);
  const sameCycle = sitePlans.filter((p) => p.billingCycle === cycle);
  let hits = sameCycle.filter((p) => {
    const n = normName(p.name);
    return n === name || n.includes(name) || name.includes(n);
  });
  if (hits.length > 1 && mdPlan.trafficGB !== null) hits = hits.filter((p) => p.trafficGB === mdPlan.trafficGB);
  if (hits.length === 0 && mdPlan.trafficGB !== null) {
    // 名称完全改了时：同周期、同类别、同流量且唯一
    const byTraffic = sameCycle.filter((p) => p.trafficGB === mdPlan.trafficGB && (p.tier ?? "period") === TIER[mdPlan.group]);
    if (byTraffic.length === 1) return { plan: byTraffic[0], how: "按流量配对（名称不同）" };
  }
  return hits.length === 1 ? { plan: hits[0], how: "按名称配对" } : hits.length > 1 ? { plan: null, how: `多个候选：${hits.map((h) => h.id).join("、")}` } : { plan: null, how: "站内没有" };
}
