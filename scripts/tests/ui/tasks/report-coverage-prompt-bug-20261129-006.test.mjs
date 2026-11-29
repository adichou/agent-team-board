// 批量开发提示词不再要求 Agent 自报覆盖率（BUG-20261129-006）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链）。三处提示经真实入口生成后直接读生成结果：手动批次的执行规范快照、
// 自动派发给执行者的提示词文件、受阻记录的续接提示词。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_REGISTRY_FILE, i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import {
  i_installDispatchHook, i_newDispatchRoot, i_runsRootOf,
  i_seedLedgerItem, i_seedDispatchSettings, i_defineWorker, i_releaseHangs,
} from '../../lib/dispatch-world.mjs';

i_installDispatchHook();

// 调度节奏加速：沿用 dispatch-scheduling.test.mjs 的环境旋钮（只压缩等待，行为语义不变）
const f_originalTick = process.env.ATB_TICK_MS;
const f_originalSettle = process.env.ATB_SETTLE_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_TICK_MS; else process.env.ATB_TICK_MS = f_originalTick;
  if (f_originalSettle === undefined) delete process.env.ATB_SETTLE_MS; else process.env.ATB_SETTLE_MS = f_originalSettle;
});
process.env.ATB_TICK_MS = '300';
process.env.ATB_SETTLE_MS = '300';

// 私有：打开任务页的「AI 开发」模式。
async function f_openTasks(t, options) {
  const f = await i_openBoard(t, options);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="develop"]').click();
  await expect(f.page.locator('#batchDrawer'), '任务抽屉应可见').toBeVisible();
  return f;
}
// 私有：打开指定项目根的派发视图（worker 假 CLI 在 setup 期注册）。
async function f_openDispatch(t, { root, worker, seed }) {
  const f = await i_openBoard(t, { seed(fs) {
    seed(fs);
    const registry = JSON.parse(fs.readTextFile(i_REGISTRY_FILE));
    if (!registry.projects.includes(root)) { registry.projects.push(root); fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry)); }
  }, setup() { i_defineWorker(worker.name, root, worker.decide); } });
  await f.page.evaluate(([key, value]) => sessionStorage.setItem(key, JSON.stringify(value)), [`atb.viewstate:${root}`, { v: 1, view: 'runs', batchMode: 'codex' }]);
  const url = new URL(f.page.url());
  url.searchParams.set('project', root);
  url.searchParams.set('view', 'runs');
  await f.page.goto(url.href);
  await f.page.locator('#cxToggle').waitFor({ state: 'visible', timeout: 15_000 });
  return f;
}
// 私有：派发运行记录（只数 run- 前缀的自动派发运行，按序号排序）。
const f_runsOf = (f, root) => {
  try {
    return f.environment.fs.listDir(i_runsRootOf(root))
      .filter(id => id.startsWith('run-'))
      .map(id => JSON.parse(f.environment.fs.readTextFile(`${i_runsRootOf(root)}/${id}/run.json`)))
      .sort((a, b) => a.seq - b.seq || a.runId.localeCompare(b.runId));
  } catch { return []; }
};
const f_statusApi = async (f, root) => (await f.environment.http.request('GET', `/api/dispatch/status?project=${encodeURIComponent(root)}`)).json;
// 私有：提示词里仍应保留的上报命令骨架（不带覆盖率）。
const f_reportCommandOf = (prompt, itemId) => prompt.split('\n').filter(line => line.includes(`report ${itemId}`)).join('\n');

/** 场景：从任务页启动手动开发批次，系统生成主调度提示词并把执行规范快照进项目数据目录。
 * 输入：【文件】一条已计划需求；【界面】AI 开发模式点「启动任务」。
 * 预期：主调度提示词与执行规范快照里都搜不到 --coverage；执行规范的上报步骤仍保留 --summary 与 --run。
 * 单号：BUG-20261129-006。 */
