// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-residual-completion.mjs
// 仅保留侧拉面板构造默认值内部合同：筛选/排序/任务设置/启动预览/防抖/分页/新建生命周期/
// 项目面板关闭等页面可见面均已迁入 Blackbox（见迁移台账 replacementNote）。
import assert from 'node:assert/strict';
import { actionFixture } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：侧拉面板默认值由 action 初始化且不覆盖草稿。
   * 输入：四个空面板容器，填入编辑草稿后重复装配。
   * 预期：项目默认初始化模式，编辑代号为 0，归属为空，挂起不忙；重复装配保留草稿。
   * 单号：REQ-20261007-001
   */
  async function panelDefaultsStayInActionAndPreserveDrafts() {
    const projPanel = {}, editSide = {}, confirmSide = {}, holdSide = {};
    const f = await actionFixture({ domain: 'app', components: { projPanel, editSide, confirmSide, holdSide } });
    try {
      assert.equal(projPanel.mode, 'init');
      assert.equal(editSide.seq, 0);
      assert.equal(confirmSide.attr.size, 0);
      assert.equal(holdSide.busy, false);
      editSide.origTitle = '草稿';
      f.exports.app.createAppActions({ editSide });
      assert.equal(editSide.origTitle, '草稿', '重复装配不能重置业务草稿');
    } finally { await f.dispose(); }
  },
]);
