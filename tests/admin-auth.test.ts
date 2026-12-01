/**
 * IndexNow 管理接口的令牌检查（审计 SC-07，站长 2026-11-26 决定）：
 *  - adminTokenProblem：没设置、少于 32 个字符、与公开的 INDEXNOW_KEY 相同时返回原因（端点保持关闭），合格时返回 null；
 *  - bearerTokenMatches：只认 Authorization: Bearer <令牌>，前缀不分大小写，令牌必须完全相同（是前缀、多一个字符都不行），
 *    没有 Bearer 前缀、令牌为空一律不通过。
 * 这里的令牌和密钥都是测试里现编的固定字符串，不是任何真实配置。
 * 运行：npx tsx --test tests/admin-auth.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ADMIN_TOKEN_MIN_LENGTH, adminTokenProblem, bearerTokenMatches } from "../lib/admin-auth";

const KEY = "fixture-key-0001abcd";
/** 64 个十六进制字符：与 32 字节随机数的十六进制写法同样长 */
const TOKEN = "0123456789abcdef".repeat(4);

describe("adminTokenProblem：令牌配置", () => {
  it("最短长度是 32 个字符", () => {
    assert.equal(ADMIN_TOKEN_MIN_LENGTH, 32);
  });

  it("没设置或为空：missing", () => {
    assert.equal(adminTokenProblem(undefined, KEY), "missing");
    assert.equal(adminTokenProblem("", KEY), "missing");
    assert.equal(adminTokenProblem(undefined, undefined), "missing");
  });

  it("少于 32 个字符：too-short；正好 32 个字符可以用", () => {
    assert.equal(adminTokenProblem("a".repeat(31), KEY), "too-short");
    assert.equal(adminTokenProblem("a".repeat(32), KEY), null);
  });

  it("与公开的 IndexNow 密钥相同：same-as-key", () => {
    const longKey = "k".repeat(40);
    assert.equal(adminTokenProblem(longKey, longKey), "same-as-key");
  });

  it("64 个十六进制字符、与密钥不同：null（没有密钥时也一样）", () => {
    assert.equal(adminTokenProblem(TOKEN, KEY), null);
    assert.equal(adminTokenProblem(TOKEN, undefined), null);
  });
});

describe("bearerTokenMatches：Authorization 请求头", () => {
  it("Bearer 加完全相同的令牌：通过", () => {
    assert.equal(bearerTokenMatches(`Bearer ${TOKEN}`, TOKEN), true);
  });

  it("前缀不分大小写，前后多余的空格或制表符不影响", () => {
    assert.equal(bearerTokenMatches(`bearer ${TOKEN}`, TOKEN), true);
    assert.equal(bearerTokenMatches(`BEARER ${TOKEN}`, TOKEN), true);
    assert.equal(bearerTokenMatches(`Bearer ${TOKEN}   `, TOKEN), true);
    assert.equal(bearerTokenMatches(`Bearer  \t${TOKEN}`, TOKEN), true);
  });

  it("令牌不对：不通过", () => {
    assert.equal(bearerTokenMatches(`Bearer ${"f".repeat(64)}`, TOKEN), false);
  });

  it("只给了令牌的前一部分，或者多一个字符：不通过", () => {
    assert.equal(bearerTokenMatches(`Bearer ${TOKEN.slice(0, -1)}`, TOKEN), false);
    assert.equal(bearerTokenMatches(`Bearer ${TOKEN.slice(0, 32)}`, TOKEN), false);
    assert.equal(bearerTokenMatches(`Bearer ${TOKEN}0`, TOKEN), false);
  });

  it("没有 Bearer 前缀、换了别的认证方式、令牌后面还有别的内容：不通过", () => {
    assert.equal(bearerTokenMatches(TOKEN, TOKEN), false);
    assert.equal(bearerTokenMatches(`Basic ${TOKEN}`, TOKEN), false);
    assert.equal(bearerTokenMatches(`Bearer${TOKEN}`, TOKEN), false);
    assert.equal(bearerTokenMatches(`Bearer ${TOKEN} ${TOKEN}`, TOKEN), false);
  });

  it("请求头为空、null、undefined，或 Bearer 后面没有令牌：不通过", () => {
    assert.equal(bearerTokenMatches("", TOKEN), false);
    assert.equal(bearerTokenMatches(null, TOKEN), false);
    assert.equal(bearerTokenMatches(undefined, TOKEN), false);
    assert.equal(bearerTokenMatches("Bearer ", TOKEN), false);
    assert.equal(bearerTokenMatches("Bearer", TOKEN), false);
  });

  it("期望的令牌是空字符串时，任何请求头都不通过", () => {
    assert.equal(bearerTokenMatches("Bearer ", ""), false);
    assert.equal(bearerTokenMatches("", ""), false);
    assert.equal(bearerTokenMatches(null, ""), false);
  });
});
