import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment, createBoardComponents, readRequirements, PROJECT_ROOT, runCases,
} from './utils.mjs';

/**
 * 场景：初始空看板基线（action 口径）——View 从 fetchBoard action 进入：action 源码与
 * API 通道在 VM 内真实执行（fetch 替身直达同 VM 服务端），组件引用是唯一替身，
 * 断言 action 对组件状态的作用与后端空盘事实源；DOM 不进测试范围。
 * 输入：环境装配（零写操作）+ 替身组件（状态容器/连接元素/渲染回调）执行 fetchBoard。
 * 预期：
 *   - action 返回真实 API 看板：initialized 为 true、items 为空数组，changed 为 true
 *   - 组件状态同步：看板数据与签名落入状态容器，连接元素标记在线（● / 类名无 off）
 *   - 渲染回调驱动：renderBoard 与 onNewItem 恰各一次；抽屉未打开不触发刷新
 *   - 请求通道恰好一次，排序键与项目参数随请求透传（通道自带拼接）
 *   - 重复拉取（generatedAt 变化、数据不变）不再驱动渲染
 *   - 文件系统与 git 沙盒保持空基线：查询自身无写副作用
 * 单号：REQ-20261007-001
 */
async function boardStartsEmptyViaAction() {
  const environment = await bootBoardActionEnvironment();
  try {
    const boardRoot = `${PROJECT_ROOT}/agent-team-board`;
    assert.deepEqual(environment.fs.listDir(`${boardRoot}/runtime/status`), [], '初始状态目录不应有任何条目状态文件');
    assert.deepEqual(environment.git.log(), [], '空看板不应有任何留痕提交');

    const { fetchBoard } = environment.exports.board;
    const components = createBoardComponents();
    const result = await fetchBoard(components);

    // 穿透断言：action 拿到的看板来自真实 API 的空盘状态。
    assert.equal(result.changed, true, '首次拉取应视为数据变化并驱动渲染');
    assert.equal(result.board.initialized, true, '环境应提供已初始化看板');
    assert.deepEqual(result.board.items, [], '每例初始环境应没有需求');

    // 组件状态：action 把结果同步进状态容器与连接元素。
    assert.equal(components.state.board, result.board, '看板数据应写入组件状态容器');
    assert.ok(components.state.boardJson.includes('"initialized":true'), '签名快照应落入状态容器');
    assert.ok(!components.state.boardJson.includes('generatedAt'), '签名应排除 generatedAt');
    assert.equal(components.pollState.textContent, '●', '在线标记应写入连接元素');
    assert.equal(components.pollState.title, '实时连接：每 2 秒自动刷新', '连接元素应携带实时刷新提示');
    assert.equal(components.pollState.classList.contains('off'), false, '在线时不应带离线类名');

    // 渲染回调驱动：首轮数据变化 → 渲染与新条目基线各一次；抽屉未打开不刷新。
    assert.equal(components.calls.renderBoard, 1, '首轮应驱动一次看板渲染');
    assert.equal(components.calls.onNewItem, 1, '首轮应登记一次新条目基线');
    assert.equal(components.calls.refreshDrawer, 0, '抽屉未打开不应触发刷新');

    // 请求通道：恰好一次；project 公共参数由通道自带拼接，排序键由 action 透传。
    assert.equal(environment.http.requests.length, 1, '首轮应恰好发起一次看板请求');
    assert.equal(environment.http.requests[0].path, '/api/board', '首轮应请求看板接口');
    assert.match(environment.http.requests[0].query, /project=%2Fmock%2Fproject/, '项目参数应随请求透传');
    assert.match(environment.http.requests[0].query, /sort=updated-desc/, '排序键应随请求透传（服务端排序）');

    // 重复拉取：generatedAt 变化而数据不变 → 不再驱动渲染。
    const again = await fetchBoard(components);
    assert.equal(again.changed, false, '签名未变不应视为数据变化');
    assert.equal(components.calls.renderBoard, 1, '重复拉取不应重复渲染');

    // 查询后复核文件系统：GET 自身不得写入，空看板响应来自真实空盘状态。
    assert.deepEqual(readRequirements(environment), [], '查询后状态目录仍应没有需求文件');
    assert.deepEqual(environment.git.log(), [], '查询不应产生留痕提交');
    console.log('✓ 初始空看板（action）：fetchBoard 穿透 API 同步组件状态，基线与幂等口径成立');
  } finally {
    await environment.dispose();
  }
}

await runCases([boardStartsEmptyViaAction]);
