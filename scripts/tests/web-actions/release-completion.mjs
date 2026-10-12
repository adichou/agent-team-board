// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/release-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
async function fixture(options = {}) { return actionFixture({ domain: 'release', state: { project: '/p', runId: 'REL-20261008-001', detail: { run: { id: 'REL-20261008-001' } }, ...options.state }, setup(env, exports, root) { env.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']); exports['release-store'].createRun(root + '/agent-team-board', { target: 'git', config: { remote: 'origin', sourceBranch: 'main', targetBranch: 'main', checkCommand: 'npm test' } }); }, routes: { ...options.routes } }); }
/**
 * 场景：发布取消与刷新保持各自请求顺序。
 * 输入：当前发布运行 REL-20261008-001，两种操作接口均成功。
 * 预期：取消依次写取消、读状态、读详情；刷新依次写刷新、读详情、读状态。
 * 单号：REQ-20261007-001
 */
async function cancelAndRefreshConvergeThroughOwnedFlows(){const f=await fixture();try{
  await f.action.cancelRun();assert.deepEqual(f.requests.map(r=>r.path),['/api/release/run/cancel','/api/release/state','/api/release/run/REL-20261008-001']);
  await f.action.refreshRun();assert.deepEqual(f.requests.slice(3).map(r=>r.path),['/api/release/run/refresh','/api/release/run/REL-20261008-001','/api/release/state']);assert.ok(f.requests.every(r=>r.response?.status===200),'取消及刷新均由真实服务成功处理');
}finally{await f.dispose();}}
/**
 * 场景：发布计划确认绑定选中运行并防重复启动。
 * 输入：确认面板选中 REL-20261008-001，连续两次确认启动。
 * 预期：启动写请求只有一次且载荷为 REL-20261008-001，成功后关闭确认面板。
 * 单号：REQ-20261007-001
 */
async function planConfirmationBindsSelectedPlanAndDoesNotDoubleStart(){const f=await fixture({state:{planModal:{run:{id:'REL-20261008-001'}}}});try{
  const first=f.action.confirmPlanStart();await f.action.confirmPlanStart();await first;
  assert.equal(f.requests.filter(r=>r.path.endsWith('/start')).length,1);assert.deepEqual(f.requests[0].body,{id:'REL-20261008-001'});assert.equal(f.state.planModal,null);assert.equal(f.requests[0].response.status,200);await f.until(()=>['succeeded','failed','canceled'].includes(f.exports['release-store'].readRun('/p/agent-team-board','REL-20261008-001').status),'后台发布执行收敛');
}finally{await f.dispose();}}
/**
 * 场景：发布快照选择已删除运行时保留浏览偏好。
 * 输入：运行列表为空，快照含已删除运行、日志页和 git 筛选。
 * 预期：选中运行清空，页签与筛选保留，不读取无效运行。
 * 单号：REQ-20261007-001
 */
async function invalidRestoredRunFallsBackWithoutRequest(){const f=await fixture({state:{data:{runs:[]},pendingRestore:{runId:'DELETED',tab:'logs',targetFilter:'git'}}});try{
  f.action.applyPendingRestore();assert.equal(f.state.runId,null);assert.equal(f.state.tab,'logs');assert.equal(f.state.targetFilter,'git');assert.equal(f.requests.length,0);
}finally{await f.dispose();}}
await runCases([cancelAndRefreshConvergeThroughOwnedFlows,planConfirmationBindsSelectedPlanAndDoesNotDoubleStart,invalidRestoredRunFallsBackWithoutRequest]);
