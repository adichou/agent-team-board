// BUG-20261202-007 「在当前 dev 上重新复验」不再冻结看板服务：POST /api/item/<编号>/worktree-cleanup
// 立即返回任务句柄，lint 与登记用例在看板服务里以异步子进程后台执行（进度落任务账本、页面轮询
// 显示进行中阶段、进行中互斥、dev 前进作废与服务重启中断收场口径不变）。
// 看板服务经 i_openReqBoard 启动真实 atb serve 并导航首页；认领与上报经模拟 Agent 走真实 CLI，
// lint 与复验用例进程只在外部命令边界控制（同步上报面即时回包、异步复验面可挂闸门），页面只做
// 人工的真实点击，不造状态。服务重启收场经第二服务实例驱动（与 confirm-multi-instance 同法）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// REQ-20261217-001：atb-eslint-plugin 1.3.0 起测试禁止直调全局定时器；持有者探测的排空等待取原生
// setTimeout 本地别名（规则的本地别名放行口径）——与原 setImmediate 同为「下一宏任务拍」；
// lite-timer 1.3.0 未提供 setImmediate 门面，且本用例不装配假时钟，故不经 lite-timer。
const f_nextMacrotask = globalThis.setTimeout;
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'reverify-async';
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
const f_confirmBox = (f) => f.page.locator('.confirm-wrap .confirm-box');
const f_recordFile = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;
const f_taskLedgerFile = () => `${i_BOARD_ROOT}/runtime/workspaces/cleanup-tasks.json`;
const f_taskPath = (id) => `/api/item/${id}/worktree-cleanup/task`;
// 与启动时间探测配对的哨兵：ps 回包固定为 2020-01-01，与任何真实进程启动时间都不匹配——
// 归属核对判定「pid 已被复用」，第二实例启动即把遗留 running 任务标为中断（重启收场口径）。
const f_SENTINEL_LSTART = 'Wed Jan  1 00:00:00 2020';

// lint / node --test 双命令替身：同步面（上报流程的合回前 / 合回后验证，spawnSync）即时回包——
// 主工作区首次用例运行失败制造「已合回，收口待处理」现场；异步面（看板服务的后台复验，spawn）
// 按闸门等待，未挂闸门时按 slot.auto 回包。asyncMode 由用例在上报完成后打开。
function f_stubCommands(t) {
  const ctl = {
    asyncMode: false,
    mainRuns: 0,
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
    if (!ctl.asyncMode) {
      // 同步面：主工作区首次用例运行失败，其余成功；lint 成功
      if (argv.includes('--test') && options?.cwd === i_PROJECT_ROOT) {
        ctl.mainRuns += 1;
        const failed = ctl.mainRuns === 1;
        return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
      }
      return { status: 0, stdout: 'ok 1 - 验证示例\n', stderr: '' };
    }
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
      const gate = ctl[name].held.find((g) => !g.done);
      assert.ok(gate, `放行失败：没有待放行的 ${name} 闸门`);
      gate.done = true;
      gate.resolve(result);
    },
    setAuto: (name, result) => { ctl[name].auto = result; },
  };
}

