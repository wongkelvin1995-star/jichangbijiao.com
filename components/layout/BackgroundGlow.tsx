/** 背景缓慢流动的蓝紫色光效（纯 CSS，prefers-reduced-motion 下静止） */
export function BackgroundGlow() {
  return (
    <div className="glow-layer" aria-hidden="true">
      <div className="glow-blob glow-blob-a" />
      <div className="glow-blob glow-blob-b" />
      <div className="grid-overlay absolute inset-0" />
    </div>
  );
}
