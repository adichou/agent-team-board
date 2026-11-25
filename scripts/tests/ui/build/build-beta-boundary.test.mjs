// App Store 内测边界（发布页「内测」步骤）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：内测处理中修复禁用、altool 上传命令认证参数组装
//（BUG-20260930-004）、凭据缺失前置报错不裸调 altool。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { generateKeyPairSync, verify } from 'node:crypto';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_createMockAppleConnectStore } from '../../lib/mock-apple-connect-store.mjs';

// 仅在此测试进程为Apple适配器绑定外部边界lite门面，生产模块全文保持原样：
// 1) node:https / litenvi-node/lite-http.mjs → 观测包装门面（ASC API 传输层挂闸/观测——
//    生产 release-apple 已直入 lite-http 的 httpsRequest 面）；
// 2) litenvi-node/lite-fs.mjs → Dirent 适配包装（lite-fs 的 readdirSync 现不支持 withFileTypes
//    ——litenvi-node 0.1.0 只回名字数组，release-apple 的 findXcodeProject / 构建目录清理 /
//    隐私清单扫描按 Dirent.isDirectory 过滤；包装层按 statSync 补齐 Dirent 形态，其余 fs 面
//    原样委托同一 lite-fs 单例）。
const f_facade = 'data:text/javascript,' + encodeURIComponent(`
import liteHttp from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-http.mjs'))};
const f_record = (options) => { if (options?.hostname === 'api.appstoreconnect.apple.com') globalThis.__atbAscRequests?.push(options); };
export default { ...liteHttp,
  request(options, ...rest) { f_record(options); return liteHttp.request({ ...options, protocol: 'https:' }, ...rest); },
  httpsRequest(options, ...rest) { f_record(options); return liteHttp.httpsRequest(options, ...rest); },
};`);
const f_apple = new URL('../../../lib/release-apple.mjs', import.meta.url).href;
const f_betaFlow = new URL('../../../lib/beta-flow.mjs', import.meta.url).href;
const f_timerImport = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
const f_fsDirent = 'data:text/javascript,' + encodeURIComponent(`
import liteFs from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-fs.mjs'))};
const readdirSync = (target, options) => {
  const names = liteFs.readdirSync(target);
  if (!options || !options.withFileTypes) return names;
  return names.map((name) => {
    const full = String(target).replace(/\\/+$/, '') + '/' + name;
    let isDirectory = false;
    try { isDirectory = liteFs.statSync(full).isDirectory(); } catch { isDirectory = false; /* 竞态删除按文件 */ }
    return { name, isDirectory: () => isDirectory, isFile: () => !isDirectory };
  });
};
export default new Proxy({}, { get(_t, prop) {
  if (prop === 'readdirSync') return readdirSync;
  const v = liteFs[prop];
  return typeof v === 'function' ? (...args) => v(...args) : v;
} });
`);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (context.parentURL !== ${JSON.stringify(f_apple)}) return next(specifier, context);
  if (specifier === 'node:https' || specifier === 'litenvi-node/lite-http.mjs') return { url: ${JSON.stringify(f_facade)}, shortCircuit: true };
  if (specifier === 'litenvi-node/lite-fs.mjs') return { url: ${JSON.stringify(f_fsDirent)}, shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_betaFlow)}) return { ...result, source: ${JSON.stringify(f_timerImport)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_version = { ...i_VERSION, status: 'merged', version: '1.2.3', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }] };

/**
 * 场景：App Store内测处理中，修复签名能力入口禁用。
 * 输入：【文件】上架目标app-store，失败记录保留uploadId及能力缺口；隔离卷生成测试EC凭据。【界面】正式内测页重试查询旧上传，ASC查询在边界挂起。
 * 预期：真实后端进入processing，显示等待ASC处理，能力缺口可见但修复不可点击；只有一次重试、零能力修复。
 * 单号：REQ-20261031-004；来源build-boundary-completion.mjs#publishAndBetaRulesUseDomainModels。
 */
test('SC-BUILD-BETA-03 内测处理中禁止修复能力', async function test_SC_BUILD_BETA_03_内测处理中禁止修复能力(t) {
  // 输入：【文件】上架目标app-store，失败记录保留uploadId及能力缺口；隔离卷生成测试EC凭据。【界面】正式内测页重试查询旧上传，ASC查询在边界挂起。
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1', capabilityCheck: { state: 'failed', missing: [{ capability: 'PUSH_NOTIFICATIONS', label: '推送通知', fixable: true }] } } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/v1/builds', wait: gate.promise, status: 503, body: { error: '测试查询结束' }, once: true });
  try {
    await f.page.locator('[data-beta-push]').click();
    await expect(f.page.locator('.bld-beta-pane'), "SC-BUILD-BETA-03 内测处理中禁止修复能力：f.page.locator('.bld-beta-pane')").toContainText('等待 ASC 处理');
    await expect(f.page.locator('.bld-beta-fix'), "SC-BUILD-BETA-03 内测处理中禁止修复能力：f.page.locator('.bld-beta-fix')").toContainText('推送通知');
    await expect(f.page.locator('[data-beta-fixcap]'), "SC-BUILD-BETA-03 内测处理中禁止修复能力：f.page.locator('[data-beta-fixcap]')").toBeDisabled();
    assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta.status, 'processing', '真实重试应进入处理状态');
    assert.equal(f.requests('POST', '/api/build/version/beta/push').length, 1, '重试仅发起一次查询旧上传');
    assert.equal(f.requests('POST', '/api/build/version/beta/fix-capabilities').length, 0, '处理中不能修复能力');
  } finally { gate.reject(new Error('测试结束：ASC查询中断')); }
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta.status, { message: "SC-BUILD-BETA-03 内测处理中禁止修复能力：() => JSON.parse(f.environment.fs.readTextFile(t_versionFile(t_VERSION.id))).beta.status" }).toBe('failed');
});

/**
 * 场景：用户从内测页面重新查询 ASC 的已有构建。
 * 输入：【文件】待查询的已上传构建和测试凭据；【服务】模拟 ASC 返回 VALID 或 INVALID；【界面】点击重试。
 * 预期：有效构建进入内测，无效构建显示失败原因，查询携带版本号和构建号。
 * 单号：BUG-20260930-007、REQ-20261031-004。
 */
