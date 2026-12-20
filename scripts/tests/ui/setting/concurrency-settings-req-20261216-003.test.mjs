// REQ-20261216-003 设置页「并发度」配置块（SC-01～SC-05）：真实页面与生产前后端的黑盒用例，
// 经 lite 链（lite-board → atb serve）驱动。覆盖：批量任务设置区出现「AI 分析并发度 / AI 开发并发度」
// 两个数字输入（默认 3、范围 1～10，SC-01）；保存合法值落盘 concurrency 分区并回显（SC-02）；
// 服务契约对非法值（1～10 之外）整体拒绝且不影响既有分区（SC-03）；子键局部提交另一路保値（SC-04）；
// 读取缺省 3/3 与损坏形态回退 3/3（SC-05）。
// 分析阶段登记：实现前（并发度控件与保存透传均未实现）以下用例均为有效断言红灯——
// SC-01 / SC-02 红在并发度输入框不存在，SC-03 红在服务端仍忽略未知分区返回 200，
// SC-04 红在未知分区不落盘，SC-05 红在读取不透出 concurrency 分区。
// 交回分析修订（run-20261216-1073，2026-12-16）：SC-01 / SC-02 原用 count() 瞬时断言判存在，
// 落在设置页两阶段渲染的骨架期恒为 0，属用例写法缺陷；改为 toHaveCount 等待断言，断言意图不变。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 私有：打开看板并进入设置页「任务流程」面板（默认激活面板，无需点击切换）。
async function f_openFlowSettings(t, options = {}) {
  const f = await i_openBoard(t, i_boardData(options));
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView'), '设置页应可见').toBeVisible();
  await expect(f.page.locator('#settings-flow'), '任务流程面板应可见').toBeVisible({ timeout: 3000 });
  return f;
}

