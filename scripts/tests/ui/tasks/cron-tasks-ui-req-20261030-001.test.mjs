// REQ-20261030-001 定时任务（任务模块「定时任务」分区 + 全局页面「定时测试结果」区）：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 内存卷控制）。
// 覆盖面：定时任务分区创建/持久化/重启恢复（SPEC-01）；非法 cron 拒绝与即时提示（SPEC-01 异常）；
// 启停切换与删除（SPEC-01）；全局面板「定时测试结果」区空态（SPEC-05）；最近一次摘要与历史列表
// （SPEC-05）；失败归属过滤的展示与排除计数（SPEC-06 展示面）。
// 运行时触发、延后互斥、自动提 Bug 等服务端执行面在 cron-run-trigger / cron-run-failure 两个文件。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_clipboard, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_T0 = '2026-11-20T08:00:00.000Z';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_taskConfig = (f) => (f_exists(f, f_TASKS_FILE) ? f_readJson(f, f_TASKS_FILE) : { tasks: [] });

// BUG-20261214-003 影响修订：REQ-20261214-003 起创建接口在落任务前按运行时同口径检测项目
// package.json 的 lint 与 test:coverage 脚本，缺脚本返回 409 拒绝创建——经表单创建任务的用例
// 先种子齐全的两脚本（环境装配口径对齐 REQ-20261209-001 同族用例）。
function f_seedProjectPackage(f) {
  f.environment.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
}

// 任务模块入口：顶栏「任务」页签 → #runsView（页签行在 batchDrawer 头部）
async function f_openTasks(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('#runsView'), '点「任务」页签后应进入任务模块').toBeVisible();
}

// 全局面板「定时测试结果」区（README 界面设计契约：容器 aria-label="定时测试结果"）
const f_cronRegion = (f) => f.page.locator('#globalPanel [aria-label="定时测试结果"]');

async function f_openGlobal(f) {
  await f.page.locator('#btnGlobal').click();
  await expect(f.page.locator('#globalPanel'), '点「全局」后应打开全局面板').toBeVisible();
}

// 种子：一条已配置的定时任务（夜间全量测试，启用）
function f_seedOneTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-seed-1', name: '夜间全量测试', cron: '30 2 * * *', enabled: true, createdAt: f_T0, updatedAt: f_T0, lastHandledAt: null }],
  }));
}

