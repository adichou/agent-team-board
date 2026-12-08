// 构建页版本页签与概况步浏览器功能用例：五步页签名称与顺序（概况第一步）、版本页签精简
//（动作入口只留详情步；REQ-20261207-004 起版本卡片改顶部多页签，删除键迁详情概况操作行）、
// 概况顶部操作行三键（AI 完善 → 编辑 → 删除）、切换版本换绑、merging / 已正式发布锁定禁用、
// 编辑草稿与 AI 完善弹窗共存、空态引导、版本号与发布于显示
//（REQ-20260921-013 / REQ-20260921-016 / REQ-20260922-006 页画面；布局迁移 REQ-20261207-004）。
// 版本 ID 须为 BLD-YYYYMMDD-NNN（build-store listVersions 目录名过滤口径）。
// 版本选中口径（REQ-20261207-004 SPEC-03）：默认只渲染前 3 个页签，选中与读页签一律经
// 展开前置（f_selectVersion 自动展开；VC-08 读页签提示前显式点「更多」），对旧卡片布局与
// ≤3 页签形态均为空操作。
// 首屏渲染落定等待（2026-12-08 第四轮连跑竞态修订）：i_openBuild 只等 #buildView 可见
//（loading 态「加载发布模块…」即满足），套件连跑时共享服务下首屏数据可能尚未取回——
// 读页签 / 「更多」计数前先经 f_waitTabsRendered 等 loading 结束且版本页签行渲染，
// 防止读到 0/0 计数、跳过「更多」展开后截断区外页签点击超时。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild } from '../../lib/lite-build-util.mjs';

const f_H1 = 'a'.repeat(40);
const f_DRAFT = 'BLD-20260921-001';
const f_MERGING = 'BLD-20260921-002';
const f_MERGED = 'BLD-20260921-003';
const f_PUSHED = 'BLD-20260921-004';
const f_FAILED = 'BLD-20260921-005';

// 版本记录夹具（对齐旧例 ver()：五状态版本齐全，version / releasedAt 供版本号显示用例）。
// 已正式发布以 release.confirmedAt 落账（isReleased 判定口径）；merging 瞬态在 lite 世界不可
// 静态铺设——/api/build/state 每次读取都经 recoverMerging 把持久 merging 重置为 failed（服务
// 重启恢复口径），故 merging 相关锁定断言以已正式发布锁定承接，merging 原断言记入台账说明。
function f_ver(id, name, status = 'draft', extra = {}) {
  return {
    id, name, version: '0.5.1', description: `描述 ${name}`, status, targetBranch: 'main', released: false,
    releasedAt: status === 'merged' ? '2026-09-21T03:00:00.000Z' : null,
    items: [{ itemId: 'REQ-20260921-013', commit: f_H1, title: '演示需求', mergedAt: status === 'merged' ? '2026-09-21T03:00:00.000Z' : null, mergeError: status === 'failed' ? 'conflict' : null }],
    createdAt: '2026-09-21T01:00:00.000Z', updatedAt: '2026-09-21T02:00:00.000Z',
    merge: { startedAt: null, finishedAt: null, error: status === 'failed' ? '模拟合并失败' : null, baseBranch: 'dev' },
    ...extra,
  };
}
const f_VERSIONS = [
  f_ver(f_DRAFT, 'd1'),
  f_ver(f_MERGING, 'm1', 'merging'),
  f_ver(f_MERGED, 'm2', 'merged'),
  f_ver(f_PUSHED, 'p1', 'merged', { release: { confirmedAt: '2026-09-21T04:00:00.000Z' } }),
  f_ver(f_FAILED, 'f1', 'failed'),
];

// 渲染落定等待：等首屏 loading（.rel-loading）结束且版本页签行（.bld-ver-tabs）渲染。
// render() 同步建树——页签行出现即默认 3 个页签与「更多」按钮已全部就位，此后的
// count 读取不再与首屏数据加载竞态。
async function f_waitTabsRendered(f) {
  await expect(f.page.locator('#buildView .rel-loading'), '首屏 loading 态应结束').toHaveCount(0);
  await expect(f.page.locator('#buildView .bld-ver-tabs'), '版本页签行应已渲染').toBeVisible();
}

