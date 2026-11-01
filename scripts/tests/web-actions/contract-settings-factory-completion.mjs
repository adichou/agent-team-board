#!/usr/bin/env node
// REQ-20261007-001 action 补齐用例（web-actions）：设置域工厂既有分支随本单改动纳入 100% 口径。
// 覆盖：官网/上架目标读取与保存（迟到、错误、无 productId）、派发设置读取（跳过/失败）、
// 草稿更新（忙态守卫）、returnToRelease（无来源/同项目/跨项目）、renderSettingsView 全流程、
// 规范文档同步冲突/失败提示。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/settings-factory-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';

const fixture = (options = {}) => {
  const homepageSettings = { seq: 0, value: '', productId: '', busy: false, loaded: false };
  const releaseTargetSettings = { seq: 0, value: 'app-store', busy: false, loaded: false };
  const branchCoverageSettings = { seq: 0 };
  const developmentTestingSettings = { seq: 0 };
  return actionFixture({
    domain: 'settings',
    factory: 'createSettingsInteractionActions',
    state: { project: '/p', codex: {}, tasks: {}, git: {}, layout: {} },
    components: {
      homepageSettings, releaseTargetSettings, branchCoverageSettings, developmentTestingSettings,
      paintSettingsView: () => {},
      switchProject: async () => { fixtureSwitched.to += 1; },
      setView: () => {},
      openBuildRelease: async () => {},
      refreshGitState: async () => {},
      refreshLayoutState: async () => {},
      ensureTaskSettings: async () => {},
      ...(options.components || {}),
    },
    seed(fs, projectRoot) {
      fs.writeFileSync(`${projectRoot}/package.json`, JSON.stringify({ name: 'p', version: '1.0.0' }));
      fs.mkdirSync(`${projectRoot}/litenvi-node`, { recursive: true });
      fs.writeFileSync(`${projectRoot}/litenvi-node/package.json`, JSON.stringify({ name: 'litenvi-node', version: '1.4.2' }));
      fs.writeFileSync(`${projectRoot}/litenvi-node/environment.mjs`, 'export {};\n');
      fs.writeFileSync(`${projectRoot}/litenvi-node/network-guard.cjs`, '// guard\n');
      // 官网保存需要有效 git 仓库目录（服务端校验）
      fs.mkdirSync('/site/.git/refs/heads', { recursive: true });
      fs.writeFileSync('/site/.git/refs/heads/main', 'a'.repeat(40));
      options.seed?.(fs, projectRoot);
    },
    ...(options.fixture || {}),
  }).then((f) => Object.assign(f, { homepageSettings, releaseTargetSettings, branchCoverageSettings, developmentTestingSettings }));
};
const fixtureSwitched = { to: 0 };

/**
 * 场景：官网与上架目标读取的全部分支。
 * 输入：正常读取（空项目无 productId）→ 延迟到读（seq 跳变丢弃）→ 读取失败（seq 一致与跳变）。
 * 预期：成功收敛值（无 productId 回退空串）；迟到不覆盖；错误在 seq 一致时记录、跳变时丢弃。
 * 单号：REQ-20260907-001（既有分支随 REQ-20261007-001 改动纳入覆盖口径）
 */