/**
 * 场景：任务模块出现「定时任务」页签，经表单创建任务后列表即时显示，配置原子落盘
 * runtime/cron/tasks.json（含 id/name/cron/enabled），页面重新加载后从配置恢复启停状态。
 * 输入：【界面】任务页签 → 定时任务 → 新建定时任务 → 填名称与 cron → 保存；【观测】内存卷配置文件。
 * 预期：页签存在；新任务出现在列表；tasks.json 含该任务且字段正确；刷新后任务与开关状态仍在。
 * 单号 REQ-20261030-001（SPEC-01）。
 * 当前红灯原因：任务模块尚无「定时任务」页签（定时任务分区整体未实现），页签数量断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-CT-01 定时任务页签创建任务并持久化重启恢复', async function test_SC_CT_01_定时任务页签创建任务并持久化重启恢复(t) {
  const f = await i_openBoard(t, {});
  f_seedProjectPackage(f); // BUG-20261214-003 影响修订：创建检测要求项目预置 lint 与 test:coverage 脚本
  await f_openTasks(f);
  // 基线（当前红灯点）：任务模块应有「定时任务」页签
  const cronTab = f.page.locator('#runsView [data-bmode="cron"]');
  assert.equal(await cronTab.count(), 1,
    '任务模块应有「定时任务」页签（SPEC-01 未实现：当前只有 AI 分析/AI 开发/AI 总结/AI 翻译）');
  await cronTab.click();
  // 创建任务
  await f.page.getByRole('button', { name: '新建定时任务', exact: true }).click();
  const form = f.page.locator('#runsView [data-cron-form]');
  await form.getByLabel('任务名称').fill('夜间全量测试');
  await form.getByLabel('cron 表达式').fill('30 2 * * *');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  // 页面即时反馈：列表出现新任务
  await expect(f.page.locator('#runsView').getByText('夜间全量测试'), '保存后列表应即时出现新任务').toBeVisible();
  // 独立持久化事实：配置文件原子落盘且字段正确
  assert.equal(f_exists(f, f_TASKS_FILE), true, '任务配置应写入 runtime/cron/tasks.json');
  const cfg = f_taskConfig(f);
  const saved = (cfg.tasks || []).find((x) => x.name === '夜间全量测试');
  assert.ok(saved, `tasks.json 应包含新建任务：${JSON.stringify(cfg).slice(0, 300)}`);
  assert.equal(saved.cron, '30 2 * * *', 'cron 应与输入一致');
  assert.equal(saved.enabled, true, '新任务默认启用');
  assert.ok(saved.id, '任务应有 id');
  // 页面重新加载（服务重启恢复口径的页面观察面）：任务与启停状态从配置恢复
  await f.page.goto(f.page.url());
  await expect(f.page.locator('#runsView'), '重新加载后应恢复到原来的任务模块').toBeVisible();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await expect(f.page.locator('#runsView').getByText('夜间全量测试'), '重新加载后任务应从配置恢复显示').toBeVisible();
  const sw = f.page.getByRole('switch', { name: '启停：夜间全量测试' });
  await expect(sw, '恢复后启停状态应与配置一致').toHaveAttribute('aria-checked', 'true');
});

/**
 * 场景：新建表单填非法 cron 表达式保存被拒——字段下即时提示、不创建任务、不写配置文件。
 * 输入：【界面】新建定时任务 → 名称「非法任务」+ cron「not-a-cron」→ 保存。
 * 预期：提示含「cron 表达式无效」；列表无该任务；tasks.json 无该任务（文件不存在或不含）。
 * 单号 REQ-20261030-001（SPEC-01 异常流程）。
 * 当前红灯原因：任务模块尚无「定时任务」页签，分区未实现，页签数量断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-CT-02 非法cron保存被拒即时提示不落盘', async function test_SC_CT_02_非法cron保存被拒即时提示不落盘(t) {
  const f = await i_openBoard(t, {});
  await f_openTasks(f);
  const cronTab = f.page.locator('#runsView [data-bmode="cron"]');
  assert.equal(await cronTab.count(), 1,
    '任务模块应有「定时任务」页签（SPEC-01 未实现，非法输入校验无从验证）');
  await cronTab.click();
  await f.page.getByRole('button', { name: '新建定时任务', exact: true }).click();
  const form = f.page.locator('#runsView [data-cron-form]');
  await form.getByLabel('任务名称').fill('非法任务');
  await form.getByLabel('cron 表达式').fill('not-a-cron');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  // 即时提示（表单不关闭、不清空已填内容）
  await expect(form.getByText(/cron 表达式无效/), '非法 cron 应在表单即时提示').toBeVisible();
  // 不创建、不落盘（独立事实）
  const cfg = f_taskConfig(f);
  assert.equal((cfg.tasks || []).some((x) => x.name === '非法任务'), false,
    `非法 cron 不得写入配置：${JSON.stringify(cfg).slice(0, 300)}`);
  await expect(f.page.locator('#runsView').getByText('非法任务'), '非法输入不得创建任务').toHaveCount(0);
});

/**
 * 场景：已配置两个任务（一启用一停用）时列表如实展示启停状态；切换开关即时生效并写回配置
 * （enabled 与 updatedAt 变化）；删除任务经二次确认后从列表与配置中移除。
 * 输入：【文件】种子 tasks.json 两个任务；【界面】切换「夜间全量测试」开关、删除「午间回归」。
 * 预期：开关初始状态与配置一致；切换后配置 enabled=false 且 updatedAt 更新；删除确认后剩一任务。
 * 单号 REQ-20261030-001（SPEC-01 正常 + 异常边界：重复操作以最后一次为准）。
 * 当前红灯原因：任务模块尚无「定时任务」页签，分区未实现，页签数量断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-CT-03 启停切换即时生效删除需二次确认', async function test_SC_CT_03_启停切换即时生效删除需二次确认(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
        version: 1,
        tasks: [
          { id: 'ct-seed-1', name: '夜间全量测试', cron: '30 2 * * *', enabled: true, createdAt: f_T0, updatedAt: f_T0, lastHandledAt: null },
          { id: 'ct-seed-2', name: '午间回归', cron: '0 12 * * 1-5', enabled: false, createdAt: f_T0, updatedAt: f_T0, lastHandledAt: null },
        ],
      }));
    },
  });
  await f_openTasks(f);
  const cronTab = f.page.locator('#runsView [data-bmode="cron"]');
  assert.equal(await cronTab.count(), 1,
    '任务模块应有「定时任务」页签（SPEC-01 未实现，启停/删除无从验证）');
  await cronTab.click();
  // 基线：两个任务可见，开关状态与配置一致
  const row1 = f.page.locator('#runsView [data-task-id="ct-seed-1"]');
  const row2 = f.page.locator('#runsView [data-task-id="ct-seed-2"]');
  await expect(row1, '种子任务一应在列表显示').toBeVisible();
  await expect(row2, '种子任务二应在列表显示').toBeVisible();
  await expect(row1.getByRole('switch'), '任务一开关应与配置一致（启用）').toHaveAttribute('aria-checked', 'true');
  await expect(row2.getByRole('switch'), '任务二开关应与配置一致（停用）').toHaveAttribute('aria-checked', 'false');
  // 输入 1：切换「夜间全量测试」开关 → 即时生效并留痕
  const before = f_taskConfig(f);
  await row1.getByRole('switch').click();
  await expect(row1.getByRole('switch'), '切换后开关应即时变为停用').toHaveAttribute('aria-checked', 'false');
  const after = f_taskConfig(f);
  const toggled = (after.tasks || []).find((x) => x.id === 'ct-seed-1');
  assert.equal(toggled?.enabled, false, `切换后配置应写回 enabled=false：${JSON.stringify(after).slice(0, 300)}`);
  assert.notEqual(toggled?.updatedAt, before.tasks.find((x) => x.id === 'ct-seed-1')?.updatedAt,
    '启停切换应留痕（updatedAt 变化）');
  // 输入 2：删除「午间回归」→ 二次确认后生效
  await row2.getByRole('button', { name: '删除', exact: true }).click();
  const dialog = f.page.getByRole('dialog');
  await expect(dialog, '删除应弹二次确认对话框').toBeVisible();
  await dialog.getByRole('button', { name: '删除', exact: true }).click();
  await expect(row2, '确认删除后行应移除').toHaveCount(0);
  const final = f_taskConfig(f);
  assert.equal((final.tasks || []).length, 1, `删除后配置只余一项：${JSON.stringify(final).slice(0, 300)}`);
  assert.equal((final.tasks || []).some((x) => x.id === 'ct-seed-2'), false, '被删任务应从配置移除');
});

/**
 * 场景：配置了定时任务但还没有任何运行记录时，全局面板「定时测试结果」区存在并显示空态说明，
 * 不显示空白或报错。
 * 输入：【文件】种子 tasks.json 一个任务（无 runs.json）；【界面】顶栏「全局」打开面板。
 * 预期：面板出现「定时测试结果」区，区内有「暂无运行记录」空态文案。
 * 单号 REQ-20261030-001（SPEC-05 空态）。
 * 当前红灯原因：全局面板尚无「定时测试结果」区（全局展示未实现），区域数量断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-GT-01 定时测试结果区存在且空态可见', async function test_SC_GT_01_定时测试结果区存在且空态可见(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  await f_openGlobal(f);
  // 基线（当前红灯点）：全局面板应有「定时测试结果」区
  const region = f_cronRegion(f);
  assert.equal(await region.count(), 1,
    '全局面板应有「定时测试结果」区（SPEC-05 未实现）');
  await expect(region.getByText(/暂无运行记录/), '无运行记录应显示空态文案').toBeVisible();
  await expect(region.getByRole('button', { name: '复制结果与输出', exact: true }), '空态没有可复制的结果').toHaveCount(0);
});

/**
 * 场景：有三条历史运行（最近通过、中间失败、最早人工终止）时，摘要卡显示最近一次（通过），
 * 历史列表按时间倒序展示更早两条（结果徽标、耗时、查看输出），展开可见输出摘要。
 * 输入：【文件】种子 tasks.json + runs.json 三条记录；【界面】打开全局面板。
 * 预期：摘要卡含任务名、通过、用例计数「312 通过 / 0 失败」；历史 2 行倒序；展开输出可见。
 * 单号 REQ-20261030-001（SPEC-05）。
 * 当前红灯原因：全局面板尚无「定时测试结果」区，区域数量断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-GT-02 摘要卡与历史列表展示', async function test_SC_GT_02_摘要卡与历史列表展示(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      f_seedOneTask(fs);
      fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
        version: 1,
        runs: [
          { id: 'cr-003', taskId: 'ct-seed-1', taskName: '夜间全量测试', triggerAt: '2026-11-25T02:30:00.000Z', startedAt: '2026-11-25T02:30:01.000Z', finishedAt: '2026-11-25T02:42:04.000Z', status: 'ok', exitCode: 0, durationMs: 723_000, lint: { ok: true }, test: { ran: true, pass: 312, fail: 0, output: 'TAP version 13\n# tests 312\n# pass 312\n# fail 0' }, summary: '覆盖率测试通过', failures: [], excludedCount: 0, bugIds: [] },
          { id: 'cr-002', taskId: 'ct-seed-1', taskName: '夜间全量测试', triggerAt: '2026-11-24T02:30:00.000Z', startedAt: '2026-11-24T02:30:01.000Z', finishedAt: '2026-11-24T02:43:12.000Z', status: 'failed', exitCode: 1, durationMs: 791_000, lint: { ok: true }, test: { ran: true, pass: 305, fail: 3, output: 'not ok - 失败用例' }, summary: 'npm test 失败（3 条失败用例）', failures: [{ name: 'SC-X-01 排序错误', file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' }], excludedCount: 0, bugIds: ['BUG-20261124-001'] },
          { id: 'cr-001', taskId: 'ct-seed-1', taskName: '夜间全量测试', triggerAt: '2026-11-23T02:30:00.000Z', startedAt: '2026-11-23T02:30:01.000Z', finishedAt: null, status: 'aborted', exitCode: null, durationMs: 192_000, lint: { ok: true }, test: { ran: false, pass: 0, fail: 0, output: '' }, summary: '已人工终止', failures: [], excludedCount: 0, bugIds: [] },
        ],
        deferrals: [],
      }));
    },
  });
  await f_openGlobal(f);
  const region = f_cronRegion(f);
  assert.equal(await region.count(), 1,
    '全局面板应有「定时测试结果」区（SPEC-05 未实现）');
  // 摘要卡：最近一次运行（通过）
  await expect(region.getByText(/夜间全量测试/).first(), '摘要卡应显示最近一次任务名').toBeVisible();
  await expect(region.getByText(/312 通过 \/ 0 失败/), '摘要卡应显示用例计数').toBeVisible();
  // 历史列表：只列更早两次，最近一次不重复
  const rows = region.locator('[data-run-id]');
  await expect(rows, '历史列表应只列更早两条运行记录').toHaveCount(2);
  assert.deepEqual(await rows.evaluateAll(nodes => nodes.map(node => node.dataset.runId)), ['cr-002', 'cr-001'], '历史应倒序且不重复摘要卡的 cr-003');
  await expect(region.locator('[data-run-id="cr-001"]').getByText(/已人工终止/), '最早行应显示人工终止结果').toBeVisible();
  await region.locator('[data-run-id="cr-002"]').getByRole('button', { name: '查看输出' }).click();
  await expect(region.getByText(/not ok - 失败用例/), '展开历史行后应可见该次失败输出').toBeVisible();
});

/**
 * 场景：一次失败运行含两条失败用例——一条归属已计划条目（预期红灯，已排除），一条无法归属
 * （保留）。结果区显示排除后的失败计数、排除数量汇总与保留的失败用例名，被排除用例不展示。
 * 输入：【文件】种子 tasks.json + runs.json（1 条失败运行，failures 两条含归属与排除标记）；
 * 【界面】打开全局面板。
 * 预期：显示「310 通过 / 1 失败」（排除后口径）与「已排除 1 条」汇总；SC-B-01 可见、SC-A-01 不可见。
 * 单号 REQ-20261030-001（SPEC-06 展示面）。
 * 当前红灯原因：全局面板尚无「定时测试结果」区，区域数量断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-GT-03 失败归属过滤展示与排除计数', async function test_SC_GT_03_失败归属过滤展示与排除计数(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      f_seedOneTask(fs);
      fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
        version: 1,
        runs: [
          { id: 'cr-010', taskId: 'ct-seed-1', taskName: '夜间全量测试', triggerAt: '2026-11-25T02:30:00.000Z', startedAt: '2026-11-25T02:30:01.000Z', finishedAt: '2026-11-25T02:41:40.000Z', status: 'failed', exitCode: 1, durationMs: 699_000, lint: { ok: true }, test: { ran: true, pass: 310, fail: 2, output: 'not ok - 两条失败用例（一条已排除）' }, summary: '覆盖率测试失败（保留 1 条，排除 1 条预期红灯）', failures: [
            { name: 'SC-A-01 预期红灯用例', file: 'scripts/tests/req-20261101-003.test.mjs', message: 'AssertionError: 红灯（分析阶段未实现）', itemId: 'REQ-20261101-003', itemStatus: 'planned', excluded: true, excludeReason: '归属条目已计划，预期红灯' },
            { name: 'SC-B-01 无主失败用例', file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError: 期望排序倒序，实际正序', itemId: null, itemStatus: null, excluded: false, excludeReason: '' },
          ], excludedCount: 1, bugIds: ['BUG-20261125-001'] },
        ],
        deferrals: [],
      }));
    },
  });
  await f_openGlobal(f);
  const region = f_cronRegion(f);
  assert.equal(await region.count(), 1,
    '全局面板应有「定时测试结果」区（SPEC-05 未实现，过滤展示无从验证）');
  // 排除后口径的失败计数 + 排除数量汇总
  await expect(region.getByText(/310 通过 \/ 1 失败/), '失败计数应为排除后口径').toBeVisible();
  await expect(region.getByText(/已排除 1 条/), '排除数量汇总应可见').toBeVisible();
  // 保留的失败用例可见，被排除的预期红灯不展示
  await expect(region.getByText(/SC-B-01/).first(), '保留的失败用例应展示').toBeVisible();
  assert.equal(await region.getByText(/SC-A-01/).count(), 0,
    '被排除的预期红灯用例不得出现在结果区');
});

// 只播种进入页面前已有的历史；最近一次与前一次使用不同输出，便于核对复制目标。
function f_seedHistory(fs, deferrals = []) {
  f_seedOneTask(fs);
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({ version: 1, deferrals, runs: [
    { id: 'new', taskId: 'ct-seed-1', taskName: '夜间全量测试', triggerAt: '2026-11-25T02:30:00.000Z', startedAt: '2026-11-25T02:30:01.000Z', finishedAt: '2026-11-25T02:31:01.000Z', status: 'ok', exitCode: 0, durationMs: 60_000, lint: { ok: true }, test: { ran: true, pass: 3, fail: 0, output: 'NEW_OUTPUT_25' }, failures: [], excludedCount: 0, bugIds: [] },
    { id: 'old', taskId: 'ct-seed-1', taskName: '夜间全量测试', triggerAt: '2026-11-24T02:30:00.000Z', startedAt: '2026-11-24T02:30:01.000Z', finishedAt: '2026-11-24T02:31:01.000Z', status: 'failed', exitCode: 1, durationMs: 60_000, lint: { ok: true }, test: { ran: true, pass: 2, fail: 1, output: 'OLD_OUTPUT_24' }, failures: [{ name: '旧失败用例', file: 'scripts/tests/old.test.mjs', message: '旧错误', excluded: false }], excludedCount: 0, bugIds: ['BUG-20261124-001'] },
  ] }));
}

/** 场景：SC-CT-04 任务列表显示所属项目。
 * 输入：【界面】打开定时任务页签（空列表），新建任务保存，切走模块再切回。
 * 预期：空列表与有任务时都标明所属项目（路径一致）；新任务保存至当前项目配置；切回后所属
 * 项目不变。
 * 单号：REQ-20261030-001 */