async function f_selectVersion(f, id) {
  // REQ-20261207-004：版本条目改顶部页签（保留 data-ver-id 属性），点击页签选中。
  // SPEC-03 默认只渲染前 3 个页签：目标页签尚未渲染（超出默认截断区）时先点「更多」展开
  // 再选中；旧卡片布局与 ≤3 页签下目标页签已在 DOM，此前置为空操作。
  // 展开判断读计数前先等首屏渲染落定（连跑竞态修订，见文件头说明）。
  await f_waitTabsRendered(f);
  const tab = f.page.locator(`[data-ver-id="${id}"]`);
  if (await tab.count() === 0) {
    const more = f.page.locator('#bldMoreVers');
    if (await more.count() > 0) await more.click();
  }
  await tab.click();
  await expect(f.page.locator('#bldEditInfo'), "检查当前操作结果：f.page.locator('#bldEditInfo')").toBeVisible();
}

/** 场景：五步页签名称与顺序（REQ-20260926-002 五步重定义）——选中版本后步骤条为
 * 选择条目与提交 → 挑选合并 → 文档与翻译 → 文档合并 → 发布，第一步默认选中；外层
 * 「版本计划 / 分支浏览」导航保留。 单号 REQ-20260921-013（来源 req-20260921-013.test.mjs）。 */
test('SC-BUILD-VC-01 五步页签名称顺序与外层导航', async function test_SC_BUILD_VC_01_五步页签名称顺序与外层导航(t) {
  // 输入：五状态版本进入发布页，选中一个版本后步骤条渲染
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  // 预期 1：五步页签按序渲染，名称为新五步定义
  const steps = await f.page.locator('#buildView .rel-tab[data-step]').evaluateAll(
    (els) => els.map((el) => `${el.getAttribute('data-step')}:${el.textContent.trim()}`));
  assert.deepEqual(steps, ['plan:选择条目与提交', 'merge:挑选合并', 'docs:文档与翻译', 'docmerge:文档合并', 'release:发布'],
    '五步名称与顺序按 REQ-20260926-002 重定义');
  // 预期 2：概况步默认选中
  await expect(f.page.locator('#buildView [data-step="plan"]'), "概况步默认选中：f.page.locator('#buildView [data-step=\"plan\"]')").toHaveAttribute('aria-selected', 'true');
  // 预期 3：外层「版本计划 / 分支浏览」导航保留
  await expect(f.page.locator('#buildView [data-bld-tab="versions"]'), "外层「版本计划 / 分支浏览」导航保留：f.page.locator('#buildView [data-bld-tab=\"versions\"]')").toContainText('版本计划');
  await expect(f.page.locator('#buildView [data-bld-tab="branches"]'), "外层「版本计划 / 分支浏览」导航保留：f.page.locator('#buildView [data-bld-tab=\"branches\"]')").toContainText('分支浏览');
});

/** 场景：版本页签精简与删除键详情位（REQ-20261207-004 布局迁移）——页签行只放页签（名称 +
 * 状态标签），不渲染 AI 完善 / 合并入 main / 创建并预检 / 查看发布记录与删除入口；删除键迁至
 * 详情「选择条目与提交」步操作行第三位，作用于当前选中版本（quiet 弱化、aria-label 带版本号）；
 * 已正式发布选中时删除键禁用并提示只读，其余可删状态可用。
 * 单号 REQ-20260921-013（来源 req-20260921-013.test.mjs）。 单号 REQ-20260921-016（来源 req-20260921-016.test.mjs）。
 * 单号 REQ-20261207-004。 */
