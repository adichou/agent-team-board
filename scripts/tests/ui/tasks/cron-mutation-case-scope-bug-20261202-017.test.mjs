// BUG-20261202-017 变异测试文件级归因的假跑绿：窗口提交只改存量用例文件的注释时，整个文件仍被
// 选为核验候选并整体判绿三轮，自动登记「用例没有验证到当日实现」的假 Bug（运行 cr-mx5mo02y-zgs0
// 对 coverage-report-date-req-20261110-001.test.mjs 的误报：SC-01..04 都是基线前已实现的存量用例，
// 窗口提交只改了时钟夹具的收尾恢复）。本文件经真实页面入口与生产 cron-tasks 变异阶段驱动：
// i_openBoard 用 scripts/atb.mjs serve 启动真实生产服务并导航到项目首页，任务经 POST /api/cron-tasks
// 创建并随真实 cron 到期触发；内存 Git 的 reflog 更新时间由 lite-timer 的 Date 遮蔽提供，外部
// node --test / npm 命令只在命令边界提供原始 TAP——两者都只控制环境，不替换变异候选、判绿或提单逻辑。
// 用例级归因规格：REQ-20261127-001「不只看新增的用例，断言有变更的用例也要跑」「引入来源写带来
// 这条用例或这次断言变更的条目」。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 REQ-20261127-001 的变异测试用例同型装配）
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

// 存量用例文件：窗口开始前已提交到 dev 并带两个用例；首行注释是窗口提交唯一改动的位置。
const f_FILE = 'scripts/tests/sort-req-20261101-003.test.mjs';
const f_LEGACY_SOURCE = [
  '// REQ-20261101-003 排序存量用例。窗口内的提交只会改这一行注释，用例与断言不变。',
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  '',
  "test('SC-ORDER-01 排序遵循更新时间', () => { assert.equal(1, 1); });",
  "test('SC-ORDER-02 排序保持稳定', () => { assert.equal(2, 2); });",
].join('\n');
// 窗口内新增的用例（排在存量用例之前，变异 TAP 的首行即提单引用的 cases[0]）。
const f_NEW_CASE_SOURCE = [
  '// REQ-20261101-004 新增排序用例：断言与既有实现相同，基线上即可通过（未验证到新实现）。',
  "test('SC-ORDER-03 新增用例的位置由更新时间决定', () => { assert.equal(1, 1); });",
  '',
  '',
].join('\n');

