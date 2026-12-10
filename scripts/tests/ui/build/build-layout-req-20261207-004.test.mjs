// 发布模块布局重构浏览器功能用例（REQ-20261207-004）：左缘竖向导航（版本计划 / 分支浏览，
// 参照需求模块左缘状态栏 chips）、版本计划顶部多页签（每版本一页签 + 全宽详情）、默认 3 个
// 页签与「更多」展开、模块搜索走全局结果面板且页签行不收窄（对齐 REQ-20261207-002，2026-12-08
// 第二轮修订，见条目 test-cases.md 修订记录）、非 git / 零版本空态在新布局下的呈现。
// 契约（条目 README SPEC-01～SPEC-07）：左缘导航 nav.bld-rail[aria-label="发布模块导航"]，
// 入口沿用 data-bld-tab 与 active；版本页签行 [aria-label="版本计划页签"]，页签保留
// data-ver-id；「更多」按钮 id=bldMoreVers；未选中引导文案「点击上方版本页签查看详情」。
// 分析阶段登记的红灯用例：新布局尚未实现。红灯断言一律用 node assert（ERR_ASSERTION，
// 门禁口径，见 settings-release-target-bug-20261204-010 头注），配合 locator.count() /
// evaluateAll 等立即读取；读取前用既有就绪标记（.rel-detail / .rel-empty）等待渲染落定。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBuild } from '../../lib/lite-build-util.mjs';

const f_H1 = 'a'.repeat(40);

// 版本记录夹具：五版本覆盖四种状态（创建倒序展示口径由 listVersions 排序承接，id 越大越新）
function f_ver(id, name, status = 'draft', extra = {}) {
  return {
    id, name, version: '1.0.0', description: `描述 ${name}`, status, targetBranch: 'main', released: false,
    releasedAt: status === 'merged' ? '2026-12-07T03:00:00.000Z' : null,
    items: [{ itemId: 'REQ-20261207-004', commit: f_H1, title: '演示需求', mergedAt: null, mergeError: null }],
    createdAt: '2026-12-07T01:00:00.000Z', updatedAt: '2026-12-07T02:00:00.000Z',
    merge: { startedAt: null, finishedAt: null, error: null, baseBranch: 'dev' },
    ...extra,
  };
}
const f_V1 = 'BLD-20261207-001';
const f_V2 = 'BLD-20261207-002';
const f_V3 = 'BLD-20261207-003';
const f_V4 = 'BLD-20261207-004';
const f_V5 = 'BLD-20261207-005';
const f_FIVE = [
  f_ver(f_V1, 'v1.1'),
  f_ver(f_V2, 'v1.2', 'failed'),
  f_ver(f_V3, 'v1.3', 'merged'),
  f_ver(f_V4, 'v1.4'),
  f_ver(f_V5, 'v1.5', 'merged'),
];
const f_tabsRow = (f) => f.page.locator('#buildView [aria-label="版本计划页签"]');
const f_tabIds = (f) => f_tabsRow(f).locator('[data-ver-id]').evaluateAll(
  (els) => els.map((el) => el.getAttribute('data-ver-id')));