test('SC-BUILD-VC-02 页签精简与删除键详情位', async function test_SC_BUILD_VC_02_页签精简与删除键详情位(t) {
  // 输入：五状态版本进入发布页
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  const tabs = f.page.locator('#buildView [aria-label="版本计划页签"]');
  // 预期 1：页签行无四类迁出入口（AI 完善 / 合并 / 创建并预检 / 查看发布记录）与删除键
  assert.equal(await tabs.count(), 1, '版本计划内容区顶部应渲染版本页签行（aria-label=版本计划页签）');
  for (const marker of ['[data-ver-answer]', '[data-ver-merge]', '[data-ver-release]', '[data-ver-release-view]', '[data-ver-delete]'])
    await expect(tabs.locator(marker), "页签行无迁出入口与删除键：tabs.locator(marker)").toHaveCount(0, { message: `页签行不应有 ${marker}（迁往详情对应步骤）` });
  await expect(tabs.locator('.card-acts'), "页签行无操作行：tabs.locator('.card-acts')").toHaveCount(0, 'card-acts 操作行不再随卡片渲染');
  // 预期 2：删除键在详情概况步操作行，作用于当前选中版本，aria-label 带版本号
  //（merging 瞬态在 lite 世界不可静态铺设——recoverMerging 启动恢复口径，随 VC-05 同一说明记入台账）
  const detail = f.page.locator('#buildView .rel-detail');
  for (const id of [f_DRAFT, f_MERGED, f_FAILED]) {
    await f_selectVersion(f, id);
    const del = detail.locator(`.bld-plan-acts [data-ver-delete="${id}"]`);
    await expect(del, "详情操作行删除键随选中换绑：detail.locator(`.bld-plan-acts [data-ver-delete=\"${id}\"]`)").toHaveCount(1);
    await expect(del, "详情操作行删除键 aria-label：detail.locator(`.bld-plan-acts [data-ver-delete=\"${id}\"]`)").toHaveAttribute('aria-label', `删除 ${id}`);
    await expect(del, "可删状态删除键可用：detail.locator(`.bld-plan-acts [data-ver-delete=\"${id}\"]`)").toBeEnabled();
  }
  // 预期 3：已正式发布选中时删除键禁用并提示只读
  await f_selectVersion(f, f_PUSHED);
  const delPub = detail.locator('.bld-plan-acts [data-ver-delete]');
  await expect(delPub, "已正式发布删除键禁用：delPub").toBeDisabled();
  await expect(delPub, "已正式发布删除键只读提示：delPub").toHaveAttribute('title', '已发布，版本计划仅可查看；如需调整请新建版本');
});

/** 场景：详情标题栏三键——bld-plan-acts 内「AI 完善」→「编辑」→「删除」（删除为
 * REQ-20261207-004 自卡片迁入）依次排列、绑定当前选中版本；切至其余步骤入口隐藏、切回恢复。
 * 单号 REQ-20260921-013（来源 req-20260921-013.test.mjs）。 单号 REQ-20260921-016（来源 req-20260921-016.test.mjs）。
 * 单号 REQ-20261207-004。 */
