// REQ-20261001-002 更新说明发送 ASC 前的 Markdown 判定与纯文本转换——浏览器功能用例：
// 真实页面与生产前后端（i_openBuild → atb serve），ASC 边界用模拟服务（mock-apple-connect-store，
// lite-server 虚拟主机）。覆盖面：Markdown 小节转换后写入（POST/PATCH 双通路）、纯文本原样
// 发送、转换后 4000 截断、missing 语义不变、手动重试同口径。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import os from 'litenvi-node/lite-os.mjs';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_createMockAppleConnectStore } from '../../lib/mock-apple-connect-store.mjs';

const f_version = { ...i_VERSION, status: 'merged', version: '1.2.3', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }] };

// 含规则表全部十类构造的 CHANGELOG 小节与转换后预期文本（SPEC-02 逐行对照）。
const f_MD_CHANGELOG = [
  '# 更新日志',
  '',
  '## 1.2.3',
  '',
  '### 新增功能',
  '',
  '- **看板**：新增筛选',
  '- 修复 `列表闪烁` 问题',
  '- 详情见 [发布说明](https://example.com/docs)',
  '',
  '> 升级后自动迁移数据。',
  '',
  '### 其他',
  '',
  '1. 首次启动引导更新',
  '',
  '![架构图](https://example.com/arch.png)',
  '',
  '---',
  '',
  '```',
  'xcrun simctl list',
  '```',
  '',
].join('\n');
const f_MD_EXPECTED = [
  '新增功能',
  '',
  '看板：新增筛选',
  '修复 列表闪烁 问题',
  '详情见 发布说明 (https://example.com/docs)',
  '',
  '升级后自动迁移数据。',
  '',
  '其他',
  '',
  '首次启动引导更新',
  '',
  '架构图',
  '',
  'xcrun simctl list',
].join('\n');

// 纯文本小节（含蛇形命名标识符，无任何 Markdown 构造）与逐字节一致的预期。
const f_PLAIN_CHANGELOG = '# 更新日志\n\n## 1.2.3\n\n本次更新聚焦稳定性。\n修复了 SC_CASE_01 场景下的数据丢失。\n无需人工操作。\n';
const f_PLAIN_EXPECTED = '本次更新聚焦稳定性。\n修复了 SC_CASE_01 场景下的数据丢失。\n无需人工操作。';

// 铺设「已上传构建 + ASC 凭据 + 指定 CHANGELOG」的世界并进入内测页签；返回夹具与模拟 ASC。
async function f_openBetaWithChangelog(t, { changelog, localizations = [], beta = { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } } = {}) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
    fs.writeFileSync('/mock/project/CHANGELOG.md', changelog);
  } });
  const asc = await i_createMockAppleConnectStore({ builds: [{ id: 'build-1', type: 'builds', releaseVersion: '1.2.3', attributes: { version: '1', processingState: 'VALID' } }], localizations });
  t.after(() => asc.close());
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  return { f, asc };
}

/**
 * 场景：Markdown 更新说明发送前转换为普通文本——含规则表全部十类构造的小节经推送自动同步后，
 * ASC 新建（POST）的 whatsNew 为逐行转换后的纯文本，源 CHANGELOG 不被修改。
 * 输入：【文件】十类构造齐备的 CHANGELOG 1.2.3 小节、ASC 凭据、已上传构建；【界面】重试推送触发自动同步。
 * 预期：infoSync 落 synced；ASC 收到一次 POST（zh-Hans），whatsNew 与转换预期逐字节一致；CHANGELOG 原文不变。
 * 单号：REQ-20261001-002（SPEC-01 / SPEC-02）。
 */
