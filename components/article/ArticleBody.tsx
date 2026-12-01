import { MDXRemote } from "next-mdx-remote/rsc";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";

import { mdxComponents } from "./mdx-components";

/**
 * 服务端渲染 MDX 正文（输出为静态 HTML，可被抓取）。
 * 内容来自仓库内的第一方 MDX 文件（非用户输入），因此允许 JSX 属性表达式（blockJS: false），
 * 但仍阻止危险调用（blockDangerousJS 默认开启）。
 */
export function ArticleBody({ source }: { source: string }) {
  return (
    <div className="prose-article">
      <MDXRemote
        source={source}
        components={mdxComponents}
        options={{
          blockJS: false,
          mdxOptions: {
            remarkPlugins: [remarkGfm],
            rehypePlugins: [rehypeSlug],
          },
        }}
      />
    </div>
  );
}
