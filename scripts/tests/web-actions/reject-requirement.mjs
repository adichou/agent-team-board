import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  runCases,
} from './utils.mjs';

/**
 * 场景：驳回接受——已接受条目经 accepted → submitted 退回待接受，随后可再次接受形成闭环。
 * 输入：submitNewItem 创建 REQ-20261008-001 → postTransition accepted → submitted（驳回接受）
 *   → 再次 accepted（再接受）→ loadBoard。
 * 预期：
 *   - 驳回接受成功，状态回待接受；持久化 submitted，流转历史恰三条，
 *     末条备注「人工驳回接受，退回待接受」
 *   - 状态流转无新增留痕提交（沙盒仍只有创建一条）
 *   - 再接受成功，状态 accepted，流转历史恰四条
 *   - 看板重查与文件系统一致
 * 单号：REQ-20261007-001
 */
async function rejectAcceptedBackToSubmitted() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const board = environment.exports.board;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';

    // 基线：创建 → 接受。
    await items.submitNewItem(components, {
      type: 'req', title: '待驳回接受的需求', description: '验证驳回接受与再接受', attachments: [],
    });
    await items.postTransition(components, id, 'accepted');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    // 驳回接受：accepted → submitted。
    const rejected = await items.postTransition(components, id, 'submitted');
    assert.equal(rejected.status, 'submitted', '驳回接受后响应状态应为待接受');

    const stored = readRequirements(environment);
    assert.equal(stored[0].status, 'submitted', '持久化状态应回待接受');
    assert.equal(stored[0].history.length, 3, '流转历史应恰三条');
    assert.equal(stored[0].history[2].note, '人工驳回接受，退回待接受', '驳回接受备注应为「人工驳回接受，退回待接受」');
    assert.equal(environment.git.log().length, 1, '驳回接受不应产生新增留痕提交');

    // 再接受：驳回后的条目可重新进入已接受（闭环可重入）。
    const reaccept = await items.postTransition(components, id, 'accepted');
    assert.equal(reaccept.status, 'accepted', '再接受后状态应为已接受');
    const after = readRequirements(environment)[0];
    assert.equal(after.history.length, 4, '再接受后流转历史应恰四条');

    const boardData = await board.loadBoard(components);
    assert.equal(boardData.items[0].status, 'accepted', '看板重查应保留已接受状态');
    console.log('✓ 驳回接受：accepted → submitted 备注正确，再接受可重入，无新增留痕提交');
  } finally {
    await environment.dispose();
  }
}

await runCases([rejectAcceptedBackToSubmitted]);
