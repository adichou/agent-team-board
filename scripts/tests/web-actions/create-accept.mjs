import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  runCases,
} from './utils.mjs';

/**
 * 场景：创建并接受（API 口径：accept=true 一步到已接受，完善候选与直接移入计划）。
 * 输入：POST /api/new { type: req, accept: true } → GET /api/item/:id 详情 → POST status { to: planned }。
 * 预期：
 *   - 201 且状态直接 accepted：流转历史恰两条，末条备注「创建并接受」
 *   - 详情 refineState 为 unrefined（进批量完善候选）
 *   - 无须再走接受即可直接移入计划；无新增留痕提交（仅创建一条）
 * 单号：REQ-20261007-001
 */
async function createAndAccept() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchItem, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '创建并接受的需求', description: '一步直达已接受', attachments: [],
      accept: true,
    });
    assert.equal(created.status, 201, `创建并接受应返回 201，实际响应：${JSON.stringify(created.body)}`);
    assert.equal(created.body.status, 'accepted', '创建即已接受');
    assert.deepEqual(
      created.body.history.map(({ from, to, note }) => ({ from, to, note })),
      [
        { from: null, to: 'submitted', note: undefined },
        { from: 'submitted', to: 'accepted', note: '创建并接受' },
      ],
      '流转历史应恰含创建与「创建并接受」两条',
    );

    const detail = await environment.exports.items.fetchItem(components, `${id}`);
    assert.equal(detail.status, 200, '详情读取应成功');
    assert.equal(detail.body.refineState, 'unrefined', '已接受条目应进入完善候选（未完善）');

    const planned = await environment.exports.items.transitionItem(components, `${id}`, { to: 'planned' });
    assert.equal(planned.status, 200, '已接受条目应可直接移入计划');
    assert.equal(readRequirements(environment)[0].status, 'planned', '持久化状态应为已计划');
    assert.equal(environment.git.log().length, 1, '全程仅创建一条留痕提交');
    console.log('✓ 创建并接受：一步 accepted、完善候选标记、直接移入计划全部正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([createAndAccept]);
