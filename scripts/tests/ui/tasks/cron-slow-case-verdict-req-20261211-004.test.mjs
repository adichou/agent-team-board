// REQ-20261211-004 用例耗时告警例外登记 — SPEC-03 判定规则（浏览器黑盒，装配见共享 helper）。
// 覆盖面：未登记严格大于 2000ms 告警与首行文案（SC-06）、已登记在合理耗时内不告警且「另有 M 条」
// 可见（SC-07，兼 SPEC-04）、已登记超上限照常告警并注明（SC-08）、同名用例按文件精确命中（SC-09）。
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

// 预置例外清单（登记时的清单文件口径见 README SPEC-02）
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
// git 观测（内存真实 git）：最近一次提交主题与涉及文件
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
 * 场景：清单为空，一条 2450ms、一条 300ms（均带文件）。
 * 输入：【命令】npm 替身 TAP + 事件文件。
 * 预期：slowCases 只含 2450ms 那条且无 exceptionLimitMs；摘要与界面告警首行均为
 * 「用例耗时告警：1 条用例超过上限」；无「另有 M 条」行（M=0 不显示）。
 * 单号：REQ-20261211-004（SPEC-03 / SPEC-04）。
 * 当前红灯原因：首行文案仍为「超过 2 秒」。 */
test('SC-06 未登记用例严格大于 2000ms 照常告警', async function testSlowCaseUnregisteredAlertsOverTwoSeconds(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-A 慢用例', 2450), f_case('SC-B 快用例', 300)] }),
      events: [
        { file: 'scripts/tests/a.test.mjs', name: 'SC-A 慢用例', durationMs: 2450 },
        { file: 'scripts/tests/b.test.mjs', name: 'SC-B 快用例', durationMs: 300 },
      ],
    }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  assert.deepEqual(run.slowCases, [{ file: 'scripts/tests/a.test.mjs', name: 'SC-A 慢用例', durationMs: 2450 }],
    `只应告警未登记且超 2 秒的那条：${JSON.stringify(run.slowCases)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/m, `摘要首行应为「超过上限」且 N=1：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-slow-cases-head'), '界面告警首行应为「超过上限」').toContainText('用例耗时告警：1 条用例超过上限', { timeout: f_RED_TIMEOUT });
  await expect(region.getByText(/另有 .+ 条已登记例外/), 'M=0 时不应显示另有例外行').toHaveCount(0);
});

/**
 * 场景：清单登记 A 用例上限 6000ms；本轮 A=4600ms、B=2450ms（未登记）。
 * 输入：【文件】预置清单 A 的例外；【命令】事件文件两条用例。
 * 预期：告警只含 B（首行 N=1）；账本 slowExceptionsOk 恰含 A（file、name、durationMs、limitMs）；
 * 界面告警块下有「另有 1 条已登记例外在合理耗时内」，展开后列出「A 用例名 · 4600ms（上限 6 秒）」
 * 且明细行不带告警样式类名。
 * 单号：REQ-20261211-004（SPEC-03 / SPEC-04）。
 * 当前红灯原因：无例外判定与 slowExceptionsOk 账本字段，「另有 M 条」行与展开未实现。 */
