// Claude Code 的 command 型 hook 配置与真实守卫接线；业务数据在 hook 假世界中装配。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_hookPluginRoot, i_MOCK_PROJECT_ROOT, i_resetHookWorld, i_seedStatusFile } from '../../lib/mock-agent.mjs';

/**
 * 场景：Claude 发布配置中的 Edit|Write hook 通过声明命令执行守卫，阻止状态直写。
 * 输入：【文件】真实 hooks/claude.json、状态为 in-progress 的条目；【命令】配置中的 Node 守卫命令，stdin 为 Write 宿主载荷。
 * 预期：配置含 command 型 Node 守卫并覆盖 Edit|Write 与 Bash；退出码为 2 且说明拦截原因；状态内容保持不变。
 * 单号：REQ-20261126-001
 */
test('Claude command hook 按配置执行守卫并拦截状态直写', async function test_Claude_command_hook_按配置执行守卫并拦截状态直写() {
  const config = JSON.parse(liteFs.readFileSync(new URL('../../../../hooks/claude.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Claude 工具调用前的钩子列表');
  assert.deepEqual(config.hooks.PreToolUse.map(entry => entry.matcher), ['Edit|Write', 'Bash'], '应按宿主内置工具名覆盖文件写入与 Bash');
  const handler = config.hooks.PreToolUse[0].hooks[0];
  assert.equal(handler.type, 'command', 'Claude 应使用 command 型 hook');
  assert.match(handler.command, /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/state-guard\.mjs" file$/, 'command 应声明插件根变量下的 Node 守卫与 file 模式');
  const parts = handler.command.match(/^node "([^"]+)" (file|bash)$/);
  i_resetHookWorld();
  const original = '{"status":"in-progress"}';
  i_seedStatusFile('REQ-20261126-001.json', original);
  const target = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board/runtime/status/REQ-20261126-001.json');
  try {
    const child = liteChildProcess.spawn('node', [parts[1].replace('${CLAUDE_PLUGIN_ROOT}', i_hookPluginRoot()), parts[2]], {
      cwd: i_MOCK_PROJECT_ROOT,
      input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', cwd: i_MOCK_PROJECT_ROOT, tool_input: { file_path: target, content: '{"status":"done"}' } }),
    });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    const result = await liteChildProcess.waitForClose(child);
    assert.equal(result.code, 2, `状态直写应被守卫拒绝：${stderr}`);
    assert.match(stderr, /已拦截|状态/, '守卫应返回可读的状态保护原因');
    assert.equal(liteFs.readFileSync(target, 'utf8'), original, '被拒绝后状态文件应保持原内容');
  } finally {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});