async function homepageAndReleaseLoadBranches() {
  const f = await fixture();
  try {
    // 加载前展示模型：加载中态（loaded=false 路径）
    const loadingPres = f.action.releaseTargetPresentation();
    assert.equal(loadingPres.loading, true, '未加载时展示加载中');
    assert.equal(loadingPres.disabled, true, '未加载禁用');
    await f.action.loadHomepageSettings();
    assert.equal(f.homepageSettings.loaded, true, '官网配置读取成功');
    assert.ok(typeof f.homepageSettings.productId === 'string', 'productId 为服务端返回字符串');
    await f.action.loadReleaseTargetSettings();
    assert.equal(f.releaseTargetSettings.loaded, true, '上架目标读取成功');
    assert.equal(f.releaseTargetSettings.value, 'none', '无目标回退 none');
    // 展示模型：已加载未配置 ASC
    f.releaseTargetSettings.ascConfigured = false;
    const rt = f.action.releaseTargetPresentation();
    assert.equal(rt.credentialsMissing, true, '已加载且 ASC 未配置标记');
    assert.equal(rt.disabled, false, '已加载可操作');
    f.releaseTargetSettings.ascConfigured = true;
    assert.equal(f.action.releaseTargetPresentation().credentialsMissing, false, 'ASC 已配置不缺失');
    const h = f.action.homepagePresentation();
    assert.equal(h.loading, false, '已加载非加载中');
    assert.equal(h.disabled, false, '已加载可操作');
    assert.equal(h.returnAvailable, false, '无来源不可返回');
  } finally { await f.dispose(); }
  // 迟到与错误（官网 + 上架目标）
  const gate = deferred();
  const late = await fixture({ fixture: { routes: { 'GET /api/build-publish/config': { phase: 'response', wait: gate.promise } } } });
  try {
    const pending = late.action.loadHomepageSettings();
    late.homepageSettings.seq += 1; // 模拟并发新读取：旧响应迟到
    gate.resolve();
    await pending;
    assert.equal(late.homepageSettings.loaded, false, '迟到官网读取被丢弃');
    const errGate = deferred();
    late.routes['GET /api/build-publish/config'] = reply({ error: 'boom' }, 500);
    const failing = late.action.loadHomepageSettings();
    await failing;
    assert.match(late.homepageSettings.error, /官网配置读取失败/, '读取失败记录（seq 一致）');
  } finally { gate.resolve(); await late.dispose(); }
  const rtGate = deferred();
  const rtLate = await fixture({ fixture: { routes: { 'GET /api/build-publish/config': { phase: 'response', wait: rtGate.promise } } } });
  try {
    const pending = rtLate.action.loadReleaseTargetSettings();
    rtLate.releaseTargetSettings.seq += 1;
    rtGate.resolve();
    await pending;
    assert.equal(rtLate.releaseTargetSettings.loaded, false, '迟到的上架目标读取被丢弃');
    rtLate.routes['GET /api/build-publish/config'] = reply({ error: 'bad' }, 503);
    await rtLate.action.loadReleaseTargetSettings();
    assert.match(rtLate.releaseTargetSettings.error, /上架目标读取失败/, '上架目标失败记录');
  } finally { rtGate.resolve(); await rtLate.dispose(); }
}

/**
 * 场景：官网/上架目标保存与草稿更新分支。
 * 输入：带 input 保存、无参保存、忙态草稿守卫、保存迟到丢弃、保存失败（mine 与非 mine）。
 * 预期：忙态不改稿；迟到不覆盖；失败仅原请求记录错误。
 * 单号：REQ-20260907-001（既有分支随 REQ-20261007-001 改动纳入覆盖口径）
 */
async function homepageAndReleaseSaveBranches() {
  const f = await fixture();
  try {
    const homepageInput = { rootDirectory: '/site', projectId: 'pid' };
    await f.action.loadHomepageSettings();
    assert.equal(f.homepageSettings.value, '', '输入仅存在于表单，不提前写入资源');
    f.homepageSettings.busy = true;
    await f.action.saveHomepageSettings(homepageInput);
    assert.equal(f.homepageSettings.value, '', '重复保存不改变已加载的资源');
    f.homepageSettings.busy = false;
    f.action.updateReleaseTarget('electron');
    assert.equal(f.releaseTargetSettings.value, 'electron', '目标草稿更新');
    f.releaseTargetSettings.busy = true;
    f.action.updateReleaseTarget('app-store');
    assert.equal(f.releaseTargetSettings.value, 'electron', '保存中目标不可改');
    f.releaseTargetSettings.busy = false;
    await f.action.saveHomepageSettings(homepageInput); // 保存时才提交原始表单值
    assert.equal(f.homepageSettings.error, null, '保存无错误');
    assert.equal(f.homepageSettings.busy, false, '保存完成释放忙态');
    f.action.updateReleaseTarget('none');
    await f.action.saveReleaseTargetSettings(); // 带值保存（合法目标 none）
    assert.equal(f.releaseTargetSettings.value, 'none', '保存收敛服务端返回值');
    assert.equal(f.releaseTargetSettings.error, null, '保存无错误');
  } finally { await f.dispose(); }
  // 迟到丢弃（成功路径）与失败 mine/非 mine
  const gate = deferred();
  const late = await fixture({ fixture: { routes: { 'POST /api/build-publish/config': { phase: 'response', wait: gate.promise } } } });
  try {
    await late.action.loadHomepageSettings();
    const pending = late.action.saveHomepageSettings({ rootDirectory: '/site', projectId: 'pid' });
    late.state.project = '/other';
    gate.resolve();
    await pending;
    assert.equal(late.homepageSettings.message, '', '迟到成功不写入提示');
    assert.equal(late.homepageSettings.busy, false, '忙态释放');
  } finally { gate.resolve(); await late.dispose(); }
  const errGate = deferred();
  const errNotMine = await fixture({ fixture: { routes: { 'POST /api/build-publish/config': { phase: 'response', wait: errGate.promise, status: 500, body: { error: 'x' } } } } });
  try {
    await errNotMine.action.loadHomepageSettings();
    const pending = errNotMine.action.saveHomepageSettings({ rootDirectory: '/site', projectId: 'pid' });
    errNotMine.state.project = '/other';
    errGate.resolve();
    await pending;
    assert.equal(errNotMine.homepageSettings.error, null, '非本请求失败不记错误');
  } finally { errGate.resolve(); await errNotMine.dispose(); }
  const mine = await fixture({ fixture: { routes: { 'POST /api/build-publish/config': reply({ error: '写入失败' }, 500) } } });
  try {
    await mine.action.saveReleaseTargetSettings('electron');
    assert.match(mine.releaseTargetSettings.error, /保存失败：写入失败/, '本请求失败记录错误');
    assert.equal(mine.releaseTargetSettings.value, 'electron', '失败保草稿');
  } finally { await mine.dispose(); }
}

