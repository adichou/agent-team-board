// BUG-20261213-004 合回验证固定 300 秒超时误杀可通过项目 lint 的看板后台收口黑盒用例。
// 覆盖面：看板「确认并继续」触发的后台合回（i_mergeBackAsync → 合回前验证 spawn timeout）两例——
// SC-01 验证 lint 超过固定 300 秒上限但能完成时验证应等待并采纳其结果、合回继续（当前实现 300 秒
// 即杀，红灯）；SC-02 验证真正挂死被有界超时终止时结论应点名命令、工作区、阶段、时限且现场保留
// 可重试（当前实现结论只有「SIGTERM」，红灯）。
// 环境边界：看板服务经 i_openDevelop 启动真实 atb serve 并导航首页（ui 分区入口）；领取、上报、
// 回执经模拟 Agent 走真实 CLI；lint / node --test 只在外部命令边界控制——同步面（上报收口的
// spawnSync）即时成功回包，异步面（后台合回的 spawn）按闸门挂起 / 放行；超时边界经 liteTimer
// 虚拟时钟驱动（模块级 liteChildProcess.t_mock({ timers: liteTimer }) 注入，t_advanceMs 推进才
// 到期），不真实等待 300 秒 / 30 分钟，也不用裸睡眠。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';

// 子进程超时钟注入：lite-board 装配（f_ensureServer 内无参 t_mock，已 mock 时为空操作）之前把
// liteTimer 设为 spawn 的超时钟——options.timeout 只在 t_advanceMs 推进时到期，测试可即时模拟
// 「运行 300.5 秒」与「运行 30 分钟」，真实时间流逝不触发超时。
liteChildProcess.t_mock({ timers: liteTimer });
// 与装配同生命周期的清理：文件级 after 卸载子进程世界（lite-board 的进程级收尾会再卸载一次，幂等）
after(() => { liteChildProcess.t_unmock(); });

// mock-agent 在导入期装配钩子夹具并 t_mock 子进程世界（无 timers）——必须延迟到上面注入超时钟
// 之后再导入：其后续 t_mock 因世界已在位而成为空操作，注入的超时钟得以保留。
const { i_createMockAgent } = await import('../../lib/mock-agent.mjs');

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'closeout-timeout';
const f_EPOCH = Date.parse('2026-10-01T04:00:00.000Z');
// 本单目标缺省时限（EXPECT-01/02）：验证类命令 30 分钟，与发布 main 全量测试、loop fulltest 同口径。
const f_LIMIT_MS = 1_800_000;

// npm / node 双命令替身：同步面（上报收口的合回前验证，spawnSync）即时成功回包——上报照常完成、
// 合回按现场失败；异步面（看板服务后台合回验证，spawn）按闸门等待，未挂闸门时按 slot.auto 回包。
// asyncMode 由用例在上报完成后打开；闸门未放行而超时被杀时，迟到回包对已终止子进程无效（litenvi
// 口径），替身无需特殊处理。
function f_stubCommands(t) {
  const ctl = {
    asyncMode: false,
    lint: { calls: [], holds: [], held: [], auto: { status: 0, stdout: '', stderr: '' } },
    test: { calls: [], holds: [], held: [], auto: { status: 0, stdout: 'ok 1 - 验证示例\n', stderr: '' } },
  };
  const f_slotOf = (argv) => (argv.includes('--test') ? 'test' : 'lint');
  const f_hit = (argv) => argv.includes('--test') || (argv.includes('run') && argv.includes('lint'));
  const handler = (call) => {
    const { argv, options } = call;
    if (!f_hit(argv)) return undefined; // 非 lint / 用例调用（含 atb 自身）回落内置虚拟命令
    const slot = ctl[f_slotOf(argv)];
    slot.calls.push(options?.cwd);
    if (!ctl.asyncMode) return { status: 0, stdout: 'ok 1 - 同步面通过\n', stderr: '' };
    const gate = slot.holds.shift();
    if (!gate) return Promise.resolve(slot.auto);
    slot.held.push(gate);
    return gate.promise;
  };
  t.after(() => { mgr.command('npm').t_onRun(null); mgr.command('node').t_onRun(null); });
  mgr.command('npm').t_onRun(handler);
  mgr.command('node').t_onRun(handler);
  return {
    ctl,
    hold: (name) => ctl[name].holds.push(Promise.withResolvers()),
    release: (name, result) => {
      const gate = ctl[name].held.find((gate) => !gate.done);
      assert.ok(gate, `放行失败：没有待放行的 ${name} 闸门`);
      gate.done = true;
      gate.resolve(result);
    },
    setAuto: (name, result) => { ctl[name].auto = result; },
  };
}