for (const status of ['VALID', 'INVALID', 'INVALID 默认原因']) {
  // 场景：用户从内测页面重新查询 ASC 的已有构建（循环矩阵逐项）。单号：BUG-20260930-007、REQ-20261031-004。
test(`模拟 ASC 返回 ${status} 后页面展示处理结果`, async function test_build_beta_boundary__模拟_ASC_返回_$_status_后页面展示处理结果(t) {
// 输入：播种既有失败上传与 ASC 配置，按状态矩阵模拟 ASC 返回后查看页面处理结果
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
  } });
  const asc = await i_createMockAppleConnectStore({ builds: [{ id: 'build-1', type: 'builds', releaseVersion: '1.2.3', attributes: { version: '1', processingState: status === 'VALID' ? 'VALID' : 'INVALID', ...(status === 'INVALID' ? { processingError: '测试构建无效' } : {}) } }] });
  t.after(() => asc.close());
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  await expect.poll(() => read().status, { message: "检查当前操作结果：() => read().status" }).toBe(status === 'VALID' ? 'testing' : 'failed');
  if (status === 'VALID') await expect.poll(() => read().infoSync?.state, { message: "检查当前操作结果：() => read().infoSync?.state" }).toBe('missing');
  if (status !== 'VALID') await expect(f.page.locator('.bld-beta-pane'), "检查当前操作结果：f.page.locator('.bld-beta-pane')").toContainText(status === 'INVALID' ? '测试构建无效' : 'Apple 处理失败');
  const call = asc.calls().find(entry => entry.path === '/v1/builds');
  assert.ok(call, '应查询模拟 ASC 构建');
  const query = new URLSearchParams(call.query);
  assert.equal(query.get('filter[preReleaseVersion.version]'), '1.2.3', '查询应限定版本');
  assert.equal(query.get('filter[version]'), '1', '查询应限定构建号');
  assert.equal(call.headers.host, 'api.appstoreconnect.apple.com', '模拟服务应收到 ASC 的 Host');
  assert.match(call.headers.authorization, /^Bearer /, '查询应携带凭据');
});
}

/**
 * 场景：ASC 尚未提供可用的构建处理结果，随后处理完成。
 * 输入：【服务】处理中、未知状态、缺失状态、空列表或 401；【界面】重新查询；【时钟】推进轮询。
 * 预期：先维持处理中，后续 VALID 后进入内测，既有上传不重复上传。
 * 单号：BUG-20260930-007、REQ-20261031-004。
 */
for (const scenario of ['处理中', '未知状态', '缺失状态', '空列表', '401']) {
  // 场景：ASC 尚未提供可用的构建处理结果，随后处理完成（循环矩阵逐项）。单号：BUG-20260930-007、REQ-20261031-004。
test(`ASC ${scenario}后继续轮询并进入内测`, async function test_build_beta_boundary__ASC_$_scenario_后继续轮询并进入内测(t) {
// 输入：liteTimer 定格时钟，播种失败上传与 ASC 配置，按场景矩阵模拟 ASC 返回并推进轮询
  liteTimer.t_mock({ now: '2026-10-08T04:00:00Z' });
  t.after(() => liteTimer.t_unmock());
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
  } });
  const resource = attributes => ({ id: 'build-1', type: 'builds', releaseVersion: '1.2.3', attributes: { version: '1', ...attributes } });
  const initial = scenario === '处理中' ? { processingState: 'PROCESSING' } : scenario === '未知状态' ? { processingState: 'SOME_FUTURE_STATE' } : scenario === '401' ? { processingState: 'VALID' } : {};
  const asc = await i_createMockAppleConnectStore({ builds: scenario === '空列表' ? [] : [resource(initial)] });
  t.after(() => asc.close());
  if (scenario === '401') liteServer.t_inject({ method: 'GET', path: '/v1/builds', status: 401, once: true });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  await f.page.locator('[data-beta-push]').click();
  await expect.poll(() => asc.calls().filter(call => call.path === '/v1/builds').length, { message: "检查当前操作结果：() => asc.calls().filter(call => call.path === '/v1/builds').length" }).toBe(1);
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  await expect.poll(() => read().status, { message: "检查当前操作结果：() => read().status" }).toBe('processing');
  await expect(f.page.locator('.bld-beta-pane'), "检查当前操作结果：f.page.locator('.bld-beta-pane')").toContainText('等待 ASC 处理');
  asc.setBuilds([resource({ processingState: 'VALID' })]);
  await liteTimer.t_advanceMs(2_000);
  await expect.poll(() => read().status, { message: "检查当前操作结果：() => read().status" }).toBe('testing');
  await expect.poll(() => read().infoSync?.state, { message: "检查当前操作结果：() => read().infoSync?.state" }).toBe('missing');
  assert.equal(asc.calls().filter(call => call.path === '/v1/builds').length, 2, '应先查询一次再轮询一次');
  assert.equal(liteChildProcess.t_calls().filter(call => call.command === 'xcrun').length, 0, '已有上传不能重复上传');
});
}

/**
 * 场景：内测构建处理完成后自动同步当前版本的测试说明。
 * 输入：【文件】1.2.3 更新日志及测试凭据；【服务】模拟 ASC 的本地化资源存在或不存在；【界面】重试查询构建。
 * 预期：没有资源时创建，有资源时更新，ASC 中的说明与更新日志一致。
 * 单号：BUG-20260930-009、REQ-20261031-004。
 */
for (const existing of [false, true]) {
  // 场景：内测构建处理完成后自动同步当前版本的测试说明（循环矩阵逐项）。单号：BUG-20260930-009、REQ-20261031-004。
test(`内测完成后${existing ? '更新' : '创建'} ASC 测试说明`, async function test_build_beta_boundary__内测完成后$_existing_更新_创建_ASC_测试说明(t) {
// 输入：播种失败上传、ASC 配置与 CHANGELOG，按既有/新建矩阵推送内测完成
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
    fs.writeFileSync('/mock/project/CHANGELOG.md', '# 更新日志\n\n## 1.2.3\n\n- 新增内测功能\n');
  } });
  const asc = await i_createMockAppleConnectStore({ builds: [{ id: 'build-1', type: 'builds', releaseVersion: '1.2.3', attributes: { version: '1', processingState: 'VALID' } }], localizations: existing ? [{ id: 'loc-1', type: 'betaBuildLocalizations', buildId: 'build-1', attributes: { locale: 'zh-Hans', whatsNew: '旧内容' } }] : [] });
  t.after(() => asc.close());
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  await f.page.locator('[data-beta-push]').click();
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta.infoSync?.state, { message: "检查当前操作结果：() => JSON.parse(f.environment.fs.readTextFile(t_versionFile(t_VERSION.id))).beta.infoSync?.state" }).toBe('synced');
  // REQ-20261001-002：更新说明发送 ASC 前转换为纯文本——列表标记去除后写入（原断言为 '- 新增内测功能'）。
  assert.equal(asc.localizations()[0].attributes.whatsNew, '新增内测功能', 'ASC 测试说明应为转换后纯文本（来自更新日志）');
  const writes = asc.calls().filter(call => call.method === 'POST' || call.method === 'PATCH');
  assert.equal(writes.length, 1, '应只写入一次本地化资源');
  assert.equal(writes[0].method, existing ? 'PATCH' : 'POST', '应按资源是否存在选择更新或创建');
  assert.equal(writes[0].path, existing ? '/v1/betaBuildLocalizations/loc-1' : '/v1/betaBuildLocalizations', '应使用正确的 ASC 资源路径');
  if (!existing) {
    assert.equal(writes[0].body.data.attributes.locale, 'zh-Hans', '中文更新日志应使用中文 locale');
    assert.equal(writes[0].body.data.relationships.build.data.id, 'build-1', '创建时应关联对应构建');
  }
  assert.ok(!asc.calls().some(call => call.path.includes('/betaBuildDetails')), '不能使用旧的错误端点');
});
}

