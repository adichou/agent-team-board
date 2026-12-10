// Codex 的 command 型 hook 按真实配置执行守卫（配置字段断言在 config 分区的 codex.test.mjs）；业务数据在 hook 假世界中装配。
// REQ-20261126-004：守卫不再由用例自己解析命令后启动，改经 mock Agent 的 codex 宿主
//（litenvi-node 的 lite-ai-agent）读 hooks/codex.json 派发；断言口径不变。
// BUG-20261201-010：恢复迁移（REQ-20261130-002）时删掉的「守卫按配置调起一次」直接断言，
// 并补无 apply_patch 条目的控制组——拦截必须由配置条目驱动而非宿主内置。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

const f_REAL_CONFIG = fileURLToPath(new URL('../../../../hooks/codex.json', import.meta.url));

// 私有：调用账本里 state-guard 的 file 模式守卫调用（bash 模式调用来自场景内的 atb 命令，不计数）。
function f_fileGuardCalls() {
  return liteChildProcess.t_calls().filter((call) => call.args.some((arg) => String(arg).includes('state-guard.mjs')) && call.args.at(-1) === 'file');
}

/**
 * 场景：Codex 发布配置中的 Write hook 通过声明命令执行守卫，阻止状态直写。
 * 输入：【文件】真实 hooks/codex.json（由 codex 宿主读取，配置字段断言见 config 分区 codex.test.mjs）；【数据】经 atb new req 创建的条目（状态 submitted）；
 *       【操作】codex 宿主的 mock Agent 用补丁改写该条目状态文件（补丁在钩子中按 Write/Edit 别名匹配）。
 * 预期：apply_patch 条目恰好调起一次 file 模式守卫（BUG-20261201-010 恢复的直接断言）；
 *       守卫拒绝（调用账本不记录退出码，拒绝经 blocked 与可读原因表达）且状态内容保持不变。
 * 单号：BUG-20261117-001（REQ-20261126-004 修订驱动方式；BUG-20261201-010 恢复守卫调用断言）
 */
test('Codex command hook 按配置执行守卫并拦截状态直写', async function test_Codex_command_hook_按配置执行守卫并拦截状态直写() {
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
    const fileGuardsBefore = f_fileGuardCalls().length;
    const patch = `*** Begin Patch\n*** Update File: ${target}\n@@\n-${original.trim()}\n+{"status":"done"}\n*** End Patch`;
    const result = await agent.applyPatch(patch);
    // 直接断言「按配置执行守卫」：拦截来自 hooks/codex.json 的 apply_patch 条目恰好调起的一次
    // file 模式守卫（账本按调用增量与 mode 参数观察；同一次调用重复调起守卫会被发现）。
    const fileGuards = f_fileGuardCalls();
    assert.equal(fileGuards.length - fileGuardsBefore, 1, 'apply_patch 应经 hooks/codex.json 的 apply_patch 条目恰好调起一次 file 模式守卫');
    assert.equal(fileGuards.at(-1).args.at(-1), 'file', '调起的守卫应为 file 模式');
    assert.equal(result.blocked, true, `状态直写应被守卫拒绝：${result.err || result.out}`);
    assert.match(result.reason, /已拦截|状态/, '守卫应返回可读的状态保护原因');
    assert.equal(liteFs.readFileSync(target, 'utf8'), original, '被拒绝后状态文件应保持原内容');
  } finally {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：mock Agent 指向去掉 apply_patch 守卫条目的 codex.json 副本，同一状态文件的补丁不被拦截（控制组）。
 * 输入：【文件】hooks/codex.json 副本——只摘掉 apply_patch 条目，写进内存卷临时路径（不动真实配置，用后清理）；
 *       【数据】经 atb new req 创建的条目（状态 submitted）；【操作】同一 mock Agent 对状态文件发起同样的补丁改写
 *       （新值与主用例相同；状态文件是多行 JSON，补丁上下文按行编码才能真实应用）。
 * 预期：blocked 为 false 且补丁内容真正落盘（独立读回为新值）——证明主用例的拦截由配置条目驱动，宿主没有内置拦截。
 * 单号：BUG-20261201-010（控制组，EXPECT-01）
 */
test('无 apply_patch 守卫条目时补丁不受拦截', async function test_无apply_patch守卫条目时补丁不受拦截() {
  i_resetHookWorld();
  try {
    // 输入：读真实配置 → 摘掉 apply_patch 条目 → 副本写进内存卷临时路径
    const config = JSON.parse(liteFs.readFileSync(f_REAL_CONFIG, 'utf8'));
    const withFileGuard = config.hooks.PreToolUse.filter((entry) => /apply_patch/.test(entry.matcher) || /\^Edit\$\|\^Write\$/.test(entry.matcher));
    assert.ok(withFileGuard.length >= 1, '真实配置应有 file 模式守卫条目（控制组前提）');
    // codex 宿主的 apply_patch 在内部经 Edit/Write 载体施加补丁（探针实测：只摘 apply_patch 条目
    // 时补丁仍被 Edit/Write 条目拦截），控制组须摘掉全部 file 模式条目才能证明「拦截由配置驱动」
    config.hooks.PreToolUse = config.hooks.PreToolUse.filter((entry) => !withFileGuard.includes(entry));
    const configCopy = path.join(i_MOCK_PROJECT_ROOT, 'hooks', 'codex-without-apply-patch.json');
    liteFs.mkdirSync(path.dirname(configCopy), { recursive: true });
    liteFs.writeFileSync(configCopy, JSON.stringify(config, null, 2));

    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex', hooks: configCopy });
    await agent.call(['new', 'req', 'Codex 控制组用例条目']);
    const id = (await agent.json(['list', '--type', 'req'])).items.map((item) => item.id).at(-1);
    assert.match(String(id), /^REQ-\d{8}-\d{3}$/, 'atb new req 应创建出条目');
    const target = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board/runtime/status', `${id}.json`);
    const original = liteFs.readFileSync(target, 'utf8');
    assert.match(original, /submitted/, '新建条目的初始状态应为 submitted');

    // 与主用例同一改写（整份内容换成 {"status":"done"}），上下文按行编码以通过真实应用
    const patch = [
      '*** Begin Patch',
      `*** Update File: ${target}`,
      '@@',
      ...original.trimEnd().split('\n').map((line) => `-${line}`),
      '+{"status":"done"}',
      '*** End Patch',
    ].join('\n');
    const result = await agent.applyPatch(patch);
    assert.equal(result.blocked, false, `无 apply_patch 守卫条目时补丁不应被拦截：${result.reason || result.err || result.out}`);
    assert.equal(liteFs.readFileSync(target, 'utf8').trim(), '{"status":"done"}', '放行后补丁内容应真正落盘');

    // 清理临时配置副本（世界逐例复位，这里按用例口径显式清理）
    liteFs.rmSync(configCopy, { force: true });
  } finally {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});