// 私有：读任务设置落盘原文（独立观测：不经被测业务函数）。
function f_readSettingsFile(f) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`));
}

// 私有：经生产 HTTP 接口读归一后的任务设置（读取通道的真实入口）。
async function f_fetchSettingsApi(f) {
  const r = await f.environment.http.request('GET', '/api/tasks/settings');
  assert.equal(r.status, 200, `任务设置读取应成功（回包：${JSON.stringify(r.json)}）`);
  return r.json.settings;
}

/** 场景：设置页批量任务设置区新增「并发度」配置块（SC-01）——两个数字输入默认 3、范围 1～10、
 * 说明文字在位，与既有「完善完成后自动转入计划」开关同区共用保存按钮。实现前红灯：输入框不存在。
 * 输入：已初始化看板（无种子条目），从真实页面进入设置页「任务流程」面板。
 * 预期 1：出现「AI 分析并发度」「AI 开发并发度」两个数字输入框（aria-label 同名，各 1 个）。
 * 预期 2：两输入框默认值均为 3，且 min=1、max=10、step=1。
 * 预期 3：说明文字含「同时在途的分析子代理上限（1～10，默认 3）」与开发侧同型文案。
 * 单号：REQ-20261216-003（SPEC-01 / SPEC-02）
 */
test('SC-01 设置页并发度配置块与默认值', async function testConcurrencyPanelDefaults(t) {
  // 输入：进入设置页任务流程面板
  const f = await f_openFlowSettings(t);
  const refineInput = f.page.getByLabel('AI 分析并发度');
  const developInput = f.page.getByLabel('AI 开发并发度');

  // 预期 1：两个数字输入框存在（实现前红灯：计数为 0）。设置页为两阶段渲染：#settings-flow
  // 可见时可能仍在「正在加载任务设置」骨架期，输入框要等阶段二就绪重绘才出现——
  // count() 瞬时读恒 0，必须用 toHaveCount 等待断言（run-20261216-1073 交回分析修订）。
  await expect(refineInput, `应有「AI 分析并发度」输入框`).toHaveCount(1, { timeout: 3000 });
  await expect(developInput, `应有「AI 开发并发度」输入框`).toHaveCount(1, { timeout: 3000 });
  await expect(refineInput, 'AI 分析并发度输入框应可见').toBeVisible({ timeout: 3000 });
  await expect(developInput, 'AI 开发并发度输入框应可见').toBeVisible({ timeout: 3000 });

  // 预期 2：默认值 3、范围 1～10
  await expect(refineInput, 'AI 分析并发度应默认 3').toHaveValue('3');
  await expect(developInput, 'AI 开发并发度应默认 3').toHaveValue('3');
  for (const [name, input] of [['分析', refineInput], ['开发', developInput]]) {
    assert.equal(await input.getAttribute('min'), '1', `${name}并发度 min 应为 1`);
    assert.equal(await input.getAttribute('max'), '10', `${name}并发度 max 应为 10`);
    assert.equal(await input.getAttribute('step'), '1', `${name}并发度 step 应为 1`);
  }

  // 预期 3：说明文字在位（含默认与范围口径）
  const panel = f.page.locator('#settings-flow');
  await expect(panel, '应展示分析并发度说明').toContainText('同时在途的分析子代理上限（1～10，默认 3）', { timeout: 3000 });
  await expect(panel, '应展示开发并发度说明').toContainText('同时在途的开发子代理上限（1～10，默认 3）', { timeout: 3000 });
});

/** 场景：修改两路并发度后保存（SC-02）——写入 runtime/tasks/settings.json 的 concurrency 分区、
 * 就近反馈「已保存」，切走再切回后按已保存值回显。实现前红灯：输入框不存在，无法操作保存。
 * 输入：进入设置页「任务流程」面板 → AI 分析并发度改为 1、AI 开发并发度改为 10（两边界值）
 * → 点该分区「保存」→ 切到「定时发布」再切回（触发面板重渲染）。
 * 预期 1：保存后就近状态反馈出现「已保存」。
 * 预期 2：settings.json 出现 concurrency 分区且为 { refine: 1, develop: 10 }。
 * 预期 3：重渲染后的面板回显 1 与 10。
 * 单号：REQ-20261216-003（SPEC-03）
 */
test('SC-02 保存并发度并持久化回显', async function testConcurrencySavePersistsAndEchoes(t) {
  // 输入：进入面板并填写两路边界值
  const f = await f_openFlowSettings(t);
  const refineInput = f.page.getByLabel('AI 分析并发度');
  const developInput = f.page.getByLabel('AI 开发并发度');
  // 前置：并发度输入框应存在（等待两阶段渲染的阶段二就绪重绘，count() 瞬时读会落在骨架期）
  await expect(refineInput, '前置：并发度输入框应存在').toHaveCount(1, { timeout: 3000 });
  await refineInput.fill('1');
  await developInput.fill('10');

  // 输入：点保存（批量任务设置分区的保存按钮）
  await f.page.locator('#tsSave').click();

  // 预期 1：就近反馈已保存
  await expect(f.page.locator('#tsStatus'), '保存后就近状态应反馈已保存').toContainText('已保存', { timeout: 3000 });

  // 预期 2：concurrency 分区落盘
  assert.deepEqual(f_readSettingsFile(f).concurrency, { refine: 1, develop: 10 },
    `settings.json 应含 concurrency 分区，实得：${JSON.stringify(f_readSettingsFile(f).concurrency)}`);

  // 预期 3：切走再切回（重渲染）后按已保存值回显
  await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '定时发布', exact: true }).click();
  await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '任务流程', exact: true }).click();
  await expect(f.page.getByLabel('AI 分析并发度'), '回显分析并发度 1').toHaveValue('1', { timeout: 3000 });
  await expect(f.page.getByLabel('AI 开发并发度'), '回显开发并发度 10').toHaveValue('10', { timeout: 3000 });
});

/** 场景：服务契约对非法并发度整体拒绝（SC-03）——越界值（11）保存返回 400、不落盘，
 * 既有分区不受影响。实现前红灯：服务端忽略未知分区返回 200。
 * 输入：种子已存 scheduledRelease 分区的任务设置；服务契约直发 POST /api/tasks/settings，
 * concurrency: { refine: 11, develop: 3 }（越界形态）。
 * 预期 1：响应 400，错误说明含「并发度」与「1～10」口径。
 * 预期 2：设置文件不出现 concurrency 键，既有 scheduledRelease 分区原样保留。
 * 单号：REQ-20261216-003（SPEC-03）
 */
test('SC-03 服务契约拒绝非法并发度且不落盘', async function testConcurrencyInvalidRejectedByContract(t) {
  // 输入：种子既有分区 + 越界并发度保存请求
  const f = await f_openFlowSettings(t, {
    seed(fs) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        scheduledRelease: { enabled: true, intervalWeeks: 2 },
      }));
    },
  });
  const saved = await f.environment.http.request('POST', '/api/tasks/settings', {
    concurrency: { refine: 11, develop: 3 },
  });

  // 预期 1：整体拒绝（400）并说明口径
  assert.equal(saved.status, 400, `越界并发度应整体拒绝，实得状态 ${saved.status}（回包：${JSON.stringify(saved.json)}）`);
  const message = JSON.stringify(saved.json);
  assert.match(message, /并发度|concurrenc/i, `错误说明应指明并发度：${message}`);
  assert.match(message, /1～10|1-10|1～ 10/, `错误说明应含 1～10 口径：${message}`);

  // 预期 2：不落盘、既有分区不受影响
  const file = f_readSettingsFile(f);
  assert.equal(file.concurrency, undefined, '拒绝后不应落 concurrency 分区');
  assert.deepEqual(file.scheduledRelease, { enabled: true, intervalWeeks: 2 }, `既有分区应原样保留：${JSON.stringify(file.scheduledRelease)}`);
});

/** 场景：子键局部提交另一路保値（SC-04）——只提交 refine 时 develop 保持已存值不回退默认。
 * 实现前红灯：未知分区被忽略，保存不落盘、读取不透出。
 * 输入：种子已存 concurrency: { refine: 1, develop: 10 }；服务契约直发
 * POST /api/tasks/settings，只带 concurrency: { refine: 5 }（不带 develop）。
 * 预期：返回 200，concurrency 为 { refine: 5, develop: 10 }（提交一路更新、另一路保値）。
 * 单号：REQ-20261216-003（SPEC-03）
 */
test('SC-04 局部提交一路另一路保値', async function testConcurrencyPartialSaveKeepsOther(t) {
  // 输入：种子已存两路值，只提交一路
  const f = await f_openFlowSettings(t, {
    seed(fs) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        concurrency: { refine: 1, develop: 10 },
      }));
    },
  });
  const saved = await f.environment.http.request('POST', '/api/tasks/settings', {
    concurrency: { refine: 5 },
  });

  // 预期：提交的一路更新，未提交的一路保値
  assert.equal(saved.status, 200, `局部提交应成功（回包：${JSON.stringify(saved.json)}）`);
  assert.deepEqual(saved.json.settings.concurrency, { refine: 5, develop: 10 },
    `局部提交后应 refine=5、develop 保値 10，实得：${JSON.stringify(saved.json.settings.concurrency)}`);
  assert.deepEqual(f_readSettingsFile(f).concurrency, { refine: 5, develop: 10 }, '落盘文件应与归一结果一致');
});

/** 场景：读取缺省 3/3、损坏形态回退 3/3（SC-05）——从未保存时透出默认；脏数据（字符串 / 越界）
 * 回退默认不透出、不报错。实现前红灯：读取不透出 concurrency 分区。
 * 输入：①从未保存任务设置的看板；②种子写入损坏形态 concurrency: { refine: 'x', develop: 99 }。
 * 操作：分别经 GET /api/tasks/settings 读取归一结果。
 * 预期 1：从未保存时 concurrency 为 { refine: 3, develop: 3 }。
 * 预期 2：损坏形态时同样为 { refine: 3, develop: 3 }。
 * 单号：REQ-20261216-003（SPEC-02 / SPEC-07）
 */
test('SC-05 读取缺省与损坏形态回退三', async function testConcurrencyLoadDefaultsAndCorruptFallback(t) {
  // 预期 1：从未保存时缺省 3/3
  const fresh = await f_openFlowSettings(t);
  const freshSettings = await f_fetchSettingsApi(fresh);
  assert.deepEqual(freshSettings.concurrency, { refine: 3, develop: 3 },
    `缺省应透出 3/3，实得：${JSON.stringify(freshSettings.concurrency)}`);

  // 预期 2：损坏形态回退 3/3
  const corrupt = await f_openFlowSettings(t, {
    seed(fs) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        concurrency: { refine: 'x', develop: 99 },
      }));
    },
  });
  const corruptSettings = await f_fetchSettingsApi(corrupt);
  assert.deepEqual(corruptSettings.concurrency, { refine: 3, develop: 3 },
    `损坏形态应回退 3/3，实得：${JSON.stringify(corruptSettings.concurrency)}`);
});
