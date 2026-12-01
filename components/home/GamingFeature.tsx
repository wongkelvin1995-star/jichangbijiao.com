// 审计 PF-02：专题入口只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { getScenario } from "@/lib/scenarios";

/**
 * Steam 与海外 FPS 游戏专题的入口横幅。
 *
 * 标题、副标题与链接都取自 lib/scenarios.ts 的同一条记录，和上面场景卡片里的那张共用一份数据，
 * 不会出现两处文案对不上的情况。这里只是入口，不在首页复述文章结论，
 * 更不展示任何游戏延迟数字——本站没有游戏实测数据。
 */

const POINTS = [
  "Ping 0–30 / 31–60 / 61–100 / 101–150 / 150ms 以上分别是什么体感",
  "抖动与丢包为什么比平均延迟更能解释「瞬移」",
  "Steam 下载区域和游戏联机不是一回事",
  "按真实区服选出口地区，而不是按节点数量",
];

export function GamingFeature() {
  const scenario = getScenario("steam-fps");
  if (!scenario) return null;
  const href = `/guides/${scenario.slug}/`;

  return (
    <div className="card-glass p-5 sm:p-6">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="kicker-lab mb-2">{scenario.category}</p>
          <h4 className="text-lg font-bold text-text sm:text-xl">
            <Link href={href} className="hover:text-primary">
              {scenario.label}
            </Link>
          </h4>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-300">{scenario.summary}</p>

          <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-2 text-xs leading-6 text-muted">
                <span className="dot mt-2 bg-accent" aria-hidden="true" />
                <span className="min-w-0">{p}</span>
              </li>
            ))}
          </ul>

          <p className="mt-4 text-xs leading-6 text-muted">
            文中所有延迟区间都是一般经验参考，不是保证游戏体验的标准；本站尚未对任何品牌做过游戏延迟或丢包实测，
            文章末尾的品牌对照里这一列统一标注「暂无游戏实测资料」。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href={href} className="btn-primary btn-sm">
            阅读游戏专题
          </Link>
          <Link href="/guides/scenario-low-latency/" className="btn-secondary btn-sm">
            低延迟选机场
          </Link>
        </div>
      </div>
    </div>
  );
}
