import Image from "next/image";

import { brandIconSrc } from "@/lib/brand-icon-src";

export interface BrandIconData {
  src: string;
  width: number;
  height: number;
  kind: "site_icon" | "official_logo";
}

/** 站内图标与官方 Logo 的说明文字，页面上需要区分时使用 */
export const BRAND_ICON_NOTE = "品牌图标为本站制作的概念图标，只用来区分品牌，不是品牌官方 LOGO。";

/**
 * 品牌图标：统一的深色圆角底座，图标按原比例放在中间，不改颜色与形状。
 * 没有素材时显示品牌名称的第一个字。替代文字按素材类型区分“站内图标”与“官方标识”。
 * 无状态组件，服务端与客户端组件都可以直接使用。
 */
export function BrandIcon({
  name,
  icon,
  size = 48,
  className = "",
  priority = false,
}: {
  name: string;
  icon: BrandIconData | null;
  /** 底座边长（像素） */
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  const inner = Math.round(size * 0.8);
  return (
    <span
      className={`icon-tile ${className}`}
      style={{ width: size, height: size, borderRadius: Math.max(10, Math.round(size * 0.28)) }}
      title={icon?.kind === "site_icon" ? `${name}：本站制作的概念图标，不是品牌官方 LOGO` : undefined}
    >
      {icon ? (
        // 列表、卡片里显示边长不超过 48px 的图标用 96×96 小图，更大的用原图（lib/brand-icon-src.ts，审计 PF-06）
        <Image
          src={brandIconSrc(icon.src, inner)}
          alt={icon.kind === "official_logo" ? `${name} 标识` : `${name} 站内图标`}
          width={inner}
          height={Math.round((inner * icon.height) / icon.width)}
          unoptimized
          priority={priority}
          loading={priority ? undefined : "lazy"}
          className="object-contain"
          style={{ width: inner, height: "auto", maxHeight: inner }}
        />
      ) : (
        <span aria-hidden="true" className="font-bold text-primary" style={{ fontSize: Math.round(size * 0.42) }}>
          {name.trim().slice(0, 1)}
        </span>
      )}
    </span>
  );
}