test('SC-WN-01 Markdown 小节转换为纯文本写入 ASC', async function test_SC_WN_01_Markdown_小节转换为纯文本写入_ASC(t) {
  // 输入：十类构造齐备的 CHANGELOG 小节 + 无既有本地化（POST 新建通路）
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog: f_MD_CHANGELOG });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-01 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：ASC 恰好一次写入（POST 新建 zh-Hans），内容为转换后纯文本（逐字节对照规则表）
  const writes = asc.calls().filter(call => call.method === 'POST' || call.method === 'PATCH');
  assert.equal(writes.length, 1, '应只写入一次本地化资源');
  assert.equal(writes[0].method, 'POST', '无既有本地化时应走 POST 新建');
  assert.equal(writes[0].body.data.attributes.locale, 'zh-Hans', '中文 CHANGELOG 应使用中文 locale');
  assert.equal(asc.localizations()[0].attributes.whatsNew, f_MD_EXPECTED, 'ASC whatsNew 应为转换后的纯文本（无 # 前缀 / ** / 反引号 / 链接语法 / 列表标记）');
  // 预期 3：转换无副作用——源 CHANGELOG 文件内容不变
  assert.equal(f.environment.fs.readTextFile('/mock/project/CHANGELOG.md'), f_MD_CHANGELOG, 'CHANGELOG 源文件不得被转换改写');
});

/**
 * 场景：纯文本更新说明原样发送——小节不含任何 Markdown 构造（含蛇形命名下划线）时，
 * 判定不命中、整段逐字节透传，ASC 收到与小节正文完全一致的文本。
 * 输入：【文件】纯文本 CHANGELOG 1.2.3 小节（三行中文，含 SC_CASE_01 标识符）；【界面】重试推送触发自动同步。
 * 预期：infoSync 落 synced；ASC whatsNew 与小节正文逐字节一致（下划线等原样保留）。
 * 单号：REQ-20261001-002（SPEC-01 / SPEC-02 下划线口径）。
 */
test('SC-WN-02 纯文本小节原样发送逐字节一致', async function test_SC_WN_02_纯文本小节原样发送逐字节一致(t) {
  // 输入：无 Markdown 构造的纯文本小节（POST 新建通路）
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog: f_PLAIN_CHANGELOG });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-02 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：ASC whatsNew 与小节正文逐字节一致（蛇形命名的下划线不得被当作强调删掉）
  assert.equal(asc.localizations()[0].attributes.whatsNew, f_PLAIN_EXPECTED, '纯文本应逐字节透传（含 SC_CASE_01 下划线）');
});

/**
 * 场景：既有 zh-Hans 本地化（PATCH 通路）同样收到转换后文本——更新展示位而不是新建重复资源。
 * 输入：【文件】Markdown CHANGELOG 小节；【服务】ASC 已有 build-1 的 zh-Hans 本地化（旧内容）。
 * 预期：同步走一次 PATCH 更新既有资源，whatsNew 为转换后纯文本。
 * 单号：REQ-20261001-002（SPEC-01 写入通路）。
 */
test('SC-WN-03 既有本地化 PATCH 通路收到转换后文本', async function test_SC_WN_03_既有本地化_PATCH_通路收到转换后文本(t) {
  // 输入：Markdown 小节 + 既有 zh-Hans 本地化（PATCH 更新通路）
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog: f_MD_CHANGELOG, localizations: [{ id: 'loc-1', type: 'betaBuildLocalizations', buildId: 'build-1', attributes: { locale: 'zh-Hans', whatsNew: '旧内容' } }] });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-03 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：走一次 PATCH 更新既有本地化，内容为转换后纯文本
  const writes = asc.calls().filter(call => call.method === 'POST' || call.method === 'PATCH');
  assert.equal(writes.length, 1, '应只写入一次本地化资源');
  assert.equal(writes[0].method, 'PATCH', '既有本地化时应走 PATCH 更新');
  assert.equal(writes[0].path, '/v1/betaBuildLocalizations/loc-1', 'PATCH 应更新既有资源');
  assert.equal(asc.localizations()[0].attributes.whatsNew, f_MD_EXPECTED, 'PATCH 写入的应为转换后纯文本');
});

/**
 * 场景：转换后长度上限沿用——小节转换后仍超过 4000 字符时，按现行口径截断（3999 字符 + 省略号），
 * 截断发生在转换之后（先转纯文本再截断，不残留语法符号）。
 * 输入：【文件】CHANGELOG 小节为加粗包裹的 4500 字符长文本（原始与转换后均超限）。
 * 预期：ASC whatsNew 长度恰 4000、以「…」结尾、以转换后开头（无 ** 残留）。
 * 单号：REQ-20261001-002（SPEC-03）。
 */