// 私有：走到「已合回、复验失败待处理」：认领、登记用例、上报（主工作区首次复验失败），返回现场。
// 项目清单带 lint 脚本（以含提交入库，主工作区与工作区都有）：合回前后验证与「在当前 dev 上重新
// 复验」都会执行 npm run lint，异步面的 lint 闸门因此可挂。
async function f_reportWithFailedRecheck(t, stub) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const itemRel = path.relative(i_PROJECT_ROOT, i_itemDirectory(a));
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'package.json'),
    JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', scripts: { lint: 'node lint.js' } }));
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'lint.js'), '// 示例 lint 脚本\n');
  f.environment.git.i_run(['add', '--', 'package.json', 'lint.js']);
  const committed = f.environment.git.i_run(['commit', '-m', 'chore: 项目清单与 lint 脚本']);
  assert.equal(committed.status, 0, `前置：lint 脚本入库应成功：${committed.stderr || committed.stdout}`);
  await f_agent.call(['claim', a.id, '--by', f_OWNER]);
  const worktree = (await f_agent.json(['show', a.id])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  liteFs.mkdirSync(path.dirname(path.join(worktree.path, f_CASE_REL)), { recursive: true });
  liteFs.writeFileSync(path.join(worktree.path, f_CASE_REL), "import { test } from 'node:test';\ntest('验证示例', function testExample() {});\n");
  liteFs.writeFileSync(path.join(worktree.path, itemRel, 'test-cases.md'),
    '# 测试用例\n\n```code-ref-js\n' + JSON.stringify({ path: f_CASE_REL, method: 'testExample' }) + '\n```\n');
  const first = await f_agent.run(['report', a.id, '--summary', '开发自测通过', '--by', f_OWNER]);
  assert.match(first.out + first.err, /复验[^\n]*(失败|未通过)/, `首次收口应反馈主工作区复验失败：${first.out}${first.err}`);
  const record = JSON.parse(liteFs.readFileSync(f_recordFile(a.id), 'utf8'));
  stub.ctl.asyncMode = true; // 上报流程结束后，后续命中的 lint / 用例调用按异步面闸门回包
  return { f, a, worktree, mergedTip: record.cleanup.mergedTip, logDir: record.cleanup.verification.logDir };
}

// 私有：在 dev 上提交一笔修复（可选文件名区分多次提交），返回新的当前提交号。
function f_commitFixOnDev(f, name = 'src/fix.js') {
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, name), `export const ${path.basename(name, '.js')} = 2;\n`);
  f.environment.git.i_run(['add', '--', name]);
  f.environment.git.i_run(['commit', '-m', `fix: 修复复验发现的问题 BUG-20261202-007`]);
  return f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：打开条目详情提示条并点「在当前 dev 上重新复验」→ 确认框「开始复验」。
async function f_startReverify(f, id) {
  await i_lane(f, 'merged'); // REQ-20261215-003：上报收口合回落账后条目自动置为已合入，在已合入档
  await i_openItem(f, id);
  const notice = f.page.locator('#drawer .wt-notice');
  await notice.waitFor({ state: 'visible' });
  const button = notice.getByRole('button', { name: '在当前 dev 上重新复验' });
  await button.click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  await f_confirmBox(f).locator('.modal-foot button', { hasText: '开始复验' }).click();
  return notice;
}

// 私有：任务端点当前视图（直连接口读服务端账本，不依赖页面轮询）。
const f_taskOf = async (f, id) => {
  const r = await f.environment.http.request('GET', f_taskPath(id));
  return r.json?.task || null;
};

/**
 * 场景：SC-01 复验（lint 替身卡住）进行期间 /api/health 立即返回，看板服务不再被同步 lint 冻结；
 * 任务账本显示进行中、当前阶段 lint。
 * 输入：【命令】认领、登记用例、上报（主工作区首次复验失败）；【Git】dev 上提交修复；
 * 【命令替身】lint 闸门挂起；【界面】点「在当前 dev 上重新复验」并确认。
 * 预期：POST 立即返回任务句柄（accepted + running）；确认后立即请求 /api/health 毫秒级 200；
 * 任务端点显示 running / stage=lint。
 * 单号：BUG-20261202-007。
 */
test('SC-01 复验进行期间 /api/health 立即返回且任务显示 lint 阶段', async function testHealthRespondsWhileLintHeld(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_reportWithFailedRecheck(t, stub);
  f_commitFixOnDev(f);
  stub.hold('lint');
  // 输入：发起复验并确认
  const notice = await f_startReverify(f, a.id);
  // 预期 1：POST 立即返回任务句柄而不是同步结果
  await expect.poll(() => f.requests('POST', `/api/item/${a.id}/worktree-cleanup`).length, { message: '轮询就绪：应为 1' }).toBe(1);
  const posted = f.requests('POST', `/api/item/${a.id}/worktree-cleanup`).at(-1);
  assert.equal(posted.serverResponse.status, 200, `复验请求应成功：${JSON.stringify(posted.serverResponse.json)}`);
  assert.equal(posted.serverResponse.json.accepted, true, `应立即返回任务句柄：${JSON.stringify(posted.serverResponse.json)}`);
  assert.equal(posted.serverResponse.json.task.status, 'running', '任务句柄应为运行态');
  // 预期 2：lint 卡住期间 /api/health 立即返回 200（登记证据里冻结期间该接口挂 58 秒）
  const began = Date.now();
  const health = await f.environment.http.request('GET', '/api/health');
  const elapsed = Date.now() - began;
  assert.equal(health.status, 200, `lint 卡住期间 /api/health 应正常响应：${JSON.stringify(health.json).slice(0, 200)}`);
  assert.ok(elapsed < 3_000, `lint 卡住期间 /api/health 应毫秒级返回（实测 ${elapsed}ms）`);
  // 预期 3：任务账本显示进行中、当前阶段 lint
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task && `${task.status}:${task.stage}`), { timeout: 15_000, message: '轮询就绪：状态与阶段应为 running:lint' })
    .toBe('running:lint');
  assert.ok(notice, '复验入口应已发出');
});

