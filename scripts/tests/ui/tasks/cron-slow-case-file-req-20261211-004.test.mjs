// REQ-20261211-004 用例耗时告警例外登记 — SPEC-01 文件名采集（浏览器黑盒，装配见共享 helper）。
// 覆盖面：sidecar 事件落位、slowCases 带 file、sidecar 附加参数形态（SC-01）；事件文件缺失回退
// TAP 解析（SC-02，兼 SPEC-08 降级口径）。
import path from 'node:path';
import { register } from 'node:module';
import { after, test } from 'node:test';

import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_openBoard = i_openBoard;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-12-11T10:00:30.000Z');

// 红灯路径的界面断言用短超时：预期缺失的元素快速失败（有效红灯不靠等满默认 5 秒）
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
 * 场景：全量通过，两个文件里各有一条同名用例（slow.test.mjs 2450ms、fast.test.mjs 300ms），
 * npm 替身按收到的 destination 参数写出 sidecar 事件文件。
 * 输入：【命令】npm 替身退出码 0、TAP stdout + 事件文件、recordArgv 记录测试段 argv。
 * 预期：测试段 argv 经 npm `--` 附加双 reporter 参数（tap→stdout 与 sidecar→事件文件）；
 * 账本 slowCases 恰含超 2 秒那条且元素为 { file, name, durationMs }（file 为正斜杠相对路径，
 * 另一文件的同名用例不在告警里）；摘要点名该用例与耗时。
 * 单号：REQ-20261211-004（SPEC-01）。
 * 当前红灯原因：代码不附加 sidecar reporter 参数、slowCases 不带 file 字段。 */
test('SC-01 sidecar 事件落位且耗时元素带文件', async function testSlowCaseDurationsCarryFile(t) {
  await f_mockClock(t);
  f_NPM_TEST_ARGVS.length = 0;
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{
      exitCode: 0,
      stdout: f_tap({ cases: [f_case('SC-X 慢用例', 2450)] }),
      events: [
        { file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-X 慢用例', durationMs: 2450 },
        { file: 'scripts/tests/fast/fast.test.mjs', name: 'SC-X 慢用例', durationMs: 300 },
      ],
      recordArgv: true,
    }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  const testArgv = f_NPM_TEST_ARGVS.find((a) => a[0] === 'run' && a[1] === 'test:coverage');
  assert.ok(testArgv, `npm 替身应收到测试段命令：${JSON.stringify(f_NPM_TEST_ARGVS)}`);
  assert.ok(testArgv.slice(2).some((a) => String(a).trim() === '--'), '测试段命令应经 npm `--` 附加 reporter 参数');
  const reporterValues = f_argValues(testArgv, '--test-reporter');
  const destinationValues = f_argValues(testArgv, '--test-reporter-destination');
  assert.ok(reporterValues.includes('tap'), `应显式保留 tap reporter 到 stdout：${JSON.stringify(reporterValues)}`);
  assert.ok(destinationValues.includes('stdout'), `tap reporter 的 destination 应为 stdout：${JSON.stringify(destinationValues)}`);
  assert.ok(reporterValues.some((v) => v && v !== 'tap' && v.endsWith('.mjs')), `应附加 sidecar reporter 模块：${JSON.stringify(reporterValues)}`);
  const eventsFile = destinationValues.find((d) => d && d !== 'stdout');
  assert.ok(eventsFile && String(eventsFile).includes(path.join(i_PROJECT_ROOT, 'agent-team-board/runtime/cron')), `事件文件应落在看板 runtime/cron 下：${eventsFile}`);
  assert.equal(run.slowCases.length, 1, `只应告警超 2 秒的那条：${JSON.stringify(run.slowCases)}`);
  assert.deepEqual(run.slowCases[0], { file: 'scripts/tests/slow/slow.test.mjs', name: 'SC-X 慢用例', durationMs: 2450 },
    `耗时元素应带正斜杠相对文件路径：${JSON.stringify(run.slowCases[0])}`);
  assert.match(run.summary, /SC-X 慢用例 · 2450ms/, `摘要应点名慢用例与耗时：${run.summary}`);
});

/**
 * 场景：npm 替身不写事件文件（模拟项目脚本不接受附加参数 / reporter 写文件失败），只产出 TAP。
 * 输入：【命令】npm 替身退出码 0、含一条 2450ms 用例的 TAP、events=null。
 * 预期：运行照常落通过终态；slowCases 仍按 TAP 解析出该条（name 与 durationMs 正确、无 file）；
 * 摘要含「用例耗时告警：1 条用例超过上限」——回退不劣化告警本身。
 * 单号：REQ-20261211-004（SPEC-08，兼 SPEC-01 回退口径）。
 * 当前红灯原因：首行文案仍为「超过 2 秒」，回退口径未实现。 */
test('SC-02 事件文件缺失时回退 TAP 解析', async function testSlowCaseSidecarMissingFallsBack(t) {
  await f_mockClock(t);
  const f = await f_openBoard(t, { setup({ fs }) {
    f_setupNpm(fs, [{ exitCode: 0, stdout: f_tap({ cases: [f_case('SC-Y 慢用例', 2450)] }), events: null }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  assert.deepEqual(run.slowCases, [{ name: 'SC-Y 慢用例', durationMs: 2450 }],
    `回退时应按 TAP 解析且元素不带文件：${JSON.stringify(run.slowCases)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/m, `回退态摘要首行应为「超过上限」：${run.summary}`);
  assert.equal(run.status, 'ok', `sidecar 缺失不应影响运行成败：${run.summary}`);
});
