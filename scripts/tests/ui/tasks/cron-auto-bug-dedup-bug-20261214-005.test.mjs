// BUG-20261214-005 定时任务自动提 Bug：去重只认真正的失败记录 + 已合入的单不再被写入追加记录。
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端，装配与 cron-auto-bug-return / cron-run-failure
// 同型）。环境边界经 litenvi-node：npm 用户命令替身返回受控失败 TAP（命令边界，不替换解析、
// 归属、提 Bug 逻辑）；重跑只截获 Node 测试进程；时钟边界经 node:module register hook 向
// scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定；ATB_CRON_TICK_MS=100 加速到期检查。
// 既有自动 Bug 按运行时状态文件形状播种（只写初始条件：状态 + 正文标记与登记行 + 现场文件），
// 追加 / 新建之后的变化全部由真实定时任务运行产生，独立观测走 README 文件、状态文件与运行账本。
// 覆盖面（本单两例，与承接状态集的人工确认结果无关，选项 A / B 下预期一致）：
// SC-01 用例名只出现在旧单「结果摘要」的耗时告警清单里 → 不得命中去重，新建待接受 Bug
//（EXPECT-03）；SC-02 已合入 dev 的旧单（合并账本 phase=committed）即使真复发也不被写入、
// 不尝试退回，新建待接受 Bug 且运行记录无「已合入 dev，不能退回」（EXPECT-02）。
// EXPECT-01 承接状态集（已计划 / 开发中是否承接）与 REQ-20261207-001 冲突，已 refine hold 提请
// 人工确认，确认后再补对应用例；EXPECT-04 为既有行为保持，由 REQ-20261207-001 SC-RET-03 / 04
// 护栏守护（README 豁免说明），本文件不重复登记。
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

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_COMMITS_RUNS_DIR = `${i_BOARD_ROOT}/runtime/commits/runs`;
const f_EPOCH = Date.parse('2026-12-14T10:00:30.000Z');
// 自动登记标记（与 scripts/lib/cron-tasks.mjs f_AUTO_BUG_MARKER 同一行文字，去重识别判据）
const f_AUTO_BUG_MARKER = '- 来源：定时任务自动登记（REQ-20261030-001）';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_runs = (f) => {
  try { return f_readJson(f, f_RUNS_FILE).runs; } catch { return []; }
};
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();
const f_readBugReadme = (f, id) => f.environment.fs.readTextFile(`${f_BUGS_DIR}/${id}/README.md`);
const f_bugStateOf = (f, id) => f_readJson(f, `${i_BOARD_ROOT}/runtime/status/${id}.json`);

// npm 用户命令替身：lint 段缺省即时通过，测试段返回受控失败（命令边界替身，不替换提 Bug 逻辑）
function f_setupNpm(options) {
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') {
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      if (options.stdout) proc.stdout.write(options.stdout);
      proc.emit('exit', options.exitCode, null);
      proc.emit('close', options.exitCode, null);
    },
  });
}

// 重跑只截获 Node 测试进程；服务启动继续真实执行
function f_setupRerun(t, response) {
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (!call.argv.includes('--test')) return undefined;
    return response();
  });
  t.after(() => node.t_onRun(null));
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// 失败 TAP：一条无法归属的失败用例（文件名不带单号、未在任何条目文档登记，不落入预期红灯排除）
const f_TAP_FAIL = (name, message) => [
  'TAP version 13',
  `not ok 1 - ${name}`,
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${message}`,
  '    at: Test.<anonymous> (/mock/project/scripts/tests/orphan-case.test.mjs:8:3)',
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');

// 创建任务并推进一个触发分钟，等待本次运行落到失败终态，返回该轮运行记录
async function f_runOnceToFailed(t, f) {
  const created = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '* * * * *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '本次运行应落到失败终态' }).toBe('failed');
  return f_runs(f)[0];
}

// 播种一条既有自动 Bug 的正文（f_ensureAutoBug 新建口径：标记 + 失败用例登记行 + 当次运行与结果摘要）
function f_seedReadme({ bugId, titleCase, failureLines, summaryLine }) {
  return [
    `# ${bugId} 定时测试失败：${titleCase}`,
    '',
    f_AUTO_BUG_MARKER,
    '看板定时任务「夜间全量测试」在 2026-12-14T01:30:00.000Z 触发的全量测试有未被排除的失败用例，由看板自动登记。',
    '',
    ...failureLines,
    '',
    '- 当次运行：run-20261214-013000-seed · 触发 2026-12-14T01:30:00.000Z · 退出码 1 · 耗时 0ms',
    `- 结果摘要：${summaryLine}`,
    '',
    '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
  ].join('\n');
}