/**
 * 场景：ASC 写入测试说明遇到暂时故障或鉴权拒绝。
 * 输入：【文件】已上传的构建及更新日志；【服务】构建有效，本地化写入返回一次或持续 503，或返回 403；【界面】重试查询；【时钟】推进重试间隔。
 * 预期：暂时故障自动重试，恢复后同步成功；持续故障达到上限后失败；403 直接失败且不继续写入。
 * 单号：BUG-20260930-009、REQ-20261031-004。
 */
for (const mode of ['恢复', '耗尽', '拒绝']) {
  // 场景：ASC 写入测试说明遇到暂时故障或鉴权拒绝（循环矩阵逐项）。单号：BUG-20260930-009、REQ-20261031-004。
test(`ASC 测试说明写入${mode}时的自动重试`, async function test_build_beta_boundary__ASC_测试说明写入$_mode_时的自动重试(t) {
// 输入：liteTimer 定格时钟，播种 ASC 配置，按写入模式矩阵模拟说明写入失败重试
  liteTimer.t_mock({ now: '2026-10-08T04:00:00Z' });
  t.after(() => liteTimer.t_unmock());
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
    fs.writeFileSync('/mock/project/CHANGELOG.md', '## 1.2.3\n\n- 测试说明\n');
  } });
  const asc = await i_createMockAppleConnectStore({ builds: [{ id: 'build-1', type: 'builds', releaseVersion: '1.2.3', attributes: { version: '1', processingState: 'VALID' } }] });
  t.after(() => asc.close());
  const removeFault = await f.environment.http.injectFault({ method: 'POST', path: '/v1/betaBuildLocalizations', status: mode === '拒绝' ? 403 : 503, body: { error: '模拟写入失败' }, ...(mode === '恢复' ? { once: true } : {}) });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  if (mode === '拒绝') {
    await expect.poll(() => read().infoSync?.state, { message: "检查当前操作结果：() => read().infoSync?.state" }).toBe('failed');
    assert.match(read().infoSync.error, /403/, '权限错误应保留 ASC 状态码');
    await liteTimer.t_advanceMs(180_000);
    assert.equal(read().infoSync.state, 'failed', '权限错误不应自动重试');
    assert.equal(asc.localizations().length, 0, '拒绝期间不能产生测试说明');
    await f.page.reload();
    await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    await f.page.locator('[data-step="docs"]').click();
    await f.page.locator('[data-step="beta"]').click();
    await expect(f.page.locator('.bld-beta-sync'), "检查当前操作结果：f.page.locator('.bld-beta-sync')").toContainText('自动同步未完成');
    await f.page.locator('#btnLang').click();
    await expect(f.page.locator('[data-beta-wn-retry]'), "检查当前操作结果：f.page.locator('[data-beta-wn-retry]')").toHaveText('Retry sync');
    await f.page.locator('#btnLang').click();
    removeFault();
    await f.page.locator('[data-beta-wn-retry]').click();
    await expect.poll(() => read().infoSync?.state, { message: "检查当前操作结果：() => read().infoSync?.state" }).toBe('synced');
    // REQ-20261001-002：更新说明发送 ASC 前转换为纯文本（原断言为 '- 测试说明'）。
    assert.equal(asc.localizations()[0].attributes.whatsNew, '测试说明', '人工重试应写入转换后测试说明');
  } else {
    for (let attempt = 2; attempt <= (mode === '恢复' ? 2 : 6); attempt++) {
      await expect.poll(() => read().infoSync?.retry?.attempt, { message: "检查当前操作结果：() => read().infoSync?.retry?.attempt" }).toBe(attempt);
      assert.equal(read().status, 'testing', '说明同步重试期间构建保持内测中');
      if (mode === '耗尽' && attempt === 2) {
        await f.page.reload();
        await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
        await f.page.locator('[data-step="docs"]').click();
        await f.page.locator('[data-step="beta"]').click();
        await expect(f.page.locator('.bld-beta-sync'), "检查当前操作结果：f.page.locator('.bld-beta-sync')").toContainText('自动同步重试中（第 2/6 次）');
        await f.page.locator('#btnLang').click();
        await expect(f.page.locator('.bld-beta-sync'), "检查当前操作结果：f.page.locator('.bld-beta-sync')").toContainText('retrying (attempt 2/6)');
        await f.page.locator('#btnLang').click();
      }
      await liteTimer.t_advanceMs(30_000);
    }
    await expect.poll(() => read().infoSync?.state, { message: "检查当前操作结果：() => read().infoSync?.state" }).toBe(mode === '恢复' ? 'synced' : 'failed');
    // REQ-20261001-002：更新说明发送 ASC 前转换为纯文本（原断言为 '- 测试说明'）。
    if (mode === '恢复') assert.equal(asc.localizations()[0].attributes.whatsNew, '测试说明', '故障恢复后应实际写入转换后说明');
    else assert.match(read().infoSync.error, /503/, '重试耗尽应保留最后错误');
  }
  if (mode === '耗尽') assert.equal(asc.localizations().length, 0, '持续失败不应产生测试说明');
});
}

/**
 * 场景：构建刚处理成功，ASC 索引尚未同步时自动补写测试说明。
 * 输入：【文件】版本更新日志；【服务】构建查询先有效、同步时不可见、下一次可见；【界面】查询已有构建；【时钟】推进重试间隔。
 * 预期：短暂不可见期间保持重试状态，重新可见后自动创建说明。
 * 单号：BUG-20260930-009、REQ-20261031-004。
 */
test('ASC 构建暂不可见后自动补写测试说明', async function test_ASC_构建暂不可见后自动补写测试说明(t) {
  // 输入：【文件】版本更新日志；【服务】构建查询先有效、同步时不可见、下一次可见；【界面】查询已有构建；【时钟】推进重试间隔。
  liteTimer.t_mock({ now: '2026-10-08T04:00:00Z' });
  t.after(() => liteTimer.t_unmock());
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
    fs.writeFileSync('/mock/project/CHANGELOG.md', '## 1.2.3\n\n- 等待索引\n');
  } });
  const build = { id: 'build-1', type: 'builds', releaseVersion: '1.2.3', attributes: { version: '1', processingState: 'VALID' } };
  const asc = await i_createMockAppleConnectStore({ builds: [build], buildResponses: [[build], [], [build]] });
  t.after(() => asc.close());
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  await expect.poll(() => read().infoSync?.retry?.attempt, { message: "ASC 构建暂不可见后自动补写测试说明：() => read().infoSync?.retry?.attempt" }).toBe(2);
  assert.match(read().infoSync.retry.lastError, /未在 ASC 查到构建/, '等待时应保留不可见原因');
  await liteTimer.t_advanceMs(30_000);
  await expect.poll(() => read().infoSync?.state, { message: "ASC 构建暂不可见后自动补写测试说明：() => read().infoSync?.state" }).toBe('synced');
  // REQ-20261001-002：更新说明发送 ASC 前转换为纯文本（原断言为 '- 等待索引'）。
  assert.equal(asc.localizations()[0].attributes.whatsNew, '等待索引', '索引恢复后应写入转换后真实说明');
  assert.equal(asc.calls().filter(call => call.path === '/v1/builds').length, 3, '应经历初次确认、不可见和重试');
});

