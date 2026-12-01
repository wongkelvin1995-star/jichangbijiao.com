import { useCallback, useRef } from "react";

import { NO_DATA_LABEL } from "@/lib/format";

type LoadStatus = "loading" | "error";
type BrandLoad = { name: string; status: LoadStatus | "ready" };

/** 卡片上的那句话；页面上常驻的状态区（读屏播报）也用这一句，两处文字一致 */
export function dataLoadMessage(status: LoadStatus, what: string, detail?: string): string {
  return status === "loading" ? `正在载入${what}…` : `${what}没有载入成功，可能是网络中断。${detail ?? ""}`;
}

/**
 * 比较两家品牌时的载入状态与 what（审计 A-3）：有一家没有载入成功就按失败处理，what 只写没有载入成功的那一家
 * （两家都失败才写两家），重试也只重新请求这几家；还在载入时写两家。status 为 "ready" 的品牌已经有资料。
 */
export function pairLoadState(a: BrandLoad, b: BrandLoad): { status: LoadStatus; what: string } {
  const failed = [a, b].filter((x) => x.status === "error").map((x) => x.name);
  return failed.length ? { status: "error", what: `${failed.join(" 与 ")} 的资料` } : { status: "loading", what: `${a.name} 与 ${b.name} 的资料` };
}

/**
 * 载入占位保持原来的高度（审计 A-1），供客户端组件使用：
 *  - measure 挂在资料齐全时显示的内容外框上，用 ResizeObserver 记下它最近一次渲染出的高度（只记数字，不触发重新渲染）；
 *  - hold 只挂在载入中的占位外框上，占位出现时把记下的高度设为它的最小高度；载入失败时不挂（外框按状态换 key），
 *    错误卡片按自身高度显示，免得在手机上留下上万像素的空白卡片。
 * 换品牌时下面的内容就不会先往上缩、资料到了再整块往下推。只保留高度，不保留旧值；
 * 还没量到高度（内容还没渲染过）时占位按自身高度显示。占位外框用 grid，卡片会撑满这个高度。
 * measureOnMount：内容第一次挂上（水合服务端 HTML）时先同步量一次。/compare/ 打开分享链接（#brands=…）时水合后马上换组合，
 * 不一定等得到 ResizeObserver 的第一次回调；这时排版已经完成，量一次几乎不花时间。之后换组合重新挂上时只靠 ResizeObserver，
 * 免得在提交阶段强制排版整个比较结果。首页双品牌比较在延后渲染的区块里，不要打开（会强制排版整个区块）。
 */
export function useHeldHeight({ measureOnMount = false }: { measureOnMount?: boolean } = {}) {
  const height = useRef(0);
  const mounted = useRef(false);
  const measure = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      if (measureOnMount && !mounted.current) height.current = el.getBoundingClientRect().height || height.current;
      mounted.current = true;
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver((entries) => {
        // 量 border-box 高度；元素被移除或隐藏时是 0，这时保留上一次的高度
        const size = entries[0]?.borderBoxSize?.[0]?.blockSize;
        if (size) height.current = size;
      });
      observer.observe(el);
      return () => observer.disconnect();
    },
    [measureOnMount],
  );
  const hold = useCallback((el: HTMLElement | null) => {
    if (el && height.current > 0) el.style.minHeight = `${height.current}px`;
  }, []);
  return { measure, hold };
}

/**
 * 按需载入的资料还没到、或没有载入成功时的占位卡片（审计 PF-01），供客户端组件使用。
 *  - 载入中：显示「正在载入…」，不显示任何旧值或估计值；
 *  - 失败：按缺数据处理，写「暂无可核实数据」，说明是哪份资料没有载入成功，给一个「重试」按钮。
 * what 写成「…的资料」「套餐资料」这样的名词短语；detail 是失败时补充的一句说明，可省略。
 * 读屏播报（审计 A-4）：卡片是载入时才插进页面的，插入时自带文字的播报区不一定会被读出来。
 * 页面上有常驻的状态区时传 announce={false}，卡片只做显示，由状态区播报 dataLoadMessage 那一句，免得读两遍；
 * 不传时卡片自己播报（载入中 role="status"，失败 role="alert"）。卡片不加 aria-busy：它在变回非忙碌之前就被移除，播报会被一直压着。
 */
export function DataLoadState({
  status,
  what,
  detail,
  onRetry,
  announce = true,
}: {
  status: LoadStatus;
  what: string;
  detail?: string;
  onRetry?: () => void;
  announce?: boolean;
}) {
  if (status === "loading") {
    return (
      <div className="card min-h-40 px-6 py-10 text-center" role={announce ? "status" : undefined} aria-live={announce ? "polite" : undefined}>
        <p className="text-sm text-muted">{dataLoadMessage("loading", what)}</p>
      </div>
    );
  }
  return (
    <div className="card px-6 py-10 text-center" role={announce ? "alert" : undefined}>
      <p className="no-data">{NO_DATA_LABEL}</p>
      <p className="mt-2 text-sm text-muted">{dataLoadMessage("error", what, detail)}</p>
      {onRetry ? (
        <button type="button" className="btn-secondary btn-sm mt-4" onClick={onRetry}>
          重试
        </button>
      ) : null}
    </div>
  );
}