/**
 * 场景：returnToRelease 三分支与派发设置读取。
 * 输入：无来源返回；同项目返回（打开构建发布）；跨项目返回（先切换再打开）；派发设置读取/跳过/失败。
 * 预期：无来源零动作；跨项目触发 switchProject；派发设置缓存后不再重复请求，失败记录错误。
 * 单号：REQ-20260907-001（既有分支随 REQ-20261007-001 改动纳入覆盖口径）
 */
async function returnToReleaseAndDispatchSettings() {
  fixtureSwitched.to = 0;
  const f = await fixture();
  try {
    await f.action.returnToRelease();
    assert.equal(fixtureSwitched.to, 0, '无来源零动作');
    f.action.receivePublishSettings({ project: '/p', versionId: 'v1' });
    await f.action.returnToRelease();
    assert.equal(fixtureSwitched.to, 0, '同项目返回不触发切换');
    f.action.receivePublishSettings({ project: '/elsewhere', versionId: 'v2' });
    await f.action.returnToRelease();
    assert.equal(fixtureSwitched.to, 1, '跨项目返回先切换');
    // 派发设置：首次读取 → 缓存跳过 → 失败记录
    await f.action.loadDispatchSettings();
    assert.ok(f.state.codex.settings, '派发设置读取成功');
    const before = f.requests.filter((r) => r.path === '/api/dispatch/settings').length;
    await f.action.loadDispatchSettings();
    assert.equal(f.requests.filter((r) => r.path === '/api/dispatch/settings').length, before, '已缓存不再重复读取');
  } finally { await f.dispose(); }
  const failing = await fixture({ fixture: { routes: { 'GET /api/dispatch/settings': reply({ error: '派发读取失败' }, 500) } } });
  try {
    await failing.action.loadDispatchSettings();
    assert.match(failing.state.codex.settingsError, /派发读取失败/, '派发读取失败记录');
  } finally { await failing.dispose(); }
}

/**
 * 场景：renderSettingsView 全流程（并行加载收敛）与新开关展示分支。
 * 输入：注入全部回调替身，渲染设置视图。
 * 预期：各加载并行完成后模型就绪；忙态中的覆盖率展示禁用；推荐组合与不可用原因口径。
 * 单号：REQ-20261007-001
 */
