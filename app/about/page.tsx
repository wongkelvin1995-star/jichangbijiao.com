import type { Metadata } from "next";

import { ABOUT_TEXT, AboutSection } from "@/components/about/AboutSection";
import { AuthorProfileCard } from "@/components/about/AuthorProfileCard";
import { CoreBrandList } from "@/components/about/CoreBrandList";
import { ResearchDirections } from "@/components/about/ResearchDirections";
// 链接只在悬停、聚焦或触摸时预取（审计 PF-02）
import { IntentLink as Link } from "@/components/layout/IntentLink";
import { PageHeader } from "@/components/layout/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import { ABOUT_BRAND_ORDER_LABEL, ANNUAL_MONTHLY_LABEL, buildAboutBrandList } from "@/lib/about-brands";
import { getPublishedGuides } from "@/lib/articles";
import { AUTHOR, EDITORIAL_TEAM_NAME, RESEARCH_DIRECTIONS } from "@/lib/author";
import { getPublishedComparisonEntries } from "@/lib/comparisons";
import { getBrandCardNotes, getPlans, getRealBrands, getSiteStats } from "@/lib/data";
import { NO_DATA_LABEL } from "@/lib/format";
import { getStaticPageLastModified } from "@/lib/page-dates";
import { FIELD_TEST_POLICY } from "@/lib/scoring";
import { aboutPageJsonLd, authorPersonJsonLd, buildMetadata } from "@/lib/seo";
import { CONTACT_EMAIL, SITE_NAME, SITE_NAME_EN, SOCIAL_LINKS } from "@/lib/site";

/** Title 与 Description 是站长 2026-12-01 给出的原文，不改写 */
const SEO = {
  title: "关于机场比较｜作者凯文、机场价格研究与数据比较实验室",
  description: "了解机场比较Airport Compare Lab及作者凯文的内容理念、机场品牌研究、套餐价格比较、节点性能分析、网络技术教程及消费者选购指南。",
  path: "/about/",
};

export const metadata: Metadata = buildMetadata(SEO);

/**
 * 关于我们（站长 2026-12-01 的「关于我们及作者编辑档案专项升级」）。
 * 指南与对比文章署「凯文 Kevin」，作者档案在本页的 #author；品牌档案页仍由「机场比较编辑部」署名。
 * 本页原有的说法（编辑原则、编辑流程、盈利方式、不做什么、纠错入口、「本站暂不提供实测截图」）都保留，只改成访客读得懂的写法，
 * 不做新的承诺（例如回复时限）。页面上的数字（品牌数、套餐数、文章数、价格）全部现算，不写死。
 * 页面日期与 sitemap 的 lastmod 用同一个函数（审计 TS-05、TS-10）。
 */
