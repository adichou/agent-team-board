// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/build-lifecycle-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
/**
 * 场景：构建快照的失效版本和旧步骤回落。
 * 输入：只存在 BLD-1，快照选择已删除版本和旧 link 步骤，列表有旧搜索与分页。
 * 预期：版本清空，步骤回落 plan，搜索清空和页码归一，发布计划与发布状态清理。
 * 单号：REQ-20261007-001
 */
async function restoredLegacyStepAndMissingVersionConverge(){const f=await actionFixture({domain:'build',state:{data:{versions:[{id:'BLD-1'}]},pendingRestore:{selVerId:'deleted',step:'link',tab:'versions'},itemsQuery:'old',itemsPage:4}});try{
  f.action.applyPendingRestore();assert.equal(f.state.selVerId,null);assert.equal(f.state.step,'plan');assert.equal(f.state.itemsQuery,'');assert.equal(f.state.itemsPage,1);assert.equal(f.state.pf,null);assert.equal(f.state.rel,null);
}finally{await f.dispose();}}
/**
 * 场景：构建生命周期重复协调不重复读或建计时器。
 * 输入：文档步骤选中有效版本，发布计划读取成功，多次协调后返回计划步骤。
 * 预期：发布计划只读一次，重复协调复用计时器；离开文档步骤释放全部计时器。
 * 单号：REQ-20261007-001
 */
async function repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll(){const f=await actionFixture({domain:'build',state:{project:'/p',tab:'versions',step:'docs',selVerId:'BLD-20261008-001',data:{isRepo:true,versions:[{id:'BLD-20261008-001'}]}},seed(fs,root){const dir=root+'/agent-team-board/runtime/builds/versions/BLD-20261008-001';fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(dir+'/version.json',JSON.stringify({id:'BLD-20261008-001',status:'draft',name:'测试版本',items:[]}));},routes:{}});try{
  const baseline=f.clock.countTimers();f.action.reconcileLifecycle();f.action.reconcileLifecycle();await f.until(()=>f.state.pf?.phase==='ready');
  assert.equal(f.requests.length,1);const timer=f.state.summaryTimer;f.action.reconcileLifecycle();assert.equal(f.state.summaryTimer,timer);
  f.action.setStep('plan');assert.equal(f.state.summaryTimer,null);assert.equal(f.clock.countTimers(),baseline);
}finally{await f.dispose();}}
await runCases([restoredLegacyStepAndMissingVersionConverge,repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll]);