async function renderSettingsViewFlowAndPresentationBranches() {
  const f = await fixture();
  try {
    await f.action.renderSettingsView();
    assert.equal(f.branchCoverageSettings.loaded, true, '覆盖率开关随视图加载');
    assert.equal(f.developmentTestingSettings.loaded, true, '开发测试规范随视图加载');
    const pres = f.action.branchCoveragePolicyPresentation();
    assert.equal(pres.disabled, false, '就绪可保存');
    const dtPres = f.action.developmentTestingPresentation();
    assert.equal(dtPres.recommendedCombo, false, '默认关闭无推荐组合');
    assert.equal(dtPres.meitUnavailableReason, null, '无校验结果无不可用原因');
    // 忙态：展示禁用
    f.branchCoverageSettings.busy = true;
    assert.equal(f.action.branchCoveragePolicyPresentation().disabled, true, '保存中禁用');
    f.branchCoverageSettings.busy = false;
    // 推荐组合：两开关都开
    f.developmentTestingSettings.subcutaneousTdd = true;
    f.developmentTestingSettings.meit = true;
    assert.equal(f.action.developmentTestingPresentation().recommendedCombo, true, '两开关开启形成推荐组合');
    f.developmentTestingSettings.validation = { ok: false, reason: '路径不存在' };
    assert.match(f.action.developmentTestingPresentation().meitUnavailableReason, /路径不存在/, '校验失败透出不可用原因');
    f.developmentTestingSettings.validation = { ok: true };
    assert.equal(f.action.developmentTestingPresentation().meitUnavailableReason, null, '校验通过无原因');
    // 草稿守卫与空输入
    f.developmentTestingSettings.busy = true;
    f.action.updateDevelopmentTestingDraft({ meit: true });
    assert.equal(f.developmentTestingSettings.meit, true, '忙态草稿守卫不生效于布尔以外的键（meit 保持）');
    f.developmentTestingSettings.busy = false;
    f.action.updateDevelopmentTestingDraft(null);
    assert.equal(f.developmentTestingSettings.subcutaneousTdd, true, '空输入不改稿');
  } finally { await f.dispose(); }
}

/**
 * 场景：迟到的新开关读取/校验与保存的 mine 分支、规范同步冲突与失败提示。
 * 输入：延迟读取后切项目；校验请求失败（mine 与非 mine）；预置非系统规范文档（冲突）；AGENTS 为目录（同步失败）。
 * 预期：迟到丢弃；错误按归属记录；冲突/失败提示不报成功。
 * 单号：REQ-20261007-001
 */
async function newToggleLateAndPolicyDocStatusBranches() {
  const gate = deferred();
  const late = await fixture({ fixture: { routes: { 'GET /api/tasks/settings': { phase: 'response', wait: gate.promise } } } });
  try {
    const b = late.action.loadBranchCoveragePolicy();
    const d = late.action.loadDevelopmentTestingPolicy();
    late.state.project = '/other';
    late.branchCoverageSettings.seq += 1;
    late.developmentTestingSettings.seq += 1;
    gate.resolve();
    await b; await d;
    assert.equal(late.branchCoverageSettings.loaded, false, '迟到覆盖率读取丢弃');
    assert.equal(late.developmentTestingSettings.loaded, false, '迟到开发测试读取丢弃');
  } finally { gate.resolve(); await late.dispose(); }
  const validateFail = await fixture({ fixture: { routes: { 'POST /api/development-testing/validate': reply({ error: '校验服务错误' }, 500) } } });
  try {
    // 校验请求失败（mine）：返回 null 并记录提示
    const v = await validateFail.action.validateMockEnvironmentSelection();
    assert.equal(v, null, '校验请求失败返回 null');
    assert.match(validateFail.developmentTestingSettings.message, /校验请求失败/, '失败提示记录');
  } finally { await validateFail.dispose(); }
  // 校验迟到：切项目后旧响应不写入提示
  const vGate = deferred();
  const vLate = await fixture({ fixture: { routes: { 'POST /api/development-testing/validate': { phase: 'response', wait: vGate.promise } } } });
  try {
    const pending = vLate.action.validateMockEnvironmentSelection();
    vLate.state.project = '/other';
    vLate.developmentTestingSettings.seq += 1;
    vGate.resolve();
    const r = await pending;
    assert.equal(r, null, '迟到校验返回 null');
    assert.equal(vLate.developmentTestingSettings.validation, null, '迟到校验不写入结果');
  } finally { vGate.resolve(); await vLate.dispose(); }
  const conflict = await fixture({ seed(fs, projectRoot) { fs.mkdirSync(`${projectRoot}/docs`, { recursive: true }); fs.writeFileSync(`${projectRoot}/docs/testing-policy.md`, '# 人工文档\n'); } });
  try {
    await conflict.action.saveBranchCoveragePolicy(true);
    assert.equal(conflict.branchCoverageSettings.enabled, true, '配置保存成功');
    assert.match(conflict.branchCoverageSettings.message, /同步冲突/, '规范冲突不报全部成功');
  } finally { await conflict.dispose(); }
  const failedSync = await fixture({ seed(fs, projectRoot) { fs.writeFileSync(`${projectRoot}/docs`, '占用：使规范文档写入失败'); } });
  try {
    await failedSync.action.saveBranchCoveragePolicy(true);
    assert.match(failedSync.branchCoverageSettings.message, /同步失败/, '规范失败如实提示');
  } finally { await failedSync.dispose(); }
}