test('SC-WN-04 转换后超长文本按 4000 上限截断', async function test_SC_WN_04_转换后超长文本按_4000_上限截断(t) {
  // 输入：原始 4510 字符（**稳定性**修复： + 4500 个 A），转换后 4506 字符仍超限
  const changelog = `## 1.2.3\n\n**稳定性**修复：${'A'.repeat(4500)}\n`;
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-04 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：截断作用于转换后文本——恰 4000 字符、以 … 结尾、以转换后内容开头、无语法符号残留
  const whatsNew = asc.localizations()[0].attributes.whatsNew;
  assert.equal(whatsNew.length, 4000, '超长文本应截断到 4000 字符（含省略号）');
  assert.ok(whatsNew.endsWith('…'), '截断应追加省略号');
  assert.ok(whatsNew.startsWith('稳定性修复：'), '截断应发生在转换之后（开头为纯文本内容）');
  assert.ok(!whatsNew.includes('**'), '截断结果不得残留加粗语法');
});

/**
 * 场景：转换不改变缺省语义——CHANGELOG 无当前版本小节时仍落 missing、不写空文本、ASC 零写入。
 * 输入：【文件】CHANGELOG 只含 1.0.0 小节（无 1.2.3）；【界面】重试推送触发自动同步。
 * 预期：infoSync 落 missing（提示未找到小节）；ASC 无任何本地化写入、资源清单为空。
 * 单号：REQ-20261001-002（SPEC-04）。
 */
test('SC-WN-05 无对应小节 missing 语义不变零写入', async function test_SC_WN_05_无对应小节_missing_语义不变零写入(t) {
  // 输入：CHANGELOG 只有 1.0.0 小节（当前版本 1.2.3 无小节）
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog: '# 更新日志\n\n## 1.0.0\n\n- 旧版本内容\n' });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：如实落 missing（不写空文本），错误提示指向缺失小节
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-05 缺省落账：() => read().infoSync?.state" }).toBe('missing');
  assert.match(read().infoSync.error, /未找到 CHANGELOG 对应版本小节/, 'missing 应如实提示未找到小节');
  // 预期 2：ASC 零写入（无 POST/PATCH、无本地化资源）
  assert.equal(asc.calls().filter(call => call.method === 'POST' || call.method === 'PATCH').length, 0, '缺省不得产生任何 ASC 写入');
  assert.equal(asc.localizations().length, 0, '缺省不得创建本地化资源');
});

/**
 * 场景：手动「重试同步」同样发送转换后文本——同步失败的 testing 态经界面重试入口重发，
 * 与自动同步同一条链路、同一转换口径。
 * 输入：【文件】Markdown CHANGELOG 小节；【数据】beta 已 testing 且 infoSync failed（403 拟真错误）。
 * 预期：点击「重试同步」后 infoSync 落 synced，ASC 新建 whatsNew 为转换后纯文本，仅一次 /beta/info 请求。
 * 单号：REQ-20261001-002（SPEC-04 手动重试）。
 */
test('SC-WN-06 手动重试同步发送转换后文本', async function test_SC_WN_06_手动重试同步发送转换后文本(t) {
  // 输入：testing 态 + infoSync failed（重试入口可见），Markdown 小节
  const { f, asc } = await f_openBetaWithChangelog(t, {
    changelog: f_MD_CHANGELOG,
    beta: { status: 'testing', sku: 'example.test', version: '1.2.3', build: '1', infoSync: { state: 'failed', error: "写入 What's New 失败（HTTP 403）", at: '2026-10-08T04:00:00.000Z' } },
  });
  await expect(f.page.locator('[data-beta-wn-retry]'), "SC-WN-06 重试入口可见：f.page.locator('[data-beta-wn-retry]')").toBeVisible();
  await f.page.locator('[data-beta-wn-retry]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：手动重试成功落 synced，仅发起一次同步请求
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-06 手动重试落账：() => read().infoSync?.state" }).toBe('synced');
  assert.equal(f.requests('POST', '/api/build/version/beta/info').length, 1, '重试应只发起一次同步请求');
  // 预期 2：ASC 收到的同样是转换后纯文本
  assert.equal(asc.localizations()[0].attributes.whatsNew, f_MD_EXPECTED, '手动重试应发送转换后纯文本');
});
