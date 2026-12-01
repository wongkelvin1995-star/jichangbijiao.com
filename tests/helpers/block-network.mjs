/**
 * 测试子进程里禁止联网（审计复核 R1-05）。
 * 用法：子进程的环境变量 NODE_OPTIONS 里加上 --import=<本文件的 file:// URL>，在被测脚本之前加载。
 * 加载后 fetch 与 node:http / node:https 的 request、get 都换成直接抛错的函数：
 * 被测脚本一旦想发请求，就以错误退出，请求不会发出去。
 * 抛出的错误以 BLOCKED_MESSAGE 开头，测试据此确认这层拦截真的生效了。
 * node:net 不拦：tsx 的父子进程之间用它通信，拦了脚本就跑不起来。
 */
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";

export const BLOCKED_MESSAGE = "测试里禁止联网";

/** 请求地址，只用于错误信息 */
function describeTarget(input) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  if (input && typeof input === "object") {
    if (typeof input.url === "string") return input.url;
    if (typeof input.href === "string") return input.href;
    if (typeof input.hostname === "string" || typeof input.host === "string") return `${input.hostname ?? input.host}${input.path ?? ""}`;
  }
  return "（地址不明）";
}

function blocked(name) {
  return function blockedRequest(input) {
    throw new Error(`${BLOCKED_MESSAGE}：${name}(${describeTarget(input)}) 已被 tests/helpers/block-network.mjs 拦截`);
  };
}

globalThis.fetch = blocked("fetch");
http.request = blocked("http.request");
http.get = blocked("http.get");
https.request = blocked("https.request");
https.get = blocked("https.get");
// 让 import { request } from "node:https" 这类具名导入也拿到替换后的函数
syncBuiltinESMExports();
