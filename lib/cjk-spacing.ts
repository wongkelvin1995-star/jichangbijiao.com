/**
 * 中文与拉丁字母、数字相邻时的空格规则（站内统一写法）：
 * 前一段以拉丁字母或数字结尾、后一段以汉字开头，或者前一段以汉字结尾、后一段以拉丁字母或数字开头时，中间加一个半角空格；
 * 汉字与汉字之间不加。例：「Firefly 节点批量测速」「微风网络节点批量测速」「用 MiaoKo」。
 * 纯函数，服务端与客户端都可以直接使用。
 */

const LATIN_END = /[A-Za-z0-9]$/;
const LATIN_START = /^[A-Za-z0-9]/;
const CJK_END = /[㐀-鿿]$/;
const CJK_START = /^[㐀-鿿]/;

/** 把两段文字接起来，按上面的规则决定中间要不要空格 */
export function joinCjk(a: string, b: string): string {
  const space = (LATIN_END.test(a) && CJK_START.test(b)) || (CJK_END.test(a) && LATIN_START.test(b));
  return space ? `${a} ${b}` : `${a}${b}`;
}

/**
 * 「X机场」：品牌名以拉丁字母或数字结尾时写「Firefly 机场」「FLYV 飞V 机场」，否则写「微风网络机场」「Sogo云机场」（审计 KW-03）。
 * 品牌页 H1、档案文章 description 的开头与内容校验都用它，三处说法一致。
 */
export function brandAirportName(name: string): string {
  return joinCjk(name, "机场");
}

/** 品牌名后面接的「机场」部分（含可能的空格），给 H1 里品牌名单独着色时用 */
export function airportSuffix(name: string): string {
  return brandAirportName(name).slice(name.length);
}