/**
 * 场景：SC-01 用例名只出现在旧单「结果摘要」的耗时告警清单里，不算同一失败（README EXPECT-03 正常流程）。
 * 输入：播种待接受自动 Bug（正文含自动登记标记、一条「- 失败用例：」登记行，以及 671 条用例的耗时
 * 告警摘要清单——噪声在前、本次失败用例名混在列表中后段）；定时任务本轮失败的用例名只出现在那份清单里。
 * 预期：旧单 README 与运行前逐字一致、保持待接受；新建一张待接受 Bug 承接本次失败并在正文登记
 * 「- 失败用例：」；运行记录 bugIds 只关联新单。
 * 单号 BUG-20261214-005（EXPECT-03）。
 * 当前红灯原因：f_findOpenAutoBug 用整份 README 全文 includes 比对用例名，摘要清单里的名字也会
 * 命中旧单并追加（run.bugIds 是旧单、没有新单）。 */
test('SC-01 摘要清单里的用例名不命中去重应新建Bug', async function testSummarySlowListNameDoesNotDedupAppend(t) {
  await f_mockClock(t);
  const f_OLD_ID = 'BUG-20261214-901';
  const f_CASE_DUP = 'SC-01 摘要清单里的新失败';
  const f_CASE_OLD = 'SC-OLD-01 旧单登记过的失败用例';
  // 真实形状（BUG-20261214-005 现场）：上一轮 671 条用例超时，清单噪声在前、目标名在中后段
  const f_SUMMARY = 'npm test 失败（排除 0 条）；用例耗时告警：671 条用例超过上限：'
    + Array.from({ length: 9 }, (_, i) => `SC-SW-${String(i + 1).padStart(2, '0')} 耗时告警用例${i + 1} · ${5200 - i * 137}ms`).join('、')
    + `、${f_CASE_DUP} · 3120ms、SC-SW-11 耗时告警用例11 · 3010ms`;
  const f_seed = f_seedReadme({
    bugId: f_OLD_ID,
    titleCase: f_CASE_OLD,
    failureLines: [`- 失败用例：${f_CASE_OLD}`, '- 所在测试文件：/mock/project/scripts/tests/orphan-case.test.mjs', '- 错误信息：期望按更新时间倒序，实际按创建顺序'],
    summaryLine: f_SUMMARY,
  });
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { id: f_OLD_ID, type: 'bug', title: `定时测试失败：${f_CASE_OLD}`, status: 'submitted', docs: { 'README.md': f_seed } })],
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_CASE_DUP, '期望展示新增记录，实际列表为空') });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_CASE_DUP, '期望展示新增记录，实际列表为空'), stderr: '' }));
    },
  }));
  // 基线：只有旧单，正文含耗时告警清单、不含本次失败用例的登记行
  assert.deepEqual(f_bugDirs(f), [f_OLD_ID], '基线：触发前只有播种的旧单');
  assert.ok(f_readBugReadme(f, f_OLD_ID).includes(f_CASE_DUP), '基线：旧单摘要清单里应含本次用例名（误命中源头）');
  assert.ok(!f_readBugReadme(f, f_OLD_ID).includes(`- 失败用例：${f_CASE_DUP}`), '基线：旧单没有把本次用例登记为失败用例');

  const run = await f_runOnceToFailed(t, f);

  // 预期 1：新建 Bug 承接本次失败，账本只关联新单（EXPECT-03）
  const bugs = f_bugDirs(f);
  const newId = bugs.find((id) => id !== f_OLD_ID);
  assert.ok(newId, `用例名只在耗时告警清单出现时不得命中旧单，应新建 Bug：${bugs.join(',')}`);
  assert.deepEqual(run.bugIds, [newId], `运行记录应只关联新单：${JSON.stringify(run.bugIds)}`);
  // 预期 2：旧单 README 逐字不变、保持待接受
  assert.equal(f_readBugReadme(f, f_OLD_ID), f_seed, '旧单 README 不得被写入追加记录（应与运行前逐字一致）');
  assert.equal(f_bugStateOf(f, f_OLD_ID).status, 'submitted', `旧单应保持待接受：${f_bugStateOf(f, f_OLD_ID).status}`);
  // 预期 3：新单为待接受，正文按失败记录口径登记本次用例
  assert.equal(f_bugStateOf(f, newId).status, 'submitted', `新 Bug 应处于待接受：${f_bugStateOf(f, newId).status}`);
  assert.ok(f_readBugReadme(f, newId).includes(`- 失败用例：${f_CASE_DUP}`), `新单正文应登记本次失败用例：${f_readBugReadme(f, newId).slice(0, 400)}`);
});

