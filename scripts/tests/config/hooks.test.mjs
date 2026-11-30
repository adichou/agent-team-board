// ATB 的 ZCode 插件钩子配置守护（hooks/hooks.json）。
// 配置读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实配置，内存卷不遮蔽）；
// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL
// 归一为真实路径后按排除目录透传）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** 场景：读取真实 hooks.json，核对宿主调用守卫所需的类型、命令和参数。
 * 输入：【文件】插件发布的 hooks/hooks.json。
 * 预期：PreToolUse 声明 process handler，经 Node 调用 state-guard 的 file 模式。
 * 单号：BUG-20261117-001 */
test('hook 配置声明真实的 process 守卫入口', function test_hook_配置声明真实的_process_守卫入口() {
  // 真实配置读取经门面完成 mock 装配（排除仓库根透传真实磁盘，内存卷不遮蔽）。
  liteFs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const config = JSON.parse(liteFs.readFileSync(new URL('../../../hooks/hooks.json', import.meta.url), 'utf8'));
    assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明宿主工具调用前的钩子列表');
    const handler = config.hooks.PreToolUse[0].hooks[0];
    assert.equal(handler.type, 'process', 'PreToolUse 应声明进程型 handler');
    assert.equal(handler.command, 'node', '守卫应经 Node 执行');
    assert.deepEqual(handler.args, ['${ZCODE_PLUGIN_ROOT}/scripts/state-guard.mjs', 'file'], '守卫路径与 file 模式必须保持宿主协议');
  } finally { liteFs.t_unmock(); }
});
