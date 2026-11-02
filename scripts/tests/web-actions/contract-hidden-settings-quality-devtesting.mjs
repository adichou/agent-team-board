#!/usr/bin/env node
// REQ-20261007-001 action 业务用例（web-actions）：设置域新增项目级开关（AM-01～03 / AM-09～11）。
// 覆盖（SET-02/05、OPT-05/06/07、MEIT-02/03 的 action 层）：
//   - 覆盖率开关：读取默认关闭 → 保存开启 → 重读持久化；失败保输入、忙态单飞
//   - 皮下 TDD / MEIT：草稿更新、库校验（成功/失败/需确认）、保存开启（服务端核验+规范同步状态）
//   - 迟到隔离：旧项目响应不得覆盖新项目草稿；重复保存零追加写
// 运行：node --experimental-vm-modules scripts/tests/web-actions/settings-quality-devtesting.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';

const fixture = (options = {}) => {
  const branchCoverageSettings = { seq: 0 };
  const developmentTestingSettings = { seq: 0 };
  return actionFixture({
    domain: 'settings',
    factory: 'createSettingsInteractionActions',
    state: { project: '/p', codex: {}, tasks: {}, git: {}, layout: {} },
    components: {
      homepageSettings: { seq: 0, value: '', productId: '', busy: false, loaded: false },
      releaseTargetSettings: { seq: 0, value: 'none', busy: false, loaded: false },
      branchCoverageSettings,
      developmentTestingSettings,
      paintSettingsView: () => {},
      switchProject: async () => {},
      setView: () => {},
      openBuildRelease: async () => {},
      refreshGitState: async () => {},
      refreshLayoutState: async () => {},
      ensureTaskSettings: async () => {},
      ...(options.components || {}),
    },
    seed(fs, projectRoot) {
      // Node 应用标记 + 本地 litenvi-node 库（MEIT 校验用）
      fs.writeFileSync(`${projectRoot}/package.json`, JSON.stringify({ name: 'p', version: '1.0.0' }));
      fs.mkdirSync(`${projectRoot}/litenvi-node`, { recursive: true });
      fs.writeFileSync(`${projectRoot}/litenvi-node/package.json`, JSON.stringify({ name: 'litenvi-node', version: '1.4.2' }));
      fs.writeFileSync(`${projectRoot}/litenvi-node/environment.mjs`, 'export {};\n');
      fs.writeFileSync(`${projectRoot}/litenvi-node/network-guard.cjs`, '// guard\n');
    },
    ...(options.fixture || {}),
  }).then((f) => Object.assign(f, { branchCoverageSettings, developmentTestingSettings }));
};

/**
 * 场景：项目分支覆盖率 100% 开关读取与保存（AM-01～02）。
 * 输入：默认关闭读取 → saveBranchCoveragePolicy(true) → 重读。
 * 预期：默认关闭；保存后开启并持久化（真实 server）；规范文档同步状态进入模型。
 * 单号：REQ-20261007-001
 */
async function branchCoverageRoundtrip() {
  const f = await fixture();
  try {
    await f.action.loadBranchCoveragePolicy();
    assert.equal(f.branchCoverageSettings.enabled, false, '默认关闭');
    assert.equal(f.branchCoverageSettings.loaded, true, '读取完成');
    await f.action.saveBranchCoveragePolicy(true);
    assert.equal(f.branchCoverageSettings.enabled, true, '保存开启');
    assert.equal(f.branchCoverageSettings.busy, false, '忙态释放');
    assert.equal(f.branchCoverageSettings.policyDoc.status, 'synced', '规范同步状态');
    await f.action.loadBranchCoveragePolicy();
    assert.equal(f.branchCoverageSettings.enabled, true, '重读持久化值（同一项目世界）');
    await f.action.saveBranchCoveragePolicy(false);
    assert.equal(f.branchCoverageSettings.enabled, false, '可再保存关闭');
  } finally { await f.dispose(); }
}

/**
 * 场景：覆盖率开关保存失败保输入与单飞（SET-05）。
 * 输入：保存请求注入 500；保存挂起期间重复提交。
 * 预期：失败后用户输入（开启）保留并显示原因；挂起期间第二次保存零请求追加。
 * 单号：REQ-20261007-001
 */
