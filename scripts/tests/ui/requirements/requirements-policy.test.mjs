// 需求详情依赖策略（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：依赖候选自依赖排除/搜索/勾选/保存与重读、保存
// 失败保留选择并重试、循环依赖服务端拒绝且不落盘、条目显式模型与恢复继承、模型校验失败与
// 策略读取失败提示、旧策略迟到响应不回填后打开的抽屉。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL, i_depOption } from '../../lib/req-selectors.mjs';

import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：依赖选择搜索保存与重读。单号 REQ-20261021-001。 */
test('SC-REQ-POLICY-01 依赖选择搜索保存与重读', async function test_SC_REQ_POLICY_01_依赖选择搜索保存与重读(t) {
  // 输入：两个条目 REQ-20261001-001（待接受）与 REQ-20261001-002「数据库前置需求」；依赖策略
  // 持久化文件 runtime/dispatch/policies.json 初始不存在（保存时创建）
  const a = i_item(1), b = i_item(2, { title: '数据库前置需求' }), f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  // 输入：打开条目 001 详情并展开「依赖设置」
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length, { message: "SC-REQ-POLICY-01 依赖选择搜索保存与重读：() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length" }).toBeGreaterThan(0);
  // 预期 1：候选列表不含自身（不提供自依赖）
  await expect(f.page.locator(i_depOption(a.id)), "候选列表不含自身（不提供自依赖）：f.page.locator(t_depOption(a.id))").toHaveCount(0);
  // 输入：搜索「数据库」
  await f.page.locator(i_SEL.depFilter).fill('数据库');
  // 预期 2：候选只剩 002
  await expect(f.page.locator(i_SEL.depOptions), "候选只剩 002：f.page.locator(t_SEL.depOptions)").toHaveCount(1);
  // 输入：勾选 002 并点「依赖保存」
  await f.page.locator(i_depOption(b.id)).check();
  await f.page.locator(i_SEL.depSaveButton).click();
  // 预期 3：保存成功，policies.json 中 001 的 dependsOn=[002]
  await expect(f.page.locator(i_SEL.toast), "保存成功，policies.json 中 001 的 dependsOn=[002]：f.page.locator(t_SEL.toast)").toContainText('已保存');
  const policies = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`));
  assert.deepEqual(policies.items[a.id].dependsOn, [b.id], '依赖选择搜索保存与重读');
  // 输入：关闭抽屉后重开 001 再展开依赖设置
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length, { message: "保存成功，policies.json 中 001 的 dependsOn=[002]：() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length" }).toBeGreaterThan(0);
  // 预期 4：重开后勾选恢复
  await expect(f.page.locator(i_depOption(b.id)), "重开后勾选恢复：f.page.locator(t_depOption(b.id))").toBeChecked();
});

/** 场景：依赖保存失败保留选择并重试成功。单号 REQ-20261021-001。 */
test('SC-REQ-POLICY-02 依赖保存失败保留选择', async function test_SC_REQ_POLICY_02_依赖保存失败保留选择(t) {
  // 输入：两个条目 REQ-20261001-001/002，policies.json 初始不存在；打开 001 详情展开依赖设置
  const a = i_item(1), b = i_item(2), f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length, { message: "SC-REQ-POLICY-02 依赖保存失败保留选择：() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length" }).toBeGreaterThan(0);
  // 输入：注入一次性故障（依赖 POST 返回 503「依赖保存故障」），勾选 002 点保存
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/policy`, status: 503, body: { error: '依赖保存故障' }, once: true });
  await f.page.locator(i_depOption(b.id)).check();
  await f.page.locator(i_SEL.depSaveButton).click();
  // 预期 1：局部错误可见且勾选不丢
  await expect(f.page.locator(i_SEL.depError), "局部错误可见且勾选不丢：f.page.locator(t_SEL.depError)").toContainText('依赖保存故障');
  await expect(f.page.locator(i_depOption(b.id)), "局部错误可见且勾选不丢：f.page.locator(t_depOption(b.id))").toBeChecked();
  // 输入：见错误后再次点保存重试
  await f.page.locator(i_SEL.depSaveButton).click();
  // 预期 2：重试成功，dependsOn=[002] 实际持久化
  await expect(f.page.locator(i_SEL.toast), "重试成功，dependsOn=[002] 实际持久化：f.page.locator(t_SEL.toast)").toContainText('已保存');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id].dependsOn, [b.id], '依赖保存失败保留选择');
});

