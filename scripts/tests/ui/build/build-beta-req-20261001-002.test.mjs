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

// 铺设「已上传构建 + ASC 凭据、但项目根无 CHANGELOG.md」的世界并进入内测页签（SC-WN-07 专用：
// 既有 f_openBetaWithChangelog 总会写入 CHANGELOG，缺文件分支需要不落该文件的夹具）。
async function f_openBetaMissingChangelog(t) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await i_openBuild(t, { versions: [{ ...f_version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1' } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
  } });
  const asc = await i_createMockAppleConnectStore({ builds: [{ id: 'build-1', type: 'builds', releaseVersion: '1.2.3', attributes: { version: '1', processingState: 'VALID' } }] });
  t.after(() => asc.close());
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  return { f, asc };
}

/**
 * 场景：CHANGELOG.md 文件整体缺失——转换不得引入「判定不了就发原文 / 发空文本」的旁路，
 * 缺文件与缺小节同样如实落 missing、ASC 零写入（SC-WN-05 只覆盖「有文件无小节」分支）。
 * 输入：【文件】项目根不写 CHANGELOG.md；【界面】重试推送触发自动同步。
 * 预期：infoSync 落 missing（提示未找到 CHANGELOG.md）；ASC 零写入、本地化清单为空。
 * 单号：REQ-20261001-002（SPEC-04 缺省）。
 */
test('SC-WN-07 CHANGELOG 文件缺失落 missing 零写入', async function test_SC_WN_07_CHANGELOG_文件缺失落_missing_零写入(t) {
  // 输入：项目根无 CHANGELOG.md（POST 新建通路环境）
  const { f, asc } = await f_openBetaMissingChangelog(t);
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：如实落 missing（不写空文本、不旁路发原文），错误提示指向缺失文件
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-07 缺文件落账：() => read().infoSync?.state" }).toBe('missing');
  assert.match(read().infoSync.error, /未找到项目根 CHANGELOG\.md/, '缺文件应提示未找到 CHANGELOG.md 而非缺小节');
  // 预期 2：ASC 零写入（无 POST/PATCH、无本地化资源）
  assert.equal(asc.calls().filter(call => call.method === 'POST' || call.method === 'PATCH').length, 0, '缺文件不得产生任何 ASC 写入');
  assert.equal(asc.localizations().length, 0, '缺文件不得创建本地化资源');
});

/**
 * 场景：规则表判定与转换的标记变体——围栏 `~~~`、无序列表 `+` / `*`、多位有序列表 `10.`、
 * 无空格引用 `>`、强调变体 `~~x~~` / `*x*` / `__x__`、分割线 `***` / `___` 同样按规则表转换。
 * 输入：【文件】CHANGELOG 1.2.3 小节含上述变体构造；【界面】重试推送触发自动同步。
 * 预期：ASC whatsNew 为变体逐一转换后的纯文本；围栏行与分割线行删除、无空行堆积。
 * 单号：REQ-20261001-002（SPEC-02 规则表变体）。
 */
test('SC-WN-08 规则表变体构造按同一规则转换', async function test_SC_WN_08_规则表变体构造按同一规则转换(t) {
  // 输入：规则表各类标记的变体写法（SC-WN-01 只覆盖 ``` 围栏、- 列表、** 加粗、--- 分割线等主形态）
  const changelog = [
    '# 更新日志',
    '',
    '## 1.2.3',
    '',
    '~~删除线~~ 与 *斜体* 与 __粗体__',
    '+ 加号列表项',
    '* 星号列表项',
    '>引用无空格',
    '10. 第十条更新',
    '~~~',
    'fence 内容保留',
    '~~~',
    '***',
    '___',
    '',
  ].join('\n');
  const expected = [
    '删除线 与 斜体 与 粗体',
    '加号列表项',
    '星号列表项',
    '引用无空格',
    '第十条更新',
    'fence 内容保留',
  ].join('\n');
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-08 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：变体构造逐一按规则表转换——删除线 / 单星斜体 / 双下划线加粗去标记，+ / * 列表去标记，
  // 无空格引用去 > 前缀，多位有序列表去编号，~~~ 围栏行删除且块内保留，*** / ___ 分割线整行删除
  assert.equal(asc.localizations()[0].attributes.whatsNew, expected, '变体构造应按同一规则表转换');
});

