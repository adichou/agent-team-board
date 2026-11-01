// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-input-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：截图草稿的忙态、格式校验与重置。
   * 输入：有效 PNG、忙态下增删、非图片文件，最后重置草稿。
   * 预期：正确提取 base64；忙态拒绝增删，非图片被拒绝，重置后截图为空且不忙。
   * 单号：REQ-20261007-001
   */
  async function shotDraftBusyAndLimits() {
    const state = {};
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.addShot({ name: 'a.png', size: 12, dataUrl: 'data:image/png;base64,YQ==' }).ok, true);
      assert.equal(state.newForm.shots[0].base64, 'YQ==');
      f.action.setShotBusy(true);
      assert.equal(f.action.removeShot(0), false);
      assert.equal(f.action.addShot({ name: 'b.png', size: 1 }).ok, false);
      assert.equal(state.newForm.shots.length, 1);
      f.action.setShotBusy(false);
      assert.equal(f.action.removeShot(0), true);
      assert.equal(f.action.addShot({ name: 'bad.txt', size: 1 }).ok, false);
      f.action.resetShotDraft();
      assert.deepEqual(plain(state.newForm), { shots: [], busy: false });
    } finally { await f.dispose(); }
  },
  /**
   * 场景：会话入口按宿主探测与项目状态展示。
   * 输入：含空格的项目路径，Zcode 已安装、Codex 未安装；随后清项目并设置探测失败。
   * 预期：可用入口正确编码路径；缺宿主和缺项目分别标记，探测失败不视为就绪。
   * 单号：REQ-20261007-001
   */
  async function workspaceLinkAvailabilityRules() {
    const state = { project: '/路径 p', workspaceApps: { zcode: true, codex: false, loaded: true } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      const m = f.action.workspaceEntriesModel();
      assert.equal(m.ready, true);
      assert.equal(m.entries[0].url, `zcode://workspace/open?path=${encodeURIComponent(state.project)}`);
      assert.equal(m.entries[1].missing, true);
      state.project = null;
      assert.equal(f.action.workspaceEntriesModel().entries[0].noProject, true);
      state.workspaceApps.loaded = false;
      state.workspaceApps.failed = true;
      assert.equal(f.action.workspaceEntriesModel().ready, false);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：Git 开发分支切换资格随仓库、分支和忙态变化。
   * 输入：非仓库、dev 分支、特性分支及操作中状态。
   * 预期：非仓库或操作中禁用；dev 正确标记，特性分支可切换。
   * 单号：REQ-20261007-001
   */
  async function gitSwitchEligibility() {
    const state = { git: { data: { isRepo: false }, busy: false } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.gitWorkflowModel().switchDisabled, true);
      state.git.data = { isRepo: true, branch: 'dev', devExists: true };
      assert.equal(f.action.gitWorkflowModel().onDev, true);
      state.git.data.branch = 'feature';
      assert.equal(f.action.gitWorkflowModel().switchDisabled, false);
      state.git.busy = true;
      assert.equal(f.action.gitWorkflowModel().switchDisabled, true);
    } finally { await f.dispose(); }
  },
]);