/**
 * 场景：SC-04 复验进行中提示条立即显示进行中与当前阶段，刷新页面后仍显示（进度来自服务端账本），
 * 进行中不出现可点的复验按钮；SC-05 阶段推进时提示条随之更新。
 * 输入：同 SC-01 的进行中状态；lint 放行后测试替身卡住。
 * 预期：提示条出现「重新复验中」与阶段 lint；刷新页面重新打开详情仍显示进行中；阶段文字变为测试；
 * 进行中提示条上没有「在当前 dev 上重新复验」「重试收口」可点按钮；BUG-20261204-004 新增的「解除清理记录」
 * 入口在进行中同样不出现（与另两个按钮同口径互斥）。
 * 单号：BUG-20261202-007（「解除清理记录」互斥一断言归 BUG-20261204-004）。
 */
test('SC-04 进行中提示条显示阶段并在刷新后保持、阶段推进随之更新', async function testNoticeShowsRunningStageAcrossReload(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_reportWithFailedRecheck(t, stub);
  f_commitFixOnDev(f);
  stub.hold('lint');
  const notice = await f_startReverify(f, a.id);
  // 预期 1：提示条立即转为进行中并显示当前阶段 lint
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.stage), { timeout: 15_000, message: '轮询就绪：阶段应为 lint' }).toBe('lint');
  await expect(notice, '提示条应显示重新复验进行中').toContainText('重新复验中');
  await expect(notice, '应显示「lint」').toContainText('lint');
  // 预期 2：进行中不出现可点的复验按钮（二次入口禁用）
  assert.equal(await notice.getByRole('button', { name: '在当前 dev 上重新复验' }).count(), 0, '进行中不得出现可点的复验按钮');
  assert.equal(await notice.getByRole('button', { name: '重试收口' }).count(), 0, '进行中「重试收口」应同样互斥隐藏');
  assert.equal(await notice.getByRole('button', { name: '解除清理记录' }).count(), 0, '进行中「解除清理记录」应同样互斥隐藏（BUG-20261204-004）');
  // 输入：刷新页面后重新打开详情（REQ-20261215-003：条目已合入，在已合入档）
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, 'merged');
  await i_openItem(f, a.id);
  const reloaded = f.page.locator('#drawer .wt-notice');
  await expect(reloaded, '刷新后提示条仍应显示进行中（进度来自服务端账本）', '应显示「重新复验中」').toContainText('重新复验中');
  // 输入：放行 lint，测试替身卡住——阶段推进
  stub.hold('test');
  stub.release('lint', { status: 0, stdout: '', stderr: '' });
  // 预期 3：提示条阶段文字从 lint 变为登记用例测试（无需手动刷新）
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.stage), { timeout: 15_000, message: '轮询就绪：阶段应为 test' }).toBe('test');
  await expect(notice, '阶段推进后提示条应显示测试阶段', '应显示「测试」').toContainText('测试');
});

/**
 * 场景：SC-06 复验进行中再次发请求不启动第二次复验：接口对重复请求返回「已在进行中」而不是新任务。
 * 输入：同 SC-01 的进行中状态（lint 卡住）；直接再 POST 一次 worktree-cleanup。
 * 预期：重复请求返回 conflict 与同一任务；任务账本仍只有一个任务；verification 记录目录不新增并行步骤。
 * 单号：BUG-20261202-007。
 */