test('SC-BUILD-VC-03 标题栏三键与切步隐藏', async function test_SC_BUILD_VC_03_标题栏三键与切步隐藏(t) {
  // 输入：选中 DRAFT 停在概况步
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  const detail = f.page.locator('#buildView .rel-detail');
  // 预期 1：操作行恰三键，顺序 AI 完善 → 编辑 → 删除；按钮绑定当前版本
  const acts = detail.locator('header.rel-detail-head .bld-plan-acts');
  assert.equal(await acts.locator('button').count(), 3, '详情标题栏应恰三键（AI 完善 → 编辑 → 删除）');
  const order = await acts.locator('button').evaluateAll((els) => els.map((el) =>
    el.getAttribute('data-ver-answer') != null ? 'answer' : el.id === 'bldEditInfo' ? 'edit' : el.getAttribute('data-ver-delete') != null ? 'delete' : 'other'));
  assert.deepEqual(order, ['answer', 'edit', 'delete'], '操作行应为 AI 完善 → 编辑 → 删除');
  await expect(acts.locator(`[data-ver-answer="${f_DRAFT}"]`), "操作行按钮绑定当前版本：acts.locator(`[data-ver-answer=\"${f_DRAFT}\"]`)").toHaveCount(1);
  await expect(acts.locator('[data-ver-answer]'), "操作行按钮绑定当前版本：acts.locator('[data-ver-answer]')").toHaveAttribute('aria-label', `AI 完善 ${f_DRAFT}`);
  await expect(acts.locator(`[data-ver-delete="${f_DRAFT}"]`), "删除键绑定当前选中版本：acts.locator(`[data-ver-delete=\"${f_DRAFT}\"]`)").toHaveCount(1);
  await expect(acts.locator('[data-ver-delete]'), "删除键 aria-label 带版本号：acts.locator('[data-ver-delete]')").toHaveAttribute('aria-label', `删除 ${f_DRAFT}`);
  // 输入：切至其余四步再切回
  for (const step of ['merge', 'docs', 'docmerge', 'release']) {
    await f.page.locator(`[data-step="${step}"]`).click();
    assert.equal(await detail.locator('.bld-plan-acts').count(), 0, `切至 ${step} 后整组操作按钮隐藏`);
    // 预期 2：其余步骤无概况入口（操作行属概况步）
    await expect(detail.locator('[data-ver-answer]'), "其余步骤无概况入口（操作行属概况步）：detail.locator('[data-ver-answer]')").toHaveCount(0, { message: `切至 ${step} 步后概况入口隐藏` });
  }
  await f.page.locator('[data-step="plan"]').click();
  // 预期 3：切回概况入口恢复
  await expect(acts.locator(`[data-ver-answer="${f_DRAFT}"]`), "切回概况入口恢复：detail.locator(`[data-ver-answer=\"${f_DRAFT}\"]`)").toBeVisible();
});

/** 场景：切换版本不串单——详情 AI 完善按钮随选中版本换绑，无参打开弹窗对应当前选中版本
 *（标题与提示词均取新版本）；删除键随迁详情操作行（REQ-20261207-004）后作用于当前选中版本，
 * 确认弹窗版本号与选中一致。
 * 单号 REQ-20260921-013（来源 req-20260921-013.test.mjs）。 单号 REQ-20260921-016（来源 req-20260921-016.test.mjs）。
 * 单号 REQ-20261207-004。 */
