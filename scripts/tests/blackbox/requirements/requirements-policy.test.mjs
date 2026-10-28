// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT, openReqBoard } from '../lite-board.mjs';
import { openItem, SEL, depOption } from './req-selectors.mjs';

import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-POLICY-01
 * 场景：依赖选择搜索保存与重读。
 * 输入：
 * 【文件】两个条目：REQ-20261001-001（待接受）、REQ-20261001-002「数据库前置需求」；
 *   依赖策略持久化文件 runtime/dispatch/policies.json 初始不存在（保存时创建）。
 * 【界面】① 打开条目 001 详情，展开「依赖设置」；② 确认候选列表不含自身；③ 搜索「数据库」
 *   只剩 002 并勾选；④ 点「依赖保存」；⑤ 关闭抽屉后重开 001 再展开依赖设置。
 * 预期：不提供自依赖；保存后 policies.json 中 001 的 dependsOn=[002]；重开勾选恢复。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-POLICY-01 依赖选择搜索保存与重读', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2, { title: '数据库前置需求' }), f = await openReqBoard(t, boardData({ items: [a, b] }));
  await openItem(f, a.id);
  await f.page.locator(SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length).toBeGreaterThan(0);
  await expect(f.page.locator(depOption(a.id))).toHaveCount(0);
  await f.page.locator(SEL.depFilter).fill('数据库');
  await expect(f.page.locator(SEL.depOptions)).toHaveCount(1);
  await f.page.locator(depOption(b.id)).check();
  await f.page.locator(SEL.depSaveButton).click();
  await expect(f.page.locator(SEL.toast)).toContainText('已保存');
  const policies = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`));
  assert.deepEqual(policies.items[a.id].dependsOn, [b.id]);
  await f.page.locator(SEL.drawerCloseButton).click();
  await openItem(f, a.id);
  await f.page.locator(SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length).toBeGreaterThan(0);
  await expect(f.page.locator(depOption(b.id))).toBeChecked();
});

/**
 * 编号：SC-REQ-POLICY-02
 * 场景：依赖保存失败保留选择。
 * 输入：
 * 【文件】两个条目 REQ-20261001-001/002；policies.json 初始不存在。
 * 【界面】① 打开 001 详情展开依赖设置；② 注入一次性故障（依赖 POST 返回 503「依赖保存故障」）；
 *   ③ 勾选 002 点保存；④ 见错误后再次点保存重试。
 * 预期：失败时局部错误可见且勾选不丢；重试成功后 dependsOn=[002] 实际持久化。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-POLICY-02 依赖保存失败保留选择', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2), f = await openReqBoard(t, boardData({ items: [a, b] }));
  await openItem(f, a.id);
  await f.page.locator(SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length).toBeGreaterThan(0);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/policy`, status: 503, body: { error: '依赖保存故障' }, once: true });
  await f.page.locator(depOption(b.id)).check();
  await f.page.locator(SEL.depSaveButton).click();
  await expect(f.page.locator(SEL.depError)).toContainText('依赖保存故障');
  await expect(f.page.locator(depOption(b.id))).toBeChecked();
  await f.page.locator(SEL.depSaveButton).click();
  await expect(f.page.locator(SEL.toast)).toContainText('已保存');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id].dependsOn, [b.id]);
});

/**
 * 编号：SC-REQ-POLICY-03
 * 场景：循环依赖被服务端拒绝。
 * 输入：
 * 【文件】两个条目 REQ-20261001-001/002；种子预先写 policies.json：002 的 dependsOn=[001]
 *   （已存在 B→A 依赖）。
 * 【界面】① 打开 001 详情展开依赖设置；② 勾选 002；③ 点「依赖保存」（将形成 A→B→A 环）。
 * 预期：界面显示明确循环错误；policies.json 中 001 无策略记录（非法依赖不落盘）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-POLICY-03 循环依赖被服务端拒绝', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2);
  const f = await openReqBoard(t, boardData({ items: [a, b], seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ version: 1, items: { [b.id]: { dependsOn: [a.id] } } }));
  } }));
  await openItem(f, a.id);
  await f.page.locator(SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length).toBeGreaterThan(0);
  await f.page.locator(depOption(b.id)).check();
  await f.page.locator(SEL.depSaveButton).click();
  await expect(f.page.locator(SEL.depError)).toContainText(/环|循环/);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id], undefined);
});

/**
 * 编号：SC-REQ-POLICY-04
 * 场景：条目显式模型与恢复继承。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001；policies.json 初始不存在。
 * 【界面】① 打开 001 详情，展开依赖设置与「条目模型」；② 模型方式选 explicit，填模型 id
 *   test-model、推理强度 high，保存；③ 再把方式改回 inherit 并保存。
 * 预期：方式切换时输入区域按需显隐；显式保存后 policies.json 中 modelSelection 逐字一致；
 *   恢复继承后落盘 mode=inherit。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-POLICY-04 条目显式模型与恢复继承', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length).toBeGreaterThan(0);
  await f.page.locator(SEL.itemModelToggle).click();
  await expect(f.page.locator(SEL.itemModelForm)).toBeHidden();
  await f.page.locator(SEL.itemModelMode).selectOption('explicit');
  await f.page.locator(SEL.itemModelId).fill('test-model');
  await f.page.locator(SEL.itemModelEffort).fill('high');
  await f.page.locator(SEL.itemModelSaveButton).click();
  await expect(f.page.locator(SEL.toast)).toContainText('已保存');
  let policy = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id];
  assert.deepEqual(policy.modelSelection, { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' });
  await f.page.locator(SEL.itemModelMode).selectOption('inherit');
  await f.page.locator(SEL.itemModelSaveButton).click();
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id].modelSelection.mode).toBe('inherit');
  await expect(f.page.locator(SEL.itemModelForm)).toBeHidden();
});

/**
 * 编号：SC-REQ-POLICY-05
 * 场景：模型校验失败与读取失败提示。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001；policies.json 初始不存在。
 * 【界面】① 打开 001 详情；② 注入一次性故障（策略 GET 返回 503「策略读取故障」）后展开
 *   依赖设置（读取失败可见）；③ 折叠再展开恢复；④ 展开「条目模型」，方式选 explicit、
 *   模型 id 留空、强度 high，保存。
 * 预期：读取错误 toast 明确；空显式模型提交被拒（模型错误区非空），不产生非法策略。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-POLICY-05 模型校验失败与读取失败提示', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/policy`, status: 503, body: { error: '策略读取故障' }, once: true });
  await f.page.locator(SEL.depSettingsToggle).click();
  await expect(f.page.locator(SEL.toast)).toContainText('策略读取故障');
  await f.page.locator(SEL.depSettingsToggle).click();
  await f.page.locator(SEL.depSettingsToggle).click();
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/policy`).filter(r => r.serverResponse || r.response).length).toBeGreaterThan(0);
  await f.page.locator(SEL.itemModelToggle).click();
  await f.page.locator(SEL.itemModelMode).selectOption('explicit');
  await f.page.locator(SEL.itemModelId).fill('');
  await f.page.locator(SEL.itemModelEffort).fill('high');
  await f.page.locator(SEL.itemModelSaveButton).click();
  await expect(f.page.locator(SEL.itemModelError)).not.toBeEmpty();
});

