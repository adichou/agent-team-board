// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';
import { openItem } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-POLICY-01
 * 场景：依赖选择搜索保存与重读。
 * 输入：两个候选条目，展开批量设置、搜索并勾选依赖。
 * 预期：不提供自依赖，保存持久化，重开后勾选恢复。
 * 单号：REQ-20261021-001
 * 方法：app.loadItemPolicy/saveDependencies、batch.setDependencies。
 */
test('SC-REQ-POLICY-01 依赖选择搜索保存与重读', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2, { title: '数据库前置需求' }), f = await openBoard(t, boardData({ items: [a, b] }));
  await openItem(f, a.id);
  await f.page.locator('#depSettings > summary').click();
  await expect(f.page.locator(`#depList input[value="${a.id}"]`)).toHaveCount(0);
  await f.page.locator('#depFilter').fill('数据库');
  await expect(f.page.locator('#depList input')).toHaveCount(1);
  await f.page.locator(`#depList input[value="${b.id}"]`).check();
  await f.page.locator('#depSave').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  const policies = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`));
  assert.deepEqual(policies.items[a.id].dependsOn, [b.id]);
  await f.page.locator('#drawerClose').click();
  await openItem(f, a.id);
  await f.page.locator('#depSettings > summary').click();
  await expect(f.page.locator(`#depList input[value="${b.id}"]`)).toBeChecked();
});

/**
 * 编号：SC-REQ-POLICY-02
 * 场景：依赖保存失败保留选择。
 * 输入：依赖 POST 一次 503，随后重试。
 * 预期：显示局部错误且勾选不丢，成功后实际持久化。
 * 单号：REQ-20261021-001
 * 方法：app.saveDependencies、items.saveItemPolicy。
 */
test('SC-REQ-POLICY-02 依赖保存失败保留选择', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2), f = await openBoard(t, boardData({ items: [a, b] }));
  await openItem(f, a.id);
  await f.page.locator('#depSettings > summary').click();
  f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/policy`, status: 503, body: { error: '依赖保存故障' }, once: true });
  await f.page.locator(`#depList input[value="${b.id}"]`).check();
  await f.page.locator('#depSave').click();
  await expect(f.page.locator('#depError')).toContainText('依赖保存故障');
  await expect(f.page.locator(`#depList input[value="${b.id}"]`)).toBeChecked();
  await f.page.locator('#depSave').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id].dependsOn, [b.id]);
});

/**
 * 编号：SC-REQ-POLICY-03
 * 场景：循环依赖被服务端拒绝。
 * 输入：B 已依赖 A，尝试通过界面设置 A 依赖 B。
 * 预期：明确循环错误，不持久化非法依赖。
 * 单号：REQ-20261021-001
 * 方法：batch.setDependencies、app.saveDependencies。
 */
test('SC-REQ-POLICY-03 循环依赖被服务端拒绝', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2);
  const f = await openBoard(t, boardData({ items: [a, b], seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ version: 1, items: { [b.id]: { dependsOn: [a.id] } } }));
  } }));
  await openItem(f, a.id);
  await f.page.locator('#depSettings > summary').click();
  await f.page.locator(`#depList input[value="${b.id}"]`).check();
  await f.page.locator('#depSave').click();
  await expect(f.page.locator('#depError')).toContainText(/环|循环/);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id], undefined);
});

/**
 * 编号：SC-REQ-POLICY-04
 * 场景：条目显式模型与恢复继承。
 * 输入：展开模型设置，保存显式模型和强度，再恢复继承。
 * 预期：输入区域按方式显示，保存到条目策略，重读一致。
 * 单号：REQ-20261021-001
 * 方法：app.saveItemModel、dispatchStore.saveItemModelSelection。
 */
test('SC-REQ-POLICY-04 条目显式模型与恢复继承', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator('#depSettings > summary').click();
  await f.page.locator('#cxItemModel > summary').click();
  await expect(f.page.locator('#cxItemModelForm')).toBeHidden();
  await f.page.locator('#cxItemModelMode').selectOption('explicit');
  await f.page.locator('#cxItemModelId').fill('test-model');
  await f.page.locator('#cxItemEffortId').fill('high');
  await f.page.locator('#cxItemModelSave').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  let policy = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id];
  assert.deepEqual(policy.modelSelection, { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' });
  await f.page.locator('#cxItemModelMode').selectOption('inherit');
  await f.page.locator('#cxItemModelSave').click();
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/policies.json`)).items[a.id].modelSelection.mode).toBe('inherit');
  await expect(f.page.locator('#cxItemModelForm')).toBeHidden();
});

/**
 * 编号：SC-REQ-POLICY-05
 * 场景：模型校验失败与读取失败提示。
 * 输入：策略 GET 一次 503；重开恢复后提交空显式模型。
 * 预期：读取错误明确，非法模型不覆盖已有策略。
 * 单号：REQ-20261021-001
 * 方法：app.loadItemPolicy/readModelForm/saveItemModel。
 */
test('SC-REQ-POLICY-05 模型校验失败与读取失败提示', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/policy`, status: 503, body: { error: '策略读取故障' }, once: true });
  await f.page.locator('#depSettings > summary').click();
  await expect(f.page.locator('#toast')).toContainText('策略读取故障');
  await f.page.locator('#depSettings > summary').click();
  await f.page.locator('#depSettings > summary').click();
  await f.page.locator('#cxItemModel > summary').click();
  await f.page.locator('#cxItemModelMode').selectOption('explicit');
  await f.page.locator('#cxItemModelId').fill('');
  await f.page.locator('#cxItemEffortId').fill('high');
  await f.page.locator('#cxItemModelSave').click();
  await expect(f.page.locator('#cxItemModelError')).not.toBeEmpty();
});

