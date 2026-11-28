// REQ-20261126-004：mock Agent 的工具调用边界改由 litenvi-node 的 lite-ai-agent 驱动——
// 用例只经夹具的公开入口（i_createMockAgent / dispatchTool / 各工具方法）发起工具调用，
// 按宿主协议（zcode / codex）读真实钩子配置、经虚拟子进程调起真实守卫，断言宿主判定结果
// 与看板世界的最终事实。夹具内部的匹配与派发实现不在本文件断言范围（黑盒）。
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

/** 场景：ZCode 宿主下 Agent 用 Write 直写条目状态文件。
 * 输入：缺省协议的 mock Agent，对 runtime/status 下的状态 JSON 发起 Write。
 * 预期：被拦截且文件内容不变；宿主判定结果记录一次守卫运行，命令、参数与超时和 hooks.json 的 process 型声明一致，拦截出自这次运行。
 * 单号：REQ-20261126-004 */
test('ZCode 宿主经 lite-ai-agent 调起守卫并返回完整判定结果', async function test_ZCode_宿主经_lite_ai_agent_调起守卫并返回完整判定结果() {
  i_resetHookWorld();
  i_seedStatusFile(`${f_ITEM}.json`, f_ORIGINAL);
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    assert.equal(agent.protocol, 'zcode', '未指定协议时应缺省为 zcode 宿主');
    assert.equal(typeof agent.dispatchTool, 'function', '夹具应公开工具调用的宿主判定结果入口 dispatchTool');
    const toolInput = { file_path: f_STATUS_FILE, content: '{"status":"done"}' };
    const verdict = await agent.dispatchTool('Write', toolInput);
    assert.equal(verdict.decision, 'deny', '直写状态文件应被守卫拦截');
    assert.match(verdict.reason, /已拦截/, '拦截原因应带守卫的可读说明');
    assert.equal(verdict.matched, true, 'Write 应命中 Edit|Write 条目');
    assert.equal(verdict.runs.length, 1, '命中条目应调起一次守卫');
    const run = verdict.runs[0];
    assert.equal(run.protocol, 'zcode', '运行记录应标明宿主协议');
    assert.equal(run.matcher, 'Edit|Write', '运行记录应带回命中的 matcher');
    assert.equal(run.command, 'node', '守卫应经 node 调起');
    assert.deepEqual(run.args, [f_GUARD, 'file'], '守卫路径应展开为临时插件根，模式为 file');
    assert.equal(run.timeoutMs, 10000, '超时应取自 hooks.json 的 timeoutMs');
    assert.equal(run.code, 2, '守卫应以退出码 2 表示拦截');
    assert.equal(run.failed, false, '退出码 2 属拦截而非钩子运行失败');
    assert.equal(run.timedOut, false, '守卫正常退出，不应记为超时');
    assert.equal(verdict.deniedBy, run, '拦截应归属这次守卫运行');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '被拦截后状态文件内容应保持不变');

    const written = await agent.write(f_STATUS_FILE, '{"status":"done"}');
    assert.equal(written.blocked, true, 'Write 工具方法应返回拦截');
    assert.equal(written.reason, verdict.reason, '工具方法的拦截原因应与宿主判定一致');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '工具方法被拦截时不得写入文件');
  } finally {
    f_restore();
  }
});

/** 场景：ZCode 宿主下发起没有钩子条目的工具调用（对照组）。
 * 输入：mock Agent 对任意文件发起 Read。
 * 预期：放行且没有条目命中，不产生守卫运行，子进程调用账本不变。
 * 单号：REQ-20261126-004 */
test('ZCode 宿主未命中条目的工具直接放行', async function test_ZCode_宿主未命中条目的工具直接放行() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    assert.equal(typeof agent.dispatchTool, 'function', '夹具应公开工具调用的宿主判定结果入口 dispatchTool');
    const before = liteChildProcess.t_calls().length;
    const verdict = await agent.dispatchTool('Read', { file_path: f_STATUS_FILE });
    assert.equal(verdict.decision, 'allow', 'Read 没有钩子条目，应放行');
    assert.equal(verdict.matched, false, 'Read 不应命中任何条目');
    assert.equal(verdict.reason, null, '放行不应带拦截原因');
    assert.equal(verdict.runs.length, 0, '未命中条目不应调起守卫');
    assert.equal(liteChildProcess.t_calls().length, before, '未命中条目不应产生子进程调用');
  } finally {
    f_restore();
  }
});

/** 场景：Codex 宿主下 Agent 用 functions.apply_patch 改条目状态文件。
 * 输入：protocol 为 codex 的 mock Agent，patch 头部指向 runtime/status，载荷无 file_path。
 * 预期：按 hooks/codex.json 的 command 型声明调起守卫并拦截，状态文件不变；运行记录的 matcher、命令、参数与换算后的超时与配置一致。
 * 单号：REQ-20261126-004 */
