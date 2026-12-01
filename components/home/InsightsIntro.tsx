// 审计 PF-02：入口链接只在悬停、聚焦或触摸时预取
import { IntentLink as Link } from "@/components/layout/IntentLink";

/**
 * 「原创分析与指南」模块的用户价值介绍。
 *
 * 数字由数据层实时算出（已发布指南篇数、正文总字数、FAQ 条数、列了参考资料的篇数），
 * 页面里不写死。措辞上特别注意一点：不是每篇都有参考资料——场景类文章引用的是站内自己的
 * 套餐与品牌数据，sources 为空，所以这里写成「引用外部事实的文章会列出参考资料」，
 * 不写「每篇都有可核实的参考资料」。
 */

export interface GuideStats {
  /** 已发布的原创指南篇数 */
  count: number;
  /** 正文汉字总数 */
  chars: number;
  /** FAQ 总条数 */
  faqCount: number;
  /** 其中列出了外部参考资料的篇数 */
  withSources: number;
}

function wan(n: number): string {
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : n.toLocaleString("zh-CN");
}

export function InsightsIntro({ stats }: { stats: GuideStats }) {
  return (
    <div className="card p-5 sm:p-6">
      <div className="max-w-3xl space-y-4 text-[15px] leading-8 text-slate-200">
        <p>
          这里的每一篇都是为了回答一个具体问题写的，不是品牌介绍的堆叠。遇到问题时，指南的用处是把你从「好像哪里不对」
          带到「知道该查哪一项」——客户端连上了却打不开网页、延迟数字正常但游戏里瞬移、4K 视频一到晚上就卡、
          AI 工具提示地区不支持，这些症状背后是不同的原因，排查顺序也完全不同。
        </p>
        <p>
          按场景分类的专题会直接告诉你那一类用法最该看哪几个指标、常见的误判在哪里。我们也不只写「某家有什么」：
          线路类别和代理协议为什么不是一回事、每 GB 成本该怎么算、抖动和丢包为什么比平均延迟更能解释卡顿、
          TUN 模式解决的到底是什么问题——技术原理讲清楚了，再去看任何一家的参数都不容易被宣传词带着走。
        </p>
        <p>
          套餐选择同样如此。用量、设备数、付款周期、流量重置规则，每一项对应的是不同的使用习惯，而不是越贵越好。
          站内目前有 <strong className="font-semibold text-text">{stats.count}</strong> 篇已发布的原创内容，
          正文合计约 <strong className="font-semibold text-text">{wan(stats.chars)}</strong> 字，
          共 <strong className="font-semibold text-text">{stats.faqCount}</strong> 条 FAQ。
          每篇都有独立 URL、完整正文与 FAQ；其中 {stats.withSources} 篇引用了外部资料并列出查阅日期，
          其余以站内已核验的套餐与品牌数据为依据。没有可核实依据的结论，我们宁可写「暂无可核实数据」。
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/guides/" className="btn-secondary btn-sm">
          浏览全部指南
        </Link>
        <Link href="/guides/glossary/" className="btn-secondary btn-sm">
          机场知识库
        </Link>
        <Link href="/methodology/" className="btn-secondary btn-sm">
          评分方法与数据透明度
        </Link>
      </div>
    </div>
  );
}
