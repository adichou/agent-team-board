// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/settings-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
async function fixture(options = {}) {
    const homepageSettings = { seq: 0, value: ' /site ', productId: 'product', busy: false, loaded: true }, releaseTargetSettings = { seq: 0, value: 'app-store', busy: false, loaded: false };
    const f = await actionFixture({ domain: 'settings', factory: 'createSettingsInteractionActions', state: { project: '/p', codex: {}, tasks: {}, git: {}, layout: {} },
        components: { homepageSettings, releaseTargetSettings, paintSettingsView: () => { }, ...options.components },
        // 种子两件事：磁盘 ref（真实 stat/读取面）+ branch 登记（老链 verifyRequiresBirth 出生日径——BUG-20261031-002 起 verify 按账本出生判定，磁盘 ref 不再隐式出生）
        seed(fs) { fs.mkdirSync('/site/.git/refs/heads', { recursive: true }); fs.writeFileSync('/site/.git/refs/heads/main', 'a'.repeat(40)); },
        setup(env) { env.git.run(['switch', 'main']); env.git.run(['commit', '-m', 'chore: site init', '--', '.gitignore']); }, routes: options.routes || {} });
    return Object.assign(f, { homepageSettings, releaseTargetSettings });
}
/**
 * 场景：官网设置保存失败保留输入，重试成功收敛。
 * 输入：带空白的仓库目录，首个响应为目录不可用，重试返回规范路径。
 * 预期：失败不改输入且释放忙态；重试清错误并采用返回值，提交载荷保留原始输入。
 * 单号：REQ-20261007-001
 */
async function homepageSaveFailureKeepsInputAndRetryConverges() {
  const f=await fixture({routes:{'POST /api/build-publish/config':reply({error:'目录不可用'},400)}});try{
    await f.action.saveHomepageSettings({ rootDirectory: f.homepageSettings.value, projectId: f.homepageSettings.productId });assert.equal(f.homepageSettings.value,' /site ');assert.equal(f.homepageSettings.busy,false);assert.match(f.homepageSettings.error,/目录不可用/);
    delete f.routes['POST /api/build-publish/config'];
    await f.action.saveHomepageSettings({ rootDirectory: f.homepageSettings.value, productId: f.homepageSettings.productId });assert.equal(f.homepageSettings.value,'/site');assert.equal(f.homepageSettings.error,null);assert.deepEqual(f.requests[0].body,{homepageRepoRoot:' /site ',productId:'product'});
  }finally{await f.dispose();}
}
/**
 * 场景：旧官网设置读取不得覆盖新项目草稿。
 * 输入：旧项目读取延迟，期间换项目、增加代号并填写新目录。
 * 预期：新目录不被覆盖，请求绑定原项目。
 * 单号：REQ-20261007-001
 */
async function staleHomepageReadCannotOverwriteNewProject() {
  const gate=deferred(),f=await fixture({routes:{'GET /api/build-publish/config': { phase:'response', wait:gate.promise }}});try{
    const pending=f.action.loadHomepageSettings();f.state.project='/other';f.homepageSettings.value='/other-site';f.homepageSettings.seq++;
    gate.resolve();await pending;assert.equal(f.homepageSettings.value,'/other-site');assert.equal(f.requests[0].query.project,'/p');
  }finally{gate.resolve();await f.dispose();}
}
/**
 * 场景：发布目标保存防重复并保留返回版本上下文。
 * 输入：已有构建版本来源，目标保存延迟，期间再次保存另一目标。
 * 预期：仅一次请求；成功采用目标，释放忙态并保留来源版本。
 * 单号：REQ-20261007-001
 */
async function targetSaveSingleFlightAndReleaseContextPreserved() {
  const gate=deferred(),f=await fixture({routes:{'POST /api/build-publish/config': { phase:'response', wait:gate.promise }}});try{
    f.homepageSettings.source={project:'/p',versionId:'BLD-1'};const pending=f.action.saveReleaseTargetSettings('app-store');await f.action.saveReleaseTargetSettings('none');assert.equal(f.requests.length,1);
    gate.resolve();await pending;assert.equal(f.releaseTargetSettings.value,'app-store');assert.equal(f.releaseTargetSettings.busy,false);assert.equal(f.homepageSettings.source.versionId,'BLD-1');
  }finally{gate.resolve();await f.dispose();}
}

/**
 * 场景：切项目后的保存释放旧忙态但不覆盖新草稿。
 * 输入：旧项目官网保存延迟，期间填写新项目目录，再提交新项目保存。
 * 预期：旧响应丢弃但旧忙态释放；新草稿保留且可再保存，请求分别绑定原、新项目。
 * 单号：REQ-20261007-001
 */
async function saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft() {
  const gate=deferred(), f=await fixture({routes:{'POST /api/build-publish/config': { phase:'response', wait:gate.promise }}});
  try {
    const pending=f.action.saveHomepageSettings({ rootDirectory: f.homepageSettings.value, projectId: f.homepageSettings.productId });
    f.state.project='/q';f.homepageSettings.seq++;f.homepageSettings.value='/q-site';
    gate.resolve();await pending;
    assert.equal(f.homepageSettings.value,'/q-site');
    assert.equal(f.homepageSettings.busy,false,'迟到结果被丢弃后仍应释放该操作的忙态');
    delete f.routes['POST /api/build-publish/config'];
    await f.action.saveHomepageSettings({ rootDirectory: f.homepageSettings.value, projectId: f.homepageSettings.productId });assert.equal(f.requests.length,2);assert.equal(f.requests[1].query.project,'/q');
  } finally {gate.resolve();await f.dispose();}
}

await runCases([saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft,homepageSaveFailureKeepsInputAndRetryConverges,staleHomepageReadCannotOverwriteNewProject,targetSaveSingleFlightAndReleaseContextPreserved]);