const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_FULL_TAP = 'TAP version 13\nok 1 - SC-ORDER 全量冒烟\n# tests 1\n# pass 1\n# fail 0\n';
const f_LEGACY_TAP = [
  'TAP version 13',
  'ok 1 - SC-ORDER-01 排序遵循更新时间',
  'ok 2 - SC-ORDER-02 排序保持稳定',
  '# tests 2', '# pass 2', '# fail 0', '',
].join('\n');
const f_WITH_NEW_TAP = [
  'TAP version 13',
  'ok 1 - SC-ORDER-03 新增用例的位置由更新时间决定',
  'ok 2 - SC-ORDER-01 排序遵循更新时间',
  'ok 3 - SC-ORDER-02 排序保持稳定',
  '# tests 3', '# pass 3', '# fail 0', '',
].join('\n');

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 私有：装配「窗口前已有存量用例文件」的世界。播种（内存 Git 基线）落在 15:58:00Z，存量用例提交
// 推进到 15:59:00Z——两笔 dev 引用更新错开秒级，变异基线才能唯一取到存量提交；窗口内变更在
// 16:01:00Z 经特性分支快进合入 dev，随后推进 24 小时到次日再触发任务（任务时区东八区，
// 昨日窗口即 11-24T16:00Z – 11-25T16:00Z，恰好罩住窗口内的合入）。
async function f_fixture(t, options = {}) {
  liteTimer.t_mock({ now: Date.parse('2026-11-24T15:58:00Z') });
  t.after(() => liteTimer.t_unmock());
  let legacy = null; // 存量用例提交（应被选为变异基线）
  const attempts = [];
  const items = [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })];
  if (options.newCaseItem) items.push(i_item(4, { id: 'REQ-20261101-004', title: '排序补充', status: 'done' }));
  const f = await i_openBoard(t, i_boardData({
    items,
    setup: async ({ fs, git }) => {
      const root = git.i_run(['rev-parse', '--show-toplevel']).stdout.trim();
      await liteTimer.t_advanceMs(60_000); // 15:59:00Z：窗口开始前 1 分钟提交存量用例
      fs.writeTextFile(`${root}/${f_FILE}`, f_LEGACY_SOURCE);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 排序存量用例 REQ-20261101-003']);
      legacy = f_git(git, ['rev-parse', 'HEAD']);
      await liteTimer.t_advanceMs(120_000); // 16:01:00Z：进入昨日窗口
      if (options.commentOnly) {
        fs.writeTextFile(`${root}/${f_FILE}`, f_LEGACY_SOURCE.replace(
          '窗口内的提交只会改这一行注释，用例与断言不变。',
          '注释补充：仅补一句说明文字，用例与断言不变。'));
      }
      if (options.newCaseItem) {
        fs.writeTextFile(`${root}/${f_FILE}`, `${f_NEW_CASE_SOURCE}${f_LEGACY_SOURCE}`);
      }
      f_git(git, ['switch', '-c', 'sort-window']);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', options.newCaseItem ? 'test: 新增排序用例 REQ-20261101-004' : 'test: 排序用例注释补充 REQ-20261101-003']);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'sort-window']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000); // 次日 16:01Z 创建任务，触发时点落在窗口次日
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_FULL_TAP);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        attempts.push(call.cwd);
        return { status: 0, stdout: options.newCaseItem ? f_WITH_NEW_TAP : f_LEGACY_TAP, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return { f, legacy, attempts };
}

// 私有：经生产接口创建每分钟到期的定时任务，推进 61 秒等真实 cron 到期触发，等本次运行走到终态
//（status 不再是 running）后返回运行账本。账本在运行开始时就已写入（status=running，mutation 块
// 还没有），只等「有一条记录」会读到中间态——必须等到终态才能对变异结果下断言。
async function f_run(f) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: '变异用例级归因核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  await expect.poll(() => runs().filter(run => run.status !== 'running').length, { timeout: 15_000, message: '到期后应写入终态的定时运行结果' }).toBe(1);
  return runs()[0];
}

// 私有：读运行后 data/bugs 下自动登记的 Bug 目录与其 README。
const f_bugDirs = f => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
const f_bugReadme = (f, id) => f.environment.fs.readTextFile(`${f_BUGS}/${id}/README.md`);

/**
 * 场景：窗口提交只改存量用例文件的注释（无新增用例、无断言变更），该文件在基线上本来就全绿。
 * 输入：【Git】存量用例文件窗口前提交到 dev，窗口内仅改首行注释后经特性分支快进合入；【命令】
 * 全量 npm 与变异 node --test 都返回通过 TAP（存量用例在基线上通过是正确事实）。
 * 预期：按 REQ-20261127-001 用例级归因，该文件没有新增或断言变更的用例，不得判稳定跑绿、
 * 不得自动提 Bug，本轮运行应通过。口径与既有用例一致：没有需复验用例时变异阶段整体记 skipped
 *（REQ-20261127-001 SC-MUT-02），该文件在结果明细里记 non-case 留痕（BUG-20261202-009 EXPECT-01）。
 * 单号：BUG-20261202-017（EXPECT-01）。
 */
test('SC-B017-01 只改注释的存量用例文件不得判稳定跑绿提单', async function testCommentOnlyLegacyFileNotFlagged(t) {
  const { f, legacy } = await f_fixture(t, { commentOnly: true });
  const run = await f_run(f);
  assert.equal(run.status, 'ok', '全量通过且无误报跑绿时本轮运行应通过');
  assert.equal(run.mutation?.baseline, legacy, '变异基线应是窗口前最后的 dev 提交（存量用例提交）');
  assert.equal(run.mutation?.status, 'skipped', '窗口内没有需复验的新行为用例时变异阶段应记跳过，而不是 done');
  const entry = (run.mutation?.results || []).find(item => item.file === f_FILE);
  assert.equal(entry?.status, 'non-case', '只改注释的存量用例文件没有新增或断言变更的用例，只留 non-case 痕迹，不得被判为稳定跑绿');
  assert.equal(entry?.runs, 0, '没有核验对象用例的文件不应进入复验');
  assert.deepEqual(entry?.cases, [], '存量用例不得出现在跑绿提单名单里');
  assert.equal(entry?.bugId, null, '注释级变更的文件不得挂上 Bug');
  assert.equal(f_bugDirs(f).length, 0, '注释级变更不得自动登记变异跑绿 Bug');
  assert.deepEqual(run.bugIds, [], '本轮运行不得登记任何 Bug');
});

/**
 * 场景：窗口提交往存量用例文件新增一个在基线上即可通过的用例（没验证到新实现），提单时
 * 文件名带的是旧条目单号、用例是新条目带来的。
 * 输入：【Git】存量文件窗口前提交；窗口提交把新增用例插到文件最前并在主题带 REQ-20261101-004；
 * 【命令】变异 node --test 返回新增用例在首行的通过 TAP（三轮稳定跑绿）。
 * 预期：Bug 引用的新增用例名正确，但引入来源应是带来这条用例的 REQ-20261101-004，
 * 不得按文件名命中旧条目 REQ-20261101-003（本单修复前的实际行为）。真无效用例仍要稳定跑绿
 * 并提单、本轮运行记 failed（REQ-20261127-001 口径不变）。
 * 单号：BUG-20261202-017（EXPECT-02）。
 */
test('SC-B017-02 稳定跑绿提单的引入来源是带来用例的条目', async function testMutationBugSourceIsCaseOwner(t) {
  const { f } = await f_fixture(t, { newCaseItem: true });
  const run = await f_run(f);
  const entry = (run.mutation?.results || []).find(item => item.file === f_FILE);
  assert.equal(run.mutation?.status, 'done', '窗口内有新增用例时变异阶段应完成核验');
  assert.equal(run.status, 'failed', '真无效用例稳定跑绿时本轮运行应失败');
  assert.equal(entry?.status, 'stable-green', '新增用例在基线上跑绿三轮应如实记为稳定跑绿');
  assert.equal(entry?.cases?.[0], 'SC-ORDER-03 新增用例的位置由更新时间决定', '提单应引用被核验的窗口新增用例');
  assert.equal(f_bugDirs(f).length, 1, '稳定跑绿应自动提一个 Bug');
  const readme = f_bugReadme(f, f_bugDirs(f)[0]);
  assert.ok(readme.includes('SC-ORDER-03 新增用例的位置由更新时间决定'), 'Bug 应记录被核验用例的名称');
  assert.ok(readme.includes('引入来源：REQ-20261101-004'), '引入来源应是带来这条用例的条目（REQ-20261101-004），不得按文件名命中旧条目 REQ-20261101-003');
});