/** 场景：循环依赖被服务端拒绝。单号 REQ-20261021-001。 */
test('SC-REQ-POLICY-03 循环依赖被服务端拒绝', async function test_SC_REQ_POLICY_03_循环依赖被服务端拒绝(t) {
  // 输入：两个条目 REQ-20261001-001/002；种子预先写 policies.json：002 的 dependsOn=[001]
  //（已存在 B→A 依赖）
  const a = i_item(1), b = i_item(2);
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ version: 1, items: { [b.id]: { dependsOn: [a.id] } } }));
  } }));
  // 输入：打开 001 详情展开依赖设置，勾选 002（将形成 A→B→A 环）后点「依赖保存」
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length, { message: "SC-REQ-POLICY-03 循环依赖被服务端拒绝：() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length" }).toBeGreaterThan(0);
  await f.page.locator(i_depOption(b.id)).check();
  await f.page.locator(i_SEL.depSaveButton).click();
  // 预期 1：界面显示明确循环错误
  await expect(f.page.locator(i_SEL.depError), "界面显示明确循环错误：f.page.locator(t_SEL.depError)").toContainText(/环|循环/);
  // 预期 2：policies.json 中 001 无策略记录（非法依赖不落盘）
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id], undefined, 'policies.json 中 001 无策略记录（非法依赖不落盘）');
});

/** 场景：条目显式模型与恢复继承。单号 REQ-20261021-001。 */
test('SC-REQ-POLICY-04 条目显式模型与恢复继承', async function test_SC_REQ_POLICY_04_条目显式模型与恢复继承(t) {
  // 输入：一个条目 REQ-20261001-001，policies.json 初始不存在；打开 001 详情，展开依赖设置与「条目模型」
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length, { message: "SC-REQ-POLICY-04 条目显式模型与恢复继承：() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length" }).toBeGreaterThan(0);
  await f.page.locator(i_SEL.itemModelToggle).click();
  // 预期 1：方式未选 explicit 前输入区域隐藏
  await expect(f.page.locator(i_SEL.itemModelForm), "方式未选 explicit 前输入区域隐藏：f.page.locator(t_SEL.itemModelForm)").toBeHidden();
  // 输入：模型方式选 explicit，填模型 id test-model、推理强度 high，保存
  await f.page.locator(i_SEL.itemModelMode).selectOption('explicit');
  await f.page.locator(i_SEL.itemModelId).fill('test-model');
  await f.page.locator(i_SEL.itemModelEffort).fill('high');
  await f.page.locator(i_SEL.itemModelSaveButton).click();
  // 预期 2：显式保存成功，policies.json 中 modelSelection 逐字一致
  await expect(f.page.locator(i_SEL.toast), "显式保存成功，policies.json 中 modelSelection 逐字一致：f.page.locator(t_SEL.toast)").toContainText('已保存');
  let policy = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id];
  assert.deepEqual(policy.modelSelection, { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' }, '条目显式模型与恢复继承');
  // 输入：方式改回 inherit 并保存
  await f.page.locator(i_SEL.itemModelMode).selectOption('inherit');
  await f.page.locator(i_SEL.itemModelSaveButton).click();
  // 预期 3：恢复继承后落盘 mode=inherit，输入区域随之隐藏
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id].modelSelection.mode, { message: "恢复继承后落盘 mode=inherit，输入区域随之隐藏：() => JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id]." }).toBe('inherit');
  await expect(f.page.locator(i_SEL.itemModelForm), "恢复继承后落盘 mode=inherit，输入区域随之隐藏：f.page.locator(t_SEL.itemModelForm)").toBeHidden();
});