test('SC-06 进行中重复请求返回已在进行中且不启动第二次复验', async function testDuplicateRequestConflictsWhileRunning(t) {
  const stub = f_stubCommands(t);
  const { f, a, logDir } = await f_reportWithFailedRecheck(t, stub);
  f_commitFixOnDev(f);
  stub.hold('lint');
  await f_startReverify(f, a.id);
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 15_000, message: '轮询就绪：状态应为 running' }).toBe('running');
  const first = await f_taskOf(f, a.id);
  const stepsBefore = liteFs.existsSync(logDir) ? liteFs.readdirSync(logDir).length : 0;
  // 输入：进行中直接再发一次复验请求（页面与接口双入口共用互斥；任务归属本实例时必然存活）
  const again = await f.environment.http.request('POST', `/api/item/${a.id}/worktree-cleanup`, { atCurrent: true });
  // 预期：返回已在进行中，不产生新任务
  assert.equal(again.status, 200, `重复请求应被受理并说明进行中：${JSON.stringify(again.json)}`);
  assert.equal(again.json.conflict, true, `重复请求应返回进行中冲突：${JSON.stringify(again.json)}`);
  assert.equal(again.json.task.taskId, first.taskId, '重复请求应回传同一任务而不是新任务');
  assert.equal(again.json.accepted, undefined, '重复请求不得再返回任务句柄');
  const current = await f_taskOf(f, a.id);
  assert.equal(current.taskId, first.taskId, '任务账本应仍只有一次复验任务');
  const stepsAfter = liteFs.existsSync(logDir) ? liteFs.readdirSync(logDir).length : 0;
  assert.equal(stepsAfter, stepsBefore, '进行中重复请求不得产生第二组并行步骤记录');
});

/**
 * 场景：SC-08 替身失败时结论、记录与修复前口径一致：步骤记录文件格式与字段不变、失败原因带出、
 * 「收口待处理」不关闭、现场保留可再次复验。
 * 输入：同 SC-01 前置；异步面用例替身返回失败（非零退出）。
 * 预期：任务终态 failed、result.status=failed、原因以「已合回，复验失败」开头；最新步骤记录文件
 * 字段与同步版一致（step/at/root/revision/command/args/exitCode/stdout/stderr/error）；工作区记录
 * 保留 cleanup-pending；提示条恢复复验按钮。
 * 单号：BUG-20261202-007。
 */
test('SC-08 失败结论与步骤记录文件口径与同步版一致', async function testFailureVerdictAndRecordShapeUnchanged(t) {
  const stub = f_stubCommands(t);
  const { f, a, logDir } = await f_reportWithFailedRecheck(t, stub);
  const current = f_commitFixOnDev(f);
  stub.setAuto('test', { status: 1, stdout: 'not ok 1 - 验证示例\n', stderr: '示例失败输出\n' });
  const notice = await f_startReverify(f, a.id);
  // 预期 1：任务终态 failed，结论与同步版同口径
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 30_000, message: '轮询就绪：状态应为 failed' }).toBe('failed');
  const task = await f_taskOf(f, a.id);
  assert.equal(task.result?.status, 'failed', `失败结果应如实落账：${JSON.stringify(task.result)}`);
  assert.match(task.result?.reason || '', /^已合回，复验失败：[\s\S]*验证示例/, `失败原因应带出失败用例：${task.result?.reason}`);
  assert.ok((task.result?.verifiedTip || '').startsWith(current.slice(0, 7)) || task.result?.verifiedTip === current, `失败也应记录实际核验的提交：${task.result?.verifiedTip}`);
  // 预期 2：步骤记录文件的字段与同步执行的记录一致（以 0006.json / 0007.json 为基准形态）
  const files = liteFs.readdirSync(logDir).sort();
  const entry = JSON.parse(liteFs.readFileSync(path.join(logDir, files.at(-1)), 'utf8'));
  assert.deepEqual(Object.keys(entry),
    ['step', 'at', 'root', 'revision', 'command', 'args', 'exitCode', 'stdout', 'stderr', 'error'],
    `步骤记录文件字段应与同步版一致：${JSON.stringify(Object.keys(entry))}`);
  assert.equal(entry.step, '合回后复验', '步骤名应与同步版一致');
  assert.equal(entry.exitCode, 1, '失败退出码应如实记录');
  assert.match(entry.stdout, /not ok 1 - 验证示例/, '用例输出摘要应落记录');
  assert.equal(entry.command, 'node', '记录应写实际命令');
  // 预期 3：收口待处理不关闭，现场保留，复验按钮恢复可点
  const record = JSON.parse(liteFs.readFileSync(f_recordFile(a.id), 'utf8'));
  assert.equal(record.state, 'cleanup-pending', '复验失败后工作区记录应保留为已合回待处理');
  assert.match(record.reason || '', /复验失败/, '条目应显示这次失败的原因');
  await expect(notice, '失败后提示条应显示失败原因').toContainText('已合回，收口待处理');
  assert.equal(await notice.getByRole('button', { name: '在当前 dev 上重新复验' }).count(), 1, '失败后复验按钮应恢复可点');
});

