// BUG-20261208-001 发布模块多处文案没有 i18n：英文模式下发布模块（版本计划 + 五步详情 + 侧拉面板
// + 确认框）的大量界面文案在词典无词条，翻译不命中保持中文原文，界面中英混排。
// 本文件按 README 预期行为 EXPECT-01～09 登记红灯用例（缺陷未修复，全部应真实跑红）：
// 断言口径是「英文模式下对应界面节点无中文字符与全角标点残留」（不锁定修复后的具体英文措辞，
// 词典词条措辞由实现按既有风格落定）；用户数据（版本名 / 单号 / 时间等）与 data-i18n-skip
// 标识（如语言名「cn · 中文」）按设计不翻译，不在断言范围。
// 断言方式：词典已有的文案节点（扫描确认不受本缺陷影响）用 expect + 无中文正则作「翻译管线已
// 应用」的等待锚点（缺陷修复前后都为绿）；缺陷节点用 node:assert 的 doesNotMatch 做红灯断言。
// EXPECT-10（中英往返还原）为护栏预期，缺陷修复前必然成立（中文即原文），按 test-cases.md 的
// 豁免说明不单独登记用例。
// 装配：ui 分区，经 i_openBuild → i_openBoard（spawn `atb serve` + lite-browser 真实页面），
// 种子为四个状态的版本计划（draft / merged / merged+release.confirmedAt / failed 无关联条目）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 修订（2026-12-08 第二轮分析）：REQ-20261207-004 布局优化合入后版本条目由左侧卡片改为顶部
// 页签（button.bld-ver-tab[data-ver-id]，默认只渲染 3 个、其余经「更多」#bldMoreVers 展开），
// 原卡片信息行改为页签悬停提示 title，「＋ 新建版本」移到页签行工具区，删除 / AI 完善键迁
// 详情概况步操作行（.bld-plan-acts），模块导航为 nav.bld-rail；业务预期（缺词条断言）不变，
// 仅修选择器与操作口径（同族复核：新 aria「发布模块导航」「版本计划页签」REQ-20261207-004 已
// 登记词条，转为绿锚点；页签悬停提示插值串仍无词条，保持缺陷断言）。
// 修订（2026-12-08 第三轮分析，run-20261208-032550-509e）：实现已随停放恢复，SC-01～08 转绿后
// 两例卡在本文件 f_selectVersion 的流程假设——它等待「选中版本后回概况步（#bldEditInfo）」，
// 但真实行为是切版本保留当前五步（selectVersion 不重置 step，REQ-20261207-004 快照语义不变），
// 点过步骤页签后再选版本必超时。第三轮把等待口径改为「页签选中态生效 + 当前所在步面板出现」，
// 不依赖步骤重置。另 SC-09 登记的红灯点（发布步长段残留中文）已由 BUG-20261208-002 修复合入
// dev（说明段拆「尚未发布。」/ 流程长句 / 未合并后缀三个独立节点并补齐词条），发布步面板已无
// 本单未译残留——SC-09 按护栏豁免口径转为「已翻译」守护断言（预期 2/3 改整面板自动等待断言），
// 不再作为红灯登记用例（test-cases.md EXPECT-08 节留豁免说明）；SC-10 的 title 断言改为
// 「先等 title 属性出现（pf 装配完成）再断言无中文」的自动等待形式，消除与装配的竞态。
// 修订（2026-12-16 分析，BUG-20261216-002）：SC-07 原绿锚点「④ AI 翻译」按钮在文档步 loading
// 态即渲染（操作条恒渲染）且文本已有词条，锚点在 pf 数据就绪前就通过；随后 fetch 返回触发
// ready 整树重建（中文模板），i18n 管线经 MutationObserver + setTimeout(0) 异步重翻（i18n.js
// f_scheduleTranslate），重建与重翻之间露出中文窗口——紧跟其后的一次性读取（f_assertNoCjk）
// 落在窗口内就读到中文，并行跑（同族三文件各带 serve + 浏览器，事件循环争用推迟重翻定时器）
// 偶发 1/6 红灯（run-20261216-1083）。修订：锚点改用 ready 态才渲染的提交门禁行
//（.bld-docs-gate）自身的自动等待断言——翻译管线单趟同步整树重翻，门禁行已译即本渲染整树
// 重翻已落地，其后各项一次性读取不再与重翻竞态；原六项断言全部保留（锚点升级为更强的
// 自动等待形式，无删减）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild } from '../../lib/lite-build-util.mjs';