test('SC-CT-04 页签任务列表标明所属项目', async function test_SC_CT_04_页签任务列表标明所属项目(t) {
  const f = await i_openBoard(t, {});
  f_seedProjectPackage(f); // BUG-20261214-003 影响修订：创建检测要求项目预置 lint 与 test:coverage 脚本
  await f_openTasks(f);
  const tab = f.page.locator('[data-bmode="cron"]');
  assert.equal(await tab.count(), 1, '应提供定时任务页签');
  await tab.click();
  const region = f.page.locator('#runsView');
  await expect(region.getByText(`项目 ${i_PROJECT_ROOT}`, { exact: true }), '空列表也说明任务所属项目').toBeVisible();
  await region.getByRole('button', { name: '新建定时任务', exact: true }).click();
  const form = region.locator('[data-cron-form]');
  await form.getByLabel('任务名称').fill('项目归属验证');
  await form.getByLabel('cron 表达式').fill('30 2 * * *');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await expect(region.getByText('项目归属验证', { exact: true }), '新任务保存成功').toBeVisible();
  assert.equal(f_taskConfig(f).tasks[0].name, '项目归属验证', '保存至当前项目配置');
  await f.page.locator('[data-bmode="refine"]').click();
  await tab.click();
  await expect(region.getByText(`项目 ${i_PROJECT_ROOT}`, { exact: true }), '切回后所属项目不变').toBeVisible();
});

