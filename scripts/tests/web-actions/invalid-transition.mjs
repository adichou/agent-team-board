import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  runCases,
} from './utils.mjs';

/**
 * 场景：非法入口守卫矩阵——网页通道拒绝白名单外的流转、缺目标状态的请求与未知单号。
 * 输入：POST /api/new 创建 REQ-20261008-001 → accepted → planned；随后对该条目分别
 *   POST status { to: 'in-progress' } 与 POST status {}（缺 to），再对未知单号 POST { to: 'accepted' }。
 * 预期：
 *   - planned → in-progress 被拒 403「网页端不允许」（状态机合法边存在，网页白名单无此边）
 *   - 缺 to 的请求被拒 403，不得默认成功
 *   - 未知单号返回 400 且错误信息含该单号
 *   - 全程持久化状态与流转历史不变，git 仍只有创建一条
 * 单号：REQ-20261007-001
 */
async function invalidTransitionsRejected() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchBoardData, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const statusPath = `/api/item/${id}/status`;

    // 基线：创建并推进到已计划。
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '非法入口场景的需求', description: '验证网页通道流转白名单守卫', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    const accepted = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(accepted.status, 200, '基线：应允许 submitted → accepted');
    const planned = await environment.exports.items.transitionItem(components, id, { to: 'planned' });
    assert.equal(planned.status, 200, '基线：应允许 accepted → planned');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    // 已计划条目点「开始开发」类入口：状态机有 planned → in-progress 边，但网页白名单无——由 Agent 认领进入。
    const toInProgress = await environment.exports.items.transitionItem(components, id, { to: 'in-progress' });
    assert.equal(toInProgress.status, 403, 'planned → in-progress 应被网页通道拒绝');
    assert.match(String(toInProgress.body.error), /网页端不允许/, '错误信息应说明网页端不允许该流转');

    // 缺 to 的畸形请求不得默认成功。
    const missingTo = await environment.exports.items.transitionItem(components, id, {});
    assert.equal(missingTo.status, 403, '缺 to 的请求应被拒绝而非默认成功');
    assert.match(String(missingTo.body.error), /网页端不允许/, '缺 to 的错误信息应说明拒绝原因');

    // 未知单号：真实数据层报错，错误信息含单号。
    const unknown = await environment.exports.items.transitionItem(components, 'REQ-20261008-999', { to: 'accepted' });
    assert.equal(unknown.status, 400, '未知单号的状态流转应返回 400');
    assert.match(String(unknown.body.error), /REQ-20261008-999/, '错误信息应含未知单号');

    // 全程原状态保留：持久化 planned、历史恰三条、无新增留痕提交。
    const stored = readRequirements(environment);
    assert.equal(stored[0].status, 'planned', '非法请求不应改变持久化状态');
    assert.equal(stored[0].history.length, 3, '非法请求不应追加流转历史');
    assert.equal(environment.git.log().length, 1, '非法请求不应产生新增留痕提交');

    const board = await environment.exports.items.fetchBoardData(components);
    assert.equal(board.body.items[0].status, 'planned', '看板重查应保留已计划状态');
    console.log('✓ 非法入口：白名单外流转 403、缺 to 403、未知单号 400，状态与历史不受影响');
  } finally {
    await environment.dispose();
  }
}

await runCases([invalidTransitionsRejected]);