test('SC-BUILD-VC-04 切换版本换绑与弹窗对单', async function test_SC_BUILD_VC_04_切换版本换绑与弹窗对单(t) {
  // 输入：初始选中 DRAFT，切至 MERGED
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  await f_selectVersion(f, f_MERGED);
  const detail = f.page.locator('#buildView .rel-detail');
  // 预期 1：AI 完善按钮绑定新选中版本，旧绑定不再出现
  await expect(detail.locator(`[data-ver-answer="${f_MERGED}"]`), "AI 完善按钮绑定新选中版本，旧绑定不再出现：detail.locator(`[data-ver-answer=\"${f_MERGED}\"]`)").toHaveCount(1);
  await expect(detail.locator(`[data-ver-answer="${f_DRAFT}"]`), "AI 完善按钮绑定新选中版本，旧绑定不再出现：detail.locator(`[data-ver-answer=\"${f_DRAFT}\"]`)").toHaveCount(0);
  // 输入：点击 AI 完善（无参路径即按钮点击）
  await detail.locator('[data-ver-answer]').click();
  // 预期 2：弹窗对当前选中版本——标题带 MERGED、提示词为新版本描述
  await expect(f.page.locator('#bldAnswerWrap'), "弹窗对当前选中版本——标题带 MERGED、提示词为新版本描述：f.page.locator('#bldAnswerWrap')").toBeVisible();
  await expect(f.page.locator('#bldAnswerWrap'), "弹窗对当前选中版本——标题带 MERGED、提示词为新版本描述：f.page.locator('#bldAnswerWrap')").toContainText(`AI 完善（${f_MERGED}）`);
  await expect(f.page.locator('#bldAnswerWrap'), "弹窗对当前选中版本——标题带 MERGED、提示词为新版本描述：f.page.locator('#bldAnswerWrap')").toContainText('描述 m2');
  await f.page.locator('#bldAnswerClose').click();
  await expect(f.page.locator('#bldAnswerWrap'), "弹窗对当前选中版本——标题带 MERGED、提示词为新版本描述：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  // 输入：选中 DRAFT 后点详情操作行删除键（REQ-20261207-004：删除键迁详情，作用于当前选中版本）
  await f_selectVersion(f, f_DRAFT);
  const detailDelete = f.page.locator('#buildView .rel-detail .bld-plan-acts [data-ver-delete]');
  assert.equal(await detailDelete.count(), 1, '详情操作行应有当前选中版本的删除键');
  await detailDelete.click();
  // 预期 3：删除确认对当前选中版本打开
  await expect(f.page.locator('#buildView'), "删除确认按当前选中版本打开：f.page.locator('#buildView')").toContainText(`删除版本（${f_DRAFT}）`);
});

/** 场景：锁定规则沿用——已正式发布禁用 AI 完善并说明、编辑不受牵连仍可用；已合并未推送 /
 * draft 两者可用（可用态 title 说明动作）。merging 瞬态锁定（「合并中，请稍候……」）在 lite
 * 世界不可静态铺设（recoverMerging 启动恢复口径），随退役记入台账说明。
 * 单号 REQ-20260921-013（来源 req-20260921-013.test.mjs）。 单号 REQ-20260921-016（来源 req-20260921-016.test.mjs）。 */
test('SC-BUILD-VC-05 已发布锁定与可用态', async function test_SC_BUILD_VC_05_已发布锁定与可用态(t) {
  // 输入：依次选中已正式发布 / 已合并未推送 / draft 版本
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  const detail = f.page.locator('#buildView .rel-detail');
  // 预期 1：已正式发布——AI 完善与编辑双双只读禁用（现行发布锁定只读文案口径）
  await f_selectVersion(f, f_PUSHED);
  for (const sel of ['[data-ver-answer]', '#bldEditInfo']) {
    await expect(detail.locator(sel), "已正式发布——AI 完善与编辑双双只读禁用（现行发布锁定只读文案口径）：detail.locator(sel)").toBeDisabled();
    await expect(detail.locator(sel), "已正式发布——AI 完善与编辑双双只读禁用（现行发布锁定只读文案口径）：detail.locator(sel)")
      .toHaveAttribute('title', '已发布，版本计划仅可查看；如需调整请新建版本');
  }
  // 预期 2：已合并未推送与 draft 均可用，可用态 title 说明动作
  for (const id of [f_MERGED, f_DRAFT]) {
    await f_selectVersion(f, id);
    await expect(detail.locator('[data-ver-answer]'), "已合并未推送与 draft 均可用，可用态 title 说明动作：detail.locator('[data-ver-answer]')").toBeEnabled();
    await expect(detail.locator('[data-ver-answer]'), "已合并未推送与 draft 均可用，可用态 title 说明动作：detail.locator('[data-ver-answer]')")
      .toHaveAttribute('title', '复制提示词给 Agent，回答直接粘贴回本弹窗自动解析');
  }
});

/** 场景：编辑草稿与 AI 完善弹窗共存——进入就地编辑表单时编辑键让位、AI 完善保留原位；表单
 * 草稿不被弹窗静默覆盖，关闭弹窗后草稿仍在；取消编辑后两键恢复。
 * 单号 REQ-20260921-013（来源 req-20260921-013.test.mjs）。 单号 REQ-20260921-016（来源 req-20260921-016.test.mjs）。 */
test('SC-BUILD-VC-06 编辑草稿与 AI 弹窗共存', async function test_SC_BUILD_VC_06_编辑草稿与_AI_弹窗共存(t) {
  // 输入：选中 DRAFT，打开就地编辑表单并输入未保存草稿
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  await f_selectVersion(f, f_DRAFT);
  const detail = f.page.locator('#buildView .rel-detail');
  await detail.locator('#bldEditInfo').click();
  // 预期 1：编辑表单打开，编辑键让位、AI 完善保留原位
  await expect(detail.locator('.bld-plan-edit'), "编辑表单打开，编辑键让位、AI 完善保留原位：detail.locator('.bld-plan-edit')").toBeVisible();
  await expect(detail.locator('#bldEditInfo'), "编辑表单打开，编辑键让位、AI 完善保留原位：detail.locator('#bldEditInfo')").toHaveCount(0);
  await expect(detail.locator(`[data-ver-answer="${f_DRAFT}"]`), "编辑表单打开，编辑键让位、AI 完善保留原位：detail.locator(`[data-ver-answer=\"${f_DRAFT}\"]`)").toBeVisible();
  // 输入：填写名称草稿，再打开 AI 完善弹窗
  await detail.locator('.bld-plan-name').fill('未保存的新名称');
  await detail.locator(`[data-ver-answer="${f_DRAFT}"]`).click();
  // 预期 2：弹窗打开且编辑表单并存，草稿值未被静默覆盖
  await expect(f.page.locator('#bldAnswerWrap'), "弹窗打开且编辑表单并存，草稿值未被静默覆盖：f.page.locator('#bldAnswerWrap')").toBeVisible();
  await expect(detail.locator('.bld-plan-edit'), "弹窗打开且编辑表单并存，草稿值未被静默覆盖：detail.locator('.bld-plan-edit')").toBeVisible();
  await expect(detail.locator('.bld-plan-name'), "弹窗打开且编辑表单并存，草稿值未被静默覆盖：detail.locator('.bld-plan-name')").toHaveValue('未保存的新名称');
  // 输入：关闭 AI 完善弹窗
  await f.page.locator('#bldAnswerClose').click();
  await expect(f.page.locator('#bldAnswerWrap'), "弹窗打开且编辑表单并存，草稿值未被静默覆盖：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  // 预期 3：关闭弹窗后编辑草稿仍在
  await expect(detail.locator('.bld-plan-name'), "关闭弹窗后编辑草稿仍在：detail.locator('.bld-plan-name')").toHaveValue('未保存的新名称');
  // 输入：取消编辑
  await detail.locator('#bldPlanCancel').click();
  // 预期 4：表单关闭，两键恢复
  await expect(detail.locator('.bld-plan-edit'), "表单关闭，两键恢复：detail.locator('.bld-plan-edit')").toHaveCount(0);
  await expect(detail.locator('#bldEditInfo'), "表单关闭，两键恢复：detail.locator('#bldEditInfo')").toBeVisible();
  await expect(detail.locator(`[data-ver-answer="${f_DRAFT}"]`), "表单关闭，两键恢复：detail.locator(`[data-ver-answer=\"${f_DRAFT}\"]`)").toBeVisible();
});

/** 场景：无版本空态——页签行空态引导、详情显示选择引导、无 AI 完善入口（未确定版本无写入按钮）。
 * 单号 REQ-20260921-013（来源 req-20260921-013.test.mjs）。 单号 REQ-20261207-004（引导文案随布局迁移改「上方页签」）。 */
test('SC-BUILD-VC-07 无版本空态引导', async function test_SC_BUILD_VC_07_无版本空态引导(t) {
  // 输入：零版本进入发布页
  const f = await i_openBuild(t, { versions: [] });
  // 预期 1：页签行空态引导保留
  await expect(f.page.locator('#buildView'), "列表空态引导保留：f.page.locator('#buildView')").toContainText('暂无版本计划');
  // 预期 2：详情区显示选择引导（引导方向随布局迁移由「左侧版本」改为「上方页签」）
  const guide = await f.page.locator('#buildView .rel-detail').textContent();
  assert.ok((guide || '').includes('点击上方版本页签查看详情'), `零版本详情区应显示「点击上方版本页签查看详情」（实际：${guide}）`);
  // 预期 3：未确定版本无 AI 完善入口
  await expect(f.page.locator('#buildView [data-ver-answer]'), "未确定版本无 AI 完善入口：f.page.locator('#buildView [data-ver-answer]')").toHaveCount(0);
});

/** 场景：版本号与发布于显示（REQ-20261207-004 布局迁移）——原卡片元信息（版本号 x.y.z /
 * 阶段 / 关联单数 / 发布于）汇总到页签悬停提示，并并入详情头部元信息行（含阶段与关联单数）；
 * 创建版本表单提供版本号输入。
 * 单号 REQ-20260922-006（来源 req-20260922-006.test.mjs）。 单号 REQ-20261207-004。 */
test('SC-BUILD-VC-08 版本号与发布于显示', async function test_SC_BUILD_VC_08_版本号与发布于显示(t) {
  // 输入：带 version 字段与 releasedAt 的版本（MERGED 已发布时间）
  const f = await i_openBuild(t, { versions: f_VERSIONS });
  // 输入：先展开全部页签再读页签提示（SPEC-03 默认截断前 3 个，DRAFT 页签在截断区外；
  // 旧卡片布局全量可见、无「更多」按钮时跳过）——展开判断读计数前先等首屏渲染落定
  //（连跑竞态修订，见文件头说明）
  const more = f.page.locator('#bldMoreVers');
  await f_waitTabsRendered(f);
  if (await more.count() > 0) await more.click();
  await f_selectVersion(f, f_MERGED);
  // 预期 1：MERGED 页签悬停提示汇总版本号 0.5.1 与「发布于」时间
  const tabMerged = f.page.locator(`#buildView [aria-label="版本计划页签"] [data-ver-id="${f_MERGED}"]`);
  assert.equal(await tabMerged.count(), 1, '版本页签行应渲染 MERGED 版本页签');
  const mergedTitle = await tabMerged.getAttribute('title');
  assert.ok(mergedTitle && mergedTitle.includes('0.5.1'), `MERGED 页签提示应含版本号 0.5.1（实际：${mergedTitle}）`);
  assert.ok(mergedTitle && mergedTitle.includes('发布于'), `MERGED 页签提示应含「发布于」（实际：${mergedTitle}）`);
  // 预期 2：未发布版本（DRAFT）页签提示不带「发布于」（releasedAt 为空）
  const tabDraft = f.page.locator(`#buildView [aria-label="版本计划页签"] [data-ver-id="${f_DRAFT}"]`);
  const draftTitle = await tabDraft.getAttribute('title');
  assert.ok(draftTitle && draftTitle.includes('0.5.1'), `DRAFT 页签提示应含版本号（实际：${draftTitle}）`);
  assert.ok(!draftTitle.includes('发布于'), `DRAFT 页签提示不应含「发布于」（实际：${draftTitle}）`);
  // 预期 3：详情头部元信息行含版本号、阶段、关联单数与「发布于」
  const meta = f.page.locator('#buildView .rel-detail-head p');
  await expect(meta, "详情元信息含版本号：meta").toContainText('0.5.1');
  await expect(meta, "详情元信息含阶段：meta").toContainText('阶段');
  await expect(meta, "详情元信息含关联单数：meta").toContainText('个关联单');
  await expect(meta, "详情元信息含发布于：meta").toContainText('发布于');
  // 输入：切到未发布版本
  await f_selectVersion(f, f_DRAFT);
  // 预期 4：未发布版本详情元信息不显示「发布于」
  await expect(f.page.locator('#buildView .rel-detail-head p'), "未发布版本详情无发布于：f.page.locator('#buildView .rel-detail-head p')").not.toContainText('发布于');
  // 输入：点页签行右端「＋ 新建版本」打开创建面板
  await f.page.locator('#bldNewBtn').click();
  // 预期 5：创建版本表单提供版本号输入（bldNewVersion）
  await expect(f.page.locator('#bldNewVersion'), "创建版本表单提供版本号输入（bldNewVersion）：f.page.locator('#bldNewVersion')").toHaveCount(1);
});
