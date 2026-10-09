import assert from 'node:assert/strict';
import { setFileWriteError } from 'litenvi-node/environment.mjs';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  failOnStatusWrite,
  runCases,
} from './utils.mjs';

// 故障开关来自 litenvi-node 通用层（目标片段集合 + 子串匹配），项目侧只组合状态文件基础谓词：
// 仅在看板状态文件且命中故障名单时注入 EIO；名单可增删，支持「故障解除后重试」与「只对指定条目故障」。
async function bootWithFaultIds() {
  const fault = setFileWriteError();
  const environment = await bootBoardActionEnvironment({
    failWrite: (target) => failOnStatusWrite(target) && fault.matches(target),
  });
  return { environment, fault, components: createComponents() };
}

const statusPathOf = (id) => `/api/item/${id}/status`;

/**
 * 场景：写入失败反馈——状态文件写入注入 EIO 后移入计划，服务返回 500 且原状态保留。
 * 输入：POST /api/new 创建 REQ-20261008-001（故障关闭）→ 故障对准该条目 → POST status { to: 'accepted' }。
 * 预期：
 *   - 返回 500，错误信息说明写入失败
 *   - 状态文件保持 submitted，流转历史仅创建一条，无留痕提交变化
 *   - 排除故障后同请求成功（供重试用例复核注入面只影响写入通道）
 * 单号：REQ-20261007-001
 */
