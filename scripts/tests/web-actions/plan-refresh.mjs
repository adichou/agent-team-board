import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  readDocuments,
  runCases,
} from './utils.mjs';

/**
 * 场景：刷新恢复——移入计划成功后从全新读路径重读持久数据（页面刷新的 API 本质），已计划状态保留。
 * 输入：submitNewItem 创建 REQ-20261008-001 → postTransition accepted → planned；随后
 *   loadItemDetail 详情与 loadBoard ×2（模拟页面重开后的重读，不依赖任何内存态）。
 * 预期：
 *   - 详情返回 planned，流转历史恰三条，docs 含三份需求文档
 *   - 两次看板重查均保留 planned，结果一致；重读不产生写入（git 仍只有创建一条）
 * 单号：REQ-20261007-001
 */
async function plannedRetainedAfterFreshRead() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const board = environment.exports.board;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';

    // 基线：创建 → 接受 → 移入计划。
    await items.submitNewItem(components, {
      type: 'req', title: '刷新恢复场景的需求', description: '验证移入计划后重开仍保留', attachments: [],
    });
    await items.postTransition(components, id, 'accepted');
    await items.postTransition(components, id, 'planned');

    // 页面刷新的 API 本质：一切读路径都来自持久化数据。
    const detail = await items.loadItemDetail(components, id);
    assert.equal(detail.id, id, '详情应返回同一单号');
    assert.equal(detail.status, 'planned', '详情应保留已计划状态');
    assert.equal(detail.history.length, 3, '详情流转历史应恰三条');
    assert.deepEqual(detail.docs, ['README.md', 'design.md', 'test-cases.md'], '详情应携带三份需求文档');

    for (let i = 0; i < 2; i++) {
      const boardData = await board.loadBoard(components);
      assert.equal(boardData.items.length, 1, '重读不应产生重复条目');
      assert.equal(boardData.items[0].id, id, '重读应返回同一单号');
      assert.equal(boardData.items[0].status, 'planned', '重读应保留已计划状态');
    }

    assert.equal(readRequirements(environment)[0].status, 'planned', '文件系统状态应为已计划');
    assert.deepEqual(readDocuments(environment, id), ['README.md', 'design.md', 'test-cases.md'], '文档不应因重读变化');
    assert.equal(environment.git.log().length, 1, '重读不应产生新增留痕提交');
    console.log('✓ 刷新恢复：详情与看板重读均保留 planned，重读无写入副作用');
  } finally {
    await environment.dispose();
  }
}

await runCases([plannedRetainedAfterFreshRead]);
