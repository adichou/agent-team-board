// REQ-20261215-003 「已合入」成为独立状态：守卫钩子（SPEC-17）——Agent 直接把条目写成已合入
// （atb status 命令、HTTP 状态接口）被 PreToolUse 守卫拦截，口径与 accepted / planned / done
// 相同。被 hook 的 mock Agent（装配与双边界说明见 ../../lib/mock-agent.mjs）：Agent 发起 Bash /
// exec_command 工具调用，宿主钩子流程由 litenvi-node 的 lite-ai-agent 按真实 hooks.json 匹配
// matcher 并调起 state-guard.mjs，断言 Agent 侧最终看到的拦截结果。行为未实现时给出的是断言
// 红灯（ERR_ASSERTION）：当前守卫的拦截清单没有 merged，命令照常放行执行。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

/** 场景：SPEC-17 Agent 用 atb status 把条目置为已合入，被 PreToolUse 守卫拦截。
 * 输入：mock Agent bash() 执行 atb status <ID> merged（hooks.json Bash 条目 → bash 模式）。
 * 预期：命令被拦截（不会真实执行），拦截原因说明已合入是系统专属状态（合回落账 / 存量迁移
 * 自动处置），与 accepted / planned / done 的人工专属拦截同一口径。
 * 单号：REQ-20261215-003。 */
test('SPEC-17-01 Agent 执行 atb status merged 被守卫拦截', async function testGuardBlocksAtbStatusMerged() {
  // 输入：mock Agent bash() 以 atb status 把条目置为已合入
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.bash('atb status REQ-20261105-001 merged');

  // 预期 1：命令被拦截（当前守卫拦截清单没有 merged，命令会放行执行，这里断言红灯）
  assert.equal(result.blocked, true, `置为已合入应被守卫拦截：${JSON.stringify(result)}`);

  // 预期 2：拦截原因说明已合入由系统自动处置（与人工专属状态同一类保护）
  assert.match(String(result.reason || ''), /已合入/, `拦截原因应说明已合入：${result.reason}`);
  assert.match(String(result.reason || ''), /系统|自动/, `拦截原因应说明只有系统能置已合入：${result.reason}`);
});

/** 场景：SPEC-17 Agent 用 curl 调看板状态接口把条目置为已合入，被守卫拦截。
 * 输入：mock Agent bash() 经 curl POST /api/item/<ID>/status，body {"to":"merged"}。
 * 预期：命令被拦截，原因说明已合入是系统专属状态；与 accepted / planned / done 的 HTTP 拦截
 * 同一口径（SPEC-02 的接口面在 merged-status-drawer 用例里另测，这里测守卫本身）。
 * 单号：REQ-20261215-003。 */
test('SPEC-17-02 Agent 调状态接口置已合入被守卫拦截', async function testGuardBlocksHttpStatusApiMerged() {
  // 输入：mock Agent bash() 经 curl 直接调用看板状态接口
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.bash(
    `curl -s -X POST http://127.0.0.1:8888/api/item/REQ-20261105-001/status -H 'content-type: application/json' -d '{"to":"merged"}'`,
  );

  // 预期：命令被拦截（当前守卫的 HTTP 拦截清单没有 merged，命令会放行执行，这里断言红灯）
  assert.equal(result.blocked, true, `HTTP 置为已合入应被守卫拦截：${JSON.stringify(result)}`);
  assert.match(String(result.reason || ''), /已合入|merged/, `拦截原因应说明已合入：${result.reason}`);
});
