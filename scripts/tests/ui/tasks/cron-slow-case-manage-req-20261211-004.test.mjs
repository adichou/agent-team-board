// REQ-20261211-004 用例耗时告警例外登记 — SPEC-05 清单管理与 SPEC-08 容错（浏览器黑盒，装配见共享 helper）。
// 覆盖面：清单查看与修改并留痕（SC-10）、撤销登记留痕且下一轮回到 2000 判定（SC-11）、
// 非 git 仓库登记不阻断（SC-12，兼 SPEC-08）。
import { register } from 'node:module';
import { after, test } from 'node:test';

import assert from 'node:assert/strict';
import path from 'node:path';
import { expect } from '@playwright/test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_openBoard = i_openBoard;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EXCEPTIONS_FILE = `${i_BOARD_ROOT}/data/cron/slow-case-exceptions.json`;
const f_EPOCH = Date.parse('2026-12-11T10:00:30.000Z');

// 红灯路径的界面断言用短超时：预期缺失的元素快速失败（有效红灯不靠等满默认 5 秒）
const f_RED_TIMEOUT = 3000;

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_runs = (f) => (f.environment.fs.exists(f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_exceptionList = (f) =>
  (f.environment.fs.exists(f_EXCEPTIONS_FILE) ? f_readJson(f, f_EXCEPTIONS_FILE).exceptions : []);

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_createTask = (f) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '* * * * *', enabled: true });

const f_ensureTask = async (f) => {
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
};

// 参数值解析：兼容 --name=value 与 --name value 两种形态，返回该参数的全部值（保序）
function f_argValues(argv, name) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name) { out.push(argv[i + 1]); i += 1; }
    else if (String(argv[i]).startsWith(`${name}=`)) out.push(String(argv[i]).slice(name.length + 1));
  }
  return out;
}

// npm 用户命令替身：outputs 队列按测试段逐次消耗（用尽重复最后一条）。
// 每项 { exitCode=0, stdout, events=null, recordArgv=false }：
//   stdout — 写进测试进程 stdout 的 TAP 文本；
//   events — [{ file(项目相对路径), name, durationMs }]，替身按收到的 --test-reporter-destination
//            参数把 node:test 事件流（test:pass 行，带绝对 file 与 durationMs）写成 JSONL；
//            null 表示不写事件文件（模拟项目脚本不接受附加参数 / reporter 写文件失败）；
//   recordArgv — 把本次测试段 argv 存进 f_NPM_TEST_ARGVS（供 SPEC-01 断言附加参数形态）。
const f_NPM_TEST_ARGVS = [];

function f_setupNpm(fs, outputs) {
  (fs.writeTextFile ?? fs.writeFileSync.bind(fs))('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
  let index = 0;
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { proc.emit('exit', 0, null); proc.emit('close', 0, null); return; } // lint 段即时通过，序列只按测试段消耗
      const item = outputs[Math.min(index, outputs.length - 1)];
      index += 1;
      if (item.recordArgv) f_NPM_TEST_ARGVS.push([...argv]);
      const destinations = f_argValues(argv, '--test-reporter-destination');
      const eventsFile = destinations.find((d) => d && d !== 'stdout');
      if (eventsFile && Array.isArray(item.events)) {
        const jsonl = item.events.map((e) => JSON.stringify({
          type: 'test:pass', name: e.name, file: path.join(i_PROJECT_ROOT, e.file), nesting: e.nesting ?? 0, durationMs: e.durationMs,
        })).join('\n') + '\n';
        (fs.writeTextFile ?? fs.writeFileSync.bind(fs))(eventsFile, jsonl);
      }
      if (item.stdout) proc.stdout.write(item.stdout);
      proc.emit('exit', item.exitCode ?? 0, null);
      proc.emit('close', item.exitCode ?? 0, null);
    },
  });
}