/** 场景：左缘竖向导航结构与顶部页签退场（SPEC-01）——发布模块左缘出现竖向导航栏，
 * 「版本计划」「分支浏览」两入口竖排、贴内容区左缘；原顶部水平页签行不再渲染。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场', async function test_SC_BLD_LAYOUT_01_左缘竖向导航结构与顶部页签退场(t) {
  // 输入：单版本进入发布页（等待渲染落定：详情区出现即 ready 渲染完成）
  const f = await i_openBuild(t, { versions: [f_ver(f_V1, 'v1.1')] });
  await f.page.locator('#buildView .rel-detail').waitFor();
  const rail = f.page.locator('#buildView .bld-rail');
  // 预期 1：左缘导航栏渲染，两入口在栏内且文字与 data-bld-tab 属性沿用
  assert.equal(await rail.count(), 1, '发布模块左缘应渲染竖向导航栏 .bld-rail');
  assert.equal(await rail.getAttribute('aria-label'), '发布模块导航', '导航栏 aria-label 应为「发布模块导航」');
  const railVersions = rail.locator('[data-bld-tab="versions"]');
  const railBranches = rail.locator('[data-bld-tab="branches"]');
  assert.equal(await railVersions.count(), 1, '左缘导航栏内应有「版本计划」入口（data-bld-tab=versions）');
  assert.ok((await railVersions.textContent() || '').includes('版本计划'), '版本入口文字应为「版本计划」');
  assert.equal(await railBranches.count(), 1, '左缘导航栏内应有「分支浏览」入口（data-bld-tab=branches）');
  assert.ok((await railBranches.textContent() || '').includes('分支浏览'), '分支入口文字应为「分支浏览」');
  // 预期 2：两入口竖排（x 坐标一致、y 递增）且贴内容区左缘（入口左缘距 #buildView 左缘 < 60px）
  const boxes = await rail.locator('[data-bld-tab]').evaluateAll((els) => {
    const view = document.querySelector('#buildView').getBoundingClientRect();
    return els.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x - view.x, y: r.y };
    });
  });
  assert.equal(boxes.length, 2, '左缘导航应恰有两个入口');
  assert.ok(Math.abs(boxes[0].x - boxes[1].x) <= 2, `两入口应竖向对齐（x 差 ${Math.abs(boxes[0].x - boxes[1].x)}px）`);
  assert.ok(boxes[1].y > boxes[0].y, '分支浏览入口应位于版本计划入口下方');
  assert.ok(boxes[0].x < 60, `入口应贴内容区左缘（x=${boxes[0].x}）`);
  // 预期 3：原顶部水平页签行不再渲染
  assert.equal(await f.page.locator('#buildView .bld-tabs').count(), 0, '原顶部水平页签行 .bld-tabs 不应再渲染');
  assert.equal(await f.page.locator('#buildView .rel-tabs').count(), 0, '原顶部页签行 .rel-tabs 不应再渲染');
});

/** 场景：左缘导航切换与选中记忆（SPEC-01）——点「分支浏览」切到分支内容并高亮，刷新后
 * 仍停留（子页签快照口径不变）；点回「版本计划」恢复页签行。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-02 左缘导航切换与选中记忆', async function test_SC_BLD_LAYOUT_02_左缘导航切换与选中记忆(t) {
  // 输入：进入发布页，点左缘导航「分支浏览」
  const f = await i_openBuild(t, { versions: [f_ver(f_V1, 'v1.1')] });
  await f.page.locator('#buildView .rel-detail').waitFor();
  const railBranch = f.page.locator('#buildView .bld-rail [data-bld-tab="branches"]');
  assert.equal(await railBranch.count(), 1, '左缘导航栏内应有「分支浏览」入口');
  await railBranch.click();
  await f.page.locator('#buildView .bld-rail').waitFor();
  // 预期 1：分支入口高亮、版本入口退高亮，内容区渲染分支浏览（左分支列表）
  assert.match(await railBranch.getAttribute('class') || '', /active/, '点击后分支入口应带 active 高亮');
  assert.doesNotMatch(await f.page.locator('#buildView .bld-rail [data-bld-tab="versions"]').getAttribute('class') || '', /active/, '版本入口应退高亮');
  assert.ok((await f.page.locator('#buildView').textContent() || '').includes('和远端同步'), '切换后内容区应渲染分支浏览');
  // 输入：刷新页面（快照恢复）
  await f.page.reload();
  await f.page.locator('#buildView .bld-rail').waitFor();
  // 预期 2：刷新后仍停留分支浏览（左缘入口高亮与内容区一致）
  assert.match(await f.page.locator('#buildView .bld-rail [data-bld-tab="branches"]').getAttribute('class') || '', /active/, '刷新后分支入口仍应高亮');
  assert.ok((await f.page.locator('#buildView').textContent() || '').includes('和远端同步'), '刷新后内容区仍应为分支浏览');
  // 输入：点回「版本计划」
  await f.page.locator('#buildView .bld-rail [data-bld-tab="versions"]').click();
  await f.page.locator('#buildView .rel-detail').waitFor();
  // 预期 3：页签行恢复显示，版本入口高亮
  assert.match(await f.page.locator('#buildView .bld-rail [data-bld-tab="versions"]').getAttribute('class') || '', /active/, '点回后版本入口应高亮');
  assert.equal(await f_tabsRow(f).count(), 1, '点回后版本页签行应恢复渲染');
});

/** 场景：版本计划顶部多页签与全宽详情（SPEC-02）——每版本一个页签（名称 + 状态标签），
 * 进入自动选中最新版本，点击页签切换选中与下方详情（五步页签保留）。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-03 版本页签行与全宽详情切换', async function test_SC_BLD_LAYOUT_03_版本页签行与全宽详情切换(t) {
  // 输入：三版本进入发布页
  const f = await i_openBuild(t, { versions: [f_ver(f_V1, 'v1.1'), f_ver(f_V2, 'v1.2', 'failed'), f_ver(f_V3, 'v1.3', 'merged')] });
  await f.page.locator('#buildView .rel-detail').waitFor();
  const tabs = f_tabsRow(f);
  // 预期 1：页签行渲染，每版本一个页签，页签带名称与状态标签
  assert.equal(await tabs.count(), 1, '版本计划内容区顶部应渲染版本页签行（aria-label=版本计划页签）');
  assert.deepEqual(await f_tabIds(f), [f_V3, f_V2, f_V1], '每个版本应各渲染一个页签（创建倒序）');
  assert.ok((await tabs.locator(`[data-ver-id="${f_V2}"]`).textContent() || '').includes('v1.2'), '页签应显示版本名称');
  assert.ok((await tabs.locator(`[data-ver-id="${f_V2}"] .st`).textContent() || '').includes('失败'), '页签应带状态标签');
  // 预期 2：进入页面自动选中最新版本（现行口径），详情显示该版本、页签高亮
  assert.match(await tabs.locator(`[data-ver-id="${f_V3}"]`).getAttribute('class') || '', /active/, '最新版本页签应默认选中高亮');
  assert.ok((await f.page.locator('#buildView .rel-detail').textContent() || '').includes(f_V3), '详情应显示自动选中的最新版本');
  // 输入：点击 v1.2 页签
  await tabs.locator(`[data-ver-id="${f_V2}"]`).click();
  // 预期 3：页签选中高亮（active + aria-selected），详情区切到该版本且在页签行下方（全宽）
  assert.match(await tabs.locator(`[data-ver-id="${f_V2}"]`).getAttribute('class') || '', /active/, '点击后选中页签应高亮');
  assert.equal(await tabs.locator(`[data-ver-id="${f_V2}"]`).getAttribute('aria-selected'), 'true', '选中页签应 aria-selected=true');
  assert.doesNotMatch(await tabs.locator(`[data-ver-id="${f_V3}"]`).getAttribute('class') || '', /active/, '未选中页签不应高亮');
  const detail = f.page.locator('#buildView .rel-detail');
  assert.ok((await detail.textContent() || '').includes(f_V2), '详情区应切到所选版本');
  const below = await f.page.locator('#buildView').evaluate((view) => {
    const bar = document.querySelector('[aria-label="版本计划页签"]').getBoundingClientRect();
    const det = document.querySelector('#buildView .rel-detail').getBoundingClientRect();
    return { barBottom: bar.bottom, detTop: det.top, detWidth: det.width, viewWidth: view.getBoundingClientRect().width };
  });
  assert.ok(below.detTop >= below.barBottom, `详情区应位于页签行下方（detTop=${below.detTop} >= barBottom=${below.barBottom}）`);
  assert.ok(below.detWidth > below.viewWidth * 0.6, `详情区应占满整行宽度（${below.detWidth} vs 视口 ${below.viewWidth}）`);
  // 预期 4：详情五步页签保留
  assert.equal(await detail.locator('[data-step="plan"]').count(), 1, '详情五步页签应保留（概况步存在）');
});

/** 场景：默认 3 个页签与「更多」展开（SPEC-03）——5 个版本默认只渲染前 3 个（创建倒序），
 * 「更多」按钮提示剩余数；点击后全部页签渲染、按钮消失。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-04 默认三页签与更多展开', async function test_SC_BLD_LAYOUT_04_默认三页签与更多展开(t) {
  // 输入：五版本进入发布页（无搜索词）
  const f = await i_openBuild(t, { versions: f_FIVE });
  await f.page.locator('#buildView .rel-detail').waitFor();
  // 预期 1：默认只渲染前 3 个页签，顺序为创建倒序（-005 / -004 / -003）
  assert.deepEqual(await f_tabIds(f), [f_V5, f_V4, f_V3], '默认应按创建倒序只渲染前 3 个版本页签');
  // 预期 2：「更多」按钮可见，提示剩余 2 个
  const more = f.page.locator('#bldMoreVers');
  assert.equal(await more.count(), 1, '版本数超过 3 个时应渲染「更多」按钮（#bldMoreVers）');
  assert.equal(await more.getAttribute('title'), '显示其余 2 个版本计划', '「更多」按钮 title 应提示剩余数量');
  // 输入：点击「更多」
  await more.click();
  // 预期 3：全部 5 个页签渲染、按钮消失
  assert.deepEqual(await f_tabIds(f), [f_V5, f_V4, f_V3, f_V2, f_V1], '点击更多后应渲染全部版本页签');
  assert.equal(await more.count(), 0, '展开后「更多」按钮应消失');
});

/** 场景：版本数不超过 3 个时无「更多」按钮（SPEC-03）。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-05 少于等于三个版本无更多按钮', async function test_SC_BLD_LAYOUT_05_少于等于三个版本无更多按钮(t) {
  // 输入：两版本与三版本分别进入发布页
  const f2 = await i_openBuild(t, { versions: [f_ver(f_V1, 'v1.1'), f_ver(f_V2, 'v1.2')] });
  await f2.page.locator('#buildView .rel-detail').waitFor();
  // 预期 1：两版本全部可见、无「更多」按钮
  assert.deepEqual(await f_tabIds(f2), [f_V2, f_V1], '两版本应全部渲染为页签');
  assert.equal(await f2.page.locator('#bldMoreVers').count(), 0, '两版本不应出现「更多」按钮');
  const f3 = await i_openBuild(t, { versions: f_FIVE.slice(0, 3) });
  await f3.page.locator('#buildView .rel-detail').waitFor();
  // 预期 2：三版本恰好全部可见、同样无「更多」按钮
  assert.equal((await f_tabIds(f3)).length, 3, '三版本应全部渲染为页签');
  assert.equal(await f3.page.locator('#bldMoreVers').count(), 0, '三版本不应出现「更多」按钮');
});

/** 场景：模块搜索全局面板、页签行不收窄（SPEC-04，2026-12-08 对齐 REQ-20261207-002）——
 * 搜索词命中版本进右侧全局搜索结果面板（002 既有行为，作为护栏面断言，应为绿）；版本页签行
 * 不随搜索词收窄，保持默认渲染口径（前 3 个 +「更多」）；无匹配反馈在面板内呈现；清空搜索
 * 面板关闭、页签行保持默认口径。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-06 模块搜索全局面板且页签行不收窄', async function test_SC_BLD_LAYOUT_06_模块搜索过滤版本页签(t) {
  // 输入：五版本进入发布页，经左下角模块搜索框提交命中全部版本的词「v1」（REQ-20261207-002 起搜索为全局结果面板）
  const f = await i_openBuild(t, { versions: f_FIVE });
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('#searchToggle').click();
  await f.page.locator('#searchInput').fill('v1');
  await f.page.locator('#searchInput').press('Enter');
  // 预期 1（REQ-20261207-002 护栏面，应为绿）：全局搜索结果面板打开，「版本 5」组含全部 5 条版本命中（顺序随创建倒序）
  const panelText = await f.page.locator('#searchPanel').innerText({ timeout: 5_000 }).catch(() => '');
  assert.ok(panelText.includes('「v1」'), `搜索后右侧结果面板应打开且回显关键词（实得：${panelText.slice(0, 120)}）`);
  assert.ok(panelText.includes('版本 5'), '面板版本子组应显示 5 条命中');
  assert.deepEqual(
    await f.page.locator('#searchPanel .hit-row.version').evaluateAll((els) => els.map((el) => el.getAttribute('data-hit-id'))),
    [f_V5, f_V4, f_V3, f_V2, f_V1], '面板版本命中应恰为全部五个版本（创建倒序）');
  // 预期 2（本单红灯面，与 SC-04 同源）：版本页签行不随搜索词收窄，仍按默认口径渲染前 3 个、「更多」按钮保留
  assert.deepEqual(await f_tabIds(f), [f_V5, f_V4, f_V3], '搜索态版本页签行应保持默认渲染口径（前 3 个，不随搜索收窄）');
  assert.equal(await f.page.locator('#bldMoreVers').count(), 1, '搜索态「更多」按钮应保留（页签行不因搜索改变）');
  // 输入：改搜不存在的词
  await f.page.locator('#searchInput').fill('不存在的版本');
  await f.page.locator('#searchInput').press('Enter');
  // 预期 3（REQ-20261207-002 护栏面）：无匹配反馈在面板内如实呈现
  const panelText2 = await f.page.locator('#searchPanel').innerText({ timeout: 5_000 }).catch(() => '');
  assert.ok(panelText2.includes('未找到匹配结果'), `无匹配时面板应呈现无匹配反馈（实得：${panelText2.slice(0, 120)}）`);
  // 输入：清空搜索
  await f.page.locator('#searchInput').fill('');
  await f.page.locator('#searchInput').press('Enter');
  // 预期 4：面板关闭；页签行保持默认口径（前 3 个 +「更多」）
  await f.page.locator('#searchPanel').waitFor({ state: 'detached', timeout: 5_000 }).catch(() => null);
  assert.equal(await f.page.locator('#searchPanel').count(), 0, '清空搜索后全局结果面板应关闭');
  assert.deepEqual(await f_tabIds(f), [f_V5, f_V4, f_V3], '清空搜索后版本页签行应保持默认 3 个页签');
  assert.equal(await f.page.locator('#bldMoreVers').count(), 1, '清空搜索后「更多」按钮应保留');
});

/** 场景：非 git 仓库引导空态（SPEC-06）——左缘导航仍在且可切换，内容区渲染既有引导空态，
 * 不渲染页签、「更多」与「＋ 新建版本」。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-07 非git仓库导航与空态', async function test_SC_BLD_LAYOUT_07_非git仓库导航与空态(t) {
  // 输入：非 git 世界进入发布页（等待渲染落定：引导空态出现即 ready）
  const f = await i_openBuild(t, { git: false, versions: [f_ver(f_V1, 'v1.1')] });
  await f.page.locator('#buildView .rel-empty').waitFor();
  const rail = f.page.locator('#buildView .bld-rail');
  // 预期 1：左缘导航仍渲染且两入口可见
  assert.equal(await rail.count(), 1, '非 git 世界左缘导航栏仍应渲染');
  assert.equal(await rail.locator('[data-bld-tab="versions"]').count(), 1, '非 git 世界「版本计划」入口仍应可见');
  assert.equal(await rail.locator('[data-bld-tab="branches"]').count(), 1, '非 git 世界「分支浏览」入口仍应可见');
  // 预期 2：内容区为既有引导空态
  assert.ok((await f.page.locator('#buildView .rel-empty').textContent() || '').includes('当前项目不是 git 仓库'), '内容区应为既有引导空态');
  // 预期 3：不渲染版本页签行、「更多」与「＋ 新建版本」
  assert.equal(await f_tabsRow(f).count(), 0, '非 git 世界不应渲染版本页签行');
  assert.equal(await f.page.locator('#bldMoreVers').count(), 0, '非 git 世界不应有「更多」按钮');
  assert.equal(await f.page.locator('#bldNewBtn').count(), 0, '非 git 世界不应有「＋ 新建版本」按钮');
  // 输入：切到分支浏览
  await rail.locator('[data-bld-tab="branches"]').click();
  await f.page.locator('#buildView .rel-empty').waitFor();
  // 预期 4：非 git 分支浏览同样给引导空态，导航高亮随之切换
  assert.ok((await f.page.locator('#buildView').textContent() || '').includes('分支浏览与同步需要 git 仓库'), '非 git 分支浏览应给引导空态');
  assert.match(await rail.locator('[data-bld-tab="branches"]').getAttribute('class') || '', /active/, '切后分支入口应高亮');
});

/** 场景：零版本空态（SPEC-07）——页签行容器仍在并显示既有空态文案，「＋ 新建版本」保留，
 * 无页签与「更多」。
 * 单号 REQ-20261207-004。 */