// 私有：走到「工作区条目合回失败 → 待人工确认提交」：项目清单带 lint 脚本入库、批量领取、
// 工作区写实现、上报后看板目录切走再交回执（合回失败挂起），最后切回 dev。返回面板操作夹具。
async function f_waitingConfirmWithWorktree(t, stub) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a] }));
  // 项目清单带 lint 脚本并以含提交入库：合回前验证才会执行 npm run lint（主工作区与工作区都有）
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'package.json'),
    JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', scripts: { lint: 'node lint.js' } }));
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'lint.js'), '// 示例 lint 脚本\n');
  f.environment.git.i_run(['add', '--', 'package.json', 'lint.js']);
  const committed = f.environment.git.i_run(['commit', '-m', 'chore: 项目清单与 lint 脚本']);
  assert.equal(committed.status, 0, `前置：lint 脚本入库应成功：${committed.stderr || committed.stdout}`);
  // 批量领取并认领，工作区里写本单实现
  const next = await f_agent.json(['loop', 'next', '--by', f_OWNER]);
  assert.equal(next.itemId, a.id, '前置：批量领取应领到本条目');
  await f_agent.call(['claim', next.itemId, '--by', f_OWNER]);
  assert.equal(typeof next.worktree?.path, 'string', '前置：领取应返回工作区路径');
  liteFs.mkdirSync(path.dirname(path.join(next.worktree.path, 'src/fix.js')), { recursive: true });
  liteFs.writeFileSync(path.join(next.worktree.path, 'src/fix.js'), 'export const fix = 1;\n');
  // 上报后把看板目录切到别的分支再交回执：合回失败 → 待人工确认提交（合回前验证同步面即时成功）
  const report = await f_agent.run(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', next.runId]);
  assert.equal(report.code, 0, `前置：上报应成功：${report.err || report.out}`);
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  const receipt = await f_agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：看板目录不在 dev 时合回应失败：${JSON.stringify(receipt.autoCommit).slice(0, 200)}`);
  assert.ok(receipt.suspended, '前置：合回失败应挂起待人工确认');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), true, '前置：挂起时工作区记录应保留');
  f.environment.git.i_run(['switch', 'dev']);
  return { f, a, worktreePath: next.worktree.path, runId: next.runId };
}

// 私有：读确认账本里本单的确认记录（runtime/confirms/confirms.json；读取不加断言，断言留在用例体）。
function f_confirmRecord(itemId) {
  const ledger = JSON.parse(liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`, 'utf8'));
  return ledger.items?.[itemId] || null;
}

// 私有：确认任务端点当前视图（直连接口读服务端任务账本，不依赖页面轮询）。
const f_taskOf = async (f, itemId) => {
  const r = await f.environment.http.request('GET', `/api/confirms/${itemId}/task`);
  return r.json?.task || null;
};

// 私有：携带确认记录的指纹发起「确认并继续」，返回接口回包。
async function f_postContinue(f, itemId) {
  const record = f_confirmRecord(itemId);
  return f.environment.http.request('POST', `/api/confirms/${itemId}/continue`, { fingerprint: record?.fingerprint || null });
}

// 私有：等后台合回运行到 lint 阶段——确认并继续通道不回传阶段名，判据是任务保持 running（闸门
// 挂起时只有异步验证进行中才可能）且 lint 闸门被后台验证持有（与 confirm-continue-async 同判据）。
async function f_waitLintHeld(t, f, itemId, stub) {
  await expect.poll(() => f_taskOf(f, itemId).then((task) => task?.status),
    { timeout: 15_000, message: '轮询就绪：lint 挂起期间任务应保持 running（异步验证进行中）' }).toBe('running');
  await expect.poll(() => stub.ctl.lint.held.length,
    { timeout: 15_000, message: '轮询就绪：lint 闸门应被后台验证持有' }).toBe(1);
}

