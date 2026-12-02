// BUG-20261202-029 变异测试用例级归因：窗口内仅删除用例（随功能下线）的文件，其未被改动的存量用例
// 不得判稳定跑绿，也不得以文件首条用例名（cases[0]）冒名提单（现状：T1-lite 存量用例被整文件误报）。
// 装配与 REQ-20261127-001 变异测试同源：lite-board 内存看板 + 内存 Git + node --test TAP 桩，
// 复现「窗口提交只删除用例」场景后核验变异账本与自动提单行为。
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 REQ-20261127-001 变异测试同一装配）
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

// f_OLD_FILE 在基线提交里已含 SC-KEEP 与 SC-RETIRED；窗口提交只删除 SC-RETIRED（SC-KEEP 逐字未动，
// 文件仅剩一条存量用例——cases[0] 必然落在它身上），同时新增 f_NEW_FILE（SC-NEW 为窗口新增用例）
// ——对齐 dispatch-model-api.test.mjs 被 BUG-20261202-029 误报的形态（T2-lite 随功能下线被删，T1-lite 剩为唯一用例）。
const f_OLD_FILE = 'scripts/tests/policy-req-20261101-004.test.mjs';
const f_NEW_FILE = 'scripts/tests/audit-req-20261101-004.test.mjs';
const f_CASE_KEEP = 'SC-KEEP 保留的策略校验存量用例';
const f_CASE_RETIRED = 'SC-RETIRED 随功能下线删除的占位用例';
const f_CASE_NEW = 'SC-NEW 记录今日新增的审计用例';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_OLD_V1 = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('${f_CASE_KEEP}', () => { assert.equal(1, 1); });\ntest('${f_CASE_RETIRED}', () => { assert.equal(1, 1); });\n`;
const f_OLD_V2 = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('${f_CASE_KEEP}', () => { assert.equal(1, 1); });\n`;
const f_NEW_CONTENT = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('${f_CASE_NEW}', () => { assert.equal(1, 1); });\n`;
const f_TAP_OLD = `TAP version 13\nok 1 - ${f_CASE_KEEP}\n# tests 1\n# pass 1\n# fail 0\n`;
const f_TAP_NEW = `TAP version 13\nok 1 - ${f_CASE_NEW}\n# tests 1\n# pass 1\n# fail 0\n`;
const f_TAP_FULL = `TAP version 13\nok 1 - ${f_CASE_KEEP}\n# tests 1\n# pass 1\n# fail 0\n`;

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 装配：基线提交含 SC-KEEP + SC-RETIRED 的旧文件；窗口提交仅删除 SC-RETIRED 并新增审计文件；
// node --test 对两个文件都回 TAP 全绿（存量用例在基线上通过正是本次误报的现场）。
async function f_fixture(t) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const attempts = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-004', title: '策略校验下线', status: 'done' })],
    setup: async ({ fs, git }) => {
      const f_abs = (rel) => path.join(i_PROJECT_ROOT, rel);
      fs.writeTextFile(f_abs(f_OLD_FILE), f_OLD_V1);
      f_git(git, ['add', f_OLD_FILE]);
      f_git(git, ['commit', '-m', 'test: 基线策略用例 REQ-20261101-004']);
      // 窗口提交：SC-RETIRED 随功能下线删除（旧文件仅剩逐字未动的 SC-KEEP），并新增审计文件
      fs.writeTextFile(f_abs(f_OLD_FILE), f_OLD_V2);
      fs.writeTextFile(f_abs(f_NEW_FILE), f_NEW_CONTENT);
      f_git(git, ['switch', '-c', 'retire']);
      f_git(git, ['add', f_OLD_FILE, f_NEW_FILE]);
      f_git(git, ['commit', '-m', 'test: 下线占位用例并新增审计用例 REQ-20261101-004']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'retire']);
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
        if (call.argv.includes(f_OLD_FILE)) return { status: 0, stdout: f_TAP_OLD, stderr: '' };
        if (call.argv.includes(f_NEW_FILE)) return { status: 0, stdout: f_TAP_NEW, stderr: '' };
        return { status: 1, stdout: '', stderr: 'unexpected node --test target' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return { f, attempts };
}