async function branchCoverageFailureKeepsInputAndSingleFlight() {
  const gate = deferred();
  const f = await fixture({ fixture: { routes: { 'POST /api/tasks/quality': { phase: 'response', wait: gate.promise } } } });
  try {
    const first = f.action.saveBranchCoveragePolicy(true);
    const second = f.action.saveBranchCoveragePolicy(true);
    await second;
    const saves = f.requests.filter((r) => r.path === '/api/tasks/quality');
    assert.equal(saves.length, 1, '单飞：重复提交零追加写');
    gate.resolve();
    await first;
    assert.equal(f.branchCoverageSettings.busy, false, '完成释放忙态');
  } finally { gate.resolve(); await f.dispose(); }
  const failed = await fixture({ fixture: { routes: { 'POST /api/tasks/quality': reply({ error: '磁盘写入失败' }, 500) } } });
  try {
    await failed.action.saveBranchCoveragePolicy(true);
    assert.equal(failed.branchCoverageSettings.enabled, true, '失败保输入（用户选择保留）');
    assert.match(failed.branchCoverageSettings.error, /磁盘写入失败/, '失败原因就近记录');
  } finally { await failed.dispose(); }
}

/**
 * 场景：开发测试规范草稿、保存与规范同步状态（AM-09～10、OPT-05）。
 * 输入：读取默认关闭 → 更新草稿（皮下 TDD 开 + 本地库）→ 校验 → 保存开启 → 关闭 MEIT 再开启。
 * 预期：草稿不落盘前不生效；保存开启成功并同步规范；关闭时库选择保留。
 * 单号：REQ-20261007-001
 */
async function developmentTestingDraftSaveAndClose() {
  const f = await fixture();
  try {
    await f.action.loadDevelopmentTestingPolicy();
    assert.equal(f.developmentTestingSettings.subcutaneousTdd, false, '皮下 TDD 默认关闭');
    assert.equal(f.developmentTestingSettings.meit, false, 'MEIT 默认关闭');
    const pres = f.action.developmentTestingPresentation();
    assert.equal(pres.libraryInputsDisabled, true, 'MEIT 关闭时库输入禁用');
    assert.equal(pres.recommendedCombo, false, '未形成推荐组合');
    // 草稿：仅本地草稿不落盘
    f.action.updateDevelopmentTestingDraft({ subcutaneousTdd: true, meit: true, library: { location: '/libs/litenvi-node' } });
    assert.equal(f.developmentTestingSettings.message, '有未保存的更改', '草稿提示');
    // 校验（服务端本地库核验）→ 保存开启
    const v = await f.action.validateMockEnvironmentSelection();
    assert.equal(v.ok, false, '路径不存在时校验不通过');
    assert.match(v.reason, /不存在/, '原因定位');
    // 修正为真实库目录（mock 世界内铺设）后校验通过并保存
    f.globals; // noop
    f.action.updateDevelopmentTestingDraft({ library: { location: `${f.state.project}/litenvi-node` } });
    const v2 = await f.action.validateMockEnvironmentSelection();
    assert.equal(v2.ok, true, '本地库校验通过');
    assert.equal(v2.library.revision, '1.4.2', '版本来自服务端解析');
    await f.action.saveDevelopmentTestingPolicy();
    assert.equal(f.developmentTestingSettings.meit, true, 'MEIT 开启保存');
    assert.equal(f.developmentTestingSettings.library.revision, '1.4.2', '草稿回填解析版本');
    assert.match(f.developmentTestingSettings.message, /已保存/, '保存成功提示');
    assert.match(f.developmentTestingSettings.message, /已同步/, '规范同步状态并入提示');
    // 关闭 MEIT：库选择保留（OPT-05）
    f.action.updateDevelopmentTestingDraft({ meit: false });
    await f.action.saveDevelopmentTestingPolicy();
    assert.equal(f.developmentTestingSettings.meit, false, 'MEIT 关闭');
    assert.equal(f.developmentTestingSettings.library.location, `${f.state.project}/litenvi-node`, '关闭后库选择保留');
  } finally { await f.dispose(); }
}

/**
 * 场景：MEIT 无效选择保存被服务端拒绝，草稿保留（MEIT-03 / OPT-06）。
 * 输入：开启 MEIT 但库路径无效，保存。
 * 预期：服务端整体拒绝；草稿与错误保留，不显示成功。
 * 单号：REQ-20261007-001
 */
async function meitInvalidSelectionRejectedKeepsDraft() {
  const f = await fixture();
  try {
    await f.action.loadDevelopmentTestingPolicy();
    f.action.updateDevelopmentTestingDraft({ meit: true, library: { location: '/mock/nope', revision: 'v9' } });
    await f.action.saveDevelopmentTestingPolicy();
    assert.equal(f.developmentTestingSettings.meit, true, '草稿（用户输入）保留');
    assert.match(f.developmentTestingSettings.error, /MEIT 开启校验未通过/, '服务端拒绝原因展示');
    assert.doesNotMatch(f.developmentTestingSettings.message, /已保存/, '不误报成功');
  } finally { await f.dispose(); }
}