/**
 * 场景：SC-09 替身全部通过时收口待处理关闭：结论、报告提交与合回后确认触发与修复前一致。
 * 输入：同 SC-01 前置；lint 与测试替身全部成功。
 * 预期：任务终态 done、result.status=committed、verifiedCloseout=true；工作区记录与目录清理；
 * 测试报告复验节记录当前提交；提示条消失；toast 提示已在当前 dev 上复验通过。
 * 单号：BUG-20261202-007。
 */
test('SC-09 全部通过时收口待处理关闭且结论与同步版一致', async function testSuccessClosesCloseoutUnchanged(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_reportWithFailedRecheck(t, stub);
  const current = f_commitFixOnDev(f);
  const itemRel = path.relative(i_PROJECT_ROOT, i_itemDirectory(a));
  const notice = await f_startReverify(f, a.id);
  // 预期 1：任务终态 done，结论与同步版同口径
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 30_000, message: '轮询就绪：状态应为 done' }).toBe('done');
  const task = await f_taskOf(f, a.id);
  assert.equal(task.result?.status, 'committed', `通过结果应如实落账：${JSON.stringify(task.result)}`);
  assert.equal(task.result?.verifiedCloseout, true, '通过应触发收口确认分支');
  assert.equal(task.reason, null, '通过任务不得带失败原因');
  // 预期 2：任务 done 即提示通过（toast 随任务终态触发并自动消失，先于记录清理断言）
  await expect(f.page.locator('.toast'), '应提示已在当前 dev 上复验通过', '应显示「已在当前 dev 上重新复验通过」').toContainText('已在当前 dev 上重新复验通过');
  // 预期 3：收口待处理关闭：工作区记录与目录清理、提示条消失
  await expect.poll(() => liteFs.existsSync(f_recordFile(a.id)), { timeout: 15_000, message: '复验通过后工作区记录应被清理' }).toBe(false);
  await expect(notice, '收口完成后提示条应消失').toHaveCount(0);
  // 预期 3：测试报告复验节记录当前提交（已留痕提交）
  const report = f.environment.git.i_run(['show', `HEAD:${itemRel}/test-report.md`]).stdout;
  const section = report.slice(report.indexOf('合回后复验'));
  assert.ok(section.includes(current), '已提交的测试报告复验节应记录当前提交号');
  assert.doesNotMatch(section, /复验失败/, '复验通过后报告的复验节不应带失败记录');
});

/**
 * 场景：SC-11 复验进行中 dev 前进，结果作废并提示（BUG-20261129-008 规则不变）。
 * 输入：测试替身卡住；卡住期间 dev 上再提交一笔；放行等结束。
 * 预期：任务终态 failed、原因说明 dev 已前进并带出选定与现在提交；不记通过也不记失败结论；
 * 工作区记录保留 cleanup-pending；可在新版本上再次复验（按钮恢复可点）。
 * 单号：BUG-20261202-007。
 */
