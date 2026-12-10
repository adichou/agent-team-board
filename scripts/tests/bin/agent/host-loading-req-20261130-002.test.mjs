import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

/**
 * 场景：用已安装的 lite-ai-agent 加载 ATB Agent 测试装配。
 * 输入：【文件】当前安装依赖和 scripts/tests/lib/mock-agent.mjs。
 * 预期：终端安装入口可用，宿主模块可加载，Codex Agent 能查询空看板。
 * 单号：REQ-20261130-002
 */
test('ATB-AGENT-01 已安装的宿主可以加载 ATB Agent 测试装配', async function testAgentFixtureLoads() {
  // 输入：先验证终端入口，从宿主装配故障中区分安装故障。
  liteChildProcess.t_mock();
  liteFs.t_mock({ exclude: [fileURLToPath(new URL('../../../../', import.meta.url))] });
  try {
    t_installNodeCommands();
    const terminal = liteChildProcess.spawn('atb', ['--help'], { env: i_installedAtbEnv(process.env) });
    const terminalResult = await liteChildProcess.waitForClose(terminal);
    // 预期 1：同一安装环境可启动 ATB。
    assert.equal(terminalResult.code, 0, '终端入口应能显示帮助');
    // 预期 2：安装后的宿主应允许 ATB 测试模块正常加载。
    await assert.doesNotReject(import('../../lib/mock-agent.mjs'), '项目实际安装的 litenvi-node 应允许加载 ATB Agent 测试装配');
    const { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } = await import('../../lib/mock-agent.mjs');
    i_resetHookWorld();
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    const result = await agent.run(['list', '--json']);
    // 预期 3：已加载的装配可以从 Agent 入口读取空看板。
    assert.equal(result.code, 0, `atb list 应成功退出：${result.err}`);
    assert.deepEqual(JSON.parse(result.out).items, [], '空看板应返回空条目列表');
  } finally {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});