const f_DRAFT = 'BLD-20260921-001';
const f_MERGED = 'BLD-20260921-003';
const f_PUBLISHED = 'BLD-20260921-004';
const f_FAILED = 'BLD-20260921-005';
const f_H1 = 'a'.repeat(40);

// 版本记录夹具：四状态覆盖页签悬停提示的各阶段值与插值形态（merged 带 releasedAt →「发布于」段；
// published → 已发布徽标 title「发布成功：（v0.5.1）」；failed 且无关联条目 → merge 页签锁定提示）
function f_ver(id, name, status = 'draft', extra = {}) {
  return {
    id, name, version: '0.5.1', description: `描述 ${name}`, status, targetBranch: 'main', released: false,
    releasedAt: status === 'merged' ? '2026-09-21T03:00:00.000Z' : null,
    items: [{ itemId: 'REQ-20260921-013', commit: f_H1, title: '演示需求', mergedAt: status === 'merged' ? '2026-09-21T03:00:00.000Z' : null, mergeError: null }],
    createdAt: '2026-09-21T01:00:00.000Z', updatedAt: '2026-09-21T02:00:00.000Z',
    merge: { startedAt: null, finishedAt: null, error: null, baseBranch: 'dev' },
    ...extra,
  };
}
const f_VERSIONS = [
  f_ver(f_DRAFT, 'd1'),
  f_ver(f_MERGED, 'm2', 'merged'),
  f_ver(f_PUBLISHED, 'p1', 'merged', { release: { confirmedAt: '2026-09-21T04:00:00.000Z' } }),
  f_ver(f_FAILED, 'f1', 'failed', { items: [] }),
];
// 服务端按计划号倒序排列：默认可见前 3 个页签为 -005 / -004 / -003，草稿 -001 被「更多」折叠
const f_DEFAULT_TABS = [f_FAILED, f_PUBLISHED, f_MERGED];

// 英文模式下界面文案不得残留的字符集：汉字、CJK 标点（。、「」等）与全角标点（！？（）：＋等）
const f_NO_CJK = /^(?:(?![\u4e00-\u9fff\u3000-\u303f\uff01-\uff5f]).)*$/s;
const f_HAS_CJK = /[\u4e00-\u9fff\u3000-\u303f\uff01-\uff5f]/;

/** 输入：点顶栏语言按钮切到英文；预期：语言按钮变为「中」（英文态标志，词典既有行为，双向为绿锚点） */
async function f_toEnglish(page) {
  await page.locator('#btnLang').click();
  await expect(page.locator('#btnLang'), '语言按钮应切到英文态（按钮显示「中」）').toHaveText('中');
}

/** 等待首屏渲染落定：loading 结束且版本页签行（.bld-ver-tabs）已渲染（REQ-20261207-004 页签布局，
 * 与 build-ver-card 套件同一等待口径，此后读取页签计数不与首屏数据加载竞态） */
async function f_waitTabsRendered(f) {
  await expect(f.page.locator('#buildView .rel-loading'), '首屏 loading 态应结束').toHaveCount(0);
  await expect(f.page.locator('#buildView .bld-ver-tabs'), '版本页签行应已渲染').toBeVisible();
}

/** 各步骤面板容器选择器：概况步以编辑键（#bldEditInfo）为就绪标志，其余步骤以各自面板容器为
 * 标志（装配中的加载态渲染同一容器，数据就绪由用例自身的锚点 / 自动等待断言继续把关） */
const f_STEP_PANE = {
  plan: '#bldEditInfo',
  merge: '.bld-merge-pane',
  docs: '.bld-docs-pane',
  docmerge: '.bld-docmerge-pane',
  beta: '.bld-beta-pane',
  release: '.bld-rel-pane',
};