test('SC-07 已登记例外在合理耗时内不告警且能看到', async function testSlowExceptionWithinLimitNotAlerted(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-A 内用例', 4600), f_case('SC-B 慢用例', 2450)] }),
      events: [
        { file: 'scripts/tests/a.test.mjs', name: 'SC-A 内用例', durationMs: 4600 },
        { file: 'scripts/tests/b.test.mjs', name: 'SC-B 慢用例', durationMs: 2450 },
      ],
    }]);
    f_seedExceptions(fs, [{ id: 'sle-seed-a', file: 'scripts/tests/a.test.mjs', name: 'SC-A 内用例', limitMs: 6000, reason: '流程点击多', createdBy: 'web', createdAt: '2026-12-10T22:00:00.000Z' }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  assert.deepEqual(run.slowCases, [{ file: 'scripts/tests/b.test.mjs', name: 'SC-B 慢用例', durationMs: 2450 }],
    `告警应只含未登记的 B：${JSON.stringify(run.slowCases)}`);
  assert.deepEqual(run.slowExceptionsOk, [{ file: 'scripts/tests/a.test.mjs', name: 'SC-A 内用例', durationMs: 4600, limitMs: 6000 }],
    `合理例外应落账 slowExceptionsOk：${JSON.stringify(run.slowExceptionsOk)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/m, `首行 N 只计告警条数：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  const okLine = region.getByText('另有 1 条已登记例外在合理耗时内', { exact: false });
  await expect(okLine, '应显示合理例外说明行').toBeVisible({ timeout: f_RED_TIMEOUT });
  await region.getByRole('button', { name: '展开', exact: false }).first().click({ timeout: f_RED_TIMEOUT });
  const detail = region.locator('.cron-slow-exceptions-ok-detail');
  await expect(detail, '展开后应列出合理例外明细').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(detail, '明细应含用例与耗时').toContainText('SC-A 内用例 · 4600ms', { timeout: f_RED_TIMEOUT });
  await expect(detail, '明细应注明上限').toContainText('上限 6 秒', { timeout: f_RED_TIMEOUT });
  await expect(detail.locator('.cron-slow-case'), '合理例外明细不应使用告警样式').toHaveCount(0);
});

/**
 * 场景：清单登记 A（上限 4000ms）与 B（上限 4000ms）；本轮 A=5300ms（超上限）、B=3100ms（合理内）。
 * 输入：【文件】预置清单两条例外；【命令】事件文件两条用例。
 * 预期：告警恰含 A 且首行 N=1；A 行尾带「（已登记例外，上限 4 秒）」；账本 A 元素带
 * exceptionLimitMs=4000；slowExceptionsOk 恰含 B。
 * 单号：REQ-20261211-004（SPEC-03）。
 * 当前红灯原因：无例外判定、无 exceptionLimitMs 字段与例外标注。 */
test('SC-08 已登记例外超上限照常告警并注明', async function testSlowExceptionOverLimitStillAlerts(t) {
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
  const run = await f_runOnce(f, ['ok']);
  assert.deepEqual(run.slowCases, [{ file: 'scripts/tests/a.test.mjs', name: 'SC-A 超限用例', durationMs: 5300, exceptionLimitMs: 4000 }],
    `超限例外应照常告警并带上限标注字段：${JSON.stringify(run.slowCases)}`);
  assert.deepEqual(run.slowExceptionsOk, [{ file: 'scripts/tests/b.test.mjs', name: 'SC-B 内用例', durationMs: 3100, limitMs: 4000 }],
    `合理例外应为 B：${JSON.stringify(run.slowExceptionsOk)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/m, `首行 N 只计真正告警条数：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  const alertLine = region.locator('.cron-slow-case').filter({ hasText: 'SC-A 超限用例' });
  await expect(alertLine, '超限例外应显示在告警里').toBeVisible({ timeout: f_RED_TIMEOUT });
  await expect(alertLine, '行尾应注明已登记例外与上限').toContainText('（已登记例外，上限 4 秒）', { timeout: f_RED_TIMEOUT });
});

/**
 * 场景：a.test.mjs 与 b.test.mjs 各有同名慢用例（均 2450ms），清单只登记 a 文件那条（上限 5000ms）。
 * 输入：【命令】事件文件两条同名用例（file 不同）；【文件】清单只含 a 的例外。
 * 预期：a 那条不告警（进 slowExceptionsOk）；b 那条照常告警（无 exceptionLimitMs）；首行 N=1。
 * 单号：REQ-20261211-004（SPEC-03「文件 + 用例名」精确匹配）。
 * 当前红灯原因：耗时统计不带文件，无法按文件区分同名用例。 */
test('SC-09 同名用例按「文件 + 用例名」精确命中', async function testSlowExceptionMatchesFileAndName(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('同名慢用例', 2450), f_case('同名慢用例', 2450)] }),
      events: [
        { file: 'scripts/tests/a.test.mjs', name: '同名慢用例', durationMs: 2450 },
        { file: 'scripts/tests/b.test.mjs', name: '同名慢用例', durationMs: 2450 },
      ],
    }]);
    f_seedExceptions(fs, [{ id: 'sle-seed-a', file: 'scripts/tests/a.test.mjs', name: '同名慢用例', limitMs: 5000, reason: '只豁免 a 文件', createdBy: 'web', createdAt: '2026-12-10T22:00:00.000Z' }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  assert.deepEqual(run.slowCases, [{ file: 'scripts/tests/b.test.mjs', name: '同名慢用例', durationMs: 2450 }],
    `未登记的 b 文件同名用例应照常告警：${JSON.stringify(run.slowCases)}`);
  assert.deepEqual(run.slowExceptionsOk, [{ file: 'scripts/tests/a.test.mjs', name: '同名慢用例', durationMs: 2450, limitMs: 5000 }],
    `登记的 a 文件同名用例应在合理例外里：${JSON.stringify(run.slowExceptionsOk)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/m, `首行 N 应只计告警条数：${run.summary}`);
});
