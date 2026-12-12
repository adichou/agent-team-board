// REQ-20261211-004 用例耗时告警例外登记 — SPEC-02 例外登记（浏览器黑盒，装配见共享 helper）。
// 覆盖面：登记成功落清单并 Git 留痕（SC-03）、上限预填可改（SC-04）、重复登记防重（SC-05，
// 兼 SPEC-08 异常流程）。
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
 * 场景：一轮有带文件的告警用例（2450ms），在告警行点「登记为例外」，弹窗预填 5.5 秒，填理由保存。
 * 输入：【页面】告警行按钮 + 登记弹窗；【文件】清单 agent-team-board/data/cron/slow-case-exceptions.json；
 * 【Git】目标项目内存真实 git。
 * 预期：弹窗只读显示用例名与文件路径、上限预填 5.5（2450+3000=5450→5.5）；保存成功后清单恰含
 * 新条目（file、name、limitMs=5500、reason、createdBy=web、createdAt 为 ISO 时间）；git log 最新
 * 提交主题含「登记」与用例名；最新提交只涉及清单文件。
 * 单号：REQ-20261211-004（SPEC-02）。
 * 登记时红灯原因：告警行没有「登记为例外」按钮与登记弹窗，清单文件与留痕提交均未实现。 */
test('SC-03 登记成功落清单并留痕提交', async function testSlowExceptionRegisterPersistsAndTraces(t) {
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
  await expect(line, '告警行应可见').toBeVisible({ timeout: f_RED_TIMEOUT });
  const registerBtn = line.getByRole('button', { name: '登记为例外' });
  assert.equal(await registerBtn.count(), 1, '告警行应有「登记为例外」按钮');
  await registerBtn.click({ timeout: f_RED_TIMEOUT });
  const dialog = f.page.locator('.modal').filter({ hasText: '登记耗时例外' });
  await expect(dialog, '登记弹窗应出现').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(dialog, '弹窗应带入用例名').toContainText('SC-Z 慢用例', { timeout: f_RED_TIMEOUT });
  await expect(dialog, '弹窗应带入文件相对路径').toContainText('scripts/tests/slow/slow.test.mjs', { timeout: f_RED_TIMEOUT });
  const limitInput = dialog.locator('input[type=number]');
  assert.equal(Number(await limitInput.inputValue()), 5.5, `上限应预填该轮耗时 + 3 秒（5.5）：${await limitInput.inputValue()}`);
  await dialog.locator('textarea').fill('流程需要 41 次点击，单独运行 3.3 秒');
  await dialog.getByRole('button', { name: '保存', exact: true }).click({ timeout: f_RED_TIMEOUT });
  await expect.poll(() => f_exceptionList(f).length, { timeout: 10_000, message: '清单应出现新条目' }).toBe(1);
  const entry = f_exceptionList(f)[0];
  assert.equal(entry.file, 'scripts/tests/slow/slow.test.mjs', `清单应记录文件相对路径：${JSON.stringify(entry)}`);
  assert.equal(entry.name, 'SC-Z 慢用例', `清单应记录用例名：${JSON.stringify(entry)}`);
  assert.equal(entry.limitMs, 5500, `清单应记录上限毫秒：${JSON.stringify(entry)}`);
  assert.equal(entry.reason, '流程需要 41 次点击，单独运行 3.3 秒', `清单应记录理由：${JSON.stringify(entry)}`);
  assert.equal(entry.createdBy, 'web', `登记人应自动记入口标识：${JSON.stringify(entry)}`);
  assert.ok(Number.isFinite(Date.parse(entry.createdAt)), `登记时间应为 ISO 时间：${JSON.stringify(entry)}`);
  const subjects = f_gitLogSubjects(f);
  assert.match(subjects, /登记.*SC-Z 慢用例/s, `应有「登记」留痕提交且主题含用例名：${JSON.stringify(subjects)}`);
  const files = f_gitLastFiles(f);
  assert.match(files, /agent-team-board\/data\/cron\/slow-case-exceptions\.json/, `留痕提交应只圈清单文件：${JSON.stringify(files)}`);
});

/**
 * 场景：同 SC-03 的入口，但把预填 5.5 改成 9 再保存。
 * 输入：【页面】登记弹窗上限输入 9。
 * 预期：清单条目 limitMs=9000（预填只是建议值），git 留痕主题仍含「登记」。
 * 单号：REQ-20261211-004（SPEC-02）。
 * 登记时红灯原因：登记入口未实现。 */
test('SC-04 上限预填可改', async function testSlowExceptionPrefillEditable(t) {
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
  await f_registerException(f, region, 'SC-Z 慢用例', { limit: 9, reason: '流程需要 41 次点击' });
  await expect.poll(() => f_exceptionList(f).length, { timeout: 10_000, message: '清单应出现新条目' }).toBe(1);
  assert.equal(f_exceptionList(f)[0].limitMs, 9000, `预填可改：应保存修改后的上限：${JSON.stringify(f_exceptionList(f)[0])}`);
  assert.match(f_gitLogSubjects(f), /登记/, `登记应有留痕提交：${JSON.stringify(f_gitLogSubjects(f))}`);
});

/**
 * 场景：清单已含该用例的例外（本轮耗时在合理内、行随「另有 M 条」展示），再对该行的
 * 「登记为例外」按钮点击。
 * 输入：【文件】预置清单含 SC-Z 的例外；【页面】重复登记操作（点按钮）。
 * 预期：点击后 toast 提示「该用例已登记例外，可在例外清单中修改」（不打开重复登记弹窗），
 * 清单仍只有一条该用例例外，git 无新增「登记」留痕提交。提示断言定位 #toast：合理例外行内的
 * 静态提示文案与本提示相同，全页文本匹配会在未点击时假通过。
 * 单号：REQ-20261211-004（SPEC-08 异常流程「重复登记防重」）。 */
test('SC-05 重复登记不创建重复条目', async function testSlowExceptionRegisterDuplicateRejected(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-Z 慢用例', 2450)] }),
      events: [{ file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', durationMs: 2450 }],
    }]);
    f_seedExceptions(fs, [{ id: 'sle-seed-1', file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-Z 慢用例', limitMs: 5000, reason: '既有登记', createdBy: 'web', createdAt: '2026-12-10T22:00:00.000Z' }]);
  } });
  await f_ensureTask(f);
  await f_runOnce(f, ['ok']);
  const region = await f_openGlobalRegion(f);
  const beforeSubjects = f_gitLogSubjects(f);
  const line = region.locator('.cron-slow-case').filter({ hasText: 'SC-Z 慢用例' });
  await expect(line, '该用例所在行应可定位').toBeVisible({ timeout: f_RED_TIMEOUT });
  const registerBtn = line.getByRole('button', { name: '登记为例外' });
  assert.equal(await registerBtn.count(), 1, '该行应有「登记为例外」按钮');
  await registerBtn.click({ timeout: f_RED_TIMEOUT });
  const toast = f.page.locator('#toast');
  await expect(toast, '点击后应 toast 提示该用例已登记例外并引导走修改').toContainText('该用例已登记例外，可在例外清单中修改', { timeout: f_RED_TIMEOUT });
  assert.equal(f_exceptionList(f).length, 1, `不应创建重复条目：${JSON.stringify(f_exceptionList(f))}`);
  assert.equal(f_gitLogSubjects(f), beforeSubjects, `重复登记不应产生新留痕提交：${JSON.stringify(f_gitLogSubjects(f))}`);
});