/**
 * 场景：SC-01 耗时超过固定 300 秒上限但能完成的 lint，经看板后台合回验证应等待其完成并采纳真实
 * 结果，合回继续（EXPECT-01：不再被固定 5 分钟误杀）。从看板确认并继续的公开接口触发。
 * 输入：工作区条目上报后合回失败挂起；lint 替身按闸门挂起（真正执行中形态）；确认并继续启动后台
 * 合回；虚拟时钟推进 300.5 秒（超过现行固定上限、远低于目标缺省 30 分钟）后放行 lint（退出 0）。
 * 预期：lint 闸门被后台验证持有（异步通道证据）；推进超过 300 秒再放行后任务终态为成功（result.ok
 * 为 true，当前实现在 300 秒上限杀进程 → 失败，红灯）；dev 前进、工作区记录删除（合回确实完成）。
 * 单号：BUG-20261213-004
 */
test('SC-01 超过固定 300 秒上限的 lint 正常完成并继续合回', async function testSlowLintBeyondFixedFiveMinutesCompletes(t) {
  // 输入：虚拟时钟纪元固定；命令替身就位；走到「合回失败待人工确认」现场
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const stub = f_stubCommands(t);
  const { f, a, worktreePath } = await f_waitingConfirmWithWorktree(t, stub);
  const devBefore = f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();

  // 输入：lint 闸门挂起，确认并继续（后台合回）
  stub.hold('lint');
  stub.ctl.asyncMode = true;
  const started = await f_postContinue(f, a.id);
  // 预期 1：确认并继续应受理并立即返回任务句柄
  assert.equal(started.status, 200, `确认并继续应成功受理：${JSON.stringify(started.json).slice(0, 200)}`);
  assert.equal(started.json.accepted, true, `应立即返回任务句柄：${JSON.stringify(started.json).slice(0, 200)}`);
  // 预期 2（基线）：lint 闸门被后台验证持有——合回前验证在异步通道执行，且命令落在条目工作区
  await f_waitLintHeld(t, f, a.id, stub);
  assert.equal(stub.ctl.lint.calls.at(-1), worktreePath, `合回前验证应在条目工作区执行 npm run lint（实际 ${JSON.stringify(stub.ctl.lint.calls)}）`);

  // 输入：虚拟时钟推进 300.5 秒（超过现行固定 300 秒上限；目标缺省 30 分钟下不应触发超时），放行 lint
  await liteTimer.t_advanceMs(300_500);
  stub.release('lint', { status: 0, stdout: '', stderr: '' });

  // 预期 3（本单新行为）：验证等待 lint 完成并采纳其结果——任务终态成功而不是 300 秒被杀
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status),
    { timeout: 30_000, message: '轮询就绪：后台合回应到达终态' }).toBe('done');
  const task = await f_taskOf(f, a.id);
  assert.equal(task.result?.ok, true, `超过 300 秒完成的 lint 应回包成功（实际结果 ${JSON.stringify(task.result?.reasons || task.result).slice(0, 300)}）`);

  // 预期 4：合回继续——dev 前进，工作区记录随清理删除（独立最终事实，不只是回包成功）
  const devAfter = f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.notEqual(devAfter, devBefore, '合回完成应使 dev 前进');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), false, '合回成功后工作区记录应删除');
});

/**
 * 场景：SC-02 真正挂死的 lint 被有界超时终止时，结论应点名命令、工作区、阶段、时限（EXPECT-02/03），
 * 现场保留可重试，放行后重试合回完成。从看板确认并继续的公开接口触发。
 * 输入：同 SC-01 的挂起现场；lint 闸门一直不放行（真正挂死）；虚拟时钟推进到目标缺省时限
 * （30 分钟）之后；随后 lint 替身改为正常完成并再次确认并继续（重试合回）。
 * 预期：任务以失败收场（不无限等待）；失败结论含 npm run lint、工作区路径、合回前验证、时限数值
 * （当前实现结论只有「SIGTERM」，红灯）；工作区记录保留 merge-failed（现场不丢）；重试后任务
 * 成功、dev 前进、工作区记录删除。
 * 单号：BUG-20261213-004
 */