// 一条通过的用例块（TAP：ok 行 + duration_ms YAML 面）
const f_case = (name, durationMs) => `ok 1 - ${name}\n  ---\n  duration_ms: ${durationMs}\n  ...`;

function f_tap({ cases, failCount = 0 }) {
  const lines = ['TAP version 13', ...cases, '1..1', `# tests ${cases.length}`, `# pass ${cases.length - failCount}`, `# fail ${failCount}`];
  return `${lines.join('\n')}\n`;
}

// 预置例外清单（登记时的清单文件口径见 README SPEC-02）
function f_seedExceptions(fs, exceptions) {
  (fs.writeTextFile ?? fs.writeFileSync.bind(fs))(f_EXCEPTIONS_FILE, JSON.stringify({ version: 1, exceptions }, null, 2));
}

// 触发一次到点运行并等它落终态：返回本次新出现的运行记录（按触发前后的账本差集识别）
async function f_runOnce(f, statuses) {
  const before = new Set(f_runs(f).map((r) => r.id));
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => {
    const fresh = f_runs(f).filter((r) => !before.has(r.id));
    return fresh.length === 1 && statuses.includes(fresh[0].status) ? fresh[0].status : null;
  }, { timeout: 30_000, message: `本次运行应落入终态（${statuses.join(' / ')}）` }).toBeTruthy();
  return f_runs(f).find((r) => !before.has(r.id));
}

// 打开全局面板「定时测试结果」区（登记入口与告警块在全局面板与任务页签共用同一渲染）
async function f_openGlobalRegion(f) {
  await f.page.locator('#btnGlobal').click();
  return f.page.locator('[aria-label="定时测试结果"]');
}

// 登记弹窗操作：点告警行「登记为例外」→ 弹窗里改上限 / 填理由 → 保存（定位全部按文案，绑定规格界面设计）
async function f_registerException(f, region, caseName, { limit, reason }) {
  const line = region.locator('.cron-slow-case').filter({ hasText: caseName });
  await expect(line, `告警行应可定位（${caseName}）`).toBeVisible({ timeout: f_RED_TIMEOUT });
  const registerBtn = line.getByRole('button', { name: '登记为例外' });
  assert.equal(await registerBtn.count(), 1, `告警行应有「登记为例外」按钮（${caseName}）`);
  await registerBtn.click({ timeout: f_RED_TIMEOUT });
  const dialog = f.page.locator('.modal').filter({ hasText: '登记耗时例外' });
  await expect(dialog, '登记弹窗应出现').toBeVisible({ timeout: f_RED_TIMEOUT });
  if (limit !== undefined) await dialog.locator('input[type=number]').fill(String(limit));
  await dialog.locator('textarea').fill(reason);
  await dialog.getByRole('button', { name: '保存', exact: true }).click({ timeout: f_RED_TIMEOUT });
}

// git 观测（内存真实 git）：最近一次提交主题与涉及文件。涉及文件用 diff-tree（本环境 git 观测
// 的支持口径，与 i_gitFace.i_log 同款；`show --stat --name-only` 在该实现里被忽略、只输出 format
// 结果，不能作为文件列表观测通道）
const f_gitLogSubjects = (f) => String(f.environment.git.i_run(['log', '--format=%s']).stdout || '');
const f_gitLastFiles = (f) => String(f.environment.git.i_run(['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD']).stdout || '');

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-coverage-duration 同型）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

/**
 * 场景：预置清单一条例外，打开「查看全部例外」，点「修改」把上限 6 秒改 3.5 秒并改理由保存。
 * 输入：【页面】清单弹窗 + 修改弹窗；【Git】内存真实 git。
 * 预期：清单可见文件、用例名、上限、理由、登记时间；修改弹窗预填现值；保存后 limitMs=3500、
 * 理由更新、updatedAt 更新；git log 新增「修改」留痕提交且只圈清单文件。
 * 单号：REQ-20261211-004（SPEC-05）。
 * 登记时红灯原因：清单入口与修改弹窗未实现。 */