/** 输入：选中某版本计划页签；预期：页签进入选中态且「当前所在步」的面板出现。SPEC-03 默认只渲染
 * 前 3 个页签：目标页签尚未渲染（超出默认截断区）时先点「更多」展开再选中；≤3 页签下目标页签已在
 * DOM，此前置为空操作。等待口径不依赖回概况步——REQ-20261207-004 快照语义：切版本保留当前五步
 * （selectVersion 不重置 step，仅重置 rel / pf / 未保存编辑），点过步骤页签后再选版本仍在原步
 * （第三轮修订，run-20261208-032550-509e） */
async function f_selectVersion(f, id) {
  await f_waitTabsRendered(f);
  const tab = f.page.locator(`[data-ver-id="${id}"]`);
  if (await tab.count() === 0) {
    const more = f.page.locator('#bldMoreVers');
    if (await more.count() > 0) await more.click();
  }
  await tab.click();
  await expect(tab, '选中版本后页签应进入选中态').toHaveClass(/(?:^|\s)active(?:\s|$)/);
  await expect(tab, '选中版本后 aria-selected 应为 true').toHaveAttribute('aria-selected', 'true');
  const step = await f.page.locator('[data-step].active').getAttribute('data-step');
  await expect(f.page.locator(f_STEP_PANE[step] ?? '#bldEditInfo'), '选中版本后当前所在步面板应渲染').toBeVisible();
}

/** 输入：某界面节点的可见文本或属性值；断言：不含中文字符与全角标点（缺陷红灯断言，修复后转绿） */
async function f_assertNoCjk(locator, attr, note) {
  const value = attr ? await locator.getAttribute(attr, { timeout: 5000 }) : await locator.textContent({ timeout: 5000 });
  assert.doesNotMatch(String(value ?? ''), f_HAS_CJK, note);
}

