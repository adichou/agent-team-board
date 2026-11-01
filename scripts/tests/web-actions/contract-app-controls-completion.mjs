// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-controls-completion.mjs
// 仅保留「停止执行确认取消」内部合同：页面化需真实可停止的调度执行（进程/命令边界），
// 确认框取消零请求的同型页面语义已由 SC-TASK-03/SC-TASK-07 覆盖。
import assert from 'node:assert/strict';
import { actionFixture } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：取消停止执行确认不产生请求。
   * 输入：当前项目存在，危险确认返回取消。
   * 预期：停止 action 不调用服务端 API。
   * 单号：REQ-20261007-001
   */
  async function stopCancellationMakesNoRequest() {
    const f = await actionFixture({ domain: 'app', state: { project: '/p', codex: {} }, components: { uiConfirm: async () => false } });
    try { await f.action.stopCodex(); assert.equal(f.requests.length, 0); } finally { await f.dispose(); }
  },
]);