/**
 * 场景：SC-02 已合入 dev 的旧单真复发也不被写入、不尝试退回，新建待接受 Bug（README EXPECT-02 正常流程）。
 * 输入：播种开发中已上报待测试的自动 Bug（owner + agentCompletedAt + lastReport + 认领锁），合并账本
 * 播种归属它的 phase=committed 运行记录（f_isItemMerged 的「已合入」判定事实）；本轮失败的用例名就在
 * 旧单「- 失败用例：」登记行里（真复发，排除去重收窄的干扰）。看板列表接口的 mergeState 基线核对
 * 播种形状被系统按「已合入」识别。
 * 预期：旧单 README 逐字一致、状态与上报标记、认领锁不变；新建待接受 Bug 承接本次失败且账本只关联
 * 新单；运行记录无 bugReturnError，即不再出现「已合入 dev，不能退回」的退回受阻提示。
 * 单号 BUG-20261214-005（EXPECT-02）。
 * 当前红灯原因：f_findOpenAutoBug 不看状态、f_ensureAutoBug 先追加后退回——旧单被写入追加记录，
 * 退回被合回防呆拦下，bugReturnError 写入「已合入 dev，不能退回」。 */
test('SC-02 已合入旧单真复发不写入不退回并新建Bug', async function testMergedAutoBugNotAppendedAndNewBugFiled(t) {
  await f_mockClock(t);
  const f_OLD_ID = 'BUG-20261214-902';
  const f_CASE_MERGED = 'SC-MRG-01 已修复又复发的失败用例';
  const f_LOCK = `${i_BOARD_ROOT}/runtime/.locks/${f_OLD_ID}.lock`;
  const f_seed = f_seedReadme({
    bugId: f_OLD_ID,
    titleCase: f_CASE_MERGED,
    failureLines: [`- 失败用例：${f_CASE_MERGED}`, '- 所在测试文件：/mock/project/scripts/tests/orphan-case.test.mjs', '- 错误信息：期望保存后可重读，实际读取为空'],
    summaryLine: 'npm test 失败（排除 0 条）',
  });
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(2, {
      id: f_OLD_ID, type: 'bug', title: `定时测试失败：${f_CASE_MERGED}`,
      status: 'in-progress', owner: 'worker-a',
      agentCompletedAt: '2026-12-14T03:30:00.000Z',
      lastReport: { at: '2026-12-14T03:30:00.000Z', coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null },
      docs: { 'README.md': f_seed },
    })],
    seed(fs) {
      fs.writeFileSync(f_LOCK, JSON.stringify({ owner: 'worker-a', at: '2026-12-14T03:12:00.000Z' })); // 开发中现场：认领锁
      // 已合入事实：合并账本 phase=committed（commit-store i_committedItemIndex / core f_isItemMerged 读法）
      fs.writeFileSync(`${f_COMMITS_RUNS_DIR}/run-seed-merge-902/run.json`, JSON.stringify({
        phase: 'committed',
        itemId: f_OLD_ID,
        commits: [{ hash: 'seed9020abcdef0123456789abcdef0123456789' }],
        batchId: null,
        createdAt: '2026-12-14T03:40:00.000Z',
        finishedAt: '2026-12-14T03:40:05.000Z',
      }));
    },
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_CASE_MERGED, '期望保存后可重读，实际读取为空（复发）') });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_CASE_MERGED, '期望保存后可重读，实际读取为空（复发）'), stderr: '' }));
    },
  }));
  // 基线：旧单按「开发中 + 上报标记 + 合回留痕」播种；看板轮询即触发存量迁移——REQ-20261215-003
  // 起已合入是独立状态（merged），mergeState 徽标字段随徽标取消一并下线，观测面换成状态本身
  const before = f_bugStateOf(f, f_OLD_ID);
  assert.equal(before.status, 'merged', '基线：旧单应被存量迁移置为已合入（打开看板即触发迁移，REQ-20261215-003）');
  assert.ok(before.agentCompletedAt, '基线：旧单应带上报标记');
  assert.ok(f.environment.fs.exists(f_LOCK), '基线：认领锁应存在');
  assert.ok(f.environment.fs.exists(`${f_COMMITS_RUNS_DIR}/run-seed-merge-902/run.json`), '基线：合回账本留痕应存在');
  const board = await f.environment.http.request('GET', `/api/board?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(board.status, 200, `看板列表接口应可用：HTTP ${board.status}`);
  const seeded = (board.json?.items || []).find((it) => it.id === f_OLD_ID);
  assert.equal(seeded?.status, 'merged', `基线：播种的合并账本应被系统迁移为已合入：${JSON.stringify(seeded && seeded.status)}`);

  const run = await f_runOnceToFailed(t, f);

  // 预期 1：不尝试退回，运行记录无受阻原因（不再出现「已合入 dev，不能退回」，EXPECT-02）
  assert.ok(!run.bugReturnError, `已合入旧单不得再尝试退回，运行记录不得写受阻原因：${JSON.stringify(run.bugReturnError)}`);
  // 预期 2：新建 Bug 承接本次失败，账本只关联新单
  const bugs = f_bugDirs(f);
  const newId = bugs.find((id) => id !== f_OLD_ID);
  assert.ok(newId, `已合入旧单不承接追加，应新建 Bug：${bugs.join(',')}`);
  assert.deepEqual(run.bugIds, [newId], `运行记录应只关联新单：${JSON.stringify(run.bugIds)}`);
  // 预期 3：旧单零变化（README 逐字一致；状态、上报标记、认领锁不动）
  assert.equal(f_readBugReadme(f, f_OLD_ID), f_seed, '已合入旧单 README 不得被写入追加记录（应与运行前逐字一致）');
  const st = f_bugStateOf(f, f_OLD_ID);
  assert.equal(st.status, 'merged', `已合入旧单状态不得变动（保持已合入，REQ-20261215-003）：${st.status}`);
  assert.equal(st.owner, 'worker-a', '认领者不得清空');
  assert.ok(st.agentCompletedAt, '上报标记不得清除');
  assert.ok(f.environment.fs.exists(f_LOCK), '认领锁不得删除');
  // 预期 4：新单为待接受，正文登记本次失败
  assert.equal(f_bugStateOf(f, newId).status, 'submitted', `新 Bug 应处于待接受：${f_bugStateOf(f, newId).status}`);
  assert.ok(f_readBugReadme(f, newId).includes(`- 失败用例：${f_CASE_MERGED}`), `新单正文应登记本次失败用例：${f_readBugReadme(f, newId).slice(0, 400)}`);
});
