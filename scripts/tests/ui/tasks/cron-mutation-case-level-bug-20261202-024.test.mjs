// 定时任务变异阶段的用例级判定与提单完整性（BUG-20261202-024）：跑绿记录、提单证据与仅注释变更的核验面。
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

const f_FILE = 'scripts/tests/sort-req-20261101-003.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_CASE_A = '用例甲 排序遵循更新时间';
const f_CASE_B = '用例乙 排序写入保留原值';
// 私有：变异复验的 TAP 形态——单条全绿、两条全绿（SC-02/SC-03）、一绿一断言失败（SC-01）。
const f_TAP_GREEN = `TAP version 13\nok 1 - ${f_CASE_A}\n# tests 1\n# pass 1\n# fail 0\n`;
const f_TAP_TWO_OK = `TAP version 13\nok 1 - ${f_CASE_A}\nok 2 - ${f_CASE_B}\n# tests 2\n# pass 2\n# fail 0\n`;
const f_TAP_MIXED = `TAP version 13\nok 1 - ${f_CASE_A}\nnot ok 2 - ${f_CASE_B}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n# tests 2\n# pass 1\n# fail 1\n`;
// 私有：全量阶段 npm test 的全绿输出（全量与变异互不干扰）。
const f_TAP_FULL = 'TAP version 13\nok 1 - SC-ORDER 排序遵循更新时间\n# tests 1\n# pass 1\n# fail 0\n';
// 私有：仅注释变更场景的基线版本（v1）与窗口版本（v2，仅多一行注释）——无用例增删、无断言变更。
const f_SOURCE_V1 = `import { test } from 'node:test';\ntest('${f_CASE_A}', function testSortOrder() {});\n`;
const f_SOURCE_V2 = `import { test } from 'node:test';\n// 场景注释：REQ-20261101-003 排序校验口径修订\ntest('${f_CASE_A}', function testSortOrder() {});\n`;
// 私有：窗口内新增的测试文件（两条具名用例甲、乙）与该单号的实现文件——窗口内同时有带单号的
// feat: 实现提交时，文件才进入核验（已人工确认的 SC-FP-01 / BUG-20261201-011 口径）。
const f_SOURCE_NEW = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\ntest('${f_CASE_A}', function testCaseA() { assert.equal(1, 1); });\ntest('${f_CASE_B}', function testCaseB() { assert.equal(2, 2); });\n`;
const f_IMPL_FILE = 'scripts/lib/sort-req-20261101-003.mjs';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 私有：读全部自动登记 Bug 的正文（变异跑绿单以 README 判定）。
function f_bugBodies(fs) {
  return fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).map(id => fs.readTextFile(`${f_BUGS}/${id}/README.md`));
}

// 私有：装配一次定时运行——dev 推进落在昨日窗口内，变异复验回包由 options.tap 决定。
async function f_fixture(t, options = {}) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  let baseline;
  const attempts = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: options.commentOnlyChange ? [] : ['?? ' + f_FILE],
    setup: async ({ fs, git }) => {
      if (options.commentOnlyChange) {
        // 私有装配：基线版本先合入 dev（窗口开始前），窗口内唯一提交只改注释行。
        fs.writeTextFile(`${i_PROJECT_ROOT}/${f_FILE}`, f_SOURCE_V1);
        f_git(git, ['add', f_FILE]);
        f_git(git, ['commit', '-m', 'test: 排序行为 REQ-20261101-003']);
        baseline = f_git(git, ['rev-parse', 'dev']);
        f_git(git, ['switch', '-c', 'layout']);
        fs.writeTextFile(`${i_PROJECT_ROOT}/${f_FILE}`, f_SOURCE_V2);
        f_git(git, ['add', f_FILE]);
        f_git(git, ['commit', '-m', 'test: 排序用例注释修订 REQ-20261101-003']);
      } else {
        baseline = f_git(git, ['rev-parse', 'dev']);
        f_git(git, ['switch', '-c', 'layout']);
        fs.writeTextFile(`${i_PROJECT_ROOT}/${f_FILE}`, f_SOURCE_NEW);
        f_git(git, ['add', f_FILE]);
        f_git(git, ['commit', '-m', 'test: 排序行为 REQ-20261101-003']);
        fs.writeTextFile(`${i_PROJECT_ROOT}/${f_IMPL_FILE}`, 'export const sortKey = "updatedAt";\n');
        f_git(git, ['add', f_IMPL_FILE]);
        f_git(git, ['commit', '-m', 'feat: 排序行为实现 REQ-20261101-003']);
      }
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_TAP_FULL);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        attempts.push(call.cwd);
        return { status: 0, stdout: options.tap, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return { f, baseline, attempts };
}

async function f_run(f, count) {
  if (count === 1) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 等到本次运行写入终态（变异链路含提单都已落账）再返回账本原文
  await expect.poll(() => {
    const list = runs();
    return list.length >= count && list[count - 1].status !== 'running' ? 'settled' : 'running';
  }, { timeout: 15_000, message: '到期后应写入定时运行终态' }).toBe('settled');
  return runs()[count - 1];
}

/**
 * 场景：同一核验文件内红绿并存（用例甲 ok + 用例乙 ERR_ASSERTION）时跑绿用例不得漏检。
 * 输入：【Git】窗口内新增排序测试（甲、乙两条具名用例）并带该单号的 feat: 实现提交；
 * 【命令】变异复验恒定回包「用例甲 ok + 用例乙 ERR_ASSERTION」。
 * 预期：断言失败的用例乙记没问题（不出现在任何提单的用例名行），跑绿的用例甲按跑绿口径
 * 登记 Bug 且本轮失败。
 * 单号：BUG-20261202-024。
 */
test('SC-CASE-01 文件内红绿并存不漏检跑绿用例', async function testMixedWithinFile(t) {
  const { f, attempts } = await f_fixture(t, { tap: f_TAP_MIXED });
  const run = await f_run(f, 1);
  assert.equal(attempts.length >= 1, true, '变异复验应实际启动被合入文件');
  const bodies = f_bugBodies(f.environment.fs);
  assert.ok(bodies.some(text => text.includes(f_CASE_A)), `文件内跑绿的用例甲应有独立跑绿登记，实际 Bug 正文：${JSON.stringify(bodies)}`);
  assert.equal(run.status, 'failed', '变异存在跑绿用例时本轮应判失败');
  for (const text of bodies) {
    assert.doesNotMatch(text, new RegExp(`- 用例名：.*${f_CASE_B}`), '断言失败的用例乙是没问题的用例，不得记为跑绿问题用例');
  }
});

/**
 * 场景：同一核验文件两条核验对象用例三轮全绿提 Bug 时证据含全部跑绿用例名。
 * 输入：【Git】同 SC-CASE-01 的新增排序测试与 feat: 实现提交；【命令】变异复验恒定回包两条 ok。
 * 预期：至少登记一个 Bug，正文同时含用例甲与用例乙的用例名（同来源合单，BUG-20261202-011）。
 * 单号：BUG-20261202-024。
 */
test('SC-CASE-02 稳定跑绿提单记录全部跑绿用例名', async function testGreenBugListsAllCases(t) {
  const { f } = await f_fixture(t, { tap: f_TAP_TWO_OK });
  const run = await f_run(f, 1);
  assert.equal(run.status, 'failed', '稳定跑绿应将本轮标为失败');
  const bodies = f_bugBodies(f.environment.fs);
  assert.ok(bodies.some(text => text.includes(f_CASE_A)), '跑绿登记应含第一条跑绿用例名');
  assert.ok(bodies.some(text => text.includes(f_CASE_B)), `跑绿登记不得只记录第一条用例名，实际 Bug 正文：${JSON.stringify(bodies)}`);
});

/**
 * 场景：窗口变更仅注释（无用例增删与断言变更）时不整文件提跑绿单。
 * 输入：【Git】排序测试窗口前已在 dev，窗口内唯一提交只加一行注释；【命令】变异复验回包全绿。
 * 预期：该文件不得记稳定跑绿，也不登记「用例没验证到实现」的跑绿 Bug。
 * 单号：BUG-20261202-024。
 */
test('SC-CASE-03 仅注释变更不产出整文件跑绿提单', async function testCommentOnlyChangeSkipped(t) {
  const { f, baseline } = await f_fixture(t, { tap: f_TAP_GREEN, commentOnlyChange: true });
  const run = await f_run(f, 1);
  assert.ok(run.mutation?.results.every(entry => entry.status !== 'stable-green'), `仅注释变更的文件不得记稳定跑绿，实际结果：${JSON.stringify(run.mutation?.results)}`);
  const bodies = f_bugBodies(f.environment.fs);
  assert.deepEqual(bodies, [], `无断言变更的文件不得登记跑绿 Bug，实际：${JSON.stringify(bodies)}`);
  assert.equal(run.mutation?.baseline, baseline, '基线应为窗口前含 v1 的 dev 提交');
  // 留痕要能查到：该文件在账本里有一条可读的非核验对象记录，而不是静默消失
  const entry = run.mutation?.results.find(item => item.file === f_FILE);
  assert.ok(entry, `仅注释变更的文件应在账本留痕，实际结果：${JSON.stringify(run.mutation?.results)}`);
  assert.ok(['non-case', 'migrated-green'].includes(entry.status), `留痕状态应为非核验对象或迁移跑绿（预期），实际：${entry.status}`);
  assert.ok(entry.message.length > 0, '留痕记录应写明不核验的原因');
  assert.equal(entry.bugId, null, '不得关联跑绿 Bug');
  assert.equal(run.status, 'ok', '没有核验对象用例时运行不得因此失败');
});