/** 场景：模型校验失败与策略读取失败提示。单号 REQ-20261021-001。 */
test('SC-REQ-POLICY-05 模型校验失败与读取失败提示', async function test_SC_REQ_POLICY_05_模型校验失败与读取失败提示(t) {
  // 输入：一个条目 REQ-20261001-001，policies.json 初始不存在；打开 001 详情
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  // 输入：注入一次性故障（策略 GET 返回 503「策略读取故障」）后展开依赖设置
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/policy`, status: 503, body: { error: '策略读取故障' }, once: true });
  await f.page.locator(i_SEL.depSettingsToggle).click();
  // 预期 1：读取错误 toast 明确
  await expect(f.page.locator(i_SEL.toast), "读取错误 toast 明确：f.page.locator(t_SEL.toast)").toContainText('策略读取故障');
  // 输入：折叠再展开恢复
  await f.page.locator(i_SEL.depSettingsToggle).click();
  await f.page.locator(i_SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length, { message: "读取错误 toast 明确：() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length" }).toBeGreaterThan(0);
  // 输入：展开「条目模型」，方式选 explicit、模型 id 留空、强度 high，保存
  await f.page.locator(i_SEL.itemModelToggle).click();
  await f.page.locator(i_SEL.itemModelMode).selectOption('explicit');
  await f.page.locator(i_SEL.itemModelId).fill('');
  await f.page.locator(i_SEL.itemModelEffort).fill('high');
  await f.page.locator(i_SEL.itemModelSaveButton).click();
  // 预期 2：空显式模型提交被拒（模型错误区非空），不产生非法策略
  await expect(f.page.locator(i_SEL.itemModelError), "空显式模型提交被拒（模型错误区非空），不产生非法策略：f.page.locator(t_SEL.itemModelError)").not.toBeEmpty();
});

/** 场景：A 条目依赖策略读取迟到不回填 B 抽屉——旧响应绑定发起时的抽屉，不污染后打开的条目。单号 REQ-20261031-004（来源 app-orchestration-completion.mjs#latePolicyDoesNotReplaceDrawer）。 */
test('SC-REQ-POLICY-06 旧策略迟到不回填新抽屉', async function test_SC_REQ_POLICY_06_旧策略迟到不回填新抽屉(t) {
  // 输入：需求 REQ-20261001-001/002；policies.json 预写 001 依赖 [002]（迟到响应将携带该
  // 真实策略）；001 的策略 GET 响应被闸门挂起
  const a = i_item(1), b = i_item(2);
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ version: 1, items: { [a.id]: { dependsOn: [b.id] } } }));
  } }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/policy`, phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：打开 001 详情展开依赖设置（读取挂起中），关闭后改打开 002 详情
    await i_openItem(f, a.id);
    await f.page.locator(i_SEL.depSettingsToggle).click();
    await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).length, { message: "SC-REQ-POLICY-06 旧策略迟到不回填新抽屉：() => f.requests('GET', `/api/item/${a.id}/policy`).length" }).toBe(1);
    await f.page.locator(i_SEL.drawerCloseButton).click();
    await i_openItem(f, b.id);
    // 预期 1：迟到响应到达前，002 的依赖标题保持本条目占位（依赖 0 项）
    await expect(f.page.locator(i_SEL.depSummary), "迟到响应到达前，002 的依赖标题保持本条目占位（依赖 0 项）：f.page.locator(t_SEL.depSummary)").toHaveText('批量执行设置（依赖 0 项）');
    // 输入：释放 001 的迟到响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.response).length, { message: "迟到响应到达前，002 的依赖标题保持本条目占位（依赖 0 项）：() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.response).length" }).toBe(1);
    // 预期 2：旧响应不写新抽屉——002 的依赖标题仍为 0 项、候选列表不被 001 的策略勾选
    await expect(f.page.locator(i_SEL.depSummary), "旧响应不写新抽屉——002 的依赖标题仍为 0 项、候选列表不被 001 的策略勾选：f.page.locator(t_SEL.depSummary)").toHaveText('批量执行设置（依赖 0 项）');
    await f.page.locator(i_SEL.depSettingsToggle).click();
    await expect.poll(() => f.requests('GET', `/api/item/${b.id}/policy`).length, { message: "旧响应不写新抽屉——002 的依赖标题仍为 0 项、候选列表不被 001 的策略勾选：() => f.requests('GET', `/api/item/${b.id}/policy`).length" }).toBe(1);
    await expect(f.page.locator(i_depOption(a.id)), "旧响应不写新抽屉——002 的依赖标题仍为 0 项、候选列表不被 001 的策略勾选：f.page.locator(t_depOption(a.id))").not.toBeChecked();
    // 输入：关闭后重开 001 展开依赖设置
    await f.page.locator(i_SEL.drawerCloseButton).click();
    await i_openItem(f, a.id);
    await f.page.locator(i_SEL.depSettingsToggle).click();
    // 预期 3：001 重读不受竞态影响——依赖标题 1 项且 002 勾选恢复
    await expect(f.page.locator(i_SEL.depSummary), "001 重读不受竞态影响——依赖标题 1 项且 002 勾选恢复：f.page.locator(t_SEL.depSummary)").toHaveText('批量执行设置（依赖 1 项）');
    await expect(f.page.locator(i_depOption(b.id)), "001 重读不受竞态影响——依赖标题 1 项且 002 勾选恢复：f.page.locator(t_depOption(b.id))").toBeChecked();
  } finally { gate.resolve(); }
});

