import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;
const statusPathOf = (id) => `/api/item/${id}/status`;

/**
 * 场景：移入计划端到端——创建条目推进到已接受后，经状态接口移入已计划，随后两次重查看板。
 * 输入：POST /api/new 创建 REQ-20261008-001（submitted）→ POST /api/item/:id/status { to: 'accepted' }
 *   → POST /api/item/:id/status { to: 'planned' } → GET /api/board ×2；重复 POST planned 验证幂等。
 * 预期：
 *   - 两次流转均返回 200，响应状态分别为 accepted 与 planned，owner 保持空，更新时间来自注入时钟
 *   - 状态文件持久化 planned，流转历史恰三条：创建、接受、移入计划（by 均为 board，
 *     accepted→planned 备注为「人工置为已计划」）
 *   - 状态流转只写 runtime（git 无感知），沙盒仍只有创建一条留痕提交
 *   - 两次重查结果与文件系统一致且完全相同
 *   - 已计划后从网页通道重复移入计划被拒 403，状态与流转历史不变
 *   - 状态接口恰好三次请求（接受 + 移入计划 + 重复拒绝），看板查询恰好两次
 * 单号：REQ-20261007-001
 */
async function planAcceptedRequirement() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchBoardData, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const title = '待移入计划的需求';

    // 基线：创建并推进到已接受（网页端人工通道）。
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title, description: '验证移入计划流程的条目', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    assert.equal(created.body.status, 'submitted', '基线：新条目应为待接受');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    const accepted = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(accepted.status, 200, '网页端应允许 submitted → accepted');
    assert.equal(accepted.body.status, 'accepted', '接受后响应状态应为已接受');

    // 移入计划：accepted → planned（人工排期操作）。
    const planned = await environment.exports.items.transitionItem(components, id, { to: 'planned' });
    assert.equal(planned.status, 200, `移入计划应返回 200，实际响应：${JSON.stringify(planned.body)}`);
    assert.equal(planned.body.status, 'planned', '移入计划后响应状态应为已计划');
    assert.equal(planned.body.owner, null, '已计划条目不应有认领人');
    assert.equal(planned.body.updatedAt, environment.now, '状态更新时间应来自注入时钟');

    // 独立事实源：状态文件持久化 planned，流转历史恰三条且备注符合人工排期口径。
    const stored = readRequirements(environment);
    assert.equal(stored.length, 1, '应仍只落盘一条需求');
    assert.equal(stored[0].status, 'planned', '持久化状态应为已计划');
    assert.deepEqual(stored[0].history.map(({ from, to, by }) => ({ from, to, by })), [
      { from: null, to: 'submitted', by: 'board' },
      { from: 'submitted', to: 'accepted', by: 'board' },
      { from: 'accepted', to: 'planned', by: 'board' },
    ], '流转历史应恰含创建、接受与移入计划三条记录');
    assert.equal(stored[0].history[2].note, '人工置为已计划', '移入计划备注应为人工置为已计划');

    // 状态流转只写 runtime（git 无感知）：沙盒仍只有创建一条留痕提交。
    assert.equal(environment.git.log().length, 1, '状态流转不应产生新增留痕提交');

    // 两次重查：与文件系统一致，且两次结果完全相同（读无副作用）。
    const boards = [];
    for (let i = 0; i < 2; i++) {
      const queried = await environment.exports.items.fetchBoardData(components);
      assert.equal(queried.status, 200, '移入计划后看板读取应成功');
      assert.equal(queried.body.items.length, 1, '重查不应产生重复条目');
      assert.equal(queried.body.items[0].id, id, '重查应读取同一单号');
      assert.equal(queried.body.items[0].status, 'planned', '重查应保留已计划状态');
      boards.push(queried.body.items[0]);
    }
    assert.equal(boards[0].updatedAt, boards[1].updatedAt, '两次重查结果应完全一致');

    // 同状态重复移入计划：网页通道守卫先拒（boardTransitionAllowed 无同状态边），状态不得被改写。
    const repeat = await environment.exports.items.transitionItem(components, id, { to: 'planned' });
    assert.equal(repeat.status, 403, '已计划条目重复移入计划应被网页通道拒绝');
    assert.match(String(repeat.body.error), /网页端不允许/, '错误信息应说明网页端不允许该流转');
    const after = readRequirements(environment)[0];
    assert.equal(after.status, 'planned', '重复移入计划被拒后状态应保持已计划');
    assert.equal(after.history.length, 3, '重复移入计划被拒不应追加流转历史');
    assert.equal(after.updatedAt, planned.body.updatedAt, '重复移入计划被拒不应刷新更新时间');

    // 请求流水账兜底：状态接口恰好三次真实调用（接受 + 移入计划 + 重复拒绝），重查不夹带写请求。
    const statusRequests = environment.http.requests
      .filter((req) => req.method === 'POST' && req.path === statusPathOf(id));
    assert.equal(statusRequests.length, 3, '状态接口应恰好被调用三次（接受 + 移入计划 + 重复拒绝）');
    const boardRequests = environment.http.requests
      .filter((req) => req.method === 'GET' && req.path === '/api/board');
    assert.equal(boardRequests.length, 2, '看板查询应恰好两次');
    console.log('✓ 移入计划：accepted → planned 200，持久化与流转历史正确，重查一致，重复与未接受流转均被拒');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：移入计划守卫：未接受条目不可直接置计划——真实状态机与网页通道双重拒绝 submitted → planned。
 * 输入：POST /api/new 创建 REQ-20261008-001 后直接 POST /api/item/:id/status { to: 'planned' }。
 * 预期：
 *   - 返回 403，错误信息说明网页端不允许该流转
 *   - 状态文件保持 submitted，流转历史仅创建一条
 *   - 无新增留痕提交；重查看板仍为待接受
 * 单号：REQ-20261007-001
 */
async function planGuardRejectsUnacceptedItem() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchBoardData, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const title = '未接受不得直接置计划的需求';

    // 基线：仅创建，停留在待接受。
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title, description: '验证移入计划守卫的条目', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    // 未接受直接置计划：网页通道守卫拒绝。
    const denied = await environment.exports.items.transitionItem(components, id, { to: 'planned' });
    assert.equal(denied.status, 403, '未接受条目直接移入计划应被拒绝');
    assert.match(String(denied.body.error), /网页端不允许/, '错误信息应说明网页端不允许该流转');

    // 拒绝后读两次：持久化状态与流转历史必须原样保留。
    const stored = readRequirements(environment);
    assert.equal(stored.length, 1, '被拒流转不应影响状态文件');
    assert.equal(stored[0].status, 'submitted', '持久化状态应保持待接受');
    assert.equal(stored[0].history.length, 1, '被拒流转不应追加流转历史');
    assert.equal(environment.git.log().length, 1, '拒绝路径不应产生新增留痕提交');

    const board = await environment.exports.items.fetchBoardData(components);
    assert.equal(board.status, 200, '拒绝后看板读取应成功');
    assert.equal(board.body.items.length, 1, '拒绝后看板仍应保留原条目');
    assert.equal(board.body.items[0].id, id, '保留条目应为原单号');
    assert.equal(board.body.items[0].status, 'submitted', '保留条目应保持待接受');

    const boardRequests = environment.http.requests
      .filter((req) => req.method === 'GET' && req.path === '/api/board');
    assert.equal(boardRequests.length, 1, '看板查询应恰好一次');
    console.log('✓ 移入计划守卫：submitted → planned 被拒 403，状态、历史与 git 均不受影响');
  } finally {
    await environment.dispose();
  }
}

await runCases([planAcceptedRequirement, planGuardRejectsUnacceptedItem]);