// 假 Apple 工具链：xcodebuild -version 回版本（可配置文本 / 可配置失败）、-exportArchive 产出
// .ipa、其余（archive）静默成功；xcrun 静默成功（可配置失败模拟上传失败）。命令调用与参数
// 统一经 liteChildProcess.t_calls() 账本断言。缺省行为与既有 BETA-03/04/05 用例口径一致。
// capture：导出的 ExportOptions 内容捕获器（数组）——上传成功后本次构建临时目录即被清理，
// plist 内容只能在工具链回调内（清理前）读取；lite 卷目录 mtime 恒 0，内容核对以捕获为准。
function f_defineFakeAppleToolchain({ versionText = 'Xcode 16.2\nBuild version 16C5032a\n', versionFails = false, uploadFails = false, capture = null } = {}) {
  mgr.t_defineUserCommand('xcodebuild', {
    i_run(argv, ctx, proc) {
      if (argv.includes('-version')) {
        if (versionFails) { proc.emit('exit', 1, null); proc.emit('close', 1, null); return; }
        proc.stdout.write(versionText);
      } else if (argv.includes('-exportArchive')) {
        const ipaDir = argv[argv.indexOf('-exportPath') + 1];
        liteFs.mkdirSync(ipaDir, { recursive: true });
        liteFs.writeFileSync(path.join(ipaDir, 'DemoApp.ipa'), 'PK-fake-ipa');
        if (capture) {
          const eop = argv[argv.indexOf('-exportOptionsPlist') + 1];
          let plist = null;
          try { plist = liteFs.readFileSync(eop, 'utf8'); } catch { plist = null; /* 生成失败时如实带 null */ }
          capture.push({ argv, eop, plist });
        }
      }
      proc.emit('exit', 0, null); proc.emit('close', 0, null);
    },
  });
  mgr.t_defineUserCommand('xcrun', {
    i_run(argv, ctx, proc) {
      if (uploadFails) {
        proc.stderr.write('altool: 上传失败（模拟）\n');
        proc.emit('exit', 1, null); proc.emit('close', 1, null);
        return;
      }
      proc.emit('exit', 0, null); proc.emit('close', 0, null);
    },
  });
  liteFs.chmodSync('/mock/bin/xcodebuild', 0o755);
  liteFs.chmodSync('/mock/bin/xcrun', 0o755);
}

// 最小可解析 pbxproj：单 iOS app target（Release 配置带 Bundle ID 与开发团队，无能力类 entitlements
// ——签名能力预检直通，不触 ASC）。GUID 均为 24 位十六进制（parsePbxprojTargets 的条目识别口径）。
// 缺省输出与既有 BETA-03/04/05 用例口径逐字一致；按需派生缺团队 / 缺签名风格 / Debug 带团队变体
//（req-20260930-001 C1/C2/C3 的页面化夹具）。
function f_pbxprojText({ releaseTeam = 'TEAM1234', releaseStyle = 'Automatic', debugTeam = null, debugStyle = null } = {}) {
  const opt = (k, v) => (v == null ? [] : [`\t\t\t\t${k} = ${v};`]);
  return [
    '// !$*UTF8*$!',
    '{',
    '/* Begin PBXNativeTarget section */',
    '\tAAAABBBBCCCCDDDDEEEE9999 /* DemoApp */ = {',
    '\t\tisa = PBXNativeTarget;',
    '\t\tbuildConfigurationList = AAAABBBBCCCCDDDDEEEEFFFF /* Build configuration list for PBXNativeTarget "DemoApp" */;',
    '\t\tname = DemoApp;',
    '\t\tproductType = "com.apple.product-type.application";',
    '\t};',
    '/* End PBXNativeTarget section */',
    '/* Begin XCBuildConfiguration section */',
    '\tAAAABBBBCCCCDDDDEEEE0001 /* Debug */ = {',
    '\t\tisa = XCBuildConfiguration;',
    '\t\tbuildSettings = {',
    '\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.example.demo;',
    '\t\t\tSDKROOT = iphoneos;',
    ...opt('DEVELOPMENT_TEAM', debugTeam),
    ...opt('CODE_SIGN_STYLE', debugStyle),
    '\t\t\tname = Debug;',
    '\t\t};',
    '\t\tname = Debug;',
    '\t};',
    '\tAAAABBBBCCCCDDDDEEEE0002 /* Release */ = {',
    '\t\tisa = XCBuildConfiguration;',
    '\t\tbuildSettings = {',
    '\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.example.demo;',
    '\t\t\tSDKROOT = iphoneos;',
    ...opt('DEVELOPMENT_TEAM', releaseTeam),
    ...opt('CODE_SIGN_STYLE', releaseStyle),
    '\t\t\tname = Release;',
    '\t\t};',
    '\t\tname = Release;',
    '\t};',
    '/* End XCBuildConfiguration section */',
    '/* Begin XCConfigurationList section */',
    '\tAAAABBBBCCCCDDDDEEEEFFFF /* Build configuration list for PBXNativeTarget "DemoApp" */ = {',
    '\t\tisa = XCConfigurationList;',
    '\t\tbuildConfigurations = (',
    '\t\t\tAAAABBBBCCCCDDDDEEEE0001 /* Debug */,',
    '\t\t\tAAAABBBBCCCCDDDDEEEE0002 /* Release */,',
    '\t\t);',
    '\t};',
    '/* End XCConfigurationList section */',
    '}',
  ].join('\n');
}
const f_PBXPROJ = f_pbxprojText();
const f_MULTI_PBXPROJ = f_PBXPROJ
  .replace('/* Begin PBXNativeTarget section */', `/* Begin PBXNativeTarget section */
    111122223333444455556666 /* DemoExtension */ = {
      isa = PBXNativeTarget;
      buildConfigurationList = 111122223333444455557777 /* Build configuration list for PBXNativeTarget "DemoExtension" */;
      name = DemoExtension;
      productType = "com.apple.product-type.app-extension";
    };`)
  .replace('/* Begin XCBuildConfiguration section */', `/* Begin XCBuildConfiguration section */
    111122223333444455558888 /* Release */ = {
      isa = XCBuildConfiguration;
      buildSettings = {
        PRODUCT_BUNDLE_IDENTIFIER = com.example.extension;
        DEVELOPMENT_TEAM = TEAM1234;
        SDKROOT = iphoneos;
      };
      name = Release;
    };`)
  .replace('/* Begin XCConfigurationList section */', `/* Begin XCConfigurationList section */
    111122223333444455557777 /* Build configuration list for PBXNativeTarget "DemoExtension" */ = {
      isa = XCConfigurationList;
      buildConfigurations = (
        111122223333444455558888 /* Release */,
      );
    };`);