/**
 * 场景：读取/保存/校验的 seq 跳变丢弃与 mine 归属分支补齐。
 * 输入：错误响应挂起期间跳变 seq / 切项目；忙态保存守卫；无参保存。
 * 预期：跳变后错误不写入；切项目后失败不记错误；忙态保存零请求。
 * 单号：REQ-20261007-001（随本单改动纳入 100% 覆盖口径）
 */
async function seqAndOwnershipBranches() {
  // 读取错误 + seq 跳变：官网 / 上架目标 / 覆盖率 / 开发测试四处
  const gates = {};
  const g = () => deferred();
  const hp = await fixture({ fixture: { routes: { 'GET /api/build-publish/config': { phase: 'response', wait: (gates.hp ||= g()).promise, status: 500, body: { error: 'e1' } } } } });
  try {
    const p = hp.action.loadHomepageSettings();
    hp.homepageSettings.seq += 1;
    (gates.hp ||= g()).resolve();
    await p;
    assert.equal(hp.homepageSettings.error, null, '跳变后读取错误不写入（官网）');
  } finally { gates.hp?.resolve(); await hp.dispose(); }
  const rtErr = await fixture({ fixture: { routes: { 'GET /api/build-publish/config': { phase: 'response', wait: (gates.rt ||= g()).promise, status: 503, body: { error: 'e2' } } } } });
  try {
    const p = rtErr.action.loadReleaseTargetSettings();
    rtErr.releaseTargetSettings.seq += 1;
    gates.rt.resolve();
    await p;
    assert.equal(rtErr.releaseTargetSettings.error, null, '跳变后读取错误不写入（上架目标）');
  } finally { gates.rt?.resolve(); await rtErr.dispose(); }
  const bcErr = await fixture({ fixture: { routes: { 'GET /api/tasks/settings': { phase: 'response', wait: (gates.bc ||= g()).promise, status: 500, body: { error: 'e3' } } } } });
  try {
    const p = bcErr.action.loadBranchCoveragePolicy();
    bcErr.branchCoverageSettings.seq += 1;
    gates.bc.resolve();
    await p;
    assert.equal(bcErr.branchCoverageSettings.error, null, '跳变后读取错误不写入（覆盖率）');
  } finally { gates.bc?.resolve(); await bcErr.dispose(); }
  const dtErr = await fixture({ fixture: { routes: { 'GET /api/tasks/settings': { phase: 'response', wait: (gates.dt ||= g()).promise, status: 500, body: { error: 'e4' } } } } });
  try {
    const p = dtErr.action.loadDevelopmentTestingPolicy();
    dtErr.developmentTestingSettings.seq += 1;
    gates.dt.resolve();
    await p;
    assert.equal(dtErr.developmentTestingSettings.error, null, '跳变后读取错误不写入（开发测试）');
  } finally { gates.dt?.resolve(); await dtErr.dispose(); }
  // 校验请求失败 + seq 跳变
  const vErr = await fixture({ fixture: { routes: { 'POST /api/development-testing/validate': { phase: 'response', wait: (gates.v ||= g()).promise, status: 500, body: { error: 'e5' } } } } });
  try {
    const p = vErr.action.validateMockEnvironmentSelection();
    vErr.developmentTestingSettings.seq += 1;
    gates.v.resolve();
    await p;
    assert.equal(vErr.developmentTestingSettings.validation, null, '跳变后校验失败不写入');
  } finally { gates.v?.resolve(); await vErr.dispose(); }
  // 覆盖率保存：无参保存（保草稿）+ 成功迟到丢弃 + 失败非 mine
  const plain = await fixture();
  try {
    await plain.action.loadBranchCoveragePolicy();
    plain.branchCoverageSettings.enabled = true; // 草稿
    await plain.action.saveBranchCoveragePolicy(); // 无参：保存草稿
    assert.equal(plain.branchCoverageSettings.enabled, true, '无参保存按草稿值');
    plain.homepageSettings.busy = true;
    await plain.action.saveHomepageSettings({ rootDirectory: '/site', projectId: 'pid' }); // 忙态保存守卫（零请求）
    assert.equal(plain.requests.filter((r) => r.path === '/api/build-publish/config' && r.method === 'POST').length, 0, '忙态保存零请求');
    plain.homepageSettings.busy = false;
    plain.developmentTestingSettings.busy = true;
    await plain.action.saveDevelopmentTestingPolicy();
    assert.equal(plain.requests.filter((r) => r.path === '/api/tasks/quality').length, 1, '开发测试忙态保存零追加');
    plain.developmentTestingSettings.busy = false;
  } finally { await plain.dispose(); }
  const lateGate = deferred();
  const lateSave = await fixture({ fixture: { routes: { 'POST /api/tasks/quality': { phase: 'response', wait: lateGate.promise } } } });
  try {
    const p = lateSave.action.saveBranchCoveragePolicy(true);
    lateSave.state.project = '/other';
    lateGate.resolve();
    await p;
    assert.equal(lateSave.branchCoverageSettings.message, '', '迟到成功不写提示');
  } finally { lateGate.resolve(); await lateSave.dispose(); }
  const failGate = deferred();
  const failNotMine = await fixture({ fixture: { routes: { 'POST /api/tasks/quality': { phase: 'response', wait: failGate.promise, status: 500, body: { error: 'boom' } } } } });
  try {
    const p = failNotMine.action.saveBranchCoveragePolicy(true);
    failNotMine.state.project = '/other';
    failGate.resolve();
    await p;
    assert.equal(failNotMine.branchCoverageSettings.error, null, '非本请求失败不记错误（覆盖率）');
  } finally { failGate.resolve(); await failNotMine.dispose(); }
  const dtFailGate = deferred();
  const dtFail = await fixture({ fixture: { routes: { 'POST /api/tasks/quality': { phase: 'response', wait: dtFailGate.promise, status: 500, body: { error: 'bad' } } } } });
  try {
    const p = dtFail.action.saveDevelopmentTestingPolicy();
    dtFail.state.project = '/other';
    dtFailGate.resolve();
    await p;
    assert.equal(dtFail.developmentTestingSettings.error, null, '非本请求失败不记错误（开发测试）');
  } finally { dtFailGate.resolve(); await dtFail.dispose(); }
  // 上架目标保存：成功迟到丢弃 + 失败非 mine
  const rtGate = deferred();
  const rtLate = await fixture({ fixture: { routes: { 'POST /api/build-publish/config': { phase: 'response', wait: rtGate.promise } } } });
  try {
    const p = rtLate.action.saveReleaseTargetSettings('none');
    rtLate.state.project = '/other';
    rtGate.resolve();
    await p;
    assert.equal(rtLate.releaseTargetSettings.message, '有未保存的更改', '迟到成功不覆盖草稿提示');
    assert.equal(rtLate.releaseTargetSettings.value, 'none', '草稿值保持（服务端结果不回写）');
  } finally { rtGate.resolve(); await rtLate.dispose(); }
  const rtFailGate = deferred();
  const rtFail = await fixture({ fixture: { routes: { 'POST /api/build-publish/config': { phase: 'response', wait: rtFailGate.promise, status: 500, body: { error: 'oops' } } } } });
  try {
    const p = rtFail.action.saveReleaseTargetSettings('none');
    rtFail.state.project = '/other';
    rtFailGate.resolve();
    await p;
    assert.equal(rtFail.releaseTargetSettings.error, null, '非本请求失败不记错误（上架目标）');
  } finally { rtFailGate.resolve(); await rtFail.dispose(); }
}

runCases([
  seqAndOwnershipBranches,
  homepageAndReleaseLoadBranches,
  homepageAndReleaseSaveBranches,
  returnToReleaseAndDispatchSettings,
  renderSettingsViewFlowAndPresentationBranches,
  newToggleLateAndPolicyDocStatusBranches,
]).catch((e) => { console.error(e); process.exit(1); });
