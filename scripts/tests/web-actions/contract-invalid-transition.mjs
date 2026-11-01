import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  runCases,
} from './utils.mjs';

/**
 * 场景：非法入口守卫矩阵——网页通道拒绝白名单外的流转、缺目标状态的请求与未知单号。
 * 输入：创建 REQ-20261008-001 → accepted → planned；随后分别流转 in-progress、缺 to
 *   （postTransition 目标为 undefined），再对未知单号流转 accepted。
 * 预期：
 *   - planned → in-progress 抛「网页端不允许」（状态机合法边存在，网页白名单无此边）
 *   - 缺 to 的请求同样抛「网页端不允许」，不得默认成功
 *   - 未知单号抛错且错误信息含该单号
 *   - 全程持久化状态与流转历史不变，git 仍只有创建一条
 * 单号：REQ-20261007-001
 */
async function invalidTransitionsRejected() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const board = environment.exports.board;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';

    // 基线：创建并推进到已计划。
    await items.submitNewItem(components, {
      type: 'req', title: '非法入口场景的需求', description: '验证网页通道流转白名单守卫', attachments: [],
    });
    await items.postTransition(components, id, 'accepted');
    await items.postTransition(components, id, 'planned');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    // 已计划条目点「开始开发」类入口：状态机有 planned → in-progress 边，但网页白名单无——由 Agent 认领进入。
    await assert.rejects(
      () => items.postTransition(components, id, 'in-progress'),
      /网页端不允许/,
      'planned → in-progress 应被网页通道拒绝',
    );

    // 缺 to 的畸形请求不得默认成功。
    await assert.rejects(
      () => items.postTransition(components, id, undefined),
      /网页端不允许/,
      '缺 to 的请求应被拒绝而非默认成功',
    );

    // 未知单号：真实数据层报错，错误信息含单号。
    await assert.rejects(
      () => items.postTransition(components, 'REQ-20261008-999', 'accepted'),
      /REQ-20261008-999/,
      '未知单号的状态流转应拒绝且信息含单号',
    );

    // 全程原状态保留：持久化 planned、历史恰三条、无新增留痕提交。
    const stored = readRequirements(environment);
    assert.equal(stored[0].status, 'planned', '非法请求不应改变持久化状态');
    assert.equal(stored[0].history.length, 3, '非法请求不应追加流转历史');
    assert.equal(environment.git.log().length, 1, '非法请求不应产生新增留痕提交');

    const boardData = await board.loadBoard(components);
    assert.equal(boardData.items[0].status, 'planned', '看板重查应保留已计划状态');
    console.log('✓ 非法入口：白名单外流转、缺 to、未知单号均拒绝，状态与历史不受影响');
  } finally {
    await environment.dispose();
  }
}

await runCases([invalidTransitionsRejected]);