/** 场景：SC-GT-04 标题复制最新、历史复制旧记录，剪贴板拒绝则手动复制。
 * 输入：【数据】最新通过运行与历史失败运行的种子；【界面】点标题「复制结果与输出」、历史行
 * 复制按钮，再在剪贴板写入失败注入下点标题复制并关闭手动框。
 * 预期：标题复制最新输出（含项目任务与计数、不混旧输出）、历史按钮复制旧输出（不混最新）；
 * 成功显示「已复制」；被拒时弹手动复制框（含完整最新输出、初始全选）且可关闭。
 * 单号：REQ-20261030-001 */
test('SC-GT-04 复制结果与输出', async function test_SC_GT_04_复制结果与输出(t) {
  const f = await i_openBoard(t, { seed: f_seedHistory });
  await f_openGlobal(f);
  const region = f_cronRegion(f);
  assert.equal(await region.count(), 1, '应提供定时测试结果区');
  const latest = region.getByRole('button', { name: '复制结果与输出', exact: true });
  await latest.click();
  await expect.poll(() => i_clipboard(f), { message: '标题栏复制最新运行输出' }).toContain('NEW_OUTPUT_25');
  const latestText = await i_clipboard(f);
  assert.ok(latestText.includes(i_PROJECT_ROOT) && latestText.includes('夜间全量测试') && latestText.includes('3 通过'), '复制内容包含项目任务及计数');
  assert.equal(latestText.includes('OLD_OUTPUT_24'), false, '标题复制不混入旧输出');
  await expect(region.getByRole('button', { name: '已复制', exact: true }), '成功显示已复制反馈').toBeVisible();
  await region.locator('[data-run-id="old"]').getByRole('button', { name: /复制/ }).click();
  await expect.poll(() => i_clipboard(f), { message: '历史按钮复制该次旧输出' }).toContain('OLD_OUTPUT_24');
  assert.equal((await i_clipboard(f)).includes('NEW_OUTPUT_25'), false, '旧记录复制不混入最新输出');
  // 仅注入剪贴板门面写入失败（页面生产代码经门面写剪贴板），不替换业务复制方法；随例卸载。
  await liteBrowser.t_clipboard.t_mock({ writeError: new Error('denied') });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  await latest.click();
  const dialog = f.page.getByRole('dialog');
  await expect(dialog, '复制被拒时出现手动复制框').toBeVisible();
  const text = dialog.getByRole('textbox', { name: '待复制的测试结果与输出' });
  await expect(text, '手动框包含完整最新输出').toHaveValue(/NEW_OUTPUT_25/);
  const selection = await text.evaluate(node => [node.selectionStart, node.selectionEnd, node.value.length]);
  assert.deepEqual(selection, [0, selection[2], selection[2]], '手动复制文本初始全选');
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(dialog, '可关闭手动复制框').toHaveCount(0);
});