/** 场景：EXPECT-01 版本计划列表区（页签悬停提示 / ＋ 新建版本 / 已发布徽标悬停说明 / 模块 aria）在英文
 * 模式下全部显示英文，无中文残段。单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-01 英文模式版本列表区无残留中文', async function test_SC_BUG_20261208_001_01_英文模式版本列表区无残留中文(t) {
  // 输入：四状态版本计划打开发布页，切英文
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_waitTabsRendered(f);
  await f_toEnglish(f.page);
  // 预期 1（绿锚点）：已合并版本页签状态标签（词典既有「代码已并入 · 文档与翻译未合并」词条，该页签
  // 在默认可见 3 个内）完成翻译，翻译管线已应用
  await expect(f.page.locator(`.bld-ver-tab[data-ver-id="${f_MERGED}"] span.st`), 'SC-01 锚点：已合并页签状态标签应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：「＋ 新建版本」按钮（页签行工具区）无中文残段（缺陷现状「＋ 新建版本」，词典只有无前缀的「新建版本」）
  await f_assertNoCjk(f.page.locator('#bldNewBtn'), null, 'BUG-20261208-001 SC-01：「＋ 新建版本」按钮应显示英文');
  // 预期 3：默认可见 3 个页签的悬停提示（汇总原卡片信息行：计划号 · 版本号 · 阶段 · N 个关联单 ·
  // 更新 · 发布于 插值串）无中文残段（覆盖 失败（可重试）/ 已发布 / 代码已并入 · 文档与翻译未合并 各阶段值）
  for (const ver of f_DEFAULT_TABS) {
    await f_assertNoCjk(f.page.locator(`.bld-ver-tab[data-ver-id="${ver}"]`), 'title', `BUG-20261208-001 SC-01：页签 ${ver} 悬停提示应显示英文`);
  }
  // 预期 4：已发布徽标（页签内状态标签）悬停说明无中文残段（缺陷现状「发布成功：（v0.5.1）」）
  await f_assertNoCjk(f.page.locator(`.bld-ver-tab[data-ver-id="${f_PUBLISHED}"] span.st`), 'title', 'BUG-20261208-001 SC-01：已发布徽标悬停说明应显示英文');
  // 预期 5（绿锚点）：「发布模块导航」「版本计划页签」aria-label（REQ-20261207-004 已登记词条）无中文残段
  await expect(f.page.locator('#buildView nav.bld-rail'), 'SC-01 锚点：发布模块导航 aria 应随词典翻译').toHaveAttribute('aria-label', f_NO_CJK);
  await expect(f.page.locator('#buildView .bld-ver-tabs'), 'SC-01 锚点：版本计划页签 aria 应随词典翻译').toHaveAttribute('aria-label', f_NO_CJK);
  // 输入：点「更多」展开被折叠页签（草稿为第 4 个，默认不渲染）
  await f.page.locator('#bldMoreVers').click();
  const draftTab = f.page.locator(`.bld-ver-tab[data-ver-id="${f_DRAFT}"]`);
  await expect(draftTab, '展开后草稿页签应渲染').toBeVisible();
  // 预期 6（绿锚点）：展开新增的草稿页签状态标签（词典既有「计划中」词条）随 MutationObserver 翻译
  await expect(draftTab.locator('span.st'), 'SC-01 锚点：草稿页签状态标签应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 7：草稿页签悬停提示无中文残段
  await f_assertNoCjk(draftTab, 'title', 'BUG-20261208-001 SC-01：页签 BLD-20260921-001 悬停提示应显示英文');
});

/** 场景：EXPECT-01 版本列表空态（无任何版本计划）在英文模式下显示英文空态引导。单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-02 英文模式版本列表空态无残留中文', async function test_SC_BUG_20261208_001_02_英文模式版本列表空态无残留中文(t) {
  // 输入：空版本列表打开发布页，切英文
  const f = await i_openBuild(t, { versions: [] });
  await f_waitTabsRendered(f);
  await f_toEnglish(f.page);
  // 预期 1（绿锚点）：发布模块导航「版本计划」按钮（词典既有词条）完成翻译，翻译管线已应用
  await expect(f.page.locator('#buildView [data-bld-tab="versions"]'), 'SC-02 锚点：发布模块导航按钮应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：列表空态引导句无中文残段（缺陷现状「暂无版本计划：点右上「＋ 新建版本」…」）
  await f_assertNoCjk(f.page.locator('.rel-empty-mini'), null, 'BUG-20261208-001 SC-02：列表空态引导应显示英文');
  // 预期 3：空态下「＋ 新建版本」入口仍在且为英文
  await f_assertNoCjk(f.page.locator('#bldNewBtn'), null, 'BUG-20261208-001 SC-02：空态下新建按钮应显示英文');
});

/** 场景：EXPECT-02 卡片操作（AI 完善 aria-label）与删除确认弹窗在英文模式下显示英文。
 * 单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-03 英文模式卡片操作与删除确认无残留中文', async function test_SC_BUG_20261208_001_03_英文模式卡片操作与删除确认无残留中文(t) {
  // 输入：选中草稿版本（第 4 个页签，先「更多」展开），切英文，打开删除确认弹窗
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  await f_toEnglish(f.page);
  // 预期 1（绿锚点）：概况步页签标签（词典既有词条）完成翻译，翻译管线已应用
  await expect(f.page.locator('[data-step="plan"]'), 'SC-03 锚点：概况步页签应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：概况步操作行「AI 完善 <版本号>」aria-label 无中文残段（「AI 完善 ◇」插值词条缺失）
  await f_assertNoCjk(f.page.locator(`.bld-plan-acts [data-ver-answer="${f_DRAFT}"]`), 'aria-label', 'BUG-20261208-001 SC-03：AI 完善 aria-label 应显示英文');
  // 输入：点概况步操作行删除键（REQ-20261207-004 SPEC-05 自卡片迁入概况步）打开确认弹窗
  await f.page.locator(`.bld-plan-acts [data-ver-delete="${f_DRAFT}"]`).click();
  const wrap = f.page.locator('#bldDeleteWrap');
  await expect(wrap, '删除确认弹窗应打开').toBeVisible();
  // 预期 3（绿锚点）：弹窗标题（词典既有「删除版本（◇）」词条）完成翻译
  await expect(wrap.locator('.rel-modal h3'), 'SC-03 锚点：删除确认弹窗标题应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 4：弹窗 aria-label「删除版本确认」无中文残段
  await f_assertNoCjk(wrap, 'aria-label', 'BUG-20261208-001 SC-03：删除确认弹窗 aria-label 应显示英文');
  // 预期 5：弹窗正文（版本「◇」当前状态：…，共 N 个关联单。+ 差异化提示 + 不可撤销提示）无中文残段
  await f_assertNoCjk(wrap.locator('.rel-modal-body'), null, 'BUG-20261208-001 SC-03：删除确认弹窗正文应显示英文');
  // 预期 6：「确认删除」按钮无中文残段
  await f_assertNoCjk(wrap.locator('#bldDeleteGo'), null, 'BUG-20261208-001 SC-03：确认删除按钮应显示英文');
});

/** 场景：EXPECT-03 新建版本侧拉面板（版本名称标签 / 占位符 / 候选空态 / 关闭按钮 aria）在英文模式下
 * 显示英文。单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-04 英文模式新建版本面板无残留中文', async function test_SC_BUG_20261208_001_04_英文模式新建版本面板无残留中文(t) {
  // 输入：切英文后打开「＋ 新建版本」侧拉面板（看板无 done 条目 → 候选为空态）
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_toEnglish(f.page);
  await f.page.locator('#bldNewBtn').click();
  const panel = f.page.locator('aside.rel-panel');
  await expect(panel, '新建版本面板应打开').toBeVisible();
  // 预期 1（绿锚点）：面板标题 aria-label（词典既有「新建版本」词条）完成翻译
  await expect(panel, 'SC-04 锚点：面板标题 aria-label 应随词典翻译').toHaveAttribute('aria-label', f_NO_CJK);
  // 预期 2：版本名称输入框占位符无中文残段（缺陷现状「v1.0 / 2026-09 冲刺」）
  await f_assertNoCjk(panel.locator('#bldNewName'), 'placeholder', 'BUG-20261208-001 SC-04：版本名称占位符应显示英文');
  // 预期 3：面板整体文案无中文残段（含标签「版本名称（留空自动命名「版本 YYYYMMDD-HHMM」）」
  // 与候选空态「暂无可纳入版本的条目」）
  await f_assertNoCjk(panel, null, 'BUG-20261208-001 SC-04：面板整体文案应显示英文');
  // 预期 4：关闭按钮 aria-label「关闭面板」无中文残段
  await f_assertNoCjk(panel.locator('#bldPanelClose'), 'aria-label', 'BUG-20261208-001 SC-04：关闭面板 aria-label 应显示英文');
});

/** 场景：EXPECT-04 概况步详情头信息行（含「发布于」变体）与「＋ 添加条目」按钮在英文模式下显示英文。
 * 单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-05 英文模式概况详情头与添加条目无残留中文', async function test_SC_BUG_20261208_001_05_英文模式概况详情头与添加条目无残留中文(t) {
  // 输入：选中已合并版本（默认可见页签；详情头带「发布于」段），切英文
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_MERGED);
  await f_toEnglish(f.page);
  // 预期 1（绿锚点）：详情头状态徽标（词典既有「代码已并入 · 文档与翻译未合并」词条）完成翻译
  await expect(f.page.locator('.rel-detail-head span.st'), 'SC-05 锚点：详情头状态徽标应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：详情头信息行无中文残段（缺陷现状「BLD-… · 版本号 0.5.1 · 更新 … · 发布于 … · 阶段 … · N 个关联单」）
  await f_assertNoCjk(f.page.locator('.rel-detail-head p.muted.small'), null, 'BUG-20261208-001 SC-05：详情头信息行应显示英文');
  // 预期 3：「＋ 添加条目」按钮无中文残段（词典只有无前缀的「添加条目」）
  await f_assertNoCjk(f.page.locator('#bldAddItem'), null, 'BUG-20261208-001 SC-05：「＋ 添加条目」按钮应显示英文');
});

/** 场景：EXPECT-05 挑选合并步（当前分支行 / cherry-pick 说明）与合并确认框在英文模式下显示英文。
 * 单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-06 英文模式挑选合并步与确认框无残留中文', async function test_SC_BUG_20261208_001_06_英文模式挑选合并步与确认框无残留中文(t) {
  // 输入：选中草稿版本（第 4 个页签，先「更多」展开），切英文，进入挑选合并步
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  await f_toEnglish(f.page);
  await f.page.locator('[data-step="merge"]').click();
  // 预期 1（绿锚点）：「挑选合并到 main」按钮（词典既有词条）完成翻译，五步装配已就绪
  await expect(f.page.locator('.bld-merge-pane button'), 'SC-06 锚点：挑选合并按钮应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：合并步整面板无中文残段（含「当前分支 dev · 目标主分支 …（合并经临时工作树隔离执行…）」
  // 与「把所选提交按 hash 去重、按拓扑顺序 cherry-pick 进 main；……」两条缺陷文案）
  await f_assertNoCjk(f.page.locator('.bld-merge-pane'), null, 'BUG-20261208-001 SC-06：挑选合并步面板应显示英文');
  // 输入：点「挑选合并到 main」打开合并确认框
  await f.page.locator(`[data-ver-merge="${f_DRAFT}"]`).click();
  const wrap = f.page.locator('#bldMergeWrap');
  await expect(wrap, '合并确认框应打开').toBeVisible();
  // 预期 3（绿锚点）：「取消」按钮（词典既有词条）完成翻译，确认框翻译已应用
  await expect(wrap.locator('#bldMergeCancel'), 'SC-06 锚点：取消按钮应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 4：确认框 aria-label「合并入 main 确认」与标题无中文残段
  await f_assertNoCjk(wrap, 'aria-label', 'BUG-20261208-001 SC-06：合并确认框 aria-label 应显示英文');
  await f_assertNoCjk(wrap.locator('.rel-modal h3'), null, 'BUG-20261208-001 SC-06：合并确认框标题应显示英文');
  // 预期 5：引导句（将把以下提交逐条合并入 main（--no-ff，……）——main 为元素内 ASCII 文本）与
  // 授权句（确认即授权本合并计划；……）无中文残段
  await f_assertNoCjk(wrap.locator('.rel-modal-body p').first(), null, 'BUG-20261208-001 SC-06：合并确认框引导句应显示英文');
  await f_assertNoCjk(wrap.locator('.rel-modal-body p.muted.small'), null, 'BUG-20261208-001 SC-06：合并确认框授权句应显示英文');
  // 预期 6：「确认合并」按钮无中文残段
  await f_assertNoCjk(wrap.locator('#bldMergeGo'), null, 'BUG-20261208-001 SC-06：确认合并按钮应显示英文');
});

/** 场景：EXPECT-06 文档与翻译步组合句（提交门禁缺口行 / 接口检测行 / 两个按钮缺口悬停说明 /
 * 文档空态行）在英文模式下整句显示英文、插值槽内状态词不残留。单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-07 英文模式文档与翻译步组合句无残留中文', async function test_SC_BUG_20261208_001_07_英文模式文档与翻译步组合句无残留中文(t) {
  // 输入：选中草稿版本（第 4 个页签，先「更多」展开），切英文，进入文档与翻译步（未编写发布文档 → 门禁缺口与空态行出现）
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  await f_toEnglish(f.page);
  await f.page.locator('[data-step="docs"]').click();
  // 预期 1（绿锚点兼门禁行断言）：提交门禁缺口行（.bld-docs-gate，仅 pf 数据就绪后渲染）
  // 整行随词典翻译无中文。BUG-20261216-002 修订：原锚点「④ AI 翻译」按钮在 loading 态即
  // 渲染且已有词条，锚点会在数据就绪前通过，其后 ready 重渲染与异步重翻（setTimeout(0)）
  // 之间的中文窗口被紧跟的一次性读取踩中（并行跑偶发红灯）。改锚 ready 态才出现的门禁行
  // 自身：翻译管线单趟同步整树重翻，门禁行已译即本渲染整树重翻已落地。
  await expect(f.page.locator('.bld-docs-gate'), 'SC-07 锚点：提交门禁缺口行应渲染完成并整行随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：提交门禁缺口行整行无中文残段（句式前半已有词条，缺陷现状「尚缺」清单里
  // 「README.md（未总结）、…」状态词残留）
  await f_assertNoCjk(f.page.locator('.bld-docs-gate'), null, 'BUG-20261208-001 SC-07：提交门禁缺口行应整行显示英文');
  // 预期 3：接口文档检测行无中文残段（缺陷现状「· 非 Node 项目，不做接口文档检测」）
  await f_assertNoCjk(f.page.locator('.bld-api-detect'), null, 'BUG-20261208-001 SC-07：接口文档检测行应显示英文');
  // 预期 4：「④ AI 翻译」按钮缺口悬停说明无中文残段（插值槽内「文件名（状态）」串残留）
  await f_assertNoCjk(f.page.locator('[data-pf-translate]'), 'title', 'BUG-20261208-001 SC-07：AI 翻译按钮缺口悬停说明应显示英文');
  // 预期 5：「⑤ 提交」按钮缺口悬停说明无中文残段（同上类）
  await f_assertNoCjk(f.page.locator('[data-pf-commit]'), 'title', 'BUG-20261208-001 SC-07：提交按钮缺口悬停说明应显示英文');
  // 预期 6：文档缺口空态行（尚未编写发布文档（… × 语言集 … + LICENSE.md 共 N 个文件））无中文残段
  await f_assertNoCjk(f.page.locator('.bld-docs-pane > p.muted.small'), null, 'BUG-20261208-001 SC-07：文档缺口空态行应显示英文');
});

/** 场景：EXPECT-07 文档合并步（重放说明 / ⚠ 暂不可合并文档及原因 / 重试说明）在英文模式下显示英文。
 * 单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-08 英文模式文档合并步无残留中文', async function test_SC_BUG_20261208_001_08_英文模式文档合并步无残留中文(t) {
  // 输入：选中草稿版本（第 4 个页签，先「更多」展开），切英文，进入文档合并步
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  await f_toEnglish(f.page);
  await f.page.locator('[data-step="docmerge"]').click();
  // 预期 1（绿锚点）：「文档合并入 main」执行按钮（词典既有词条）完成翻译，面板翻译管线已应用
  await expect(f.page.locator('[data-docs-merge]'), 'SC-08 锚点：文档合并按钮应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：整面板无中文残段（含「把审核通过的发布文档提交 cherry-pick 重放进 main：……」、
  // 「⚠ 暂不可合并文档：文档尚未编写提交（……）」、「已合入的文档提交重试不重复执行；……」）
  await f_assertNoCjk(f.page.locator('.bld-docmerge-pane'), null, 'BUG-20261208-001 SC-08：文档合并步面板应显示英文');
});

/** 场景：EXPECT-08 发布步长段两种形态（未合并带「当前版本未合并」后缀 / 已合并无后缀）在英文模式下
 * 显示英文。第三轮修订（run-20261208-032550-509e）：首轮登记的红灯点（整段残留中文）已由
 * BUG-20261208-002 修复合入 dev（说明段拆「尚未发布。」/ 流程长句 / 未合并后缀三个独立节点并补齐
 * 词条），发布步面板已无本单未译残留——本例按护栏豁免口径转为「已翻译」守护断言（预期 2/3 改整面板
 * 自动等待断言，修复后必绿），不再作为红灯登记用例，豁免理由见 test-cases.md EXPECT-08 节。
 * 单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-09 英文模式发布步长段无残留中文', async function test_SC_BUG_20261208_001_09_英文模式发布步长段无残留中文(t) {
  // 输入：选中草稿版本（第 4 个页签，先「更多」展开），切英文，进入发布步（未合并 → 长段带后缀）
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  await f_toEnglish(f.page);
  await f.page.locator('[data-step="release"]').click();
  // 预期 1（绿锚点）：发布步面板内「发布」按钮（词典既有词条）完成翻译，面板翻译管线已应用
  await expect(f.page.locator('.bld-rel-pane .bld-publish-btn'), 'SC-09 锚点：发布按钮应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2（守护）：草稿版本发布步整面板随词典翻译、无中文残段。锚定空闲态说明段（p.muted.small，
  // 仅在发布记录加载完成后渲染；加载态提示为 p.muted 不命中）——该段含「尚未发布。」、流程长句、
  // 「当前版本未合并，请先完成合并入 main。」后缀三个独立节点，自动等待越过渲染与翻译时差
  const relPaneDraft = f.page.locator(`.bld-rel-pane[data-rel-ver="${f_DRAFT}"]`);
  await expect(relPaneDraft.locator('p.muted.small'), 'SC-09 锚点：空闲态说明段应渲染并随词典翻译').toHaveText(f_NO_CJK);
  await expect(relPaneDraft, 'BUG-20261208-001 SC-09：发布步说明段（未合并变体）应显示英文').toHaveText(f_NO_CJK);
  // 输入：切到已合并版本（默认可见页签；切版本保留当前步，等待口径见 f_selectVersion；发布数据随
  // 版本重置，重点发布步页签重新装配），长段无后缀
  await f_selectVersion(f, f_MERGED);
  await f.page.locator('[data-step="release"]').click();
  // 预期 3（守护）：已合并版本的发布步整面板同样无中文残段（无「当前版本未合并」后缀）
  const relPaneMerged = f.page.locator(`.bld-rel-pane[data-rel-ver="${f_MERGED}"]`);
  await expect(relPaneMerged.locator('p.muted.small'), 'SC-09 锚点：空闲态说明段应渲染并随词典翻译').toHaveText(f_NO_CJK);
  await expect(relPaneMerged, 'BUG-20261208-001 SC-09：发布步说明段（已合并变体）应显示英文').toHaveText(f_NO_CJK);
});

/** 场景：EXPECT-09 锁定步骤页签的悬停原因（title）在英文模式下显示英文，覆盖四种页签位置
 * （无关联条目 → merge；未合并 → docs；文档未编写提交 → docmerge；未合并 → release 两种原因）。
 * 第三轮修订（run-20261208-032550-509e）：选中等待不依赖回概况步（f_selectVersion）；title 断言
 * 改「先等 title 属性出现（pf 装配完成）再断言无中文」的自动等待形式——切版本后 pf 重置、页签先
 * 无 title，装配完成才带锁定原因，一次性读取会与装配竞态读到空值。单号 BUG-20261208-001。 */
