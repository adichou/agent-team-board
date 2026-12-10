// 手动开发轮的提示词不再要求 Agent 自报覆盖率（BUG-20261129-006）浏览器功能用例：真实页面与生产
// 前后端，环境边界使用 litenvi-node（lite 链）。主调度提示词与执行规范快照经真实入口生成后直接读
// 生成结果（原「自动派发给执行者的提示词」用例 SC-07 已随 REQ-20261209-003 淘汰删除；受阻续接
// 提示词场景随 REQ-20261201-012 端点取消而淘汰）。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_installDispatchHook } from '../../lib/dispatch-world.mjs';

i_installDispatchHook();

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// 调度节奏加速：压缩调度器等待的环境旋钮（只压缩等待，行为语义不变）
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
/** 场景：从任务页启动手动开发轮（REQ-20261201-012：领取即开新一轮），系统生成主调度提示词并
 * 把执行规范快照进项目数据目录。
 * 输入：【文件】一条已计划需求；【界面】AI 开发模式点「启动」，Agent 领取进入运行态。
 * 预期：主调度提示词与执行规范快照里都搜不到 --coverage；执行规范的上报步骤仍保留 --summary 与 --run。
 * 单号：BUG-20261129-006。 */
test('SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage', async function testManualBatchPromptAndSpecOmitCoverageFlag(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await f_openTasks(t, i_boardData({ git: false, items: [a], async setup(environment) {
    await environment.git.i_run(['init', '-b', 'main']);
    await environment.git.i_run(['commit', '--allow-empty', '-m', 'chore: 初始提交']);
    await environment.git.i_run(['branch', 'dev']);
  } }));
  // 输入：启动开发轮并由 Agent 领取进入运行态（REQ-20261201-012：无暂停控件，运行态由领取后点亮）
  await expect(f.page.locator('#devStart'), '启动按钮应可用').toBeEnabled();
  const created = f.page.waitForResponse((r) => r.url().includes('/api/batch/create') && r.request().method() === 'POST');
  await f.page.locator('#devStart').click();
  assert.equal((await created).status(), 200, '启动应开出 loop');
  const run = await f_agent.json(['loop', 'next', '--by', 'coverage-worker']);
  assert.equal(run.itemId, a.id, '装配：应领到已计划条目');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer .task-subtabs .task-pane-tab').first(), '领取后运行态二级页签应出现').toBeVisible({ timeout: 15_000 });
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

/** 场景：（已随 REQ-20261201-012 淘汰，留此说明避免编号断档）原「受阻续接提示词不再要求填写
 * 覆盖率」：续接入口是批次时代的 POST /api/batch/continue（沿用原认领身份生成续接提示词），
 * 该端点与「记录区重新执行」随批次机制整体取消。loop 世界受阻条目经人工复工回到实时队列后
 * 重新领取——重新领取用的调度提示词同样不含 --coverage、上报步骤保留 --summary / --run，
 * 由 SC-06（主调度提示词 + 执行规范）与当时的 SC-07（派发执行者提示词；该例已随
 * REQ-20261209-003 淘汰删除）承接。
 * 单号：BUG-20261129-006（淘汰记录见 BUG-20261204-001 test-cases.md）。 */