const f_PBXPROJ_NO_TEAM = f_pbxprojText({ releaseTeam: null });
const f_PBXPROJ_NO_STYLE = f_pbxprojText({ releaseStyle: null });
const f_PBXPROJ_DEBUG_TEAM = f_pbxprojText({ debugTeam: 'DEBUGTEAM01', debugStyle: 'Manual' });

/**
 * 场景：凭据就绪的内测推送组装 altool 上传命令——显式带 --api-key/--api-issuer 认证参数与
 * ipa 路径，不显式传 key 文件路径（由 altool 标准目录自动发现）。
 * 输入：【文件】已合并版本（版本计划 1.2.3）、上架目标 app-store、ASC 凭据配置、最小 pbxproj 工程；
 * 【命令】假 xcodebuild/xcrun 工具链；ASC 处理查询挂闸（避免后台轮询穿透用例）。
 * 预期：恰好一次 xcrun altool 上传（--upload-app -f <ipa> --type ios --api-key --api-issuer 成对带值，
 * 无 AuthKey/.p8 路径）；版本进入 processing 且 uploadId 为 ipa: 标识。
 * 单号 REQ-20261031-004；BUG-20260930-002、BUG-20260930-003、BUG-20260930-004、BUG-20260930-005。
 */
test('SC-BUILD-BETA-04 上传命令显式携带 ASC 认证参数', async function test_SC_BUILD_BETA_04_上传命令显式携带_ASC_认证参数(t) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  globalThis.__atbAscRequests = [];
  t.after(() => { delete globalThis.__atbAscRequests; });
  const f = await i_openBuild(t, { versions: [{ ...f_version }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
    fs.mkdirSync('/mock/project/DemoApp.xcodeproj', { recursive: true });
    fs.writeFileSync('/mock/project/DemoApp.xcodeproj/project.pbxproj', f_MULTI_PBXPROJ);
  }, setup() { f_defineFakeAppleToolchain(); } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/v1/builds', wait: gate.promise, status: 503, body: { error: '测试结束' }, once: true });
  const versionRecord = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  try {
    // 输入：点击推送 TestFlight
    await f.page.locator('[data-beta-push]').click();
    // 预期 1：构建后恰好一次 xcrun altool 上传，整组参数次序稳定：--upload-app/-f <ipa>/
    // --type ios/--api-key/--api-issuer 成对带值，无 key 文件路径（altool 标准目录自动发现）
    await expect.poll(() => liteChildProcess.t_calls().filter(r => r.command === 'xcrun').length, { timeout: 20_000 , message: "构建后恰好一次 xcrun altool 上传，整组参数次序稳定：--upload-app/-f <ipa>/：() => liteChildProcess.t_calls().filter(r => r.command === 'xcrun').length"}).toBe(1);
    const args = liteChildProcess.t_calls().find(r => r.command === 'xcrun').args;
    const ipa = args[args.indexOf('-f') + 1];
    assert.ok(ipa.endsWith('DemoApp.ipa'), `ipa 路径进命令：${ipa}`);
    assert.deepEqual(args, ['altool', '--upload-app', '-f', ipa, '--type', 'ios', '--api-key', 'TESTKEY', '--api-issuer', 'test-issuer'], 'altool 参数次序与认证参数对');
    // 预期 2：版本进入 processing，uploadId 为 ipa: 标识、sku 取自工程 Bundle ID
    await expect.poll(() => versionRecord().beta.status, { message: "版本进入 processing，uploadId 为 ipa: 标识、sku 取自工程 Bundle ID：() => versionRecord().beta.status" }).toBe('processing');
    assert.ok(String(versionRecord().beta.uploadId).startsWith('ipa:'), `uploadId 为 ipa: 标识：${versionRecord().beta.uploadId}`);
    assert.equal(versionRecord().beta.sku, 'com.example.demo', '上传命令显式携带 ASC 认证参数');
    const archive = liteChildProcess.t_calls().find(r => r.command === 'xcodebuild' && r.args.includes('archive'));
    assert.equal(archive.args[archive.args.indexOf('-project') + 1], '/mock/project/DemoApp.xcodeproj', '构建参数应使用工程目录');
    assert.equal(f.requests('POST', '/api/build/version/beta/push').length, 1, '一次推送仅一次上传请求');
    await expect.poll(() => globalThis.__atbAscRequests.length, { message: "版本进入 processing，uploadId 为 ipa: 标识、sku 取自工程 Bundle ID：() => globalThis.__atbAscRequests.length" }).toBeGreaterThan(0);
    const authorization = globalThis.__atbAscRequests[0].headers.Authorization;
    assert.match(authorization, /^Bearer /, 'ASC 查询应携带 Bearer JWT');
    const [header, payload, signature] = authorization.slice(7).split('.');
    assert.equal(JSON.parse(Buffer.from(header, 'base64url')).kid, 'TESTKEY', 'JWT 头应使用配置的 key ID');
    assert.equal(JSON.parse(Buffer.from(payload, 'base64url')).iss, 'test-issuer', 'JWT 载荷应使用配置的 issuer ID');
    assert.equal(Buffer.from(signature, 'base64url').length, 64, 'ES256 签名应使用 64 字节 JWS 格式');
    assert.equal(verify('sha256', Buffer.from(`${header}.${payload}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), true, '应能使用公钥验证 JWT 签名');
  } finally { gate.reject(new Error('测试结束：ASC查询中断')); }
  await expect.poll(() => versionRecord().beta.status, { message: "版本进入 processing，uploadId 为 ipa: 标识、sku 取自工程 Bundle ID：() => versionRecord().beta.status" }).toBe('failed');
});

/**
 * 场景：用户重新查询已上传的内测构建，ASC 凭据采用不同兼容格式。
 * 输入：【文件】内联私钥、绝对路径私钥或下划线字段加相对路径；【界面】重新推送查询。
 * 预期：每种凭据均生成可验证的 ASC JWT，并在内存网络边界发出查询。
 * 单号：BUG-20260930-005、REQ-20261031-004。
 */
test('内测查询兼容不同 ASC 凭据格式', async function test_内测查询兼容不同_ASC_凭据格式(t) {
  // 输入：【文件】内联私钥、绝对路径私钥或下划线字段加相对路径；【界面】重新推送查询。
  t.after(() => { delete globalThis.__atbAscRequests; });
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const configDir = `${os.homedir()}/.appstoreconnect`;
  const configs = [
    { keyId: 'TESTKEY', issuerId: 'test-issuer', key: pem },
    { keyId: 'TESTKEY', issuerId: 'test-issuer', keyFile: `${configDir}/AuthKey.p8` },
    { key_id: 'TESTKEY', issuer_id: 'test-issuer', key_path: 'AuthKey.p8' },
  ];
  for (const config of configs) {
    globalThis.__atbAscRequests = [];
    const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } }], seed(fs) {
      fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
      fs.writeFileSync(`${configDir}/config.json`, JSON.stringify(config));
      fs.writeFileSync(`${configDir}/AuthKey.p8`, pem);
    } });
    await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    await f.page.locator('[data-step="docs"]').click();
    await f.page.locator('[data-step="beta"]').click();
    const gate = Promise.withResolvers();
    await f.environment.http.injectFault({ method: 'GET', path: '/v1/builds', wait: gate.promise, status: 503, body: { error: '测试结束' }, once: true });
    try {
      await f.page.locator('[data-beta-push]').click();
      await expect.poll(() => globalThis.__atbAscRequests.length, { message: "内测查询兼容不同 ASC 凭据格式：() => globalThis.__atbAscRequests.length" }).toBeGreaterThan(0);
      const authorization = globalThis.__atbAscRequests[0].headers.Authorization;
      const [header, payload, signature] = authorization.slice(7).split('.');
      assert.equal(JSON.parse(Buffer.from(header, 'base64url')).kid, 'TESTKEY', 'JWT 应携带凭据的 key ID');
      assert.equal(JSON.parse(Buffer.from(payload, 'base64url')).iss, 'test-issuer', 'JWT 应携带凭据的 issuer ID');
      assert.ok(verify('sha256', Buffer.from(`${header}.${payload}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), '凭据生成的 JWT 签名应有效');
    } finally { gate.reject(new Error('测试结束：ASC查询中断')); }
    await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta.status, { message: "内测查询兼容不同 ASC 凭据格式：() => JSON.parse(f.environment.fs.readTextFile(t_versionFile(t_VERSION.id))).beta.status" }).toBe('failed');
  }
  delete globalThis.__atbAscRequests;
});

