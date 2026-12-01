/**
 * 作者头像：青蓝色描边的字母 K，纯 SVG，不是真人照片（站长 2026-12-01 要求，不得使用虚构的人物照片）。
 * 只起装饰作用，旁边一定有作者姓名，所以对读屏软件隐藏。颜色用站内的主色与卡片底色。
 */
export function AuthorAvatar({ size = 72, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 72 72"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className ?? ""}`.trim()}
      style={{ filter: "drop-shadow(0 8px 22px rgba(54, 197, 240, 0.28))" }}
    >
      <circle cx="36" cy="36" r="34" fill="var(--color-bg)" stroke="var(--color-primary)" strokeWidth="2.5" />
      <circle cx="36" cy="36" r="28.5" fill="none" stroke="var(--color-primary)" strokeOpacity="0.25" strokeWidth="1" />
      {/* 字母 K 用线条画出来，不依赖字体 */}
      <path d="M27 20v32M27 37l19-17M33.5 31.5 47 52" fill="none" stroke="var(--color-primary)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