export default function AboutPage() {
  const modified = getStaticPageLastModified(SEO.path);
  // 只列出已经有地址的社群入口（url 为 null 的不渲染，与页头一致）
  const socials = SOCIAL_LINKS.filter((s): s is typeof s & { url: string } => Boolean(s.url));
  const stats = getSiteStats();
  const guideCount = getPublishedGuides().length;
  const comparisonCount = getPublishedComparisonEntries().length;
  const brandRows = buildAboutBrandList(getRealBrands(), getPlans(), getBrandCardNotes);
  const coreRows = brandRows.filter((r) => r.core);
  const affiliateCount = brandRows.filter((r) => r.affiliate).length;
  const coreAffiliateCount = coreRows.filter((r) => r.affiliate).length;

  const tiles: { label: string; value: number; note: string; href: string; linkLabel: string }[] = [
    { label: "已发布的品牌档案", value: stats.brands, note: "逐项标注来源与核实日期", href: "/brands/", linkLabel: "品牌百科" },
    { label: "已核实的套餐", value: stats.verifiedPlans, note: "实际付款金额与流量", href: "/pricing/", linkLabel: "价格比较" },
    { label: "选购指南与教程", value: guideCount, note: `作者：${AUTHOR.displayName}`, href: "/guides/", linkLabel: "选购指南" },
    { label: "品牌对比文章", value: comparisonCount, note: "两家品牌逐项对比", href: "/articles/", linkLabel: "对比文章" },
  ];

  return (
    <>
      <JsonLd data={[aboutPageJsonLd({ ...SEO, modifiedTime: modified }), authorPersonJsonLd()]} />
      <PageHeader
        breadcrumbs={[{ name: "关于我们", path: "/about/" }]}
        kicker="About · 数据比较实验室"
        title={`关于${SITE_NAME} · ${SITE_NAME_EN}`}
        description="机场品牌横向比较、透明价格分析、网络性能研究与消费者选购指南。"
      />

      <div className="container-x space-y-6 pb-16 lg:space-y-8">
        {/* 01 网站介绍 */}
        <AboutSection id="intro" kicker="01 · 网站介绍" title={`${SITE_NAME}是什么`}>
          <div className={`max-w-4xl space-y-3 ${ABOUT_TEXT}`}>
            <p>
              {SITE_NAME}（{SITE_NAME_EN}）是一个面向中文用户的机场套餐比较、品牌研究、节点性能分析、性价比研究与使用指南平台。
            </p>
            <p>我们通过结构化品牌资料、价格筛选工具、横向比较系统及实用技术教程，帮助用户根据预算、流量需求、设备环境与服务条件，选择适合自己的网络连接方案。</p>
            {/* 审计 KW-06：解释站名里的「机场」 */}
            <p className="text-muted">
              站名里的“机场”是中文用户对订阅制代理服务的俗称，与航空机场无关；英文名 {SITE_NAME_EN} 里的 Airport 也是这个意思。我们把网站当作一间数据比较实验室来做：先整理可核对的资料，再给出比较工具和说明，而不是罗列宣传语的榜单。
            </p>
          </div>
        </AboutSection>

        {/* 02 作者档案：文章署名的链接跳到这里 */}
        <AuthorProfileCard />

        {/* 03 核心数据与研究方向 */}
        <AboutSection
          id="research"
          kicker="03 · 核心数据与研究方向"
          title="核心数据与研究方向"
          lead={`下面的数字按当前资料现算；${RESEARCH_DIRECTIONS.length} 个研究方向各自链接到站内对应的栏目或文章。`}
        >
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="stat-tile">
                <dt>{t.label}</dt>
                <dd>
                  {t.value}
                  <span className="mt-1 block text-xs leading-5 font-normal tracking-normal text-muted">
                    {t.note} ·{" "}
                    <Link href={t.href} className="link-inline">
                      {t.linkLabel}
                    </Link>
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-6">
            <ResearchDirections />
          </div>
        </AboutSection>

        {/* 04 我们做什么 / 不做什么 */}
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          <AboutSection id="what-we-do" kicker="04 · 我们做什么" title="我们做什么">
            <ul className={`list-disc space-y-2.5 pl-5 marker:text-primary ${ABOUT_TEXT}`}>
              <li>整理机场品牌的套餐、价格、流量、设备限制、客户端支持与服务信息，逐条标注来源与核实日期。</li>
              <li>提供筛选、双品牌比较与价格表等工具，让你用自己的预算和用量做判断。</li>
              <li>撰写原创分析与教程：价格策略、每 GB 成本、线路区别、晚高峰测量、客户端配置等。</li>
              <li>
                {FIELD_TEST_POLICY.paused
                  ? `节点测速方面，目前提供指标说明与读图方法；收录的测速记录都标明由谁提供、本站是否复测。${FIELD_TEST_POLICY.statement}，这部分目前暂停公开。`
                  : "在固定测试环境下记录分地区节点测速，公开测试网络、工具、时段与凭证。"}
              </li>
            </ul>
          </AboutSection>
          <AboutSection id="what-we-do-not" kicker="边界" title="我们不做什么">
            <ul className={`list-disc space-y-2.5 pl-5 marker:text-primary ${ABOUT_TEXT}`}>
              <li>不提供任何网络服务，也不代为购买或转售套餐。</li>
              <li>不承诺任何服务的可用性、速度或合规性；请遵守所在地法律法规。</li>
              <li>
                不收集超出反馈审核所需的个人信息，详见<Link href="/privacy/" className="link-inline">隐私政策</Link>。
              </li>
            </ul>
          </AboutSection>
        </div>

        {/* 05 比较与评估方法 */}
        <AboutSection
          id="methods"
          kicker="05 · 比较与评估方法"
          title="比较与评估方法"
          lead={
            <>
              完整规则写在<Link href="/methodology/" className="link-inline">评分方法与数据透明度</Link>，这里是摘要。
            </>
          }
        >
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { t: "录入资料", d: `品牌与套餐资料核对后再录入，逐条标注来源与核实日期；没有可核实来源的项目留空，页面显示「${NO_DATA_LABEL}」。` },
              { t: "撰写与核对", d: "指南与对比文章里的价格、流量和每 GB 成本，发布前逐项与资料核对。" },
              { t: "记录修改", d: "数据或正文有实质修改时写进更新记录，并列出受影响的页面。" },
              { t: "处理纠错", d: "读者可以用页面底部的反馈表单或邮箱提交纠错；核实属实后更新资料，并在更新记录里留下记录。" },
            ].map((s, i) => (
              <li key={s.t} className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
                <p className="tnum text-xs font-semibold tracking-[0.18em] text-primary" aria-hidden="true">
                  步骤 {i + 1}
                </p>
                <h3 className="mt-2 text-base font-semibold text-text">{s.t}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className={`mt-6 max-w-4xl space-y-3 ${ABOUT_TEXT}`}>
            <p>
              <strong className="font-semibold text-text">价格怎么比。</strong>
              价格表按付款周期分开列出实际付款金额。年付、多年付的“月均”只是换算值，页面会同时写出一次要付的金额，不把它当作月付价格。
            </p>
            <p>
              <strong className="font-semibold text-text">排名怎么来。</strong>
              按数据排出的名次只在<Link href="/ranking/" className="link-inline">机场排行榜</Link>
              ：综合分暂不计算期间，使用「资料面排名」，它只读月付套餐标价与订阅链接政策，不含实测，也不是综合分。赞助、推广链接、优惠码与收录顺序都不参与计分。
            </p>
            <p>
              <strong className="font-semibold text-text">节点测速。</strong>
              {FIELD_TEST_POLICY.paused
                ? `节点测速按固定测试环境、分地区记录的方法设计，要求公开测试网络、工具、时段与凭证。${FIELD_TEST_POLICY.statement}，这部分目前暂停公开，恢复后按评分方法页的规则执行。`
                : "在固定测试环境下记录分地区节点测速，公开测试网络、工具、时段与凭证。"}
            </p>
          </div>
        </AboutSection>

        {/* 06 编辑原则 */}
        <AboutSection id="principles" kicker="06 · 编辑原则" title="编辑原则">
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <li className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <h3 className="text-base font-semibold text-text">没有证据，不虚构数据</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                未能核实的价格、官网、速度、服务承诺与解锁情况，页面统一显示“{NO_DATA_LABEL}”，不用估算值或宣传语代替。
              </p>
            </li>
            <li className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <h3 className="text-base font-semibold text-text">内容有可靠依据后再发布</h3>
              <p className="mt-2 text-sm leading-6 text-muted">还缺少可靠资料的品牌比较先不公开，等资料核对完成再发布，不发布凭空得出的结论。</p>
            </li>
            <li className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <h3 className="text-base font-semibold text-text">推广关系透明披露</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                评分只读取品牌与套餐资料，不读取赞助或推广信息；赞助位与推广链接都有明确标识，并在
                <Link href="/disclosure/" className="link-inline">商业推广声明</Link>里列出。
              </p>
            </li>
            <li className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <h3 className="text-base font-semibold text-text">不生成虚假用户评价</h3>
              <p className="mt-2 text-sm leading-6 text-muted">读者反馈全部来自真实提交并经人工审核，本站不代写、不生成任何评论。</p>
            </li>
            <li className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <h3 className="text-base font-semibold text-text">重要数据与更新记录可追溯</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                所有实质更新都记在<Link href="/updates/" className="link-inline">更新记录</Link>，方法说明公开于
                <Link href="/methodology/" className="link-inline">评分方法与数据透明度</Link>。
              </p>
            </li>
            <li className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <h3 className="text-base font-semibold text-text">编辑顺序与数据排名分开</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                由编辑指定的展示顺序会明确写出来，不说成评分模型算出的名次；按数据排出的名次只在
                <Link href="/ranking/" className="link-inline">机场排行榜</Link>。
              </p>
            </li>
          </ol>
          <p className="mt-5 max-w-4xl text-sm leading-7 text-muted">
            <strong className="font-semibold text-text">谁对内容负责。</strong>
            指南与对比文章署名 {AUTHOR.displayName}，由他负责撰写或编辑；品牌档案页是资料整理页，以「{EDITORIAL_TEAM_NAME}」署名。
          </p>
        </AboutSection>

        {/* 07 核心关注品牌 */}
        <AboutSection
          id="brands"
          kicker="07 · 核心关注品牌"
          title="核心关注品牌"
          lead={
            <>
              <strong className="font-semibold text-text">{ABOUT_BRAND_ORDER_LABEL}。</strong>
              下面的先后由编辑人工指定，没有经过评分模型计算，也不代表速度或稳定性的高低；按数据排出的名次请看
              <Link href="/ranking/" className="link-inline">机场排行榜</Link>。价格一栏是「{ANNUAL_MONTHLY_LABEL}」：取该品牌已核实的最低年付套餐，用年付金额除以 12
              得出，需要一次付清全年费用，不是月付价格；月付等其他周期见各品牌档案与<Link href="/pricing/" className="link-inline">价格比较</Link>。
            </>
          }
        >
          <CoreBrandList rows={brandRows} />
        </AboutSection>

        {/* 08 商业关系说明 */}
        <AboutSection id="business" kicker="08 · 商业关系说明" title="商业关系说明">
          <div className={`max-w-4xl space-y-3 ${ABOUT_TEXT}`}>
            <p>
              平台允许通过真实的合作链接或赞助位获得收入，但所有商业关系都会在<Link href="/disclosure/" className="link-inline">商业推广声明</Link>
              中披露，且不会改变客观数据、评分与排序。缺少有效链接的品牌不会展示购买入口。
            </p>
            <p>
              {affiliateCount > 0
                ? `目前已发布的 ${brandRows.length} 家品牌里，有 ${affiliateCount} 家的购买入口是联盟推广链接（上面编辑指定展示的 ${coreRows.length} 家里有 ${coreAffiliateCount} 家）：通过这些链接购买，本站可能获得返佣。推广链接的按钮都注明“推广链接”。`
                : "目前已发布的品牌里没有联盟推广链接。"}
            </p>
            <p>上面「核心关注品牌」的展示顺序由编辑指定。它不影响价格排序、筛选结果、品牌比较和排行榜，这些都只按数据计算。</p>
          </div>
        </AboutSection>

        {/* 09 相关指南及内容纠错 */}
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          <AboutSection id="related" kicker="09 · 相关指南" title="相关指南与说明">
            <ul className={`list-disc space-y-2.5 pl-5 marker:text-primary ${ABOUT_TEXT}`}>
              <li>
                <Link href="/guides/" className="link-inline">选购指南</Link>：原创分析、教程与知识库
              </li>
              <li>
                <Link href="/articles/" className="link-inline">对比文章</Link>：两家品牌的逐项对比
              </li>
              <li>
                <Link href="/methodology/" className="link-inline">评分方法与数据透明度</Link>：数据规则与评分方法
              </li>
              <li>
                <Link href="/updates/" className="link-inline">更新记录</Link>：每次实质修改
              </li>
              <li>
                <Link href="/disclosure/" className="link-inline">商业推广声明</Link>：当前的商业关系
              </li>
            </ul>
          </AboutSection>
          <AboutSection id="corrections" kicker="纠错" title="联系与内容纠错">
            <div className={`space-y-3 ${ABOUT_TEXT}`}>
              <p>
                发现数据错误或希望补充资料，请通过<Link href="/contact/" className="link-inline">联系方式</Link>页面提交，附上官网链接与截图日期。纠错经核实后会更新数据并记录。
              </p>
              <ul className="list-disc space-y-2 pl-5 marker:text-primary">
                <li>
                  邮箱：
                  <a href={`mailto:${CONTACT_EMAIL}`} className="link-inline break-all">
                    {CONTACT_EMAIL}
                  </a>
                  （纠错、资料提交与商务合作）
                </li>
                {socials.map((s) => (
                  <li key={s.id}>
                    {s.label}：
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="link-inline break-all">
                      {s.url}
                    </a>
                    （读者交流）
                  </li>
                ))}
              </ul>
            </div>
          </AboutSection>
        </div>
      </div>
    </>
  );
}