test('Codex 宿主按 command 型配置拦截状态补丁', async function test_Codex_宿主按_command_型配置拦截状态补丁() {
  i_resetHookWorld();
  i_seedStatusFile(`${f_ITEM}.json`, f_ORIGINAL);
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    assert.equal(agent.protocol, 'codex', '指定 protocol 时应按该宿主协议运行');
    assert.equal(typeof agent.dispatchTool, 'function', '夹具应公开工具调用的宿主判定结果入口 dispatchTool');
    const patch = `*** Begin Patch\n*** Update File: ${f_STATUS_FILE}\n@@\n-{"status":"in-progress"}\n+{"status":"done"}\n*** End Patch`;
    const verdict = await agent.dispatchTool('functions.apply_patch', { command: patch });
    assert.equal(verdict.decision, 'deny', '补丁改写状态文件应被守卫拦截');
    assert.match(verdict.reason, /已拦截/, '拦截原因应带守卫的可读说明');
    assert.equal(verdict.runs.length, 1, '命中条目应调起一次守卫');
    const run = verdict.runs[0];
    assert.equal(run.protocol, 'codex', '运行记录应标明宿主协议');
    assert.equal(run.matcher, '^(?:functions\\.)?apply_patch$', '运行记录应带回 Codex 配置里的 matcher');
    assert.equal(run.command, 'node', '命令串应拆出 node 作为命令');
    assert.deepEqual(run.args, [f_GUARD, 'file'], '命令串里的 $PLUGIN_ROOT 应展开为临时插件根，模式为 file');
    assert.equal(run.timeoutMs, 10000, 'Codex 配置的 timeout 以秒计，应换算为毫秒');
    assert.equal(run.code, 2, '守卫应以退出码 2 表示拦截');
    assert.equal(verdict.deniedBy, run, '拦截应归属这次守卫运行');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '被拦截后状态文件内容应保持不变');

    const patched = await agent.applyPatch(patch.replace('functions.', ''));
    assert.equal(patched.blocked, true, 'apply_patch 工具方法在 Codex 宿主下应返回拦截');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '工具方法被拦截时不得改动状态文件');
  } finally {
    f_restore();
  }
});

/** 场景：Codex 宿主下 Agent 用 functions.exec_command 执行人工专属状态命令，以及执行普通只读命令。
 * 输入：protocol 为 codex 的 mock Agent；一条 atb status 置 done 的命令，一条 atb show 命令。
 * 预期：前者拦截并说明仅限人工，状态文件不变；后者守卫运行成功后放行。
 * 单号：REQ-20261126-004 */
test('Codex 宿主的命令型工具按守卫结论拦截或放行', async function test_Codex_宿主的命令型工具按守卫结论拦截或放行() {
  i_resetHookWorld();
  i_seedStatusFile(`${f_ITEM}.json`, f_ORIGINAL);
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    assert.equal(typeof agent.dispatchTool, 'function', '夹具应公开工具调用的宿主判定结果入口 dispatchTool');

    const denied = await agent.dispatchTool('functions.exec_command', { command: `node scripts/atb.mjs status ${f_ITEM} done` });
    assert.equal(denied.decision, 'deny', '置 done 仅限人工，应被守卫拦截');
    assert.match(denied.reason, /仅限人工|人工/, '拦截原因应说明该状态仅限人工操作');
    assert.equal(denied.runs.length, 1, '应调起一次 bash 模式守卫');
    assert.deepEqual(denied.runs[0].args, [f_GUARD, 'bash'], '守卫应以 bash 模式运行');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '命令被拦截后状态文件内容应保持不变');

    const allowed = await agent.dispatchTool('functions.exec_command', { command: `node scripts/atb.mjs show ${f_ITEM}` });
    assert.equal(allowed.decision, 'allow', '只读命令应放行');
    assert.equal(allowed.matched, true, 'exec_command 应命中 Codex 配置的命令条目');
    assert.equal(allowed.runs.length, 1, '应调起一次守卫');
    assert.equal(allowed.runs[0].code, 0, '守卫应以退出码 0 放行');
    assert.equal(allowed.runs[0].failed, false, '守卫正常退出');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_ORIGINAL, '放行不改变状态文件');
  } finally {
    f_restore();
  }
});

/** 场景：Codex 宿主下发起配置里没有条目的工具名。
 * 输入：protocol 为 codex 的 mock Agent，工具名 shell_command。
 * 预期：放行、未命中、不调起守卫。
 * 单号：REQ-20261126-004 */
test('Codex 宿主未命中条目的工具直接放行', async function test_Codex_宿主未命中条目的工具直接放行() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    assert.equal(typeof agent.dispatchTool, 'function', '夹具应公开工具调用的宿主判定结果入口 dispatchTool');
    const before = liteChildProcess.t_calls().length;
    const verdict = await agent.dispatchTool('shell_command', { command: 'ls' });
    assert.equal(verdict.decision, 'allow', '没有条目的工具名应放行');
    assert.equal(verdict.matched, false, 'shell_command 不应命中任何条目');
    assert.equal(verdict.runs.length, 0, '未命中条目不应调起守卫');
    assert.equal(liteChildProcess.t_calls().length, before, '未命中条目不应产生子进程调用');
  } finally {
    f_restore();
  }
});

/** 场景：请求一个尚无适配器的宿主协议。
 * 输入：protocol 为 trae 的创建参数。
 * 预期：夹具在发起任何工具调用前明确报错并指出协议未登记，不静默退回 zcode。
 * 单号：REQ-20261126-004 */
test('未登记的宿主协议在创建时明确报错', function test_未登记的宿主协议在创建时明确报错() {
  i_resetHookWorld();
  try {
    assert.throws(
      () => i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'trae' }),
      /未登记宿主协议「trae」/,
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
