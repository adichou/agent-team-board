// BUG-20261202-025 变异跑绿提单冒名（取文件首个用例）：浏览器黑盒用例（lite 链：真实看板服务
// + 内存 Git + 命令替身）。场景：昨日窗口内的提交只给既有测试文件追加一条新用例（旧用例断言
// 未变），变异阶段整文件三轮全绿。REQ-20261127-001 口径：跑绿记录与提单对象是「新增或断言有
// 变更」的用例——Bug 应点名新用例、引入来源写带来它的条目；未变更的旧用例基线通过属预期回归，
// 不得冒名为跑绿用例。
// 当前红灯原因：cron-tasks.mjs 的 f_ensureMutationBug 取 entry.cases[0]（文件首个用例）作提单
// 用例名，f_attributeFailure 再按文件名单号优先归属——旧用例被冒名，真正变更的用例没有记录。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-mutation-req-20261127-001 同型装配）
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

// 夹具文件不带单号：避免命中「文件名单号」的既有归属捷径，逼出用例级归因行为。
const f_FILE = 'scripts/tests/mixed-mutation-fixture.test.mjs';
const f_OLD_CASE = 'SC-A-01 既有用例基线回归通过';
const f_NEW_CASE = 'SC-B-01 窗口内新增断言用例';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';

const f_caseSource = (title, method) => `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('${title}', async function ${method}(t) {\n  assert.equal(1, 1);\n});\n`;
const f_v1 = f_caseSource(f_OLD_CASE, 'testOldCaseKept');
const f_v2 = f_v1 + f_caseSource(f_NEW_CASE, 'testAddedCaseB');
const f_GREEN_TAP = `TAP version 13\nok 1 - ${f_OLD_CASE}\nok 2 - ${f_NEW_CASE}\n# tests 2\n# pass 2\n# fail 0\n`;

// 私有：执行夹具 Git 命令，失败即抛（装配问题不冒充业务红灯）。
function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

async function f_fixture(t) {
  // 时钟从窗口前两分钟起步：旧用例提交落基线，快进合入落昨日窗口（与 SC-MUT-01 同型）。
  liteTimer.t_mock({ now: Date.parse('2026-11-24T15:59:00.000Z') });
  t.after(() => liteTimer.t_unmock());
  return i_openBoard(t, i_boardData({
    items: [
      i_item(3, { title: '旧用例归属条目', status: 'done', docs: { 'test-cases.md': '# 用例\n\n```code-ref-js\n{"path":"' + f_FILE + '","method":"testOldCaseKept"}\n```\n' } }),
      i_item(4, { title: '新用例归属条目', status: 'done', docs: { 'test-cases.md': '# 用例\n\n```code-ref-js\n{"path":"' + f_FILE + '","method":"testAddedCaseB"}\n```\n' } }),
    ],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ fs, git }) => {
      // 基线（窗口前）：dev 上只有旧用例。
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_v1);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 既有用例基线 REQ-20261001-003']);
      // 窗口内快进合入：只追加新用例，旧用例逐字未变。
      f_git(git, ['switch', '-c', 'side']);
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_v2);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 追加新用例 REQ-20261001-004']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'side']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      // 全量通过；变异复验对整文件返回三轮全绿（含旧用例）。
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write('TAP version 13\nok 1 - 冒烟通过\n# tests 1\n# pass 1\n# fail 0\n');
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        return { status: 0, stdout: f_GREEN_TAP, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
}

/**
 * 场景：SC-MB-01 跑绿提单点名窗口内变更用例，而非文件首个用例。
 * 输入：【Git】基线只有旧用例、昨日快进只追加新用例；【命令】全量通过、变异整文件三轮全绿。
 * 预期：自动提的 Bug 用例名是窗口内新增断言的用例（来源=带来它的条目）；未变更的旧用例不得冒名。
 * 单号：BUG-20261202-025（EXPECT-01/EXPECT-02）。
 */
test('SC-MB-01 跑绿提单点名窗口内变更用例', async function testMutationBugNamesChangedCase(t) {
  const f = await f_fixture(t);
  const f_runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  const created = await f.environment.http.request('POST', '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT), { name: '每日变异核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  assert.ok([200, 201].includes(created.status), `定时任务应可创建：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs()[0]?.status, { timeout: 15_000, message: '运行应落入终态' }).toMatch(/^(ok|failed)$/);
  const run = f_runs()[0];
  // 前置事实：夹具确按既有口径判稳定跑绿并登记一条 Bug。
  assert.equal(run.status, 'failed', '存在稳定跑绿时本轮应失败（既有口径）');
  const entry = (run.mutation?.results || []).find(e => e.file === f_FILE);
  assert.ok(entry && entry.status === 'stable-green', '夹具应产生该文件的稳定跑绿结果');
  const bugDirs = f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs.length, 1, '稳定跑绿应只登记一条 Bug');
  const readme = f.environment.fs.readTextFile(`${f_BUGS}/${bugDirs[0]}/README.md`);
  // EXPECT-01：提单用例名与引入来源按用例级如实。
  assert.match(readme, /用例名：[^\n]*SC-B-01/, '提单用例名应是窗口内新增断言的用例');
  assert.match(readme, /引入来源：[^\n]*REQ-20261001-004/, '引入来源应是带来该用例或断言变更的条目');
  // EXPECT-02：未变更的既有用例不得冒名（其基线通过属预期回归通过）。
  assert.doesNotMatch(readme, /用例名：[^\n]*SC-A-01/, '未变更的既有用例不得被记为跑绿用例');
});
