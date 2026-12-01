/**
 * 枢纽页上与其他页面主题相近的区块标题（审计 KW-02，站长 2026-11-26 决定 5）：
 * 写成本页语境的说法，不与任何页面的 H1 或 Title 同名。页面与问答都引用这里的常量，改名时一起变。
 * 本文件只有字符串常量，不加载任何模块：页面、问答（lib/faq.ts）与测试都可以直接引用。
 */

/** /compare/ 底部的对比文章区块（原「机场品牌深度对比与原创分析」，与 /articles/ 的 H1 同名） */
export const COMPARE_EDITORIAL_HEADING = "编辑撰写的品牌对比文章";

/** /ranking/ 的评分方法摘要模块（原「评分方法与数据透明度」，与 /methodology/ 的 H1 同名） */
export const RANKING_METHOD_HEADING = "排行榜的计分规则与数据口径";
