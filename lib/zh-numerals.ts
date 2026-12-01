/**
 * 页面文字里的数量写法（原在 app/page.tsx，2026-11-25 移来供首页各处共用，审计 X-02）。
 * 一到十用中文数字，照原来的写法：「七家机场的核心差异」「七品牌价格与每 GB 成本对照」「七个机场品牌的……对照」；
 * 其余（0、11 以上、非整数）写阿拉伯数字，后面空一格，例如「11 家」。
 * 数量一律由数据现算后传进来，页面上不写死。
 */
const CN_COUNT = ["", "一", "两", "三", "四", "五", "六", "七", "八", "九", "十"];

export function countWord(n: number): string {
  return Number.isInteger(n) && n > 0 && n < CN_COUNT.length ? CN_COUNT[n] : `${n} `;
}
