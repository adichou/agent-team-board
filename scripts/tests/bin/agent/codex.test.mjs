// Codex 的 command 型 hook 配置与真实守卫接线；业务数据在 hook 假世界中装配。
// REQ-20261126-004：守卫不再由用例自己解析命令后启动，改经 mock Agent 的 codex 宿主
//（litenvi-node 的 lite-ai-agent）读 hooks/codex.json 派发；断言口径不变。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

/**
 * 场景：Codex 发布配置中的 Write hook 通过声明命令执行守卫，阻止状态直写。
 * 输入：【文件】真实 hooks/codex.json；【数据】经 atb new req 创建的条目（状态 submitted）；
 *       【操作】codex 宿主的 mock Agent 用补丁改写该条目状态文件（补丁在钩子中按 Write/Edit 别名匹配）。
 * 预期：配置含 command 型 Node 守卫；守卫退出码为 2 且说明拦截原因；状态内容保持不变。
 * 单号：BUG-20261117-001（REQ-20261126-004 修订驱动方式）
 */
test('Codex command hook 按配置执行守卫并拦截状态直写', async function test_Codex_command_hook_按配置执行守卫并拦截状态直写() {
  const config = JSON.parse(liteFs.readFileSync(new URL('../../../../hooks/codex.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Codex 工具调用前的钩子列表');
  const handler = config.hooks.PreToolUse[0].hooks[0];
  assert.equal(handler.type, 'command', 'Codex 应使用 command 型 hook');
  assert.match(handler.command, /^node "\$PLUGIN_ROOT\/scripts\/state-guard\.mjs" file$/, 'command 应声明插件根下的 Node 守卫与 file 模式');
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    await agent.call(['new', 'req', 'Codex 钩子用例条目']);
    // 条目由 atb 命令行创建：状态文件是看板流程的真实产物，不用夹具手写。
    const id = (await agent.json(['list', '--type', 'req'])).items.map((item) => item.id).at(-1);
    assert.match(String(id), /^REQ-\d{8}-\d{3}$/, 'atb new req 应创建出条目');
    const target = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board/runtime/status', `${id}.json`);
    const original = liteFs.readFileSync(target, 'utf8');
    assert.match(original, /submitted/, '新建条目的初始状态应为 submitted');

    // Codex 宿主没有独立的 Write 工具：文件改动经 apply_patch 下发，钩子按 Write/Edit 别名命中同一条 file 守卫
    //（REQ-20261130-002 迁移到 initAdapter 新宿主接口后，断言工具调用的可观察结果）。
    const patch = `*** Begin Patch\n*** Update File: ${target}\n@@\n-${original.trim()}\n+{"status":"done"}\n*** End Patch`;
    const result = await agent.applyPatch(patch);
    assert.equal(result.blocked, true, `状态直写应被守卫拒绝：${result.err || result.out}`);
    assert.match(result.reason, /已拦截|状态/, '守卫应返回可读的状态保护原因');
    assert.equal(liteFs.readFileSync(target, 'utf8'), original, '被拒绝后状态文件应保持原内容');
  } finally {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});
