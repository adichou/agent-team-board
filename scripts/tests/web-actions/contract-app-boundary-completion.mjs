// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-boundary-completion.mjs
// 仅保留「执行尝试记录行」内部合同：时间线倒序与恢复/重试资格已由页面承接
// （SC-REQ-HOLD-09 / SC-DISPATCH-11）；「第 N 次 / 已取消标注 / 取消不可重试」的记录行
// 渲染需活动批次装配（runAttemptsHtml 记录行场景），保留原断言。
import assert from 'node:assert/strict';
import { actionFixture, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：时间线倒序与执行记录的默认展示。
   * 输入：声明和自定义事件、已取消的 blocked 执行记录。
   * 预期：标签倒序且原数组不变；未知取消类型显示已取消，不允许重试，默认尝试次数为 1。
   * 单号：REQ-20261007-001
   */
  async function timelineAndAttemptRulesPreserveInputs() {
    const events = [{ kind: 'declared', at: 'a' }, { kind: 'custom', at: 'b' }];
    const state = { holds: { events: new Map([['A', events]]) } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.deepEqual(plain(f.action.holdTimelineModel('A')).map(e => e.label), ['custom', '声明']);
      assert.equal(events[0].kind, 'declared', '倒序展示不能改写原始时间线');
      const record = { result: 'blocked', cancelled: { kind: 'custom' } };
      assert.equal(f.action.attemptPresentation(record).cancelledNote, '已取消');
      assert.equal(f.action.attemptPresentation(record).retryable, false);
      assert.equal(f.action.attemptPresentation(record).attempt, 1);
    } finally { await f.dispose(); }
  },
]);
