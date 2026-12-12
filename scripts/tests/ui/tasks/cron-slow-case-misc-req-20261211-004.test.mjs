// REQ-20261211-004 用例耗时告警例外登记 — SPEC-06 历史快照 / SPEC-07 输入校验 / SPEC-09 英文文案
//（浏览器黑盒，装配见共享 helper）。
// 覆盖面：历史轮显示登记前的当时判定（SC-13）、上限不大于 2000ms 拒绝（SC-14）、理由为空拒绝
//（SC-15）、英文界面词条（SC-16）。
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
  return f.page.locator('#cronResultsRegion');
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

// git 观测（内存真实 git）：最近一次提交主题与涉及文件
const f_gitLogSubjects = (f) => String(f.environment.git.i_run(['log', '--format=%s']).stdout || '');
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
 * 场景：第一轮无例外清单（A=2450ms 告警）；随后登记 A 例外（上限 5000ms）；第二轮 A=2450ms
 * 不告警；展开历史第一轮明细。
 * 输入：【命令】两轮受控输出 + 页面登记操作。
 * 预期：历史第一轮展开仍显示「用例耗时告警：1 条用例超过上限」与 A 的告警行（当时判定）、
 * 无「另有 M 条」行；最近一轮显示合理例外说明——历史展示不随后续登记重算。
 * 单号：REQ-20261211-004（SPEC-06）。
 * 登记时红灯原因：登记入口与例外判定均未实现。 */
test('SC-13 历史轮显示登记前的当时判定', async function testSlowExceptionHistoryKeepsSnapshot(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [
      { exitCode: 0, stdout: f_tap({ cases: [f_case('SC-A 慢用例', 2450)] }), events: [{ file: 'scripts/tests/a.test.mjs', name: 'SC-A 慢用例', durationMs: 2450 }] },
    ]);
  } });
  await f_ensureTask(f);
  const first = await f_runOnce(f, ['ok']);
  assert.deepEqual(first.slowCases, [{ file: 'scripts/tests/a.test.mjs', name: 'SC-A 慢用例', durationMs: 2450 }],
    `第一轮应按无清单口径告警：${JSON.stringify(first.slowCases)}`);
  const region = await f_openGlobalRegion(f);
  await f_registerException(f, region, 'SC-A 慢用例', { limit: 5, reason: '流程点击多' });
  await expect.poll(() => f_exceptionList(f).length, { timeout: 10_000, message: '登记应成功' }).toBe(1);
  const second = await f_runOnce(f, ['ok']);
  assert.equal(second.slowCases.length, 0, `第二轮起该用例不再告警：${JSON.stringify(second.slowCases)}`);
  await region.locator(`[data-cron-expand="${first.id}"]`).click({ timeout: f_RED_TIMEOUT });
  const detail = region.locator('.cron-run-detail').first();
  await expect(detail, '历史运行展开应出现').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(detail.locator('.cron-slow-cases-head'), '历史轮首行应保持当时判定的文案与条数').toContainText('用例耗时告警：1 条用例超过上限', { timeout: f_RED_TIMEOUT });
  await expect(detail.locator('.cron-slow-case').filter({ hasText: 'SC-A 慢用例' }), '历史轮应显示当时的告警行').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(detail.getByText(/另有 .+ 条已登记例外/), '历史轮不应出现登记后的合理例外说明').toHaveCount(0);
});

/**
 * 场景：登记弹窗把上限改为 2（=2000ms，不大于 2000）保存。
 * 输入：【页面】上限 2、理由已填。
 * 预期：保存被拒，上限行下方红字「上限必须大于 2 秒」，弹窗不关闭、已填内容保留；清单不变、
 * git 无新增留痕提交；改回合法值后可重新保存成功。
 * 单号：REQ-20261211-004（SPEC-07）。
 * 登记时红灯原因：登记弹窗未实现。 */
test('SC-14 上限不大于 2000ms 拒绝保存', async function testSlowExceptionRejectsBadLimit(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-Z 慢用例', 2450)] }),
      events: [{ file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', durationMs: 2450 }],
    }]);
  } });
  await f_ensureTask(f);
  await f_runOnce(f, ['ok']);
  const region = await f_openGlobalRegion(f);
  const line = region.locator('.cron-slow-case').filter({ hasText: 'SC-Z 慢用例' });
  const registerBtn = line.getByRole('button', { name: '登记为例外' });
  await expect(registerBtn, '告警行应有「登记为例外」按钮（恰一个）').toHaveCount(1, { timeout: f_RED_TIMEOUT });
  await registerBtn.click({ timeout: f_RED_TIMEOUT });
  const dialog = f.page.locator('.modal').filter({ hasText: '登记耗时例外' });
  await expect(dialog, '登记弹窗应出现').toBeVisible({ timeout: f_RED_TIMEOUT });
  const beforeSubjects = f_gitLogSubjects(f);
  await dialog.locator('input[type=number]').fill('2');
  await dialog.locator('textarea').fill('理由已填');
  await dialog.getByRole('button', { name: '保存', exact: true }).click({ timeout: f_RED_TIMEOUT });
  await expect(dialog.getByText('上限必须大于 2 秒').first(), '应显示上限校验红字').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(dialog, '弹窗应保留现场不关闭').toBeVisible({ timeout: f_RED_TIMEOUT });
  assert.equal(await dialog.locator('textarea').inputValue(), '理由已填', '校验失败后已填理由应保留');
  assert.equal(f_exceptionList(f).length, 0, `校验失败清单不应变化：${JSON.stringify(f_exceptionList(f))}`);
  assert.equal(f_gitLogSubjects(f), beforeSubjects, `校验失败不应产生留痕提交：${JSON.stringify(f_gitLogSubjects(f))}`);
  await dialog.locator('input[type=number]').fill('5.5');
  await dialog.getByRole('button', { name: '保存', exact: true }).click({ timeout: f_RED_TIMEOUT });
  await expect.poll(() => f_exceptionList(f).length, { timeout: 10_000, message: '修正后应可重新保存' }).toBe(1);
});