test('SC-BUG-20261208-001-10 英文模式步骤条门禁提示无残留中文', async function test_SC_BUG_20261208_001_10_英文模式步骤条门禁提示无残留中文(t) {
  // 输入：选中草稿版本（第 4 个页签，先「更多」展开；有关联条目未合并），切英文；页签锁定原因由
  // 五步装配（publish-plan）就绪后才渲染——进入发布步触发装配
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  await f_toEnglish(f.page);
  await f.page.locator('[data-step="release"]').click();
  // 预期 1（绿锚点）：发布步页签标签（词典既有词条）完成翻译，五步装配已就绪
  await expect(f.page.locator('[data-step="release"]'), 'SC-10 锚点：发布步页签应随词典翻译').toHaveText(f_NO_CJK);
  // 预期 2：文档与翻译页签锁定原因（挑选合并完成后，依据本版实际合入内容编写文档）无中文残段
  //（title 随 pf 装配出现并翻译后才断言，自动等待消除装配 / 翻译时差）
  await expect(f.page.locator('[data-step="docs"]'), 'BUG-20261208-001 SC-10：文档与翻译页签锁定原因应显示英文').toHaveAttribute('title', f_NO_CJK);
  // 预期 3：文档合并页签锁定原因（文档尚未编写提交（……））无中文残段
  await expect(f.page.locator('[data-step="docmerge"]'), 'BUG-20261208-001 SC-10：文档合并页签锁定原因应显示英文').toHaveAttribute('title', f_NO_CJK);
  // 预期 4：发布页签锁定原因（挑选合并完成后才能发布）无中文残段
  await expect(f.page.locator('[data-step="release"]'), 'BUG-20261208-001 SC-10：发布页签锁定原因应显示英文').toHaveAttribute('title', f_NO_CJK);
  // 输入：切到已合并版本（默认可见页签；切版本保留当前步且 pf 重置，重点发布步页签重新装配后
  // 发布页签原因变为「发布文档合并入 main 完成后才能发布（……）」）
  await f_selectVersion(f, f_MERGED);
  await f.page.locator('[data-step="release"]').click();
  // 预期 5：发布页签第二种锁定原因无中文残段
  await expect(f.page.locator('[data-step="release"]'), 'BUG-20261208-001 SC-10：发布页签锁定原因（文档未合并）应显示英文').toHaveAttribute('title', f_NO_CJK);
  // 输入：切到无关联条目的失败版本（默认可见页签；重点页签重新装配后 merge 页签锁定）
  await f_selectVersion(f, f_FAILED);
  await f.page.locator('[data-step="merge"]').click();
  // 预期 6：挑选合并页签锁定原因（暂无关联条目：……）无中文残段
  await expect(f.page.locator('[data-step="merge"]'), 'BUG-20261208-001 SC-10：挑选合并页签锁定原因应显示英文').toHaveAttribute('title', f_NO_CJK);
});
