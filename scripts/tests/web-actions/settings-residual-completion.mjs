// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/settings-residual-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：设置默认值与可编辑、凭据资格由 action 提供。
   * 输入：空官网和发布目标容器，随后改变已加载、忙态及凭据配置。
   * 预期：初始化代号与 none 目标；未加载或忙态禁用，加载后启用，缺凭据明确标记。
   * 单号：REQ-20261007-001
   */
  async function settingsDefaultsAndAvailability() {
    const homepageSettings = {}, releaseTargetSettings = {};
    const f = await actionFixture({ domain: 'settings', factory: 'createSettingsInteractionActions', components: { homepageSettings, releaseTargetSettings } });
    try {
      assert.equal(homepageSettings.seq, 0);
      assert.equal(releaseTargetSettings.value, 'none');
      assert.equal(f.action.homepagePresentation().disabled, true);
      homepageSettings.loaded = true;
      assert.equal(f.action.homepagePresentation().disabled, false);
      homepageSettings.busy = true;
      assert.equal(f.action.homepagePresentation().disabled, true);
      releaseTargetSettings.loaded = true; releaseTargetSettings.ascConfigured = false;
      assert.equal(f.action.releaseTargetPresentation().credentialsMissing, true);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：发布设置入口先存来源再导航。
   * 输入：来源为项目 /p 和版本 V1，导航适配记录当时的来源。
   * 预期：进入 settings 时来源已保存，展示模型允许返回原发布位置。
   * 单号：REQ-20261007-001
   */
  async function publishContextIsStoredBeforeNavigation() {
    const homepageSettings = {}, seen = [];
    const source = { project: '/p', versionId: 'V1' };
    const f = await actionFixture({ domain: 'settings', factory: 'createSettingsInteractionActions', components: { homepageSettings, releaseTargetSettings: {}, setView: view => seen.push([view, homepageSettings.source]) } });
    try {
      f.action.receivePublishSettings(source);
      assert.deepEqual(seen, [['settings', source]]);
      assert.equal(f.action.homepagePresentation().returnAvailable, true);
    } finally { await f.dispose(); }
  },
]);