test('SC-10 清单查看与修改并留痕', async function testSlowExceptionListEditAndTrace(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{ exitCode: 0, stdout: f_tap({ cases: [f_case('占位用例', 10)] }), events: [] }]);
    f_seedExceptions(fs, [{ id: 'sle-seed-1', file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', limitMs: 6000, reason: '首次登记理由', createdBy: 'web', createdAt: '2026-12-10T22:00:00.000Z' }]);
  } });
  await f_ensureTask(f);
  const region = await f_openGlobalRegion(f);
  const listEntry = region.getByRole('button', { name: /查看全部例外（1 条）/ });
  await expect(listEntry, '应有「查看全部例外」入口（恰一个）').toHaveCount(1, { timeout: f_RED_TIMEOUT });
  await listEntry.click({ timeout: f_RED_TIMEOUT });
  const listDialog = f.page.locator('.modal').filter({ hasText: '用例耗时例外' });
  await expect(listDialog, '清单弹窗应出现').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(listDialog, '清单应显示用例名').toContainText('SC-Z 慢用例', { timeout: f_RED_TIMEOUT });
  await expect(listDialog, '清单应显示文件路径').toContainText('scripts/tests/slow/slow.test.mjs', { timeout: f_RED_TIMEOUT });
  await expect(listDialog, '清单应显示理由').toContainText('首次登记理由', { timeout: f_RED_TIMEOUT });
  await listDialog.getByRole('button', { name: '修改', exact: true }).click({ timeout: f_RED_TIMEOUT });
  const editDialog = f.page.locator('.modal').filter({ hasText: '修改耗时例外' });
  await expect(editDialog, '修改弹窗应出现并预填现值').toBeVisible({ timeout: f_RED_TIMEOUT });
  assert.equal(Number(await editDialog.locator('input[type=number]').inputValue()), 6, '修改弹窗上限应预填现值 6 秒');
  await editDialog.locator('input[type=number]').fill('3.5');
  await editDialog.locator('textarea').fill('修订：并行争抢下的合理上限');
  await editDialog.getByRole('button', { name: '保存', exact: true }).click({ timeout: f_RED_TIMEOUT });
  await expect.poll(() => (f_exceptionList(f)[0] || {}).limitMs, { timeout: 10_000, message: '清单上限应更新' }).toBe(3500);
  assert.equal(f_exceptionList(f)[0].reason, '修订：并行争抢下的合理上限', `理由应更新：${JSON.stringify(f_exceptionList(f)[0])}`);
  assert.ok(Number.isFinite(Date.parse(f_exceptionList(f)[0].updatedAt)), `updatedAt 应为 ISO 时间：${JSON.stringify(f_exceptionList(f)[0])}`);
  const subjects = f_gitLogSubjects(f);
  assert.match(subjects, /修改.*SC-Z 慢用例/s, `修改应有「修改」留痕提交：${JSON.stringify(subjects)}`);
  assert.match(f_gitLastFiles(f), /slow-case-exceptions\.json/, `修改留痕应只圈清单文件：${JSON.stringify(f_gitLastFiles(f))}`);
});

/**
 * 场景：预置清单一条例外（上限 5000ms）；第一轮该用例 2450ms 不告警；撤销登记（确认）后
 * 第二轮同耗时再跑。
 * 输入：【页面】清单撤销 + 确认框；【命令】两轮受控输出。
 * 预期：撤销需确认；撤销后清单为空且 git log 含「撤销」留痕提交；第一轮 slowExceptionsOk 含该条、
 * 第二轮起该用例回到 slowCases（2450>2000 告警）且 slowExceptionsOk 为空。
 * 单号：REQ-20261211-004（SPEC-05）。
 * 登记时红灯原因：清单撤销入口未实现，例外判定未实现。 */