/**
 * 场景：ASC 凭据缺失（config.json 不存在 / 字段不全 / 解析失败）时内测推送前置报错，
 * 不裸调 altool（零 xcodebuild/xcrun 调用）。
 * 输入：【文件】三种凭据缺失形态逐一推送（其余铺设同上传用例）。
 * 预期：内测面板显示「ASC 凭据未配置」报错；工具链零调用。
 * 单号 REQ-20261031-004；单号 BUG-20260930-004（来源 bug-altool-auth-20260930-004.test.mjs#B3）。
 */
test('SC-BUILD-BETA-05 凭据缺失前置报错且不裸调 altool', async function test_SC_BUILD_BETA_05_凭据缺失前置报错且不裸调_altool(t) {
  const configs = [
    ['config.json 不存在', null],
    ['字段不全（有 keyId 无 issuer/私钥）', JSON.stringify({ keyId: 'KID-ONLY' })],
    ['JSON 解析失败', '{oops'],
  ];
  for (const [label, content] of configs) {
    const f = await i_openBuild(t, { versions: [{ ...f_version }], seed(fs) {
      fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
      if (content !== null) fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, content);
      fs.mkdirSync('/mock/project/DemoApp.xcodeproj', { recursive: true });
      fs.writeFileSync('/mock/project/DemoApp.xcodeproj/project.pbxproj', f_PBXPROJ);
    } });
    await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    await f.page.locator('[data-step="docs"]').click();
    await f.page.locator('[data-step="beta"]').click();
    // 输入：${label} 形态下点击推送
    await f.page.locator('[data-beta-push]').click();
    // 预期 1：面板前置报「ASC 凭据未配置」
    await expect(f.page.locator('.bld-beta-pane'), "面板前置报「ASC 凭据未配置」：f.page.locator('.bld-beta-pane')").toContainText('ASC 凭据未配置');
    // 预期 2：不裸调 altool（零工具链调用）
    assert.equal(liteChildProcess.t_calls().filter(r => r.command === 'xcrun' || r.command === 'xcodebuild').length, 0, `${label}：凭据缺失不得调用工具链`);
  }
});

// ---------- req-20260930-001 ExportOptions 页面链路（C1-C7）共享装配 ----------

