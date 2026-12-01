/**
 * 品牌图标按显示尺寸选文件（审计 PF-06）。显示边长不超过 48 CSS px（底座 60px 以下：列表、卡片、托盘）时用 /brand-icons/96/ 下的 96×96 小图，
 * 2 倍屏正好够用、每个不超过 3 KB；更大的（对比工具 64px、品牌页头部 72px 的底座）仍用 192×192 原图。
 * 小图由 scripts/imports/2026-11-26-brand-icons-96.mjs 生成；只有 /brand-icons/<slug>.webp 这种路径有小图，其他路径原样返回。纯函数，服务端与客户端组件都能用。
 */
export const SMALL_BRAND_ICON_DIR = "/brand-icons/96/";
export const SMALL_BRAND_ICON_MAX_DISPLAY = 48;

export function brandIconSrc(src: string, displaySize: number): string {
  if (displaySize > SMALL_BRAND_ICON_MAX_DISPLAY) return src;
  const match = /^\/brand-icons\/([a-z0-9-]+)\.webp$/.exec(src);
  return match ? `${SMALL_BRAND_ICON_DIR}${match[1]}.webp` : src;
}
