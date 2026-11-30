// REQ-20261126-004：mock Agent 的工具调用边界由 litenvi-node 的 lite-ai-agent 驱动——
// 用例只经夹具的公开入口（i_createMockAgent 与各工具方法）发起工具调用，按宿主协议
//（zcode / codex）读真实钩子配置、经虚拟子进程调起真实守卫，断言 Agent 侧看到的可观察结果
//（拦截与否、拦截原因、文件与看板世界的最终事实）以及守卫是否被调起、以什么命令调起。
// 夹具内部的匹配与派发实现、宿主内部的判定对象不在本文件断言范围（黑盒）。
// REQ-20261130-002 修订：lite-ai-agent 改为 initAdapter 新宿主接口后不再暴露「宿主判定结果」对象，
// 原先断言判定对象内部字段（decision、matched、runs 等）的用例改为断言工具调用的可观察结果；
// 守卫的命令、参数与超时改经 lite-child_process 的调用账本观察。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_createMockAgent, i_hookPluginRoot, i_MOCK_PROJECT_ROOT, i_resetHookWorld, i_seedStatusFile } from '../../lib/mock-agent.mjs';

const f_ITEM = 'REQ-20261126-099';
const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', `${f_ITEM}.json`);
const f_ORIGINAL = '{"status":"in-progress"}';
const f_GUARD = path.join(i_hookPluginRoot(), 'scripts', 'state-guard.mjs');

// 私有：归位两道门面（夹具复位时会把文件卷与子进程切到内存世界）。
function f_restore() {
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
}

// 私有：守卫被调起的记录（账本里命令参数含 state-guard.mjs 的调用）。
function f_guardCalls() {
  return liteChildProcess.t_calls().filter((call) => call.args.some((arg) => String(arg).includes('state-guard.mjs')));
}

/** 场景：ZCode 宿主下 Agent 用 Write 直写条目状态文件。
 * 输入：缺省协议的 mock Agent，对 runtime/status 下的状态 JSON 发起 Write。
 * 预期：被拦截且文件内容不变；守卫被调起一次，命令、参数与超时和 hooks.json 的 process 型声明一致。
 * 单号：REQ-20261126-004（REQ-20261130-002 修订断言方式） */
test('ZCode 宿主经 lite-ai-agent 调起守卫并拦截状态直写', async function test_ZCode_宿主经_lite_ai_agent_调起守卫并拦截状态直写() {
  i_resetHookWorld();
  i_seedStatusFile(`${f_ITEM}.json`, f_ORIGINAL);
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    assert.equal(agent.protocol, 'zcode', '未指定协议时应缺省为 zcode 宿主');
    liteChildProcess.t_reset();
    const written = await agent.write(f_STATUS_FILE, '{"status":"done"}');
    assert.equal(written.blocked, true, '直写状态文件应被守卫拦截');
    assert.match(written.reason, /已拦截/, '拦截原因应带守卫的可读说明');
    const guards = f_guardCalls();
    assert.equal(guards.length, 1, 'Write 应命中 Edit|Write 条目并调起一次守卫');
    assert.equal(guards[0].command, 'node', '守卫应经 node 调起');
    assert.deepEqual(guards[0].args, [f_GUARD, 'file'], '守卫路径应展开为临时插件根，模式为 file');
    assert.equal(guards[0].options.timeout, 10000, '超时应取自 hooks.json 的 timeoutMs');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '被拦截后状态文件内容应保持不变');
    // 同一操作再发起一次：结论一致，拦截原因相同。
    const again = await agent.write(f_STATUS_FILE, '{"status":"done"}');
    assert.equal(again.blocked, true, '工具方法被拦截时不得写入文件');
    assert.equal(again.reason, written.reason, '同一操作两次调用的拦截原因应一致');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '工具方法被拦截时不得改动状态文件');
  } finally {
    f_restore();
  }
});

/** 场景：ZCode 宿主下发起没有钩子条目的工具调用（对照组）。
 * 输入：mock Agent 对状态文件发起 Read。
 * 预期：放行并读到内容；没有条目命中，不调起守卫。
 * 单号：REQ-20261126-004（REQ-20261130-002 修订断言方式） */
test('ZCode 宿主未命中条目的工具直接放行', async function test_ZCode_宿主未命中条目的工具直接放行() {
  i_resetHookWorld();
  i_seedStatusFile(`${f_ITEM}.json`, f_ORIGINAL);
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    liteChildProcess.t_reset();
    const result = await agent.read(f_STATUS_FILE);
    assert.equal(result.blocked, false, 'Read 没有钩子条目，应放行');
    assert.equal(result.content, f_ORIGINAL, '放行应读到文件内容');
    assert.equal(f_guardCalls().length, 0, '未命中条目不应调起守卫');
  } finally {
    f_restore();
  }
});

/** 场景：Codex 宿主下 Agent 用 apply_patch 改条目状态文件。
 * 输入：protocol 为 codex 的 mock Agent，补丁头部指向 runtime/status，载荷无 file_path。
 * 预期：按 hooks/codex.json 的 command 型声明调起守卫并拦截，状态文件不变；守卫的命令、参数与换算后的超时和配置一致。
 * 单号：REQ-20261126-004（REQ-20261130-002 修订断言方式） */
