// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-rules-completion.mjs
// 仅保留批次面板装配边界与不可达组合两条内部合同：终态批次文案已由页面承接
// （SC-TASK-03 / SC-TASK-14）；归属计入/排除与摘要计数可见面已由 SC-CONFIRM-13 承接。
import assert from 'node:assert/strict';
import { actionFixture, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：队列和执行记录搜索不改变原总数。
   * 输入：四条队列仅三条匹配，已加载两条记录但远端总数为七。
   * 预期：匹配和隐藏数量正确，最近项按原顺序取末尾；远端记录总数仍为七。
   * 单号：REQ-20261007-001
   */
  async function queueAndRecordSearchRetainTotals() {
    const f = await actionFixture({ domain: 'app' });
    try {
      const queue = f.action.pendingQueueModel([{ id: 'A', title: 'first' }, { id: 'B', title: '匹配' }, { id: 'C', title: '匹配' }, { id: 'D', title: '匹配' }], ' 匹配 ');
      assert.deepEqual(plain(queue.recent).map((x) => x.id), ['D', 'C']);
      assert.equal(queue.total, 4);
      assert.equal(queue.shown.length, 3);
      assert.equal(queue.hidden, 1);
      const records = f.action.runAttemptsModel([{ runId: '1', itemId: 'A' }, { runId: '2', itemId: 'B' }], 7, 'B');
      assert.equal(records.n, 7, '远端记录总数不随已加载记录搜索收窄');
      assert.equal(records.hidden, 1);
      assert.deepEqual(plain(records.recent).map((x) => x.runId), ['2']);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：批量归属排除已入库路径并更新范围摘要。
   * 输入：本单未入库路径、归属待定未入库路径和已入库待定路径。
   * 预期：批量仅选择未入库待定项，已入库项不进入归属；排除后将补交数量同步减少。
   * 单号：REQ-20261007-001
   */
  async function attributionExcludesCommittedPaths() {
    const side = { busy: false, attr: new Map() };
    const f = await actionFixture({ domain: 'app', components: { confirmSide: side } });
    try {
      const d = { kind: 'develop', pendingCount: 3, files: [{ path: 'own', state: '未入库' }, { path: 'external', group: 'undetermined', state: '未入库' }, { path: 'committed', group: 'undetermined', state: '已入库' }] };
      const result = f.action.batchConfirmAttribution(d, 'include');
      assert.deepEqual(plain(result.paths), ['external']);
      assert.equal(side.attr.has('committed'), false);
      const summary = f.action.confirmScopeModel(d);
      assert.equal(summary.unresolved, 0);
      assert.match(summary.text, /将补交 2 个路径/);
      f.action.setConfirmAttribution('external', 'exclude');
      assert.match(f.action.confirmScopeModel(d).text, /将补交 1 个路径/);
    } finally { await f.dispose(); }
  },
]);
