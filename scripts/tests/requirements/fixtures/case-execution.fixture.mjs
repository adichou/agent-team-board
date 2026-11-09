// REQ-20261107-001：供页面真实运行的测试源码，复制到明确排除的临时源码目录。
// .fixture.mjs 不被全量测试命令自动发现；断言通过和失败均由实际输入决定。
import { test } from "node:test";
import assert from "node:assert/strict";

// 私有：从测试装配端取得本次计算输入；消息只提供数据，不提供 TAP、退出码或断言结果。
const f_channel = new BroadcastChannel(`atb-case-inputs:${process.cwd()}`);
const f_request = crypto.randomUUID();
const f_inputs = await new Promise(resolve => {
  f_channel.onmessage = function f_receive(event) {
    if (event.data.id === f_request) { f_channel.close(); resolve(event.data); }
  };
  f_channel.postMessage({ type: 'inputs', id: f_request });
});

/**
 * 目标：运行状态机
 * 场景：通过用例（自动），改变计算输入后真实失败。
 * 输入：装配端提供数值 alphaInput，默认 2。
 * 预期：输入 2 时通过，其他使计算结果不为 4 的输入失败。
 * 单号：REQ-20261107-001
 */
test("通过用例α", function passCase() {
  // 输入：每次运行读取当前命令的输入，输出标记用于核对报告确实来自本次执行。
  const input = f_inputs.alphaInput;
  console.log(f_inputs.marker);
  // 预期 1：实际计算结果满足约定，改变输入即可触发真实失败。
  assert.equal(input * 2, 4, "二次运行失败说明");
});

/**
 * 目标：运行状态机
 * 场景：失败用例（自动）。
 * 输入：实际计算 1 + 1，与预期 3 比较。
 * 预期：真实断言失败，运行器输出原始诊断。
 * 单号：REQ-20261107-001
 */
test("失败用例β", function failCase() {
  // 输入：执行实际计算，无预置 TAP 或退出码。
  const actual = 1 + 1;
  // 预期 1：有意设置不匹配的预期以验证失败展示。
  assert.equal(actual, 3, "断言失败说明");
});
