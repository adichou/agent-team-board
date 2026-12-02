// BUG-20261202-030 定时任务变异测试跑绿：SC-DISPATCH-16 是窗口内未改动的存量用例，被文件级判绿取 cases[0] 顶替提单：
// 浏览器黑盒用例（lite 链：真实定时任务执行 + 生产变异阶段，环境边界经 litenvi-node 内存卷与内存 Git 控制）。
// 入口：POST /api/cron-tasks 建任务 → 虚拟时钟推进触发运行 → runs.json 与 data/bugs 独立观测。
// 覆盖面：EXPECT-01 同一文件混有「窗口内断言变更用例」与「未改动存量用例」时，只允许断言变更用例进核验与判绿记录，
// 存量用例不得被整文件打包记为跑绿证据（REQ-20261127-001 用例级口径）；
// EXPECT-02 混合文件稳定跑绿提单时，用例名与引入来源应写核验对象（断言变更用例及其登记条目），
// 不得取文件内第一条存量用例名顶替，也不得在可归因时写「未定位」。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；模块尚未创建时钩子静默不生效，红灯不受影响）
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

const f_FILE = 'scripts/tests/ui/tasks/mixed-dispatch-running.test.mjs'; // 文件名不含任何条目编号（同 dispatch-running.test.mjs 实况）
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_KEEP_NAME = 'SC-KEEP 存量开关保持绿色'; // 同 SC-DISPATCH-16：窗口内逐字不变的存量用例
const f_CHANGED_OLD = 'SC-CHANGED 空队列与依赖等待真实文案'; // 同 SC-DISPATCH-19 改写前的用例名
const f_CHANGED_NEW = 'SC-CHANGED 空队列等待真实文案'; // 同 SC-DISPATCH-19 改写后的用例名
const f_METHOD_KEEP = 'testKeepCaseSwitchGreen';
const f_METHOD_CHANGED = 'testChangedCaseWaitingText'; // 改写后方法名不变（同实况）

// 基线版本：同文件两条用例；窗口版本只改写 SC-CHANGED（改名+删依赖分支断言），SC-KEEP 逐字不变。
const f_BASELINE_CONTENT = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  '',
  `test('${f_KEEP_NAME}', function ${f_METHOD_KEEP}(t) {`,
  '  assert.equal(1 + 1, 2);',
  '});',
  '',
  `test('${f_CHANGED_OLD}', function ${f_METHOD_CHANGED}(t) {`,
  "  assert.equal('empty', 'empty');",
  "  assert.equal('deps-blocked', 'deps-blocked');",
  '});',
  '',
].join('\n');
const f_WINDOW_CONTENT = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  '',
  `test('${f_KEEP_NAME}', function ${f_METHOD_KEEP}(t) {`,
  '  assert.equal(1 + 1, 2);',
  '});',
  '',
  `test('${f_CHANGED_NEW}', function ${f_METHOD_CHANGED}(t) {`,
  "  assert.equal('empty', 'empty');",
  '});',
  '',
].join('\n');
// 变异复验 TAP：窗口版本两条用例都回答绿（SC-KEEP 在基线本来就绿；SC-CHANGED 余留的空队列口径基线也满足）。
const f_TAP_GREEN = `TAP version 13\nok 1 - ${f_KEEP_NAME}\nok 2 - ${f_CHANGED_NEW}\n# tests 2\n# pass 2\n# fail 0\n`;

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 私有：触发一次定时运行并等结果落账（与 cron-mutation-req-20261127-001 同一入口与等待口径）。
async function f_run(f, taskName) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: taskName, cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 运行记录在启动时就落账（status=running）：等终态（ok/failed）才算完成，变异阶段含在终态前。
  await expect.poll(() => {
    const list = runs();
    return list.length >= 1 && (list[0].status === 'ok' || list[0].status === 'failed') ? 'done' : 'pending';
  }, { timeout: 15_000, message: '到期后应完成定时运行（含变异阶段）并落账' }).toBe('done');
  return runs()[0];
}