/**
 * 场景：转换命中后段内蛇形标识符不误伤——整段进入转换时，`SC_CASE_01` 类词内下划线
 * 不得被当作下划线强调删掉，真正的 `_x_` 强调仍被去除（SC-WN-02 只覆盖纯文本透传场景）。
 * 输入：【文件】CHANGELOG 1.2.3 小节为含 SC_CASE_01 与 _重点_ 的无序列表行；【界面】重试推送。
 * 预期：ASC whatsNew 中标识符下划线原样保留、_重点_ 强调标记被去除。
 * 单号：REQ-20261001-002（SPEC-02 下划线词边界口径）。
 */
test('SC-WN-09 转换段内蛇形标识符下划线不误伤', async function test_SC_WN_09_转换段内蛇形标识符下划线不误伤(t) {
  // 输入：命中无序列表构造触发整段转换；同一行内混合蛇形标识符与真实下划线强调
  const changelog = '# 更新日志\n\n## 1.2.3\n\n- 修复 SC_CASE_01 场景并强调 _重点_ 提示\n';
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-09 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：词内下划线保留（SC_CASE_01 原样），词边界外侧的 _重点_ 按规则 7 去标记
  assert.equal(asc.localizations()[0].attributes.whatsNew, '修复 SC_CASE_01 场景并强调 重点 提示', '蛇形标识符下划线应原样保留，真实 _x_ 强调应去除');
});

/**
 * 场景：纯文本透传不受空行压缩影响——「连续空行压缩为一个」只作用于转换后文本，
 * 未命中任何构造的纯文本小节中的连续空行须逐字节保留（SC-WN-02 的纯文本无空行）。
 * 输入：【文件】纯文本小节正文含连续三个换行（两个空行）；【界面】重试推送触发自动同步。
 * 预期：ASC whatsNew 与小节正文逐字节一致，空行数量不变、不被压缩。
 * 单号：REQ-20261001-002（SPEC-02 补充口径 / SPEC-01 透传）。
 */
test('SC-WN-10 纯文本连续空行逐字节透传不被压缩', async function test_SC_WN_10_纯文本连续空行逐字节透传不被压缩(t) {
  // 输入：无 Markdown 构造、正文含连续空行的纯文本小节
  const changelog = '# 更新日志\n\n## 1.2.3\n\n段落一结束。\n\n\n段落二开始。\n';
  const expected = '段落一结束。\n\n\n段落二开始。';
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-10 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：连续空行逐字节保留（空行压缩只作用于转换后文本，不影响纯文本透传）
  assert.equal(asc.localizations()[0].attributes.whatsNew, expected, '纯文本的连续空行应逐字节透传、不被压缩');
});

/**
 * 场景：截断下边界——转换后文本恰为 4000 字符时不截断、不追加省略号（SC-WN-04 只覆盖超限侧，
 * 「恰好等于上限不截断」的边界未走到）。
 * 输入：【文件】CHANGELOG 小节为 **稳定性**修复： + 3994 个 A（转换后恰 4000 字符）；【界面】重试推送。
 * 预期：ASC whatsNew 长度恰 4000、以 A 结尾、不含省略号、无 ** 残留。
 * 单号：REQ-20261001-002（SPEC-03 边界）。
 */
test('SC-WN-11 转换后恰 4000 字符不截断无省略号', async function test_SC_WN_11_转换后恰_4000_字符不截断无省略号(t) {
  // 输入：转换后恰 4000 字符（稳定性修复： 6 字符 + 3994 个 A）
  const changelog = `## 1.2.3\n\n**稳定性**修复：${'A'.repeat(3994)}\n`;
  const { f, asc } = await f_openBetaWithChangelog(t, { changelog });
  await f.page.locator('[data-beta-push]').click();
  const read = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).beta;
  // 预期 1：同步成功落账
  await expect.poll(() => read().infoSync?.state, { message: "SC-WN-11 同步成功落账：() => read().infoSync?.state" }).toBe('synced');
  // 预期 2：恰好等于上限时不截断——长度 4000、不以 … 结尾、内容为转换后文本
  const whatsNew = asc.localizations()[0].attributes.whatsNew;
  assert.equal(whatsNew.length, 4000, '恰 4000 字符应原样发送（长度不变）');
  assert.ok(!whatsNew.endsWith('…'), '恰 4000 字符不应追加省略号');
  assert.ok(whatsNew.startsWith('稳定性修复：'), '发送前应完成转换（无 ** 残留的开头）');
  assert.ok(whatsNew.endsWith('A'), '末字符应原样保留（不因省略号挤占）');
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
