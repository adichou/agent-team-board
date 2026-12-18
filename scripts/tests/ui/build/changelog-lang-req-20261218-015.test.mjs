// REQ-20261218-015 发布模块变更记录按界面语言自动切换：真实页面与生产前后端的黑盒用例，
// 经 lite 链装配（spawn atb serve + 共享浏览器），HTTP 契约用例直接请求生产接口观察。
// 覆盖：英文界面读 CHANGELOG_en.md 且请求携带 lang=en（SPEC-01，含 SPEC-05 标题来源文件名）、
// 对应语言文件缺失时回退另一语言文件（SPEC-02，en / zh 双向）、英文界面遇英文文件缺当前版本段
// 显示未生成不回退中文内容（SPEC-03 人工作答口径的页面新行为）、界面切换即时跟随（SPEC-04）。
// 护栏（不登记条目用例）：服务端「段缺失标记 missing 不回退」与「双缺标记 missing」两个既有
// 数据层边界（SPEC-03 口径现状已符合，防止回退实现把「段缺失」也当成回退条件）。
// 实现前红灯：前端请求不带 lang（英文界面仍显示 CHANGELOG.md 内容）、服务端无回退逻辑
//（对应语言文件缺失时返回 missing）、语言切换不触发重取。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT, i_boardData, i_openBoard } from '../../lib/lite-board.mjs';

const f_VERSION_NO = '2.0.2';
// 列表条目文本不带「- 」列表符（页面按 markdown 渲染成 li 元素，innerText 无列表符）。
const f_ZH_SECTION_ITEM = '修复中文界面下的示例问题';
const f_EN_SECTION_ITEM = 'Sample fix visible only in English';
const f_ZH_CHANGELOG = '# 更新日志\n\n## 2.0.2 中文发布说明\n\n本版包含**重点修复**与 `atb report` 改进。\n\n- 修复中文界面下的示例问题\n\n## 2.0.1 旧版本\n\n- 旧内容不应出现\n';
const f_EN_CHANGELOG = '# Changelog\n\n## 2.0.2 English release notes\n\nThis release ships the sample improvement.\n\n- Sample fix visible only in English\n\n## 2.0.1 Old\n\n- old content\n';
// 英文文件存在但没有 2.0.2 段的形态（真实发布文档形状：只有旧版本段）。
const f_EN_CHANGELOG_NO_SECTION = '# Changelog\n\n## 2.0.1 Old\n\n- old content\n';

// 创建版本计划：只传版本号（与 REQ-20261215-004 契约一致）。
async function f_createVersion(f, version) {
  return f.environment.http.request('POST', '/api/build/version', { version });
}

// 读版本清单（GET /api/build/state）并返回指定版本号的版本计划编号。
async function f_versionIdOf(f, version) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  const found = (res.json.versions || []).find((v) => v.version === version);
  assert.ok(found, `应存在版本号为 ${version} 的版本计划，实得：${JSON.stringify(res.json.versions)}`);
  return found.id;
}

// 等详情区渲染落定：首屏 loading（.rel-loading）结束后 .rel-detail 才出现。
async function f_waitDetailReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
}

// 选中示例版本并进入基本信息页签，返回变更记录引用块定位器。引用块元素只在段落读取完成、
// 内容同步渲染后才出现在 DOM，因此其可见即代表后续文本读取稳定。
async function f_openInfoQuote(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="info"]').click();
  const quote = f.page.locator('.bld-changelog-quote');
  await expect(quote, '变更记录引用块应出现在基本信息页签').toBeVisible();
  return quote;
}

/** 场景：英文界面打开发布模块基本信息页签，变更记录显示 CHANGELOG_en.md 内容且请求带 lang=en（SPEC-01 / SPEC-05）。
 * 输入：【数据】项目根 CHANGELOG.md 与 CHANGELOG_en.md 各含 2.0.2 段（内容可区分语言）；
 * 【界面】发布模块 → 选中 2.0.2 版本 → 基本信息；点右上角语言按钮切到英文后重新选中版本。
 * 预期 1：区块展示 CHANGELOG_en.md 的内容，CHANGELOG.md 的内容不再出现。
 * 预期 2：区块标题的来源文件名为 CHANGELOG_en.md，不再写「来自 CHANGELOG.md」。
 * 预期 3：请求账本中出现带 lang=en 的变更记录请求（语言随界面传递到服务端的独立事实）。
 * 单号：REQ-20261218-015
 */