/**
 * 场景：登记弹窗理由清空后保存。
 * 输入：【页面】上限预填不动、理由清空。
 * 预期：保存被拒，理由行下方红字「理由不能为空」；清单不变、无 Git 留痕提交。
 * 单号：REQ-20261211-004（SPEC-07）。
 * 登记时红灯原因：登记弹窗未实现。 */
test('SC-15 理由为空拒绝保存', async function testSlowExceptionRejectsEmptyReason(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-Z 慢用例', 2450)] }),
      events: [{ file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', durationMs: 2450 }],
    }]);
  } });
  await f_ensureTask(f);
  await f_runOnce(f, ['ok']);
  const region = await f_openGlobalRegion(f);
  const line = region.locator('.cron-slow-case').filter({ hasText: 'SC-Z 慢用例' });
  const registerBtn = line.getByRole('button', { name: '登记为例外' });
  await expect(registerBtn, '告警行应有「登记为例外」按钮（恰一个）').toHaveCount(1, { timeout: f_RED_TIMEOUT });
  await registerBtn.click({ timeout: f_RED_TIMEOUT });
  const dialog = f.page.locator('.modal').filter({ hasText: '登记耗时例外' });
  await expect(dialog, '登记弹窗应出现').toBeVisible({ timeout: f_RED_TIMEOUT });
  const beforeSubjects = f_gitLogSubjects(f);
  await dialog.locator('textarea').fill('');
  await dialog.getByRole('button', { name: '保存', exact: true }).click({ timeout: f_RED_TIMEOUT });
  await expect(dialog.getByText('理由不能为空').first(), '应显示理由校验红字').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(dialog, '弹窗应保留现场不关闭').toBeVisible({ timeout: f_RED_TIMEOUT });
  assert.equal(f_exceptionList(f).length, 0, `校验失败清单不应变化：${JSON.stringify(f_exceptionList(f))}`);
  assert.equal(f_gitLogSubjects(f), beforeSubjects, `校验失败不应产生留痕提交：${JSON.stringify(f_gitLogSubjects(f))}`);
});

/**
 * 场景：界面切英文，一轮有告警（含超限例外标注）与合理例外。
 * 输入：【页面】#btnLang 切英文 + 受控一轮输出（预置清单一条超限、一条合理）。
 * 预期：告警首行、例外标注、另有 M 条说明与页脚功能说明均显示英文（标注含 registered exception
 * 与 limit，无中文残留）。
 * 单号：REQ-20261211-004（SPEC-09）。
 * 登记时红灯原因：例外机制与对应英文词条均未实现。 */
test('SC-16 英文界面显示对应英文文案', async function testSlowExceptionEnglishTexts(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-A 超限用例', 5300), f_case('SC-B 内用例', 3100)] }),
      events: [
        { file: 'scripts/tests/a.test.mjs', name: 'SC-A 超限用例', durationMs: 5300 },
        { file: 'scripts/tests/b.test.mjs', name: 'SC-B 内用例', durationMs: 3100 },
      ],
    }]);
    f_seedExceptions(fs, [
      { id: 'sle-seed-a', file: 'scripts/tests/a.test.mjs', name: 'SC-A 超限用例', limitMs: 4000, reason: '历史登记', createdBy: 'web', createdAt: '2026-12-10T22:00:00.000Z' },
      { id: 'sle-seed-b', file: 'scripts/tests/b.test.mjs', name: 'SC-B 内用例', limitMs: 4000, reason: '历史登记', createdBy: 'web', createdAt: '2026-12-10T22:01:00.000Z' },
    ]);
  } });
  await f_ensureTask(f);
  await f_runOnce(f, ['ok']);
  await f.page.locator('#btnLang').click(); // 全局面板未开时顶栏语言按钮可点
  const region = await f_openGlobalRegion(f);
  const head = region.locator('.cron-slow-cases-head');
  assert.match(await head.innerText(), /Slow-case alert[\s\S]*over the limit/, `英文首行应为超过上限口径：${await head.innerText()}`);
  const alertLine = region.locator('.cron-slow-case').filter({ hasText: 'SC-A 超限用例' });
  await expect(alertLine, '超限例外的英文标注应含 registered exception 与 limit').toContainText(/registered exception[\s\S]*limit/i, { timeout: f_RED_TIMEOUT });
  const okLine = region.getByText(/1 registered exception/i);
  await expect(okLine, '合理例外说明应显示英文').toBeVisible({ timeout: f_RED_TIMEOUT });
  // 页脚功能说明在任务模块「定时任务」页签（先进入页签再断言英文说明含例外说法）；
  // 切英文后顶栏页签按钮名按 i18n 同步为「Tasks」，按当前语言定位
  await f.page.getByRole('button', { name: 'Tasks', exact: true }).click({ timeout: f_RED_TIMEOUT });
  await expect(f.page.locator('#runsView'), '点「任务」页签后应进入任务模块').toBeVisible({ timeout: f_RED_TIMEOUT });
  await f.page.locator('#runsView [data-bmode="cron"]').click({ timeout: f_RED_TIMEOUT });
  const footer = f.page.locator('#runsView .cron-panel > p.muted.small');
  await expect(footer, '页脚功能说明应含英文例外说法').toContainText(/registered exception/i, { timeout: f_RED_TIMEOUT });
});
