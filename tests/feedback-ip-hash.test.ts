/**
 * 读者反馈的 IP 哈希（审计 SC-03）：原来是「公开的默认盐 + SHA-256」，枚举 IPv4 就能还原原始 IP。
 * 现在是 HMAC-SHA256：密钥来自 FEEDBACK_IP_SALT（至少 32 个字符）；没有设置或太短时用本进程随机生成、只在内存里的密钥，
 * 生产环境提示一次（提示里不出现任何值）。隐私政策 /privacy/ 按这个实现写。
 * 运行：npx tsx --test tests/feedback-ip-hash.test.ts
 */
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { describe, it, mock } from "node:test";

import { hashIp, IP_HASH_KEY_MIN_LENGTH } from "../lib/feedback-store";

const IP = "203.0.113.9";
const hmac = (key: string, ip: string) => createHmac("sha256", key).update(ip).digest("hex").slice(0, 24);

/** 临时改环境变量，用完恢复 */
function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T): T {
  const env = process.env as Record<string, string | undefined>;
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, env[k]]));
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
  }
}

describe("hashIp：HMAC-SHA256", () => {
  it("FEEDBACK_IP_SALT 够长时用它做 HMAC 密钥，取前 24 位；与原来的「默认盐 + SHA-256」不同", () => {
    const salt = "s".repeat(IP_HASH_KEY_MIN_LENGTH) + "-fixture";
    withEnv({ FEEDBACK_IP_SALT: salt }, () => {
      const h = hashIp(IP);
      assert.equal(h, hmac(salt, IP));
      assert.equal(h.length, 24);
      assert.notEqual(h, createHash("sha256").update(`jichangbijiao:${IP}`).digest("hex").slice(0, 24));
      assert.notEqual(hashIp("203.0.113.10"), h);
    });
  });

  it("没有设置或太短时用本进程的随机密钥：同一进程里结果稳定；生产环境只提示一次，提示里没有任何值", () => {
    const warn = mock.method(console, "warn", () => {});
    try {
      withEnv({ NODE_ENV: "production", FEEDBACK_IP_SALT: "too-short" }, () => {
        const first = hashIp(IP);
        assert.equal(hashIp(IP), first);
        assert.notEqual(first, hmac("too-short", IP));
        assert.notEqual(first, hmac("jichangbijiao", IP));
        withEnv({ FEEDBACK_IP_SALT: undefined }, () => {
          assert.equal(hashIp(IP), first, "没有设置时用的是同一把进程密钥");
        });
        assert.equal(warn.mock.callCount(), 1);
        const text = warn.mock.calls.map((c) => c.arguments.map(String).join(" ")).join("\n");
        assert.ok(text.includes("FEEDBACK_IP_SALT"), text);
        assert.ok(!text.includes("too-short"), text);
      });
    } finally {
      warn.mock.restore();
    }
  });
});
