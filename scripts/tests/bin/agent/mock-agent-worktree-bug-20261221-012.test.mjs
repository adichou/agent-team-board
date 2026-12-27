import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

/**
 * 场景：条目工作区的依赖由上层存放目录链接提供时，模拟 Agent 能安装并调用 ATB。
 * 输入：标准内存看板装配，执行 atb list --json。
 * 预期：命令成功退出并返回空条目列表。
 * 单号：BUG-20261221-012
 */
test('SC-01 模拟 Agent 在条目工作区可启动 ATB 并读取空看板', async function testMockAgentListsFromWorktree(t) {
  // 输入：使用共享文件模拟装配，走真实 CLI 安装与执行。
  t.after(() => {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  });
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let result;
  // 预期 1：已准备的依赖对安装流程可见，启动不抛错。
  await assert.doesNotReject(async () => {
    result = await agent.run(['list', '--json']);
  }, '标准装配应能解析 ATB 安装所需依赖并启动命令');
  // 预期 2：命令成功且真实读到空看板。
  assert.equal(result.code, 0, `atb list 应成功退出：${result.err || result.out}`);
  assert.deepEqual(JSON.parse(result.out.trim()).items, [], '空看板应返回空条目清单');
});