test('SC-11 复验进行中 dev 前进时结果作废', async function testResultVoidsWhenDevAdvancesDuringRun(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_reportWithFailedRecheck(t, stub);
  const selected = f_commitFixOnDev(f);
  stub.hold('test');
  const notice = await f_startReverify(f, a.id);
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.stage), { timeout: 15_000, message: '轮询就绪：阶段应为 test' }).toBe('test');
  // 输入：复验用例卡住期间 dev 再前进一笔
  const later = f_commitFixOnDev(f, 'src/later.js');
  // 输入：放行测试
  stub.release('test', { status: 0, stdout: 'ok 1 - 验证示例\n', stderr: '' });
  // 预期 1：作废并如实说明两个提交
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.status), { timeout: 30_000, message: '轮询就绪：状态应为 failed' }).toBe('failed');
  const task = await f_taskOf(f, a.id);
  assert.match(task.result?.reason || '', /复验期间 dev 已前进[\s\S]*本次结果作废/, `原因应说明本次结果作废：${task.result?.reason}`);
  assert.ok((task.result?.reason || '').includes(selected) && (task.result?.reason || '').includes(later), '原因应带出选定提交与现在提交');
  // 预期 2：现场保留，可再次复验
  const record = JSON.parse(liteFs.readFileSync(f_recordFile(a.id), 'utf8'));
  assert.equal(record.state, 'cleanup-pending', '作废后工作区记录应仍是已合回待处理');
  await expect(notice, '作废后提示条应恢复收口待处理形态').toContainText('已合回，收口待处理');
  assert.equal(await notice.getByRole('button', { name: '在当前 dev 上重新复验' }).count(), 1, '作废后可在新版本上再次复验');
});

/**
 * 场景：SC-12 复验进行中服务重启：第二实例启动把遗留 running 复验任务标为中断，不记通过、
 * 「收口待处理」不关闭、可直接再次复验。
 * 输入：lint 替身卡住的进行中任务；进程启动时间探测声明为不匹配哨兵（pid 判定复用）；
 * spawn 第二实例 atb serve，打开条目详情。
 * 预期：任务账本该任务变 interrupted；工作区记录仍 cleanup-pending（verificationPending 不变）；
 * 第二实例详情提示条显示「上次复验被打断，未得出结论（不计通过）」且收口待处理、复验按钮可点。
 * 单号：BUG-20261202-007。
 */
test('SC-12 复验进行中服务重启不记通过且条目仍可复验', async function testRestartInterruptsRunningTaskWithoutPass(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_reportWithFailedRecheck(t, stub);
  f_commitFixOnDev(f);
  stub.hold('lint');
  await f_startReverify(f, a.id);
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.stage), { timeout: 15_000, message: '轮询就绪：阶段应为 lint' }).toBe('lint');
  // 输入：声明 ps 启动时间哨兵（与真实启动时间不匹配 → 判定 pid 复用），spawn 第二服务实例
  mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: `${f_SENTINEL_LSTART}\n`, stderr: '' }) });
  mgr.command('node').t_onRun(null); // serve 需内置虚拟 node 且依赖流式 stdout，spawn 前摘钩子
  const port = await (async () => {
    const probe = liteServer.createServer();
    await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve); });
    const chosen = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    return chosen;
  })();
  const server = liteChildProcess.spawn('atb', ['serve'], {
    cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port) }),
  });
  const closed = liteChildProcess.waitForClose(server);
  t.after(async () => { server.kill('SIGKILL'); await closed; });
  let stderr = '';
  server.stderr.on('data', (data) => { stderr += data; });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (data) => { if (String(data).includes('http')) resolve(); });
    server.once('exit', () => reject(new Error(`第二实例启动失败：${stderr}`)));
  });
  // 预期 1：遗留 running 任务被标为中断（不记通过）
  await expect.poll(() => {
    if (!liteFs.existsSync(f_taskLedgerFile())) return null;
    return JSON.parse(liteFs.readFileSync(f_taskLedgerFile(), 'utf8')).tasks?.[a.id]?.status || null;
  }, { timeout: 15_000, message: '服务重启后进行中的复验任务应标为中断' }).toBe('interrupted');
  const ledger = JSON.parse(liteFs.readFileSync(f_taskLedgerFile(), 'utf8')).tasks[a.id];
  assert.match(ledger.reason || '', /中断/, `中断任务应带理由：${ledger.reason}`);
  // 预期 2：不记通过：「收口待处理」不关闭，工作区记录仍 cleanup-pending
  const record = JSON.parse(liteFs.readFileSync(f_recordFile(a.id), 'utf8'));
  assert.equal(record.state, 'cleanup-pending', '中断后收口待处理不得关闭');
  assert.equal(record.cleanup?.verification ? 'kept' : 'lost', 'kept', '复验记录应保留现场');
  // 预期 3：第二实例详情提示条显示中断说明，且复验按钮可点（可直接重新复验）
  const other = await f.context.newPage();
  t.after(() => other.close());
  await other.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await other.locator('#reqView').waitFor({ timeout: 10_000 });
  await other.locator('#filterBar [data-filter="merged"]').click(); // REQ-20261215-003：条目已合入，在已合入档
  await other.locator(`#reqList .req-row[data-id="${a.id}"]`).click();
  await other.locator('#drawer .wt-notice').waitFor({ state: 'visible' });
  const otherNotice = other.locator('#drawer .wt-notice');
  await expect(otherNotice, '中断后应提示上次复验被打断', '应显示「上次复验被打断」').toContainText('上次复验被打断');
  await expect(otherNotice, '中断后仍应显示收口待处理').toContainText('已合回，收口待处理');
  const button = otherNotice.getByRole('button', { name: '在当前 dev 上重新复验' });
  await expect(button, '中断后复验按钮应可点').toBeEnabled();
});