test('SC-02 超时限终止的结论点名命令/工作区/阶段/时限且现场可重试', async function testTimeoutVerdictNamesCommandRootStageLimitAndRetries(t) {
  // 输入：虚拟时钟纪元固定；命令替身就位；走到「合回失败待人工确认」现场
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const stub = f_stubCommands(t);
  const { f, a, worktreePath } = await f_waitingConfirmWithWorktree(t, stub);
  const devBefore = f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();

  // 输入：lint 闸门挂起不放行（真正挂死），确认并继续（后台合回）
  stub.hold('lint');
  stub.ctl.asyncMode = true;
  const started = await f_postContinue(f, a.id);
  assert.equal(started.status, 200, `确认并继续应成功受理：${JSON.stringify(started.json).slice(0, 200)}`);
  // 基线：lint 闸门被后台验证持有（异步验证进行中）
  await f_waitLintHeld(t, f, a.id, stub);
  assert.equal(stub.ctl.lint.calls.at(-1), worktreePath, `合回前验证应在条目工作区执行 npm run lint（实际 ${JSON.stringify(stub.ctl.lint.calls)}）`);

  // 输入：虚拟时钟推进到目标缺省时限（30 分钟）之后（当前实现在 300 秒即触发，提前终止）
  await liteTimer.t_advanceMs(f_LIMIT_MS + 1_000);

  // 预期 1：命令被有界超时终止——任务以失败收场，不无限等待
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status),
    { timeout: 30_000, message: '轮询就绪：超时终止后任务应到达终态' }).toBe('done');
  const task = await f_taskOf(f, a.id);
  assert.equal(task.result?.ok, false, `超时终止的合回应失败收场：${JSON.stringify(task.result).slice(0, 200)}`);
  const reasons = (task.result?.reasons || []).join('；');

  // 预期 2（本单新行为）：结论点名命令（npm run lint）
  assert.match(reasons, /npm run lint/, `超时结论应点名命令 npm run lint：${reasons.slice(0, 300)}`);
  // 预期 3（本单新行为）：结论点名执行目录（工作区路径）
  assert.ok(reasons.includes(worktreePath), `超时结论应包含工作区路径 ${worktreePath}：${reasons.slice(0, 300)}`);
  // 预期 4（本单新行为）：结论点名阶段（合回前验证）
  assert.match(reasons, /合回前验证/, `超时结论应点名阶段合回前验证：${reasons.slice(0, 300)}`);
  // 预期 5（本单新行为）：结论写明时限数值（分钟 / 秒 / 毫秒任一形态）
  assert.match(reasons, /\d+\s*(分钟|秒|ms)/, `超时结论应写明时限数值：${reasons.slice(0, 300)}`);

  // 预期 6：现场保留可重试——工作区记录仍在（状态 merge-failed）
  const record = JSON.parse(liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`, 'utf8'));
  assert.equal(record.state, 'merge-failed', `超时失败后工作区记录应保留现场：${JSON.stringify(record).slice(0, 200)}`);

  // 输入：lint 替身改为正常完成，再次确认并继续（重试合回）
  stub.setAuto('lint', { status: 0, stdout: '', stderr: '' });
  const retried = await f_postContinue(f, a.id);
  assert.equal(retried.status, 200, `重试合回应受理：${JSON.stringify(retried.json).slice(0, 200)}`);

  // 预期 7：重试完成合回——任务终态成功、dev 前进、工作区记录删除
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status),
    { timeout: 30_000, message: '轮询就绪：重试合回应到达终态' }).toBe('done');
  const retryTask = await f_taskOf(f, a.id);
  assert.notEqual(retryTask.taskId, task.taskId, '重试应产生新任务而不是复用已终态任务');
  assert.equal(retryTask.result?.ok, true, `重试合回应成功（实际结果 ${JSON.stringify(retryTask.result?.reasons || retryTask.result).slice(0, 300)}）`);
  const devAfter = f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.notEqual(devAfter, devBefore, '重试合回完成应使 dev 前进');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), false, '重试合回成功后工作区记录应删除');
});