test('SC-11 撤销登记留痕且下一轮回到 2000 判定', async function testSlowExceptionRevokeAndNextRun(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [
      { exitCode: 0, stdout: f_tap({ cases: [f_case('SC-Z 慢用例', 2450)] }), events: [{ file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', durationMs: 2450 }] },
    ]);
    f_seedExceptions(fs, [{ id: 'sle-seed-1', file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', limitMs: 5000, reason: '待撤销', createdBy: 'web', createdAt: '2026-12-10T22:00:00.000Z' }]);
  } });
  await f_ensureTask(f);
  const first = await f_runOnce(f, ['ok']);
  assert.deepEqual(first.slowExceptionsOk, [{ file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', durationMs: 2450, limitMs: 5000 }],
    `第一轮该用例应在合理例外里：${JSON.stringify(first.slowExceptionsOk)}`);
  assert.equal(first.slowCases.length, 0, `第一轮不应告警：${JSON.stringify(first.slowCases)}`);
  const region = await f_openGlobalRegion(f);
  const listEntry = region.getByRole('button', { name: /查看全部例外（1 条）/ });
  await expect(listEntry, '应有「查看全部例外」入口（恰一个）').toHaveCount(1, { timeout: f_RED_TIMEOUT });
  await listEntry.click({ timeout: f_RED_TIMEOUT });
  const listDialog = f.page.locator('.modal').filter({ hasText: '用例耗时例外' });
  await expect(listDialog, '清单弹窗应出现').toBeVisible({ timeout: f_RED_TIMEOUT });
  await listDialog.getByRole('button', { name: '撤销', exact: true }).click({ timeout: f_RED_TIMEOUT });
  const confirmDialog = f.page.locator('.modal-wrap').filter({ hasText: /撤销后该用例将回到 2 秒判定上限/ });
  await expect(confirmDialog, '撤销应有确认框').toBeVisible({ timeout: f_RED_TIMEOUT });
  await confirmDialog.getByRole('button', { name: /确认|确定/ }).last().click({ timeout: f_RED_TIMEOUT });
  await expect.poll(() => f_exceptionList(f).length, { timeout: 10_000, message: '撤销后清单应为空' }).toBe(0);
  assert.match(f_gitLogSubjects(f), /撤销.*SC-Z 慢用例/s, `撤销应有「撤销」留痕提交：${JSON.stringify(f_gitLogSubjects(f))}`);
  const second = await f_runOnce(f, ['ok']);
  assert.deepEqual(second.slowCases, [{ file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', durationMs: 2450 }],
    `撤销后该用例下一轮应回到 2000 判定：${JSON.stringify(second.slowCases)}`);
  assert.deepEqual(second.slowExceptionsOk, [], `撤销后不应再有合理例外：${JSON.stringify(second.slowExceptionsOk)}`);
});

/**
 * 场景：目标项目不是 git 仓库，登记一条例外保存。
 * 输入：【环境】f_openBoard({ git: false })；【页面】登记操作。
 * 预期：保存成功、清单已写入；界面提示「Git 留痕未完成」与可读原因；不抛错、不回滚。
 * 单号：REQ-20261211-004（SPEC-08）。
 * 登记时红灯原因：登记入口未实现。 */
test('SC-12 非 git 仓库登记不阻断', async function testSlowExceptionNonGitRepoStillSaves(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { git: false, setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-Z 慢用例', 2450)] }),
      events: [{ file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', durationMs: 2450 }],
    }]);
  } });
  await f_ensureTask(f);
  await f_runOnce(f, ['ok']);
  const region = await f_openGlobalRegion(f);
  await f_registerException(f, region, 'SC-Z 慢用例', { limit: 5.5, reason: '流程点击多' });
  await expect.poll(() => f_exceptionList(f).length, { timeout: 10_000, message: '非 git 仓库下清单也应保存' }).toBe(1);
  await expect(f.page.getByText('Git 留痕未完成', { exact: false }).first(), '应提示 Git 留痕未完成及原因').toBeVisible({ timeout: f_RED_TIMEOUT });
});