test('SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage', async function testManualBatchPromptAndSpecOmitCoverageFlag(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await f_openTasks(t, i_boardData({ git: false, items: [a], async setup(environment) {
    await environment.git.i_run(['init', '-b', 'main']);
    await environment.git.i_run(['commit', '--allow-empty', '-m', 'chore: 初始提交']);
    await environment.git.i_run(['branch', 'dev']);
  } }));
  // 输入：启动开发任务
  await expect(f.page.locator('#devStart'), '启动按钮应可用').toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause'), '启动后应可暂停').toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="develop"]').click();
  // 预期 1：主调度提示词仍引用执行规范，但不出现 --coverage
  const prompt = await f.page.locator('#batchPrompt').innerText();
  assert.ok(prompt.includes('worker-spec.md'), `主调度提示词应引用执行规范：${prompt.slice(0, 400)}`);
  assert.ok(!prompt.includes('--coverage'), `主调度提示词不应再出现 --coverage：${prompt.split('\n').filter(line => line.includes('--coverage')).join('\n')}`);
  // 预期 2：执行规范快照的上报步骤保留 --summary / --run，不再出现 --coverage
  const spec = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/worker-spec.md`);
  assert.match(spec, /report <itemId>[^\n]*--summary/, '执行规范的上报步骤应保留 --summary');
  assert.match(spec, /report <itemId>[^\n]*--run <runId>/, '执行规范的上报步骤应保留 --run');
  assert.ok(!spec.includes('--coverage'), `执行规范不应再出现 --coverage：${spec.split('\n').filter(line => line.includes('--coverage')).join('\n')}`);
});

/** 场景：自动派发把条目交给执行者时，调度器为本次运行生成提示词文件（runs/<runId>/prompt.md）。
 * 输入：【文件】独立项目根内一条已计划 Bug、派发设置指向 worker 假 CLI；【命令】worker 认领并上报；【界面】开启派发。
 * 预期：提示词的上报步骤不含 --coverage，仍带 --framework、--summary 与 --run；运行最终上报成功。
 * 单号：BUG-20261129-006。 */
test('SC-07 自动派发的执行者提示词不再要求填写覆盖率', async function testDispatchWorkerPromptOmitsCoverageFlag(t) {
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const itemId = 'BUG-20261129-006';
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({ report: true }) }, seed(fs) {
    i_seedLedgerItem(root, { id: itemId, type: 'bug', title: '提示词检查', createdAt: '2026-11-29T00:00:00.000Z' });
    i_seedDispatchSettings(root, cli);
    fs.writeFileSync(`${root}/agent-team-board/runtime/dispatch/worker-spec.md`, '# AI 开发执行规范\n\n5. 上报：成功后用 atb report 上报并回执。\n');
  } });
  try {
    // 输入：开启派发
    await f.page.locator('#cxToggle').check();
    await expect.poll(() => f_statusApi(f, root).then(s => s.enabled), { message: '派发开关应已开启' }).toBe(true);
    // 等待运行到达终态后再读提示词文件
    await expect.poll(() => ['reported', 'failed', 'blocked'].includes(f_runsOf(f, root)[0]?.phase), { timeout: 40_000, message: '首个运行应到达终态' }).toBe(true);
    const run = f_runsOf(f, root)[0];
    assert.equal(run.itemId, itemId, '应对该条目派发一次运行');
    assert.equal(run.phase, 'reported', `运行应上报成功：${JSON.stringify(run.attempts)}`);
    // 预期 1：提示词的上报步骤保留其余选项，不含 --coverage
    const prompt = f.environment.fs.readTextFile(`${i_runsRootOf(root)}/${run.runId}/prompt.md`);
    const command = f_reportCommandOf(prompt, itemId);
    assert.ok(command, `提示词应含上报步骤：${prompt}`);
    assert.match(command, /--framework/, '上报步骤应保留 --framework');
    assert.match(command, /--summary/, '上报步骤应保留 --summary');
    assert.match(command, new RegExp(`--run ${run.runId}`), '上报步骤应绑定本次运行编号');
    assert.ok(!prompt.includes('--coverage'), `执行者提示词不应再出现 --coverage：${command}`);
  } finally {
    i_releaseHangs();
    await f.environment.http.request('POST', `/api/dispatch/codex/toggle?project=${encodeURIComponent(root)}`, {});
  }
});

/** 场景：某次执行以受阻结束后，人工在任务记录里点「重新执行」，系统生成沿用原身份的续接提示词。
 * 输入：【文件】结束的批次、原代理持有的 in-progress 条目、一条 blocked 运行记录；【接口】POST /api/batch/continue。
 * 预期：续接成功；提示词的上报步骤不含 --coverage，仍带 --summary；提示词沿用原认领身份。
 * 单号：BUG-20261129-006。 */
test('SC-08 受阻续接提示词不再要求填写覆盖率', async function testContinuePromptOmitsCoverageFlag(t) {
  const a = i_item(1, { status: 'in-progress', owner: '原代理' });
  const batchId = 'batch-20261129-006', runId = 'run-continue-006';
  const f = await i_openBoard(t, i_boardData({ git: false, items: [a], seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/batches/${batchId}/batch.json`, JSON.stringify({ version: 1, batchId, projectRoot: '/mock/project', status: 'finished', mode: 'zcode', candidates: [a.id], retryItems: {}, currentRunId: null, createdAt: '2026-11-29T04:00:00Z' }));
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}/run.json`, JSON.stringify({ version: 1, runId, itemId: a.id, batchId, owner: '原代理', phase: 'blocked', result: 'blocked', createdAt: '2026-11-29T04:00:00Z' }));
  } }));
  // 输入：请求续接该受阻运行
  const response = await f.environment.http.request('POST', '/api/batch/continue', { runId });
  // 预期 1：续接成功并沿用原身份
  assert.equal(response.status, 200, `续接应成功：${JSON.stringify(response.json)}`);
  assert.equal(response.json.ok, true, `续接应返回 ok：${JSON.stringify(response.json)}`);
  const prompt = String(response.json.prompt);
  assert.match(prompt, /原认领身份.*原代理/, '续接应沿用原身份');
  // 预期 2：上报步骤保留 --summary，不含 --coverage
  const command = f_reportCommandOf(prompt, a.id);
  assert.ok(command, `续接提示词应含上报步骤：${prompt}`);
  assert.match(command, /--summary/, '上报步骤应保留 --summary');
  assert.ok(!prompt.includes('--coverage'), `续接提示词不应再出现 --coverage：${command}`);
});