test('Codex 宿主按 command 型配置拦截状态补丁', async function test_Codex_宿主按_command_型配置拦截状态补丁() {
  i_resetHookWorld();
  i_seedStatusFile(`${f_ITEM}.json`, f_ORIGINAL);
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    assert.equal(agent.protocol, 'codex', '指定 protocol 时应按该宿主协议运行');
    const patch = `*** Begin Patch\n*** Update File: ${f_STATUS_FILE}\n@@\n-{"status":"in-progress"}\n+{"status":"done"}\n*** End Patch`;
    liteChildProcess.t_reset();
    const patched = await agent.applyPatch(patch);
    assert.equal(patched.blocked, true, '补丁改写状态文件应被守卫拦截');
    assert.match(patched.reason, /已拦截/, '拦截原因应带守卫的可读说明');
    const guards = f_guardCalls();
    assert.equal(guards.length, 1, '命中条目应调起一次守卫（首个条目拦截后不再执行后续条目）');
    assert.equal(guards[0].command, 'node', '命令串应拆出 node 作为命令');
    assert.deepEqual(guards[0].args, [f_GUARD, 'file'], '命令串里的 $PLUGIN_ROOT 应展开为临时插件根，模式为 file');
    assert.equal(guards[0].options.timeout, 10000, 'Codex 配置的 timeout 以秒计，应换算为毫秒');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '工具方法被拦截时不得改动状态文件');
  } finally {
    f_restore();
  }
});

/** 场景：Codex 宿主下 Agent 用 exec_command 执行人工专属状态命令，以及执行普通只读命令。
 * 输入：protocol 为 codex 的 mock Agent；一条 atb status 置 done 的命令，一条 atb list 命令。
 * 预期：前者拦截并说明仅限人工，状态文件不变；后者守卫放行后命令真实执行。
 * 单号：REQ-20261126-004（REQ-20261130-002 修订：放行的命令会真实执行） */
test('Codex 宿主的命令型工具按守卫结论拦截或放行', async function test_Codex_宿主的命令型工具按守卫结论拦截或放行() {
  i_resetHookWorld();
  i_seedStatusFile(`${f_ITEM}.json`, f_ORIGINAL);
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    liteChildProcess.t_reset();
    const denied = await agent.execCommand(`atb status ${f_ITEM} done`);
    assert.equal(denied.blocked, true, '置 done 仅限人工，应被守卫拦截');
    assert.match(denied.reason, /仅限人工|人工/, '拦截原因应说明该状态仅限人工操作');
    const denyGuards = f_guardCalls();
    assert.equal(denyGuards.length, 1, '应调起一次 bash 模式守卫');
    assert.deepEqual(denyGuards[0].args.slice(-2), [f_GUARD, 'bash'], '守卫应以临时插件根下的脚本、bash 模式运行');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '命令被拦截后状态文件内容应保持不变');

    const allowed = await agent.execCommand('atb list --json');
    assert.equal(allowed.blocked, false, '只读命令应放行');
    assert.equal(allowed.result.exit_code, 0, `放行的命令应真实执行成功：${allowed.result.output}`);
    assert.deepEqual(JSON.parse(allowed.result.output.trim()).items, [], '命令应输出空看板清单');
    assert.equal(f_guardCalls().length, 2, '只读命令应再调起一次 bash 模式守卫');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '放行不改变状态文件');
  } finally {
    f_restore();
  }
});

/** 场景：Codex 宿主下钩子配置里没有任何条目。
 * 输入：protocol 为 codex、钩子配置为空的 mock Agent，exec_command 运行只读 atb 命令。
 * 预期：没有条目命中，不调起守卫，命令直接执行。
 * 单号：REQ-20261126-004（REQ-20261130-002 修订：新宿主接口没有配置之外的工具名，改以空配置对照） */
test('Codex 宿主未命中条目的工具直接放行', async function test_Codex_宿主未命中条目的工具直接放行() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex', hooks: { hooks: {} } });
    liteChildProcess.t_reset();
    const result = await agent.execCommand('atb list --json');
    assert.equal(result.blocked, false, '没有条目时应放行');
    assert.equal(result.result.exit_code, 0, `命令应直接执行成功：${result.result.output}`);
    assert.equal(f_guardCalls().length, 0, '未命中条目不应调起守卫');
  } finally {
    f_restore();
  }
});

/** 场景：请求一个尚无适配器的宿主协议。
 * 输入：protocol 为 trae 的创建参数。
 * 预期：夹具在发起任何工具调用前明确报错并指出协议未登记、列出可用协议，不静默退回 zcode。
 * 单号：REQ-20261126-004（REQ-20261130-002 修订报错文案） */
test('未登记的宿主协议在创建时明确报错', function test_未登记的宿主协议在创建时明确报错() {
  i_resetHookWorld();
  try {
    assert.throws(
      () => i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'trae' }),
      /未支持宿主协议「trae」，可用：zcode、codex/,
      '未登记的协议应报错并点名协议',
    );
  } finally {
    f_restore();
  }
});

/** 场景：切换到 Codex 宿主后，夹具保留的 CLI 边界照常可用。
 * 输入：protocol 为 codex 的 mock Agent，从终端执行 atb list --json 列出空看板的条目。
 * 预期：命令成功退出，输出的条目数为 0 且清单为空，说明夹具仍负责 atb.mjs 的参数、项目根与安装环境，不随宿主协议变化。
 * 单号：REQ-20261126-004 */
test('Codex 宿主下 CLI 边界照常执行 atb 命令', async function test_Codex_宿主下_CLI_边界照常执行_atb_命令() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    const result = await agent.run(['list', '--json']);
    assert.equal(result.code, 0, `atb list --json 应成功退出：${result.err || result.out}`);
    const listed = JSON.parse(result.out.trim());
    assert.equal(listed.count, 0, '空看板的条目数应为 0');
    assert.deepEqual(listed.items, [], '空看板的条目清单应为空');
  } finally {
    f_restore();
  }
});