test('SC-BLD-LAYOUT-08 零版本页签行空态', async function test_SC_BLD_LAYOUT_08_零版本页签行空态(t) {
  // 输入：零版本进入发布页
  const f = await i_openBuild(t, { versions: [] });
  await f.page.locator('#buildView .rel-detail').waitFor();
  const tabs = f_tabsRow(f);
  // 预期 1：页签行容器渲染，显示既有空态文案
  assert.equal(await tabs.count(), 1, '零版本时页签行容器仍应渲染');
  assert.ok((await tabs.textContent() || '').includes('暂无版本计划'), '页签行应显示既有空态文案');
  // 预期 2：无页签、无「更多」；「＋ 新建版本」按钮保留（页签行右端）
  assert.equal(await tabs.locator('[data-ver-id]').count(), 0, '零版本不应有版本页签');
  assert.equal(await f.page.locator('#bldMoreVers').count(), 0, '零版本不应有「更多」按钮');
  assert.equal(await f.page.locator('#bldNewBtn').count(), 1, '零版本「＋ 新建版本」按钮应保留');
  // 预期 3：详情区显示引导文案（无选中版本）
  assert.ok((await f.page.locator('#buildView .rel-detail').textContent() || '').includes('点击上方版本页签查看详情'), '零版本详情区应显示引导文案');
});