async function writeFailureKeepsSubmitted() {
  const { environment, fault, components } = await bootWithFaultIds();
  try {
    const id = 'REQ-20261008-001';

    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '写入失败场景的需求', description: '验证状态写入失败的保留行为', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    fault.add(id);
    const failed = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(failed.status, 500, `状态写入失败应返回 500，实际响应：${JSON.stringify(failed.body)}`);
    assert.match(String(failed.body.error), /写入失败/, '错误信息应说明写入失败');

    const stored = readRequirements(environment);
    assert.equal(stored.length, 1, '失败后应仍只有一条需求');
    assert.equal(stored[0].status, 'submitted', '写入失败后持久化状态应保持待接受');
    assert.equal(stored[0].history.length, 1, '写入失败不应追加流转历史');
    assert.equal(environment.git.log().length, 1, '写入失败不应产生新增留痕提交');

    fault.remove(id);
    const retry = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(retry.status, 200, '故障解除后同请求应成功');
    console.log('✓ 写入失败反馈：500 报错且原状态保留，故障解除后通道恢复正常');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：失败重试——写入故障解除后对原失败项重试移入计划，失败尝试不留任何痕迹。
 * 输入：创建 REQ-20261008-001 → 故障对准该条目后 accepted 失败（500）→ 解除故障 → 再次 POST accepted。
 * 预期：
 *   - 重试返回 200，状态 accepted，更新时间来自注入时钟
 *   - 流转历史恰两条（失败尝试不留痕），持久化与响应一致
 * 单号：REQ-20261007-001
 */
async function retryAfterFaultCleared() {
  const { environment, fault, components } = await bootWithFaultIds();
  try {
    const id = 'REQ-20261008-001';

    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '失败重试场景的需求', description: '验证故障解除后重试成功', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');

    fault.add(id);
    const failed = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(failed.status, 500, '故障注入期间接受应失败');

    fault.remove(id);
    const retry = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
    assert.equal(retry.status, 200, `故障解除后重试应返回 200，实际响应：${JSON.stringify(retry.body)}`);
    assert.equal(retry.body.status, 'accepted', '重试成功后状态应为已接受');
    assert.equal(retry.body.updatedAt, environment.now, '重试成功后更新时间应来自注入时钟');

    const stored = readRequirements(environment);
    assert.equal(stored[0].status, 'accepted', '持久化状态应为已接受');
    assert.equal(stored[0].history.length, 2, '失败尝试不应留痕，流转历史应恰两条');
    assert.deepEqual(stored[0].history.map(({ from, to }) => ({ from, to })), [
      { from: null, to: 'submitted' },
      { from: 'submitted', to: 'accepted' },
    ], '流转历史应恰含创建与重试成功两条记录');
    console.log('✓ 失败重试：故障解除后重试 200，失败尝试不留痕');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：部分失败——两条需求只对其中一条注入写入故障，结果各条真实状态与请求结果一致。
 * 输入：创建 REQ-20261008-001 与 REQ-20261008-002 并都推进到已接受；故障只对准 002 后
 *   分别 POST planned；再解除故障对 002 重试。
 * 预期：
 *   - 001 移入计划成功 200；002 移入计划失败 500
 *   - 看板与文件系统：001 为 planned、002 仍为 accepted
 *   - 002 故障解除后重试成功；001 不被重复执行（其状态接口请求数不变、更新时间不变）
 * 单号：REQ-20261007-001
 */
async function partialFailureMixedResults() {
  const { environment, fault, components } = await bootWithFaultIds();
  try {
    const first = 'REQ-20261008-001';
    const second = 'REQ-20261008-002';

    // 基线：两条需求都推进到已接受（故障关闭）。
    for (const [id, title] of [[first, '部分失败-成功条'], [second, '部分失败-故障条']]) {
      const created = await environment.exports.items.createItem(components, {
        type: 'req', title, description: `验证部分失败：${title}`, attachments: [],
      });
      assert.equal(created.status, 201, `基线创建 ${id} 应返回 201`);
      const accepted = await environment.exports.items.transitionItem(components, id, { to: 'accepted' });
      assert.equal(accepted.status, 200, `基线：${id} 应允许 submitted → accepted`);
    }

    fault.add(second);
    const plannedFirst = await environment.exports.items.transitionItem(components, first, { to: 'planned' });
    assert.equal(plannedFirst.status, 200, '无故障条目移入计划应成功');
    const failedSecond = await environment.exports.items.transitionItem(components, second, { to: 'planned' });
    assert.equal(failedSecond.status, 500, '故障条目移入计划应返回 500');

    // 各条真实状态与请求结果一致（文件系统与看板双源核对）。
    const stored = readRequirements(environment);
    assert.equal(stored.find((x) => x.id === first).status, 'planned', '成功条目持久化应为已计划');
    assert.equal(stored.find((x) => x.id === second).status, 'accepted', '失败条目持久化应保持已接受');
    const board = await environment.exports.items.fetchBoardData(components);
    assert.equal(board.body.items.find((x) => x.id === first).status, 'planned', '看板中成功条目应为已计划');
    assert.equal(board.body.items.find((x) => x.id === second).status, 'accepted', '看板中失败条目应保持已接受');
    const firstBeforeRetry = stored.find((x) => x.id === first);

    // 故障解除后重试失败条；既有成功项不重复执行。
    fault.remove(second);
    const retry = await environment.exports.items.transitionItem(components, second, { to: 'planned' });
    assert.equal(retry.status, 200, '故障解除后失败条重试应成功');

    const after = readRequirements(environment);
    assert.equal(after.find((x) => x.id === second).status, 'planned', '重试后失败条应为已计划');
    const firstAfterRetry = after.find((x) => x.id === first);
    assert.equal(firstAfterRetry.updatedAt, firstBeforeRetry.updatedAt, '成功条目不应被重试触碰（更新时间不变）');

    const firstStatusRequests = environment.http.requests
      .filter((req) => req.method === 'POST' && req.path === statusPathOf(first));
    assert.equal(firstStatusRequests.length, 2, '成功条目状态接口应恰好两次调用（接受 + 移入计划）');
    const secondStatusRequests = environment.http.requests
      .filter((req) => req.method === 'POST' && req.path === statusPathOf(second));
    assert.equal(secondStatusRequests.length, 3, '失败条目状态接口应恰好三次调用（接受 + 失败 + 重试）');
    console.log('✓ 部分失败：成功 1 条失败 1 条各归其位，重试成功且不触碰既有成功项');
  } finally {
    await environment.dispose();
  }
}

await runCases([writeFailureKeepsSubmitted, retryAfterFaultCleared, partialFailureMixedResults]);
