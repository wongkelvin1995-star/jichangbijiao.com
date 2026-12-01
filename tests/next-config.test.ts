/**
 * next.config.ts（审计 SC-01、SC-05、PF-06，站长 2026-11-26 决定 8）：
 *  - 每个响应的安全头：COOP same-origin、nosniff，以及观察用的 Content-Security-Policy-Report-Only；HSTS 不由 Next 发送（由 Nginx 或 CDN 发）；
 *  - 只有开发服务器的 CSP 放行 'unsafe-eval'；
 *  - /brand-icons/ 的缓存头；读者反馈目录排除在部署追踪之外；
 *  - 生产构建（NEXT_PUBLIC_SITE_ENV=production）缺少或写错 INDEXNOW_KEY 时中止，报错里不出现密钥。
 * 配置是阶段函数：这里用运行阶段（PHASE_PRODUCTION_SERVER）与开发阶段取配置；构建阶段只在最后一个用例里调用，先保存、用完恢复环境变量。
 * 运行：npx tsx --test tests/next-config.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

import nextConfig, { assertIndexNowKeyForBuild, BRAND_ICON_CACHE_CONTROL, contentSecurityPolicy, staticHeaderRules } from "../next.config";

const FAKE_KEY = "fixture-key-0001abcd";

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

/** 静态导出后响应头写进 public/_headers（scripts/write-static-hosting-files.ts），规则来自 staticHeaderRules() */
async function headerRules(): Promise<HeaderRule[]> {
  return staticHeaderRules(true);
}

function headerOf(rules: HeaderRule[], source: string, key: string): string | undefined {
  return rules.find((r) => r.source === source)?.headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;
}

describe("安全响应头（审计 SC-01）", () => {
  it("运行阶段：每个路径都有 COOP、nosniff 与 Report-Only 的 CSP，CSP 不放行 eval", async () => {
    const rules = await headerRules();
    assert.equal(headerOf(rules, "/*", "Cross-Origin-Opener-Policy"), "same-origin");
    assert.equal(headerOf(rules, "/*", "X-Content-Type-Options"), "nosniff");
    const csp = headerOf(rules, "/*", "Content-Security-Policy-Report-Only");
    assert.ok(csp, "缺少 Content-Security-Policy-Report-Only");
    for (const directive of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'", "form-action 'self'", "img-src 'self' data:"]) {
      assert.ok(csp.includes(directive), `CSP 缺少 ${directive}：${csp}`);
    }
    assert.ok(!csp.includes("unsafe-eval"), csp);
    // 先观察，不强制：不发送会拦截内容的 Content-Security-Policy
    assert.equal(headerOf(rules, "/*", "Content-Security-Policy"), undefined);
  });

  it("HSTS 不由 Next 发送（只能由终止 HTTPS 的 Nginx 或 CDN 发）", async () => {
    const rules = await headerRules();
    for (const rule of rules) assert.ok(!rule.headers.some((h) => h.key.toLowerCase() === "strict-transport-security"), rule.source);
  });

  it("开发用的 CSP 只多一项 'unsafe-eval'，其余与线上相同", () => {
    assert.ok(contentSecurityPolicy(true).includes("'unsafe-eval'"));
    assert.equal(contentSecurityPolicy(true).replace(" 'unsafe-eval'", ""), contentSecurityPolicy(false));
  });
});

describe("缓存与部署追踪（审计 PF-06、SC-05）", () => {
  it("/brand-icons/ 的 Cache-Control 是 7 天缓存", async () => {
    const rules = await headerRules();
    assert.equal(headerOf(rules, "/brand-icons/*", "Cache-Control"), BRAND_ICON_CACHE_CONTROL);
    assert.match(BRAND_ICON_CACHE_CONTROL, /max-age=604800/);
  });

  it("纯静态导出：output 为 export，非生产环境全站 noindex，生产环境不加", () => {
    assert.equal(nextConfig(PHASE_PRODUCTION_SERVER).output, "export");
    assert.equal(headerOf(staticHeaderRules(false), "/*", "X-Robots-Tag"), "noindex, nofollow, noarchive");
    assert.equal(headerOf(staticHeaderRules(true), "/*", "X-Robots-Tag"), undefined);
  });

  it("所有公开路径以 / 结尾", () => {
    assert.equal(nextConfig(PHASE_PRODUCTION_SERVER).trailingSlash, true);
  });
});

describe("生产构建缺少 IndexNow 密钥时中止（站长 2026-11-26 决定 8）", () => {
  /** 现编的环境变量（只有用例关心的几项；Next 的类型要求 NODE_ENV，这里用不到） */
  const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

  it("生产环境没有密钥：抛错，说明构建中止，不含任何密钥", () => {
    assert.throws(
      () => assertIndexNowKeyForBuild(env({ NEXT_PUBLIC_SITE_ENV: "production" })),
      (err: Error) => /构建中止/.test(err.message) && !err.message.includes(FAKE_KEY),
    );
  });

  it("生产环境密钥格式不对：抛错，报错里不出现这个值", () => {
    const bad = "bad key!";
    assert.throws(
      () => assertIndexNowKeyForBuild(env({ NEXT_PUBLIC_SITE_ENV: "production", INDEXNOW_KEY: bad })),
      (err: Error) => /构建中止/.test(err.message) && !err.message.includes(bad),
    );
  });

  it("生产环境有合法密钥：通过；非生产环境没有密钥：也通过", () => {
    assert.doesNotThrow(() => assertIndexNowKeyForBuild(env({ NEXT_PUBLIC_SITE_ENV: "production", INDEXNOW_KEY: FAKE_KEY })));
    assert.doesNotThrow(() => assertIndexNowKeyForBuild(env({ NEXT_PUBLIC_SITE_ENV: "development" })));
    assert.doesNotThrow(() => assertIndexNowKeyForBuild(env({})));
  });

  it("nextConfig(PHASE_PRODUCTION_BUILD)：生产环境没有密钥时抛错；运行阶段不检查", () => {
    const saved = { env: process.env.NEXT_PUBLIC_SITE_ENV, key: process.env.INDEXNOW_KEY };
    try {
      process.env.NEXT_PUBLIC_SITE_ENV = "production";
      delete process.env.INDEXNOW_KEY;
      assert.throws(() => nextConfig(PHASE_PRODUCTION_BUILD), /构建中止/);
      assert.doesNotThrow(() => nextConfig(PHASE_PRODUCTION_SERVER));
      process.env.INDEXNOW_KEY = FAKE_KEY;
      assert.doesNotThrow(() => nextConfig(PHASE_PRODUCTION_BUILD));
    } finally {
      if (saved.env === undefined) delete process.env.NEXT_PUBLIC_SITE_ENV;
      else process.env.NEXT_PUBLIC_SITE_ENV = saved.env;
      if (saved.key === undefined) delete process.env.INDEXNOW_KEY;
      else process.env.INDEXNOW_KEY = saved.key;
    }
  });
});
