// BUG-20261210-001 确认并继续不再在服务事件循环上同步跑合回前验证：工作区条目的合回重试经
// i_mergeBackAsync 以 spawn 后台执行（进度与结论落确认任务账本、页面轮询回填），lint 与登记用例
// 验证期间看板服务照常响应；合回确实失败时面板显示真实原因而非「请求超时」。
// 看板服务经 i_openDevelop 启动真实 atb serve 并进入任务页；领取、上报、回执经模拟 Agent 走真实 CLI，
// 确认面板上的「确认并继续」是人工的真实点击；lint / 用例进程只在外部命令边界控制——同步面（atb CLI
// 收口，spawnSync）即时回包，异步面（看板服务后台验证，spawn）按闸门挂起，「闸门是否被领取」即
// lint 是否走异步通道的证据（与 BUG-20261202-007 用例同型装配）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'confirm-async';
const f_ITEM_ID = 'REQ-20261001-001';
const f_LINT_FAIL_MARK = '示例 lint 失败输出（BUG-20261210-001）';

// npm / node 双命令替身：同步面（上报收口的合回前验证，spawnSync）即时成功——上报照常完成、
// 合回按现场失败；异步面（看板服务后台验证，spawn）按闸门挂起，未挂闸门时按替身结果回包。
// asyncMode 打开后同步面不再被任何合法路径命中（修复后服务端不再用 spawnSync 跑合回验证）。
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
  assert.equal(a.id, f_ITEM_ID, '前置：默认条目编号应与确认接口路径一致');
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
  // 上报后把看板目录切到别的分支再交回执：合回失败 → 待人工确认提交（与 REQ-20261125-005 SC-42 同法）
  await f_agent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', next.runId]);
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  const receipt = await f_agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：看板目录不在 dev 时合回应失败：${JSON.stringify(receipt.autoCommit).slice(0, 200)}`);
  assert.ok(receipt.suspended, '前置：合回失败应挂起待人工确认');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), true, '前置：挂起时工作区记录应保留');
  f.environment.git.i_run(['switch', 'dev']);
  return { f, a, worktreePath: next.worktree.path };
}

// 私有：确认任务端点当前视图（直连接口读服务端任务账本，不依赖页面轮询）。
const f_taskOf = async (f, id) => {
  const r = await f.environment.http.request('GET', `/api/confirms/${id}/task`);
  return r.json?.task || null;
};

/**
 * 场景：SC-01 确认并继续在合回验证（lint 闸门挂起）期间立即返回任务句柄，看板其它请求正常响应；
 * 放行后合回完成、结论经任务账本回填、确认卡消失。
 * 输入：【文件】项目清单带 lint 脚本入库；【命令】批量领取、工作区写实现、上报后切分支交回执
 * （合回失败挂起）再切回 dev；【命令替身】lint 闸门挂起；【界面】确认面板点「确认并继续」。
 * 预期：POST 立即返回 200 与 running 任务句柄；lint 闸门被领取（走异步通道）；挂起期间
 * /api/health 毫秒级 200；放行 lint 后任务 done、result.ok 为 true，确认卡消失，dev 出现本单
 * 提交，工作区记录删除。
 * 单号：BUG-20261210-001。
 */
test('SC-01 确认并继续立即返回且 lint 挂起期间看板照常响应，放行后合回完成', async function testContinueReturnsWhileLintHeldThenCompletesMerge(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_waitingConfirmWithWorktree(t, stub);
  // 输入：lint 闸门先挂起，再打开确认面板点「确认并继续」
  stub.hold('lint');
  stub.ctl.asyncMode = true;
  await f.page.locator(`[data-confirm-panel="${a.id}"]`).click();
  await expect(f.page.locator('#confirmForm'), '确认面板应打开').toBeVisible();
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：POST 立即返回任务句柄而不是等合回结果
  await expect.poll(() => f.requests('POST', `/api/confirms/${a.id}/continue`).length, { timeout: 15_000, message: '轮询就绪：确认并继续请求应已发出' }).toBe(1);
  const posted = f.requests('POST', `/api/confirms/${a.id}/continue`).at(-1);
  assert.equal(posted.serverResponse.status, 200, `确认并继续应成功受理：${JSON.stringify(posted.serverResponse.json)}`);
  assert.equal(posted.serverResponse.json.accepted, true, `应立即返回任务句柄：${JSON.stringify(posted.serverResponse.json)}`);
  assert.equal(posted.serverResponse.json.task.status, 'running', '任务句柄应为运行态');
  // 预期 2：lint 挂起期间任务保持运行——合回前验证走异步通道（修复前同步合回在请求返回前就已结束，
  // 任务直接落到终态；闸门挂起时任务仍 running 只有异步验证才可能）
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 15_000, message: '轮询就绪：lint 挂起期间任务应保持 running（异步验证进行中）' }).toBe('running');
  assert.equal(stub.ctl.lint.held.length, 1, 'lint 闸门应被后台验证持有');
  // 预期 3：lint 挂起期间 /api/health 毫秒级返回（事件循环未被同步 lint 占住；登记证据里冻结期间该接口挂 84 秒以上）
  const began = Date.now();
  const health = await f.environment.http.request('GET', '/api/health');
  const elapsed = Date.now() - began;
  assert.equal(health.status, 200, `lint 挂起期间 /api/health 应正常响应：${JSON.stringify(health.json).slice(0, 200)}`);
  assert.ok(elapsed < 3_000, `lint 挂起期间 /api/health 应毫秒级返回（实测 ${elapsed}ms）`);
  // 输入：放行 lint（成功），等任务经账本收敛
  stub.release('lint', { status: 0, stdout: '', stderr: '' });
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 30_000, message: '轮询就绪：任务应到达 done' }).toBe('done');
  const task = await f_taskOf(f, a.id);
  // 预期 4：最终结论经任务账本回填：合回成功、确认通过
  assert.equal(task.result?.ok, true, `任务结论应为确认通过：${JSON.stringify(task.result)}`);
  // 预期 5：合回落地——确认卡消失、dev 出现本单提交、工作区记录删除
  await expect(f.page.locator(`[data-confirm-card="${a.id}"]`), '确认并继续完成后确认卡应消失').toHaveCount(0, { timeout: 20_000 });
  assert.equal(f.environment.git.i_log().some((commit) => commit.subject.includes(a.id)), true, '合回完成后 dev 上应出现本单的提交');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), false, '合回完成后工作区记录应已删除');
});

/**
 * 场景：SC-02 合回确实失败时（lint 放行为失败退出），任务结论与面板消息显示真实原因
 * 「合回重试失败：合回前验证失败：…」，不出现「请求超时」；现场保留可重试。
 * 输入：同 SC-01 的挂起现场；【命令替身】lint 闸门放行为失败退出（标准错误带可识别标记）；
 * 【界面】确认面板点「确认并继续」。
 * 预期：lint 闸门被领取；任务 done、result.reasons 携带真实原因；面板消息显示同一真实原因且
 * 不含「请求超时」；确认卡保持、工作区记录 merge-failed 保留。
 * 单号：BUG-20261210-001。
 */
test('SC-02 合回失败时面板显示真实原因而非请求超时', async function testFailedMergeShowsRealReasonNotTimeout(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_waitingConfirmWithWorktree(t, stub);
  // 输入：lint 闸门挂起后点「确认并继续」，再放行为失败退出
  stub.hold('lint');
  stub.ctl.asyncMode = true;
  await f.page.locator(`[data-confirm-panel="${a.id}"]`).click();
  await expect(f.page.locator('#confirmForm'), '确认面板应打开').toBeVisible();
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f.requests('POST', `/api/confirms/${a.id}/continue`).length, { timeout: 15_000, message: '轮询就绪：确认并继续请求应已发出' }).toBe(1);
  // 预期 1：验证期间任务保持运行——合回前验证走异步通道（修复前同步合回在请求返回前就结束、任务落终态）
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 15_000, message: '轮询就绪：lint 挂起期间任务应保持 running（异步验证进行中）' }).toBe('running');
  assert.equal(stub.ctl.lint.held.length, 1, 'lint 闸门应被后台验证持有');
  // 输入：放行 lint 为失败退出（非零退出码、标准错误带可识别标记）
  stub.release('lint', { status: 1, stdout: '', stderr: f_LINT_FAIL_MARK });
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 30_000, message: '轮询就绪：任务应到达 done' }).toBe('done');
  const task = await f_taskOf(f, a.id);
  // 预期 2：任务结论携带真实原因（合回重试失败：合回前验证失败），不是请求超时
  assert.equal(task.result?.ok, false, `失败合回的任务结论不应是确认通过：${JSON.stringify(task.result)}`);
  const reasons = (task.result?.reasons || []).join('；');
  assert.match(reasons, /合回重试失败：合回前验证失败/, `任务结论应携带合回失败的真实原因：${reasons}`);
  assert.match(reasons, new RegExp(f_LINT_FAIL_MARK), `真实原因应带出 lint 失败输出：${reasons}`);
  assert.doesNotMatch(reasons, /请求超时/, '真实原因不得是请求超时');
  // 预期 3：面板消息显示同一真实原因（页面轮询回填），同样不出现「请求超时」
  await expect(f.page.locator('#confirmPanelMsg'), '面板应显示合回失败的真实原因', '应显示真实原因').toContainText('合回前验证失败');
  const panelMsg = await f.page.locator('#confirmPanelMsg').textContent();
  assert.doesNotMatch(panelMsg || '', /请求超时/, `面板消息不得出现请求超时：${panelMsg}`);
  // 预期 4：现场保留可重试：确认卡保持挂起、工作区记录 merge-failed
  await expect(f.page.locator(`[data-confirm-card="${a.id}"]`), '合回失败后确认卡应保持挂起').toBeVisible();
  const record = JSON.parse(liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`, 'utf8'));
  assert.equal(record.state, 'merge-failed', `合回失败后工作区记录应如实落为 merge-failed：${record.state}`);
});
