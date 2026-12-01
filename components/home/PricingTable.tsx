import { encodePricingTable } from "@/lib/pricing-table";
import type { PlanView } from "@/lib/view-models";

import { PricingTableClient, type PricingTableOptions } from "./PricingTableClient";

/**
 * 套餐价格表（/pricing/、品牌页「全部套餐」）。这里是服务端外壳：把 PlanView[] 编码成精简数据再交给客户端组件，
 * 传到浏览器的 props 只有品牌表、去重的备注表和每个套餐一个元组（审计 PF-01）。
 * 导出名和原有 props（plans、compact、showBrandFilter）不变，调用方不用改；
 * 可选的 brandLinks={false} 给不想在套餐表里链接到本页的品牌页用，initialRows / revealThreshold 调整卡片排版的分批显示。
 */
export function PricingTable({ plans, ...options }: { plans: PlanView[] } & PricingTableOptions) {
  // 只转交调用方给了的选项，没给的由 PricingTableClient 取默认值，不在页面数据里多写一份
  return <PricingTableClient data={encodePricingTable(plans)} {...options} />;
}
