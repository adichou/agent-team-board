import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  runCases,
} from './utils.mjs';

/**
 * 场景：创建并接受（action 口径：submitNewItem accept 路径一步到已接受，完善候选与直接
 * 移入计划）。
 * 输入：submitNewItem { type: req, accept: true } → loadItemDetail 详情 → postTransition planned。
 * 预期：
 *   - 创建即已接受：流转历史恰两条，末条备注「创建并接受」
 *   - 详情 refineState 为 unrefined（进批量完善候选）
 *   - 无须再走接受即可直接移入计划；无新增留痕提交（仅创建一条）
 * 单号：REQ-20261007-001
 */
async function createAndAccept() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const created = await items.submitNewItem(components, {
      type: 'req', title: '创建并接受的需求', description: '一步直达已接受', attachments: [],
    }, { accept: true });
    assert.equal(created.accepted, true, 'accept 路径应回传已接受标记');
    assert.equal(created.item.status, 'accepted', '创建即已接受');
    assert.deepEqual(
      created.item.history.map(({ from, to, note }) => ({ from, to, note })),
      [
        { from: null, to: 'submitted', note: undefined },
        { from: 'submitted', to: 'accepted', note: '创建并接受' },
      ],
      '流转历史应恰含创建与「创建并接受」两条',
    );

    const detail = await items.loadItemDetail(components, id);
    assert.equal(detail.refineState, 'unrefined', '已接受条目应进入完善候选（未完善）');

    await items.postTransition(components, id, 'planned');
    assert.equal(readRequirements(environment)[0].status, 'planned', '持久化状态应为已计划');
    assert.equal(environment.git.log().length, 1, '全程仅创建一条留痕提交');
    console.log('✓ 创建并接受：一步 accepted、完善候选标记、直接移入计划全部正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([createAndAccept]);