/**
 * 场景：SC-13 中断后再次复验可完整走完：新任务不被中断任务残留阻塞，结论与记录口径同 SC-09。
 * 输入：SC-12 的中断现场；真正结束第一实例（013 修复收口锁提前释放后，第一实例的进行中任务
 * 合法持有收口锁——与真实重启一致，按收口锁文件里的持有者 pid 结束它，锁文件留盘、新复验按
 * 持有者已死 ESRCH 接管；修订登记见 BUG-20261218-018）；替身改为全部成功；在第二实例详情再次
 * 发起「在当前 dev 上重新复验」。
 * 预期：新任务完整跑完并通过，工作区记录清理；新旧任务账本各自终态（旧 interrupted、新 done）。
 * 单号：BUG-20261202-007。
 */
test('SC-13 中断后再次复验可完整走完', async function testReverifyAfterInterruptCompletes(t) {
  const stub = f_stubCommands(t);
  const { f, a } = await f_reportWithFailedRecheck(t, stub);
  f_commitFixOnDev(f);
  stub.hold('lint');
  await f_startReverify(f, a.id);
  await expect.poll(() => f_taskOf(f, a.id).then((task) => task?.stage), { timeout: 15_000, message: '轮询就绪：阶段应为 lint' }).toBe('lint');
  // 输入：模拟服务重启（第二实例 + 时间不匹配哨兵）把进行中任务标为中断
  mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: `${f_SENTINEL_LSTART}\n`, stderr: '' }) });
  mgr.command('node').t_onRun(null);
  const port = await (async () => {
    const probe = liteServer.createServer();
    await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve); });
    const chosen = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    return chosen;
  })();
  const server = liteChildProcess.spawn('atb', ['serve'], {
    cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port) }),
  });
  const closed = liteChildProcess.waitForClose(server);
  t.after(async () => { server.kill('SIGKILL'); await closed; });
  let stderr = '';
  server.stderr.on('data', (data) => { stderr += data; });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (data) => { if (String(data).includes('http')) resolve(); });
    server.once('exit', () => reject(new Error(`第二实例启动失败：${stderr}`)));
  });
  await expect.poll(() => {
    if (!liteFs.existsSync(f_taskLedgerFile())) return null;
    return JSON.parse(liteFs.readFileSync(f_taskLedgerFile(), 'utf8')).tasks?.[a.id]?.status || null;
  }, { timeout: 15_000, message: '服务重启后进行中的复验任务应标为 interrupted' }).toBe('interrupted');
  const interrupted = JSON.parse(liteFs.readFileSync(f_taskLedgerFile(), 'utf8')).tasks[a.id];
  // 输入（BUG-20261218-018 修订）：真正结束第一实例。013 修复收口锁「Promise 建立即释放」后，
  // 第一实例的复验任务（停在 lint 闸门）合法持有收口锁；真实重启场景下持有者进程已死，锁按
  // 持有者已死接管（core-base.mjs f_lockHolderIsDead）。从收口锁文件读持有者 pid，经公开门面
  // liteProcess.kill 结束第一实例，并确认持有者已死（信号 0 探测抛 ESRCH）——锁文件留盘，
  // 与真实重启一致，下一实例的新复验按同一路径接管。
  const lockFile = `${i_BOARD_ROOT}/runtime/workspaces/${a.id}.closeout.lock`;
  const lockBody = liteFs.readFileSync(lockFile, 'utf8');
  const holderPid = JSON.parse(lockBody).pid;
  assert.ok(Number.isInteger(holderPid) && holderPid > 0, `收口锁应载明合法持有者 pid：${lockBody}`);
  liteProcess.kill(holderPid, 'SIGKILL');
  // 结束是异步收尾（exit/close 事件落定后才移出进程登记表）：等有限轮宏任务直到持有者探测不到
  //（ESRCH），不睡固定时长。
  let holderDead = false;
  for (let turn = 0; turn < 50 && !holderDead; turn += 1) {
    await new Promise((resolve) => f_nextMacrotask(resolve));
    try { liteProcess.kill(holderPid, 0); } catch (error) { holderDead = error.code === 'ESRCH'; }
  }
  assert.ok(holderDead, '第一实例结束后收口锁持有者应探测不到（ESRCH）');
  // 输入：替身全部成功；在第二实例详情再次发起复验（node 钩子重新挂回供测试阶段拦截）
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test')) return undefined;
    return Promise.resolve({ status: 0, stdout: 'ok 1 - 验证示例\n', stderr: '' });
  });
  const other = await f.context.newPage();
  t.after(() => other.close());
  await other.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await other.locator('#reqView').waitFor({ timeout: 10_000 });
  await other.locator('#filterBar [data-filter="merged"]').click(); // REQ-20261215-003：条目已合入，在已合入档
  await other.locator(`#reqList .req-row[data-id="${a.id}"]`).click();
  const otherNotice = other.locator('#drawer .wt-notice');
  await otherNotice.waitFor({ state: 'visible' });
  const button = otherNotice.getByRole('button', { name: '在当前 dev 上重新复验' });
  await button.click();
  await other.locator('.confirm-wrap .confirm-box').waitFor({ state: 'visible' });
  await other.locator('.confirm-wrap .confirm-box .modal-foot button', { hasText: '开始复验' }).click();
  // 预期 1：新任务完整走完并通过，工作区记录清理
  await expect.poll(() => {
    if (!liteFs.existsSync(f_recordFile(a.id))) return 'removed';
    const ledgerNow = liteFs.existsSync(f_taskLedgerFile())
      ? JSON.parse(liteFs.readFileSync(f_taskLedgerFile(), 'utf8')).tasks?.[a.id] : null;
    return ledgerNow ? `${ledgerNow.status}:${ledgerNow.taskId}` : null;
  }, { timeout: 30_000, message: '中断后再次复验应完整走完并清理记录' }).toBe('removed');
  // 预期 2：新旧任务账本各自终态：旧任务保持 interrupted，新任务 done
  const ledger = JSON.parse(liteFs.readFileSync(f_taskLedgerFile(), 'utf8')).tasks[a.id];
  assert.equal(ledger.status, 'done', `新任务应以通过收场：${JSON.stringify(ledger)}`);
  assert.notEqual(ledger.taskId, interrupted.taskId, '再次复验应产生新任务');
  assert.equal(interrupted.status, 'interrupted', '旧中断任务的终态应保留');
  // 末段提示说明：第二实例（真实重启场景）的提示条随下次抽屉刷新收敛，toast 依赖发起页轮询，
  // 跨实例刷新时机不可靠——本例验收以账本终态（新任务 done、旧任务 interrupted 保留、记录清理）
  // 与「可直接再次发起」为准，已在上方断言。
});
