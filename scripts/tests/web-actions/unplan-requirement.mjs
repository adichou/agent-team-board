import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  runCases,
} from './utils.mjs';

/**
 * 场景：移出计划并重新移入——已计划条目经 planned → accepted 移出计划（详情撤销的 API 本质），再重新移入计划。
 * 输入：POST /api/new 创建 REQ-20261008-001 → status accepted → planned → status { to: 'accepted' }（移出计划）
 *   → 再次 status { to: 'planned' }（重新移入）→ GET /api/board。
 * 预期：
 *   - 移出计划返回 200，状态回已接受且无认领人；持久化 accepted，流转历史恰四条，
 *     末条备注「人工移出计划，退回已接受」
 *   - 状态流转无新增留痕提交（沙盒仍只有创建一条）
 *   - 重新移入计划返回 200，状态 planned，流转历史恰五条，末条备注「人工置为已计划」
 *   - 看板重查与文件系统一致
 * 单号：REQ-20261007-001
 */
async function unplanThenReplan() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchBoardData, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const statusPath = `/api/item/${id}/status`;

    // 基线：创建 → 接受 → 移入计划。
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '待移出计划的需求', description: '验证移出计划与重新移入', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    const accepted = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(accepted.status, 200, '基线：应允许 submitted → accepted');
    const planned = await environment.exports.items.transitionItem(components, id, { to: 'planned' });
    assert.equal(planned.status, 200, '基线：应允许 accepted → planned');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    // 移出计划：planned → accepted（人工排期回退）。
    const unplan = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(unplan.status, 200, `移出计划应返回 200，实际响应：${JSON.stringify(unplan.body)}`);
    assert.equal(unplan.body.status, 'accepted', '移出计划后响应状态应为已接受');
    assert.equal(unplan.body.owner, null, '移出计划后不应有认领人');

    const stored = readRequirements(environment);
    assert.equal(stored[0].status, 'accepted', '持久化状态应回已接受');
    assert.equal(stored[0].history.length, 4, '流转历史应恰四条');
    assert.equal(stored[0].history[3].note, '人工移出计划，退回已接受', '移出计划备注应为「人工移出计划，退回已接受」');
    assert.equal(environment.git.log().length, 1, '移出计划不应产生新增留痕提交');

    // 详情撤销可重新移入计划：accepted → planned 再次成功。
    const replan = await environment.exports.items.transitionItem(components, id, { to: 'planned' });
    assert.equal(replan.status, 200, '重新移入计划应返回 200');
    assert.equal(replan.body.status, 'planned', '重新移入计划后状态应为已计划');
    const after = readRequirements(environment)[0];
    assert.equal(after.history.length, 5, '重新移入后流转历史应恰五条');
    assert.equal(after.history[4].note, '人工置为已计划', '重新移入备注应为「人工置为已计划」');

    const board = await environment.exports.items.fetchBoardData(components);
    assert.equal(board.status, 200, '看板读取应成功');
    assert.equal(board.body.items[0].status, 'planned', '看板重查应保留已计划状态');
    console.log('✓ 移出计划：planned → accepted 200 备注正确，可重新移入计划，无新增留痕提交');
  } finally {
    await environment.dispose();
  }
}

await runCases([unplanThenReplan]);