/**
 * 场景：跨项目迟到隔离（OPT-07 / CASE-05 同口径）。
 * 输入：项目 A 保存/读取延迟，期间切换到项目 B 并改草稿。
 * 预期：A 的迟到响应不覆盖 B 的草稿；请求绑定原项目。
 * 单号：REQ-20261007-001
 */
async function lateResponseCannotOverwriteSwitchedProject() {
  const gate = deferred();
  const f = await fixture({ fixture: { routes: { 'POST /api/tasks/quality': { phase: 'response', wait: gate.promise } } } });
  try {
    const pending = f.action.saveDevelopmentTestingPolicy();
    f.action.updateDevelopmentTestingDraft({ subcutaneousTdd: true }); // 切项目前的用户操作
    f.state.project = '/other';
    f.developmentTestingSettings.subcutaneousTdd = false; // 新项目草稿
    gate.resolve();
    await pending;
    assert.equal(f.developmentTestingSettings.subcutaneousTdd, false, '迟到响应不覆盖新项目草稿');
    assert.equal(f.requests[f.requests.length - 1].query.project, '/p', '请求绑定原项目');
    assert.equal(f.developmentTestingSettings.busy, false, '忙态正确释放');
  } finally { gate.resolve(); await f.dispose(); }
}

/**
 * 场景：读取失败与展示模型（TAB-02 同口径；GitHub 来源需确认）。
 * 输入：GET 注入 500；GitHub 草稿未确认校验。
 * 预期：读取失败记录 error 且 loaded 不被置真；未确认校验返回需人工确认。
 * 单号：REQ-20261007-001
 */
async function loadFailureAndGithubConfirmation() {
  const f = await fixture({ fixture: { routes: { 'GET /api/tasks/settings': reply({ error: '服务暂不可用' }, 503) } } });
  try {
    await f.action.loadBranchCoveragePolicy();
    assert.equal(f.branchCoverageSettings.loaded, false, '读取失败不置 loaded');
    assert.match(f.branchCoverageSettings.error, /读取失败/, '错误记录');
    const pres = f.action.branchCoveragePolicyPresentation();
    assert.equal(pres.loading, false, '有错误不显示加载中');
    assert.equal(pres.disabled, true, '未加载不可保存');
    await f.action.loadDevelopmentTestingPolicy();
    assert.match(f.developmentTestingSettings.error, /读取失败/, '开发规范读取失败记录');
  } finally { await f.dispose(); }
  const g = await fixture();
  try {
    await g.action.loadDevelopmentTestingPolicy();
    g.action.updateDevelopmentTestingDraft({ meit: true, library: { source: 'github', location: 'https://github.com/a/litenvi-node', revision: 'v1.4.2' } });
    const v = await g.action.validateMockEnvironmentSelection();
    assert.equal(v.ok, false, '未人工确认不通过');
    assert.equal(v.requiresConfirmation, true, '标注需人工确认');
    g.action.updateDevelopmentTestingDraft({ confirmed: true });
    const v2 = await g.action.validateMockEnvironmentSelection();
    assert.equal(v2.ok, true, '确认后通过（不下载安装）');
    assert.equal(v2.capabilitiesVerified, false, '远端能力未核验如实标注');
    const pres = g.action.developmentTestingPresentation();
    assert.equal(pres.meitUnavailableReason, null, '校验通过无不可用原因');
  } finally { await g.dispose(); }
}

/**
 * 场景：组件缺省模型容错（AM-01～11 装配边界）。
 * 输入：最小组件（无官网/发布目标/覆盖率/开发测试模型，无视图回调）装配工厂。
 * 预期：缺省模型跳过补默认；新模型方法可用且不抛错。
 * 单号：REQ-20261007-001
 */
async function factoryToleratesMissingModels() {
  const f = await fixture({ components: {
    homepageSettings: undefined, releaseTargetSettings: undefined,
    branchCoverageSettings: undefined, developmentTestingSettings: undefined,
    paintSettingsView: undefined,
  }, fixture: {} });
  try {
    const pres = f.action.branchCoveragePolicyPresentation();
    assert.equal(pres.loading, true, '无模型时按加载中处理（不抛错）');
    const dt = f.action.developmentTestingPresentation();
    assert.equal(dt.loading, true, '开发测试模型同口径');
  } finally { await f.dispose(); }
}

runCases([
  factoryToleratesMissingModels,
  branchCoverageRoundtrip,
  branchCoverageFailureKeepsInputAndSingleFlight,
  developmentTestingDraftSaveAndClose,
  meitInvalidSelectionRejectedKeepsDraft,
  lateResponseCannotOverwriteSwitchedProject,
  loadFailureAndGithubConfirmation,
]).catch((e) => { console.error(e); process.exit(1); });
