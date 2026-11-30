// ATB 的 Codex 钩子配置守护（hooks/codex.json）。
// 配置读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实配置，内存卷不遮蔽）；
// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL
// 归一为真实路径后按排除目录透传）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** 场景：读取 Codex 发布配置，核对守卫命令声明。
 * 输入：【文件】真实 hooks/codex.json。
 * 预期：配置含 command 型 Node 守卫（插件根下的 state-guard，file 模式）。
 * 单号：BUG-20261117-001（REQ-20261126-004 修订） */
test('Codex hook 配置声明 command 型守卫入口', function test_Codex_hook配置声明command型守卫入口() {
  liteFs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const config = JSON.parse(liteFs.readFileSync(new URL('../../../hooks/codex.json', import.meta.url), 'utf8'));
    assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明 Codex 工具调用前的钩子列表');
    const handler = config.hooks.PreToolUse[0].hooks[0];
    assert.equal(handler.type, 'command', 'Codex 应使用 command 型 hook');
    assert.match(handler.command, /^node "\$PLUGIN_ROOT\/scripts\/state-guard\.mjs" file$/, 'command 应声明插件根下的 Node 守卫与 file 模式');
  } finally { liteFs.t_unmock(); }
});