test('SC-01 英文界面变更记录显示 CHANGELOG_en.md 内容且请求带 lang=en', async function testEnglishUiShowsEnglishChangelogSection(t) {
  // 输入：种子中英文 CHANGELOG 并打开发布模块，先切英文界面再重新选中版本（缓存作废后按英文界面读取）
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: f_VERSION_NO }],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, f_ZH_CHANGELOG);
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG_en.md`, f_EN_CHANGELOG);
    },
  });
  await f_waitDetailReady(f);
  await f.page.locator('#btnLang').click();
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  const quote = f.page.locator('.bld-changelog-quote');
  // 预期 1：区块展示英文文件内容，中文内容不再出现（红灯点交给 assert，等待只负责等区块出现）
  await expect(quote, '英文界面下变更记录区块应出现').toBeVisible();
  const quoteText = await quote.innerText();
  assert.ok(quoteText.includes(f_EN_SECTION_ITEM), `预期 1：英文界面应显示 CHANGELOG_en.md 的内容，实得：${quoteText}`);
  assert.ok(!quoteText.includes(f_ZH_SECTION_ITEM), `预期 1：英文界面不得再显示 CHANGELOG.md 的内容，实得：${quoteText}`);
  // 预期 2：标题来源文件名跟随实际内容（SPEC-05）
  const titleText = await f.page.locator('#buildView .bld-info-pane h4').innerText();
  assert.ok(titleText.includes('CHANGELOG_en.md'), `标题来源文件名应为 CHANGELOG_en.md，实得：${titleText}`);
  assert.ok(!titleText.includes('来自 CHANGELOG.md ·'), `展示英文内容时标题不得再写「来自 CHANGELOG.md」，实得：${titleText}`);
  // 预期 3：英文界面发出的变更记录请求携带 lang=en（请求账本独立事实）
  const reqs = f.requests('GET', '/api/build/changelog');
  assert.ok(reqs.some((r) => String(r.url || '').includes('lang=en')),
    `英文界面应发出带 lang=en 的变更记录请求，实得：${JSON.stringify(reqs.map((r) => r.url))}`);
});

/** 场景：英文请求对应语言文件缺失时回退读 CHANGELOG.md（SPEC-02）。
 * 输入：【数据】项目根只有 CHANGELOG.md（含 2.0.2 段）；创建 2.0.2 版本计划。
 * 预期 1：lang=en 请求不标记未生成，回退返回 CHANGELOG.md 的 2.0.2 段内容。
 * 预期 2：回退结果只含该版本段落，不带其他版本内容。
 * 单号：REQ-20261218-015
 */
test('SC-02 英文请求且 CHANGELOG_en.md 缺失时回退读 CHANGELOG.md', async function testEnglishRequestFallsBackToChineseChangelog(t) {
  // 输入：只种 CHANGELOG.md 并创建 2.0.2 版本计划
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, f_ZH_CHANGELOG);
    },
  }));
  const created = await f_createVersion(f, f_VERSION_NO);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionIdOf(f, f_VERSION_NO);
  // 预期 1：lang=en 请求回退返回 CHANGELOG.md 的 2.0.2 段内容（不标记未生成）
  const en = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id)}&lang=en`);
  assert.equal(en.status, 200, `变更记录接口应可用，实得：${en.status} ${JSON.stringify(en.json)}`);
  assert.ok(!en.json?.missing, `对应语言文件缺失时应回退而不是标记未生成，实得：${JSON.stringify(en.json)}`);
  // 预期 2：回退内容只含该版本段落
  const enText = String(en.json?.text || '');
  assert.ok(enText.includes(f_ZH_SECTION_ITEM), `英文请求应回退读到 CHANGELOG.md 的 2.0.2 段，实得：${enText}`);
  assert.ok(!enText.includes('旧内容不应出现'), `回退结果不得带入其他版本段落，实得：${enText}`);
});

/** 场景：中文请求对应语言文件缺失时回退读 CHANGELOG_en.md（SPEC-02）。
 * 输入：【数据】项目根只有 CHANGELOG_en.md（含 2.0.2 段）；创建 2.0.2 版本计划。
 * 预期 1：lang=zh 请求回退返回 CHANGELOG_en.md 的 2.0.2 段内容。
 * 预期 2：不带 lang 的请求（旧调用兼容口径，按中文处理）同样回退返回英文文件内容。
 * 单号：REQ-20261218-015
 */