async function f_run(f, count) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  await expect.poll(() => runs().length, { timeout: 15_000, message: '到期后应写入定时运行结果' }).toBe(count);
  // 等到终态再返回：运行起账（running）与终态落账之间隔着全量与变异两个异步阶段
  await expect.poll(() => runs().at(-1)?.status, { timeout: 30_000, message: '运行应到达终态' }).not.toBe('running');
  return runs().at(-1);
}

/**
 * 场景：窗口提交只把 SC-RETIRED 删除（随功能下线），SC-KEEP 逐字未动且剩为文件唯一用例；两个文件在基线上都跑绿。
 * 输入：【Git】基线含旧文件两用例，窗口提交删除下线用例并新增审计文件；【node --test】全绿 TAP。
 * 预期：SC-KEEP 属存量用例，不得进入核验对象，不得判稳定跑绿；SC-NEW 为窗口新增用例，
 *       照常核验并判稳定跑绿（REQ-20261127-001 口径不变）。
 * 单号：BUG-20261202-029
 */
test('SC-01 窗口内仅删除用例时存量用例不得判稳定跑绿', async function testDeletedOnlyFileSurvivorNotStableGreen(t) {
  const { f, attempts } = await f_fixture(t);
  const run = await f_run(f, 1);
  const mutation = run.mutation || { results: [] };
  // 预期 1：窗口新增用例的核验机制保持不变——SC-NEW 稳定跑绿仍被如实记录（回归锚点）
  assert.ok(
    mutation.results.some((entry) => entry.status === 'stable-green' && (entry.cases || []).includes(f_CASE_NEW)),
    `窗口新增用例 SC-NEW 应照常判稳定跑绿（实际：${JSON.stringify(mutation.results.map((e) => ({ file: e.file, status: e.status, cases: e.cases })))}）`,
  );
  // 预期 2（红灯）：存量用例 SC-KEEP 逐字未动，不得被判稳定跑绿——现状整文件误报为 stable-green
  assert.ok(
    !mutation.results.some((entry) => entry.status === 'stable-green' && (entry.cases || []).includes(f_CASE_KEEP)),
    `存量用例 SC-KEEP 未在窗口内新增或变更断言，不得判稳定跑绿（实际：${JSON.stringify(mutation.results.map((e) => ({ file: e.file, status: e.status, cases: e.cases })))}）`,
  );
  assert.ok(attempts.length >= 3, `核验应真实执行至少一轮（实际 node --test 启动 ${attempts.length} 次）`);
});

/**
 * 场景：与 SC-01 同一现场，核验自动提单的用例名归属。文件删除下线用例后仅剩一条存量用例，
 * 现状提单取 cases[0] 必然冒名该存量用例——即 BUG-20261202-029 的确定性误报形态。
 * 输入：两个文件在基线上都跑绿，现状会为整文件各提一单并以文件首条用例名命名。
 * 预期：只为真实核验对象 SC-NEW 提单；不得出现以存量用例 SC-KEEP 命名的跑绿 Bug。
 * 单号：BUG-20261202-029
 */
test('SC-02 跑绿提单不得冒名文件剩余的存量用例', async function testNoBugUnderSurvivorCaseName(t) {
  const { f } = await f_fixture(t);
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs().length, 0, '运行前应没有 Bug');
  await f_run(f, 1);
  const f_bugText = (name) => {
    const readme = `${f_BUGS}/${name}/README.md`;
    return f.environment.fs.exists(readme) ? f.environment.fs.readTextFile(readme) : '';
  };
  // 预期 1（红灯）：不得以存量用例 SC-KEEP 的名字提单——现状 f_ensureMutationBug 取文件首条用例名
  const staleBugs = bugDirs().filter((name) => f_bugText(name).includes(f_CASE_KEEP));
  assert.deepEqual(
    staleBugs, [],
    `不得为窗口内未变更的存量用例提单（实际：${staleBugs.join('、') || '无'}）`,
  );
  // 预期 2：核验对象 SC-NEW 的提单保持不变——恰好一单且用例名指向 SC-NEW（回归锚点）
  const newBugs = bugDirs().filter((name) => f_bugText(name).includes(f_CASE_NEW));
  assert.equal(newBugs.length, 1, `窗口新增用例 SC-NEW 应恰好提一单（实际：${newBugs.length} 单）`);
});