// 就绪世界：已合并版本 + 上架目标 app-store + ASC 凭据 + 可配置 pbxproj / 显式 plist / 假工具链。
// 返回夹具额外挂 exportCaptures（假工具链捕获的导出事件，见 defineFakeAppleToolchain）。
async function f_openBetaPage(t, { pbxproj = f_PBXPROJ, toolchain = {}, explicitPlist = null, seedExtra = () => {} } = {}) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const exportCaptures = [];
  const f = await i_openBuild(t, { versions: [{ ...f_version }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
    if (pbxproj) {
      fs.mkdirSync('/mock/project/DemoApp.xcodeproj', { recursive: true });
      fs.writeFileSync('/mock/project/DemoApp.xcodeproj/project.pbxproj', pbxproj);
    }
    if (explicitPlist) fs.writeFileSync('/mock/project/ExportOptions.plist', explicitPlist);
    seedExtra(fs);
  }, setup() { f_defineFakeAppleToolchain({ ...toolchain, capture: exportCaptures }); } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  return { ...f, exportCaptures };
}

// 私有：推送并等待上传后的 ASC 查询阶段，再交还闸门；调用方中断查询后须等待失败落账。
async function f_pushWithGate(f) {
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/v1/builds', wait: gate.promise, status: 503, body: { error: '测试结束' }, once: true });
  await f.page.locator('[data-beta-push]').click();
  await f.page.getByRole('button', { name: '等待 ASC 处理…', exact: true }).waitFor({ state: 'visible' });
  return gate;
}

const f_recordOf = (f) => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
const f_exportArchiveCalls = () => liteChildProcess.t_calls().filter(r => r.command === 'xcodebuild' && r.args.includes('-exportArchive'));
const f_plistPathOf = (call) => call.args[call.args.indexOf('-exportOptionsPlist') + 1];

/** 场景：beta 推送缺省自动生成 ExportOptions——export 命令引用构建临时目录内生成的 plist
 *（与 xcarchive 同目录、atb-release-xc-beta-* 命名、不进使用方项目），内容五键
 *（method=app-store-connect / signingStyle=automatic / teamID 取 Release 配置 / uploadSymbols=true /
 * destination=export）；上传成功后本次构建临时目录清理，项目根零新增。生成内容经假工具链
 * 捕获（成功即清理，事后无从读盘）。
 * 单号 REQ-20260930-001（来源 req-20260930-001.test.mjs）。场景映射 C2/C4/C6。 */
test('SC-BUILD-BETA-06 缺省 ExportOptions 生成与成功清理', async function test_SC_BUILD_BETA_06_缺省_ExportOptions_生成与成功清理(t) {
  // 输入：打开发布页后经推送闸门触发缺省 ExportOptions 构建（成功路径）
  const f = await f_openBetaPage(t);
  const gate = await f_pushWithGate(f);
  try {
    // 预期 1：export 命令引用自动生成的 plist（beta 临时目录、与 xcarchive 同目录、不进项目）
    await expect.poll(() => f.exportCaptures.length, { timeout: 20_000 , message: "export 命令引用自动生成的 plist（beta 临时目录、与 xcarchive 同目录、不进项目）：() => f.exportCaptures.length"}).toBe(1);
    const { argv, eop, plist } = f.exportCaptures[0];
    assert.match(path.basename(path.dirname(eop)), /^atb-release-xc-beta-\d+$/, '生成文件在 beta 构建临时目录');
    assert.equal(eop, path.join(path.dirname(argv[argv.indexOf('-archivePath') + 1]), 'ExportOptions.plist'), '生成文件与 xcarchive 同目录');
    assert.ok(!eop.startsWith('/mock/project'), '不写进使用方项目');
    // 预期 2：生成内容五键（Xcode 16.2 → app-store-connect；teamID/signingStyle 取 Release 配置）
    assert.ok(plist, '生成文件应真实落盘（工具链可读）');
    for (const [k, v] of [['method', 'app-store-connect'], ['signingStyle', 'automatic'], ['teamID', 'TEAM1234'], ['destination', 'export']]) {
      assert.ok(plist.includes(`<key>${k}</key><string>${v}</string>`), `生成内容含 ${k}=${v}`);
    }
    assert.ok(plist.includes('<key>uploadSymbols</key><true/>'), '生成内容含 uploadSymbols=true');
    // 预期 3：上传成功后本次构建临时目录清理，使用方项目根零新增
    await expect.poll(() => f_recordOf(f).beta.status, { message: "上传成功后本次构建临时目录清理，使用方项目根零新增：() => f_recordOf(f).beta.status" }).toBe('processing');
    assert.equal(f.environment.fs.exists(path.dirname(eop)), false, '上传成功后清理构建临时目录');
    assert.equal(f.environment.fs.exists('/mock/project/ExportOptions.plist'), false, '使用方项目根零新增');
  } finally {
    gate.reject(new Error('测试结束：ASC查询中断'));
    await expect.poll(() => f_recordOf(f).beta.status, { message: '当前推送必须失败落账后才能结束用例' }).toBe('failed');
  }
});

/** 场景：缺省 method 按 xcodebuild 版本取值——15.2 回退 app-store、15.3 起用 app-store-connect、
 * 版本探测失败回退现代缺省 app-store-connect；CODE_SIGN_STYLE 缺失回退 automatic 而 teamID
 * 照常取 Release 配置（生成内容经假工具链捕获）。单号 REQ-20260930-001（来源 req-20260930-001.test.mjs）。场景映射 C2。 */
test('SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退', async function test_SC_BUILD_BETA_07_缺省_method_版本矩阵与签名风格回退(t) {
  // 输入：按版本探测矩阵（15.2 / 15.3 起 / 探测失败）逐一推送构建
  const variants = [
    ['Xcode 15.2 回退旧值', { versionText: 'Xcode 15.2\nBuild version 15C5000\n' }, f_PBXPROJ, 'app-store', false],
    ['Xcode 15.3 边界起新值', { versionText: 'Xcode 15.3\n' }, f_PBXPROJ, 'app-store-connect', false],
    ['版本探测失败回退现代缺省', { versionFails: true }, f_PBXPROJ, 'app-store-connect', false],
    ['CODE_SIGN_STYLE 缺失回退 automatic', {}, f_PBXPROJ_NO_STYLE, 'app-store-connect', true],
  ];
  for (const [label, toolchain, pbx, method, checkStyle] of variants) {
    const f = await f_openBetaPage(t, { pbxproj: pbx, toolchain });
    const gate = await f_pushWithGate(f);
    try {
      await expect.poll(() => f.exportCaptures.length, { timeout: 20_000 , message: "SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退：() => f.exportCaptures.length"}).toBe(1);
      const xml = f.exportCaptures[0].plist;
      assert.ok(xml, `${label}：生成文件应真实落盘`);
      assert.ok(xml.includes(`<key>method</key><string>${method}</string>`), `${label}：method 应为 ${method}`);
      assert.ok(xml.includes('<key>teamID</key><string>TEAM1234</string>'), `${label}：teamID 取 Release 配置`);
      if (checkStyle) assert.ok(xml.includes('<key>signingStyle</key><string>automatic</string>'), `${label}：签名风格缺失回退 automatic`);
    } finally {
      gate.reject(new Error('测试结束：ASC查询中断'));
      await expect.poll(() => f_recordOf(f).beta.status, { message: `${label}：后台推送必须失败落账后才能开始下一矩阵项` }).toBe('failed');
    }
  }
});

/** 场景：项目根显式 ExportOptions.plist 优先——export 命令引用显式路径（路径透传）、内容
 * 原样不改写、不触发生成。单号 REQ-20260930-001（来源 req-20260930-001.test.mjs）。场景映射 C5。 */
test('SC-BUILD-BETA-08 显式 ExportOptions 优先', async function test_SC_BUILD_BETA_08_显式_ExportOptions_优先(t) {
  // 输入：项目根播种显式 ExportOptions.plist 后推送构建
  const EXPLICIT = '<?xml version="1.0"?><plist version="1.0"><dict><key>method</key><string>enterprise</string></dict></plist>\n';
  const f = await f_openBetaPage(t, { explicitPlist: EXPLICIT });
  const gate = await f_pushWithGate(f);
  try {
    // 预期 1：export 命令引用项目根显式文件（不指向临时目录生成件）
    await expect.poll(() => f_exportArchiveCalls().length, { timeout: 20_000 , message: "export 命令引用项目根显式文件（不指向临时目录生成件）：() => f_exportArchiveCalls().length"}).toBe(1);
    assert.equal(f_plistPathOf(f_exportArchiveCalls()[0]), '/mock/project/ExportOptions.plist', '显式文件优先：路径透传');
    // 预期 2：显式文件内容原样（不改写）
    assert.equal(f.environment.fs.readTextFile('/mock/project/ExportOptions.plist'), EXPLICIT, '显式文件内容不改写');
  } finally {
    gate.reject(new Error('测试结束：ASC查询中断'));
    await expect.poll(() => f_recordOf(f).beta.status, { message: '显式导出配置用例结束前后台推送必须失败落账' }).toBe('failed');
  }
});

/** 场景：工程签名配置缺失时前置如实报错——DEVELOPMENT_TEAM 缺失报错含字段名；无工程
 *（pbxproj 不可解析）报错定位不到 target；两者均零工具链调用、不静默生成错误配置。
 * 单号 REQ-20260930-001（来源 req-20260930-001.test.mjs）。场景映射 C3；无工程形态经页面报 target 定位
 * 失败——locate 前置门禁，derive 的「未定位到工程」分支由同口径承接）。 */
test('SC-BUILD-BETA-09 缺团队与无工程前置报错不静默生成', async function test_SC_BUILD_BETA_09_缺团队与无工程前置报错不静默生成(t) {
  for (const [label, pbx, fragment] of [
    ['DEVELOPMENT_TEAM 缺失', f_PBXPROJ_NO_TEAM, 'DEVELOPMENT_TEAM'],
    ['工程不可解析（无 pbxproj）', null, 'target'],
  ]) {
    const f = await f_openBetaPage(t, { pbxproj: pbx });
    // 输入：${label} 形态点击推送（失败发生在构建前，无需 ASC 闸门）
    await f.page.locator('[data-beta-push]').click();
    // 预期 1：版本如实落账 failed，报错指明缺失项；面板展示错误
    await expect.poll(() => f_recordOf(f).beta?.status, { message: "版本如实落账 failed，报错指明缺失项；面板展示错误：() => f_recordOf(f).beta?.status" }).toBe('failed');
    assert.match(String(f_recordOf(f).beta.error?.message || ''), new RegExp(fragment), `${label}应如实报错`);
    await expect(f.page.locator('.bld-beta-pane'), "版本如实落账 failed，报错指明缺失项；面板展示错误：f.page.locator('.bld-beta-pane')").toContainText(fragment);
    // 预期 2：零工具链调用（不静默生成错误配置去构建）
    assert.equal(liteChildProcess.t_calls().filter(r => r.command === 'xcodebuild' || r.command === 'xcrun').length, 0, `${label}不得调用工具链`);
  }
});

/** 场景：上传失败时本次构建临时目录保留供排查，错误如实落账（成功才清理——成功侧见
 * SC-BUILD-BETA-06）。上传失败发生在 ASC 查询之前，无须挂闸。
 * 单号 REQ-20260930-001（来源 req-20260930-001.test.mjs）。场景映射 C6b。 */
test('SC-BUILD-BETA-10 上传失败保留构建临时目录', async function test_SC_BUILD_BETA_10_上传失败保留构建临时目录(t) {
  const f = await f_openBetaPage(t, { toolchain: { uploadFails: true } });
  // 输入：点击推送（假 altool 上传失败）
  await f.page.locator('[data-beta-push]').click();
  await expect.poll(() => f_exportArchiveCalls().length, { timeout: 20_000 , message: "SC-BUILD-BETA-10 上传失败保留构建临时目录：() => f_exportArchiveCalls().length"}).toBe(1);
  const outDir = path.dirname(f_plistPathOf(f_exportArchiveCalls()[0]));
  // 预期 1：本次构建临时目录保留（供排查，下次构建开始时再按保留策略清理）
  assert.equal(f.environment.fs.exists(outDir), true, '失败构建目录保留供排查');
  // 预期 2：失败如实落账
  await expect.poll(() => f_recordOf(f).beta.status, { message: "失败如实落账：() => f_recordOf(f).beta.status" }).toBe('failed');
  assert.match(String(f_recordOf(f).beta.error?.message || ''), /上传/, '上传失败应如实落账');
});

/** 场景：构建临时目录卫生——beta 推送开始时按保留策略清理更早的 atb-release-xc-beta-* 目录
 *（保留最近一次供排查），不动发布流水线产物目录（atb-release-xc-<ts>）与无关目录。lite 卷
 * 目录 mtime 恒 0，「最近一次」退化为保留 readdir 序首位；此处断言播种 3 个失败目录后残留
 * 恰 1 个（清理发生且只作用于 beta 目录），本次构建目录随上传成功清理（成功路径见 06）。
 * 单号 REQ-20260930-001（来源 req-20260930-001.test.mjs）。场景映射 C7。 */
test('SC-BUILD-BETA-11 构建临时目录卫生', async function test_SC_BUILD_BETA_11_构建临时目录卫生(t) {
  // 输入：临时目录播种 3 个历史失败 beta 目录后推送构建
  const base = os.tmpdir();
  const f = await f_openBetaPage(t, { seedExtra(fs) {
    for (const name of ['atb-release-xc-beta-1000', 'atb-release-xc-beta-2000', 'atb-release-xc-beta-3000', 'atb-release-xc-9999', 'other-dir']) {
      fs.mkdirSync(path.join(base, name), { recursive: true });
      fs.writeFileSync(path.join(base, name, 'marker'), 'x');
    }
  } });
  const gate = await f_pushWithGate(f);
  try {
    await expect.poll(() => f_exportArchiveCalls().length, { timeout: 20_000 , message: "SC-BUILD-BETA-11 构建临时目录卫生：() => f_exportArchiveCalls().length"}).toBe(1);
    // 预期 1：播种 3 个失败目录清到只剩保留的 1 个（本次成功构建目录已随上传清理）
    const remaining = f.environment.fs.listDir(base).filter(n => /^atb-release-xc-beta-\d+$/.test(n));
    assert.equal(remaining.length, 1, `播种 3 个失败目录应只保留 1 个供排查（实得：${remaining.join('、')}）`);
    // 预期 2：流水线目录与无关目录不动
    assert.equal(f.environment.fs.exists(path.join(base, 'atb-release-xc-9999')), true, '不动发布流水线构建产物目录');
    assert.equal(f.environment.fs.exists(path.join(base, 'other-dir')), true, '不动无关目录');
  } finally {
    gate.reject(new Error('测试结束：ASC查询中断'));
    await expect.poll(() => f_recordOf(f).beta.status, { message: '目录清理用例结束前后台推送必须失败落账' }).toBe('failed');
  }
});

/** 场景：签名信息取所选 target 的 Release 配置——Debug 带不同团队 / Manual 签名风格时，
 * 生成 ExportOptions 的 teamID/signingStyle 取 Release 值（内容经假工具链捕获）。
 * 单号 REQ-20260930-001（来源 req-20260930-001.test.mjs）。场景映射 C1。 */
test('SC-BUILD-BETA-12 Release 配置优先于 Debug', async function test_SC_BUILD_BETA_12_Release_配置优先于_Debug(t) {
  // 输入：以 Debug 带不同团队与 Manual 签名风格的工程推送构建（假工具链捕获生成内容）
  const f = await f_openBetaPage(t, { pbxproj: f_PBXPROJ_DEBUG_TEAM });
  const gate = await f_pushWithGate(f);
  try {
    await expect.poll(() => f.exportCaptures.length, { timeout: 20_000 , message: "SC-BUILD-BETA-12 Release 配置优先于 Debug：() => f.exportCaptures.length"}).toBe(1);
    const xml = f.exportCaptures[0].plist;
    assert.ok(xml, '生成文件应真实落盘');
    assert.ok(xml.includes('<key>teamID</key><string>TEAM1234</string>'), 'teamID 取 Release 配置（非 Debug）');
    assert.ok(xml.includes('<key>signingStyle</key><string>automatic</string>'), 'signingStyle 取 Release 配置（非 Debug Manual）');
    assert.ok(!xml.includes('DEBUGTEAM01'), '不得取 Debug 团队');
  } finally {
    gate.reject(new Error('测试结束：ASC查询中断'));
    await expect.poll(() => f_recordOf(f).beta.status, { message: 'Release 配置用例结束前后台推送必须失败落账' }).toBe('failed');
  }
});