test('SC-03 中文请求且 CHANGELOG.md 缺失时回退读 CHANGELOG_en.md', async function testChineseRequestFallsBackToEnglishChangelog(t) {
  // 输入：只种 CHANGELOG_en.md 并创建 2.0.2 版本计划
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG_en.md`, f_EN_CHANGELOG);
    },
  }));
  const created = await f_createVersion(f, f_VERSION_NO);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionIdOf(f, f_VERSION_NO);
  // 预期 1：lang=zh 请求回退返回 CHANGELOG_en.md 的 2.0.2 段内容
  const zh = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id)}&lang=zh`);
  assert.equal(zh.status, 200, `变更记录接口应可用，实得：${zh.status} ${JSON.stringify(zh.json)}`);
  assert.ok(!zh.json?.missing, `对应语言文件缺失时应回退而不是标记未生成，实得：${JSON.stringify(zh.json)}`);
  const zhText = String(zh.json?.text || '');
  assert.ok(zhText.includes(f_EN_SECTION_ITEM), `中文请求应回退读到 CHANGELOG_en.md 的 2.0.2 段，实得：${zhText}`);
  // 预期 2：不带 lang 的请求同样按中文口径回退
  const absent = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id)}`);
  assert.ok(!absent.json?.missing, `缺省请求（按中文处理）也应回退而不是标记未生成，实得：${JSON.stringify(absent.json)}`);
  assert.ok(String(absent.json?.text || '').includes(f_EN_SECTION_ITEM), `缺省请求应回退读到 CHANGELOG_en.md 的 2.0.2 段，实得：${JSON.stringify(absent.json)}`);
});

/** 场景：界面语言切换后变更记录内容即时跟随（SPEC-04）。
 * 输入：【数据】项目根 CHANGELOG.md 与 CHANGELOG_en.md 各含 2.0.2 段；【界面】中文界面已展示
 * 2.0.2 的中文变更记录；【操作】点右上角语言按钮切到英文（不重新选版本、不重进页签），再切回中文。
 * 预期 1：切英文后区块自动切换为 CHANGELOG_en.md 内容，不残留 CHANGELOG.md 内容。
 * 预期 2：切回中文后区块恢复 CHANGELOG.md 内容。
 * 单号：REQ-20261218-015
 */
test('SC-04 界面语言切换后变更记录内容即时跟随', async function testLanguageToggleSwitchesChangelogContentLive(t) {
  // 输入：种子中英文 CHANGELOG，打开发布模块并展示中文变更记录
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: f_VERSION_NO }],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, f_ZH_CHANGELOG);
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG_en.md`, f_EN_CHANGELOG);
    },
  });
  await f_waitDetailReady(f);
  const quote = await f_openInfoQuote(f);
  await expect(quote, '中文界面应先显示 CHANGELOG.md 的内容').toContainText(f_ZH_SECTION_ITEM);
  // 操作：切到英文（不重新选版本、不重进页签）。宽限等待只给重取渲染留时间，不产生超时失败；
  // 有没有切换的判定交给用例本体的 assert（红灯必须是断言失败，不是超时）。
  await f.page.locator('#btnLang').click();
  await expect(quote, '等待切英文后的重取渲染（宽限 10 秒）').toContainText(f_EN_SECTION_ITEM, { timeout: 10_000 }).catch(() => {});
  // 预期 1：区块自动切换为英文内容，不残留中文内容
  const enText = await quote.innerText();
  assert.ok(enText.includes(f_EN_SECTION_ITEM), `预期 1：切英文后变更记录应自动切换为 CHANGELOG_en.md 内容，实得：${enText}`);
  assert.ok(!enText.includes(f_ZH_SECTION_ITEM), `预期 1：切英文后不得残留 CHANGELOG.md 内容，实得：${enText}`);
  // 操作：切回中文（同样宽限等待后断言）
  await f.page.locator('#btnLang').click();
  await expect(quote, '等待切回中文后的重取渲染（宽限 10 秒）').toContainText(f_ZH_SECTION_ITEM, { timeout: 10_000 }).catch(() => {});
  // 预期 2：区块恢复中文内容
  const backText = await quote.innerText();
  assert.ok(backText.includes(f_ZH_SECTION_ITEM), `预期 2：切回中文后变更记录应恢复 CHANGELOG.md 内容，实得：${backText}`);
});

/** 场景：英文界面且英文文件缺当前版本段时显示未生成、不回退中文内容（SPEC-03 人工作答口径）。
 * 输入：【数据】CHANGELOG_en.md 存在但无 2.0.2 段，CHANGELOG.md 含 2.0.2 段；【界面】发布模块
 * 切到英文界面后重新选中版本（缓存作废后按英文界面读取）。
 * 预期 1：区块显示既有「变更记录尚未生成」空态（英文界面为同义英文文案），不回退显示中文内容。
 * 预期 2：引用块不出现在页面（未生成态无渲染容器）。
 * 单号：REQ-20261218-015
 */