// 私有：装配混合文件仓库——基线提交两用例文件，窗口内提交只改写 SC-CHANGED，SC-KEEP 不动。
async function f_mixedFixture(t, { changedCaseRegistered }) {
  const baselineTime = Date.parse('2026-11-24T15:58:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(4, {
      id: 'REQ-20261124-004', title: '下线批量执行设置', status: 'done',
      ...(changedCaseRegistered ? { docs: { 'test-cases.md': '# 测试用例 — REQ-20261124-004\n\n## 具体用例\n\n### SPEC-05-1 改写空队列用例\n\n```code-ref-js\n{"path":"' + f_FILE + '","method":"' + f_METHOD_CHANGED + '"}\n```\n' } } : {}),
    })],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ fs, git }) => {
      fs.writeTextFile(`${i_PROJECT_ROOT}/${f_FILE}`, f_BASELINE_CONTENT);
      await liteTimer.t_advanceMs(1000); // 先推 1 秒再提交，避免与种子提交同秒并列扰乱 reflog 升序归位
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 混合用例文件基线（存量+待改写）BUG-20261202-030']);
      await liteTimer.t_advanceMs(122_000); // 进入「昨日」窗口（上海零点后）
      fs.writeTextFile(`${i_PROJECT_ROOT}/${f_FILE}`, f_WINDOW_CONTENT); // 只改写 SC-CHANGED，SC-KEEP 逐字不变
      f_git(git, ['switch', '-c', 'layout']);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 改写空队列用例（存量用例不动）BUG-20261202-030']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      // 全量 npm 与变异 node --test 都回答同一份绿色 TAP（用例在基线与当前实现上均通过）。
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_TAP_GREEN);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        return { status: 0, stdout: f_TAP_GREEN, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return f;
}

/**
 * 场景：EXPECT-01 混合文件按用例级核验——只有窗口内断言有变更的用例进核验集合。
 * 输入：【Git】基线提交含两条用例的测试文件；窗口内提交只改写其中一条（改名+删断言），另一条逐字不变；
 * 【命令】node --test 对该文件三次回答绿色 TAP（两条用例在基线上都通过）。
 * 预期：按 REQ-20261127-001 用例级口径，改写用例是核验对象、基线跑绿判「有问题」；
 * 未改动的存量用例不是核验对象，不得被整文件打包记为跑绿证据。
 * 单号：BUG-20261202-030（同型实况：dispatch-running.test.mjs 窗口内只改了 SC-DISPATCH-19，被点名的 SC-DISPATCH-16 未变）。
 */
test('EXPECT-01 混合文件只核验断言变更用例，存量用例不得记为跑绿证据', async function testMixedFileFlagsOnlyChangedCase(t) {
  const f = await f_mixedFixture(t, { changedCaseRegistered: false });
  const run = await f_run(f, '混合文件核验');
  assert.equal(run.test?.pass, 2, '全量不受窗口改写影响：两条用例在主分支保持通过');
  assert.equal(run.status, 'failed', '窗口内断言变更用例基线跑绿时本次运行仍判失败');
  const greens = (run.mutation?.results ?? []).flatMap(entry => Array.isArray(entry.cases) ? entry.cases : []);
  assert.ok(greens.includes(f_CHANGED_NEW), '窗口内断言有变更的用例应作为核验对象被判定');
  assert.equal(greens.includes(f_KEEP_NAME), false, '窗口内未改动的存量用例不得被记为跑绿证据（不得整文件打包判绿）');
});

/**
 * 场景：EXPECT-02 混合文件稳定跑绿提单按核验对象命名与归因。
 * 输入：同 EXPECT-01 的仓库与命令应答；另在条目 REQ-20261124-004 的 test-cases.md 用 code-ref-js 登记改写用例的方法名。
 * 预期：提单成立（真核验对象基线跑绿），但 Bug 的用例名应写改写用例、引入来源应写 REQ-20261124-004；
 * 不得取文件内第一条存量用例名顶替，也不得在可归因时写「未定位」。
 * 单号：BUG-20261202-030（同型实况：提单标题写的是存量用例 SC-DISPATCH-16，引入来源写了「未定位」）。
 */
test('EXPECT-02 跑绿提单用例名与引入来源写核验对象，不取首条存量用例顶替', async function testBugNamesAndSourceFollowChangedCase(t) {
  const f = await f_mixedFixture(t, { changedCaseRegistered: true });
  const run = await f_run(f, '混合文件归因核验');
  assert.equal(run.status, 'failed', '断言变更用例基线跑绿提单后运行判失败');
  const bugDirs = f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs.length, 1, '窗口内断言变更用例基线跑绿应恰好提一条 Bug');
  const readme = f.environment.fs.readTextFile(`${f_BUGS}/${bugDirs[0]}/README.md`);
  assert.match(readme, new RegExp(`- 用例名：${f_CHANGED_NEW}`), '提单用例名应写核验对象（断言变更用例）');
  assert.doesNotMatch(readme, /SC-KEEP/, '存量用例名不得顶替出现在提单标题或证据中');
  assert.match(readme, /引入来源：REQ-20261124-004/, '可归因时引入来源应写断言变更用例登记所属条目编号');
  assert.doesNotMatch(readme, /未定位/, '用例已按方法登记归属时不得写「未定位」');
});