/** 场景：SC-GT-05 最新到点被延后但上次已完成——说明在摘要之前、摘要不替换、复制包含延后原因及时间。
 * 输入：【数据】一条延后记录（原因 + 下次尝试时间）与上次通过运行的种子；【界面】看结果区
 * 说明并复制。
 * 预期：显示「这次没有启动」说明（含挂起原因与下次尝试时间）；上次完成摘要保留、历史仅列更早
 * 运行；复制内容含延后原因、下次时间与上次输出。
 * 单号：REQ-20261030-001 */
test('SC-GT-05 到点被延后时结果区的说明', async function test_SC_GT_05_到点被延后时结果区的说明(t) {
  const f = await i_openBoard(t, { seed(fs) {
    f_seedHistory(fs, [{ at: '2026-11-26T02:30:00.000Z', taskId: 'ct-seed-1', reason: 'REQ-20261101-003 等待人工决策', nextAttemptAt: '2026-11-26T03:30:00.000Z' }]);
  } });
  await f_openGlobal(f);
  const region = f_cronRegion(f);
  assert.equal(await region.count(), 1, '应提供定时测试结果区');
  await expect(region.getByText(/这次没有启动/), '显示到点未启动说明').toContainText('REQ-20261101-003');
  await expect(region.getByText(/这次没有启动/), '显示下次尝试时间').toContainText('03:30');
  await expect(region.getByText(/3 通过 \/ 0 失败/), '摘要保留上次完成结果').toBeVisible();
  await expect(region.locator('[data-run-id]'), '历史仅列更早运行').toHaveCount(1);
  await region.getByRole('button', { name: '复制结果与输出', exact: true }).click();
  await expect.poll(() => i_clipboard(f), { message: '复制含延后说明' }).toContain('REQ-20261101-003');
  const copied = await i_clipboard(f);
  assert.ok(copied.includes('03:30') && copied.includes('NEW_OUTPUT_25'), '延后原因、下次时间和上次输出一起复制');
});