test('SC-05 英文界面且英文文件缺当前版本段时显示未生成不回退中文内容', async function testEnglishUiShowsNotGeneratedWhenEnglishSectionMissing(t) {
  // 输入：英文文件无 2.0.2 段、中文文件有 2.0.2 段，打开发布模块并切英文后重新选中版本；
  // 先挂上 lang=en 响应等待（回包后渲染同步完成），再点版本页签触发按英文界面重新读取
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: f_VERSION_NO }],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, f_ZH_CHANGELOG);
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG_en.md`, f_EN_CHANGELOG_NO_SECTION);
    },
  });
  await f_waitDetailReady(f);
  await f.page.locator('#btnLang').click();
  const enResponse = f.page.waitForResponse(
    (r) => String(r.url()).includes('/api/build/changelog') && String(r.url()).includes('lang=en'),
    { timeout: 10_000 },
  ).catch(() => null); // 等待只给宽限：红灯判定交给下方 assert（超时吞掉不算红灯形态）
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await enResponse;
  const pane = f.page.locator('#buildView .bld-info-pane');
  // 等待只给重取渲染留时间，不产生超时失败；显示什么由下方断言判定
  await pane.getByText('Changelog entry not generated yet').waitFor({ timeout: 5_000 }).catch(() => {});
  // 预期 1：显示未生成空态（英文文案），不回退显示中文内容
  const paneText = await pane.innerText();
  assert.ok(paneText.includes('Changelog entry not generated yet'), `预期 1：英文界面缺当前版本段时应显示未生成空态，实得：${paneText}`);
  assert.ok(!paneText.includes(f_ZH_SECTION_ITEM), `预期 1：英文文件缺段时不得回退显示 CHANGELOG.md 内容，实得：${paneText}`);
  // 预期 2：未生成态没有渲染容器
  const quoteCount = await f.page.locator('#buildView .bld-changelog-quote').count();
  assert.equal(quoteCount, 0, `预期 2：未生成态不得出现变更记录渲染容器，实得：${quoteCount} 个`);
});

/** 场景：护栏——英文文件存在但缺当前版本段时服务端标记 missing 不回退（SPEC-03 数据层边界，现状已符合）。
 * 输入：【数据】CHANGELOG_en.md 存在但无 2.0.2 段，CHANGELOG.md 含 2.0.2 段；创建 2.0.2 版本计划。
 * 预期 1：lang=en 请求返回 missing 标记，不返回 CHANGELOG.md 的内容（缺段不得顶替另一语言内容）。
 * 预期 2：响应不带任何变更内容文本。
 * 单号：REQ-20261218-015
 */
test('护栏 SC-06 英文文件缺当前版本段时服务端标记 missing 不回退', async function testGuardEnglishSectionMissingDoesNotFallBack(t) {
  // 输入：英文文件无 2.0.2 段、中文文件有 2.0.2 段，创建 2.0.2 版本计划
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, f_ZH_CHANGELOG);
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG_en.md`, f_EN_CHANGELOG_NO_SECTION);
    },
  }));
  const created = await f_createVersion(f, f_VERSION_NO);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionIdOf(f, f_VERSION_NO);
  // 预期 1：文件在但缺当前版本段 → 标记未生成，不回退
  const en = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id)}&lang=en`);
  assert.equal(en.status, 200, `变更记录接口应可用，实得：${en.status} ${JSON.stringify(en.json)}`);
  assert.equal(en.json?.missing, true, `文件缺当前版本段时应标记未生成而不回退，实得：${JSON.stringify(en.json)}`);
  // 预期 2：未生成时不返回变更内容
  assert.ok(!en.json?.text, `未生成时不得返回变更内容，实得：${JSON.stringify(en.json)}`);
});

/** 场景：护栏——两个语言文件都不存在时服务端标记 missing（SPEC-03，现状已符合）。
 * 输入：【数据】项目根无任何 CHANGELOG 文件；创建 2.0.2 版本计划。
 * 预期 1：lang=en 与 lang=zh 请求都返回 missing 标记。
 * 预期 2：响应不带任何变更内容文本。
 * 单号：REQ-20261218-015
 */
test('护栏 SC-07 两个语言文件都不存在时服务端标记 missing', async function testGuardBothChangelogFilesMissingStaysMissing(t) {
  // 输入：不种任何 CHANGELOG 文件，创建 2.0.2 版本计划
  const f = await i_openBoard(t, i_boardData({}));
  const created = await f_createVersion(f, f_VERSION_NO);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionIdOf(f, f_VERSION_NO);
  // 预期 1：两种语言请求都标记未生成
  const en = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id)}&lang=en`);
  const zh = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id)}&lang=zh`);
  assert.equal(en.json?.missing, true, `两个语言文件都不存在时 lang=en 应标记未生成，实得：${JSON.stringify(en.json)}`);
  assert.equal(zh.json?.missing, true, `两个语言文件都不存在时 lang=zh 应标记未生成，实得：${JSON.stringify(zh.json)}`);
  // 预期 2：未生成时不返回变更内容
  assert.ok(!en.json?.text && !zh.json?.text, `未生成时不得返回变更内容，实得：${JSON.stringify(en.json)} / ${JSON.stringify(zh.json)}`);
});
