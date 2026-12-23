// 任务模块布局重构浏览器功能用例（REQ-20261212-002）：左缘竖向导航（AI 分析 / AI 开发 /
// AI 总结 / AI 翻译 / 定时任务五入口，参照需求模块左缘状态栏与发布模块左缘导航 chips）、
// 内容区取消 980px 居中上限占满剩余宽度、「去新建 Zcode / Codex 会话」入口随迁内容区顶部、
// 窄屏左栏保留。契约（条目 README SPEC-01～SPEC-05）：左缘导航 nav.batch-rail
// [aria-label="任务模块导航"]，沿用 tabs batch-modes 导航栏类名与入口 .tab 类名、data-bmode
// 属性与文字不变；原头部行 .drawer-head 不再渲染；.batch-drawer 宽度 ≥ 任务模块宽度 85%
// （宽屏）；.ws-entry 在内容区顶部、不在被移除的头部行内。
// 分析阶段登记的红灯用例：新布局尚未实现。红灯断言一律用 node assert（ERR_ASSERTION，
// 门禁口径，见 settings-release-target-bug-20261204-010 头注），且每例首断言即红灯点
// （容器缺失，立即失败，不靠等待超时）；立即读取配合既有就绪标记等待渲染落定。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openDevelop, i_openRefine } from '../../lib/batch-util.mjs';

const f_MODE_TEXTS = ['AI 分析', 'AI 开发', 'AI 总结', 'AI 翻译', '定时任务'];
const f_rail = (f) => f.page.locator('#batchDrawer nav.batch-rail');
const f_railEntries = (f) => f_rail(f).locator('[data-bmode]');
const f_activeMode = async (f, mode) => {
  const cls = await f_rail(f).locator(`[data-bmode="${mode}"]`).getAttribute('class') || '';
  return /(^|\s)active(\s|$)/.test(cls);
};

/** 场景：左缘竖向导航结构与原头部行退场（SPEC-01）——任务模块左缘出现竖向导航栏，
 * 五个子模块入口竖排直排、契约类名与属性保留；原面板顶部头部行（横排页签 + 会话链接）不再渲染。
 * 输入：【界面】默认看板打开任务模块「AI 开发」面板。
 * 预期：左缘导航栏渲染（aria-label、契约类名、五入口文字与 data-bmode 沿用）；五入口竖排
 * 直排（横向对齐、自上而下、窄而高）且导航栏窄条；原头部行 .drawer-head 不再渲染。
 * 单号：REQ-20261212-002。 */
test('SC-TASK-RAIL-01 左缘竖向导航结构与原头部行退场', async function test_SC_TASK_RAIL_01_左缘竖向导航结构与原头部行退场(t) {
  // 输入：默认看板打开任务模块「AI 开发」面板（面板就绪即渲染落定）
  const f = await i_openDevelop(t);
  const rail = f_rail(f);
  // 预期 1：左缘导航栏渲染，aria-label、导航栏与入口的契约类名、五入口文字与 data-bmode 沿用
  assert.equal(await rail.count(), 1, '任务模块左缘应渲染竖向导航栏 nav.batch-rail');
  assert.equal(await rail.getAttribute('aria-label'), '任务模块导航', '导航栏 aria-label 应为「任务模块导航」');
  assert.match(await rail.getAttribute('class') || '', /(^|\s)batch-modes(\s|$)/, '导航栏应沿用 .batch-modes 类名（既有打开等待与页签枚举契约）');
  const entries = f_railEntries(f);
  assert.equal(await entries.count(), 5, '左缘导航应恰有五个子模块入口');
  assert.equal(await rail.locator('[data-bmode].tab').count(), 5, '五个入口应沿用 .tab 类名');
  const modes = await entries.evaluateAll((els) => els.map((el) => el.getAttribute('data-bmode')));
  assert.deepEqual([...modes].sort(), ['refine', 'develop', 'summary', 'translate', 'cron'].sort(),
    `五入口 data-bmode 应为 refine/develop/summary/translate/cron（实得 ${JSON.stringify(modes)}）`);
  const texts = await entries.allTextContents();
  assert.deepEqual([...texts].sort(), [...f_MODE_TEXTS].sort(),
    `入口文字应沿用原页签文案（实得 ${JSON.stringify(texts)}）`);
  // 预期 2：五入口竖排（x 对齐、y 递增、竖排直排形态：窄而高）且导航栏宽约 64px
  const boxes = await entries.evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }));
  for (let i_idx = 1; i_idx < boxes.length; i_idx += 1) {
    assert.ok(Math.abs(boxes[i_idx].x - boxes[0].x) <= 2, `五入口应横向对齐（第 ${i_idx + 1} 个与第 1 个 x 差 ${Math.abs(boxes[i_idx].x - boxes[0].x)}px）`);
    assert.ok(boxes[i_idx].y > boxes[i_idx - 1].y, `入口应自上而下排列（第 ${i_idx + 1} 个 y 应大于第 ${i_idx} 个）`);
  }
  for (let i_idx = 0; i_idx < boxes.length; i_idx += 1) {
    assert.ok(boxes[i_idx].w < 90 && boxes[i_idx].h >= 70,
      `入口应为竖排直排 chips 形态（宽 <90px、高 ≥70px，实得 ${boxes[i_idx].w}x${boxes[i_idx].h}）`);
  }
  const railBox = await rail.boundingBox();
  assert.ok(railBox && railBox.width < 90, `导航栏宽应约 64px（实得 ${railBox ? railBox.width : 'null'}）`);
  // 预期 3：原面板顶部头部行（横排页签 + 会话链接的 .drawer-head）不再渲染
  assert.equal(await f.page.locator('#batchDrawer .drawer-head').count(), 0, '原头部行 .drawer-head 不应再渲染');
});

/** 场景：左缘导航切换与快照记忆（SPEC-01）——点入口切子面板并高亮（AI 开发 → 定时任务 →
 * AI 分析），刷新后仍停留在最后入口（子模块快照口径不变）。
 * 输入：【界面】打开 AI 分析面板，依次点 AI 开发、定时任务、AI 分析入口后刷新页面。
 * 预期：点中入口高亮、内容区切对应子面板；刷新后仍停留最后入口（高亮与内容一致）、导航栏
 * 仍渲染。
 * 单号：REQ-20261212-002。 */
test('SC-TASK-RAIL-02 左缘导航切换与快照记忆', async function test_SC_TASK_RAIL_02_左缘导航切换与快照记忆(t) {
  // 输入：打开任务模块「AI 分析」面板，点左缘导航各入口
  const f = await i_openRefine(t);
  // 预期 1：AI 分析入口默认高亮（打开时模式）
  assert.equal(await f_rail(f).count(), 1, '左缘导航栏应渲染（后续切换断言的前提）');
  assert.ok(await f_activeMode(f, 'refine'), '打开 AI 分析时左缘 refine 入口应高亮');
  // 输入：点「AI 开发」入口
  await f_rail(f).locator('[data-bmode="develop"]').click();
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .chip.batch-st');
  // 预期 2：内容区切到 AI 开发（启动区或运行面板），入口高亮随之切换
  assert.ok(await f_activeMode(f, 'develop'), '点击后 AI 开发入口应高亮');
  assert.doesNotMatch(await f_rail(f).locator('[data-bmode="refine"]').getAttribute('class') || '', /(^|\s)active(\s|$)/, 'AI 分析入口应退高亮');
  // 输入：点「定时任务」入口
  await f_rail(f).locator('[data-bmode="cron"]').click();
  await f.page.waitForSelector('#batchDrawer .cron-panel');
  // 预期 3：内容区切到定时任务面板，入口高亮随之切换
  assert.ok(await f_activeMode(f, 'cron'), '定时任务入口应高亮');
  assert.ok((await f.page.locator('#batchDrawer .cron-panel').textContent() || '').includes('新建定时任务'), '内容区应渲染定时任务面板');
  // 输入：点回「AI 分析」入口
  await f_rail(f).locator('[data-bmode="refine"]').click();
  await f.page.waitForSelector('#batchDrawer .refine-create, #batchDrawer .chip.batch-st');
  // 预期 4：内容区切回 AI 分析（启动区或运行面板）
  assert.ok(await f_activeMode(f, 'refine'), '点回后 AI 分析入口应高亮');
  // 输入：刷新页面（快照恢复）
  await f.page.reload();
  await f.page.locator('#batchDrawer .batch-modes').waitFor();
  // 预期 5：刷新后仍停留在 AI 分析（入口高亮与内容区一致，快照口径不变）
  assert.ok(await f_activeMode(f, 'refine'), '刷新后 AI 分析入口仍应高亮');
  assert.equal(await f.page.locator('#batchDrawer nav.batch-rail').count(), 1, '刷新后左缘导航栏仍应渲染');
});

/** 场景：内容区取消 980px 居中上限、占满剩余宽度（SPEC-02）——宽屏视口下任务面板宽度
 * 不再被压在 980px 窄栏，而应占满任务模块除左缘导航外的剩余宽度（≥ 模块宽度 85%）。
 * 输入：【界面】默认宽屏视口（1440×1000）打开任务模块「AI 开发」面板。
 * 预期：面板宽度 ≥ 任务模块宽度的 85%（占满除左缘导航外的剩余宽度）。
 * 单号：REQ-20261212-002。 */
test('SC-TASK-RAIL-03 内容区取消居中上限占满剩余宽度', async function test_SC_TASK_RAIL_03_内容区取消居中上限占满剩余宽度(t) {
  // 输入：默认宽屏视口（1440×1000）打开任务模块「AI 开发」面板
  const f = await i_openDevelop(t);
  // 预期 1：面板占满任务模块剩余宽度（当前实现 .batch-drawer max-width:980px 居中，1440 视口下 ≈0.68，应红）
  const view = await f.page.locator('#runsView').boundingBox();
  const drawer = await f.page.locator('#batchDrawer').boundingBox();
  assert.ok(view && drawer, '任务模块与面板均应可见并可量测');
  assert.ok(drawer.width >= view.width * 0.85,
    `面板应占满任务模块剩余宽度（${drawer.width}px / 模块 ${view.width}px = ${(drawer.width / view.width).toFixed(2)}，应 ≥0.85）`);
});

/** 场景：「去新建 Zcode / Codex 会话」入口随迁内容区顶部（SPEC-03）——会话链接不再在被移除的
 * 头部行内，而是位于内容区顶部（左缘导航之后、启动区之前），宿主检测到后链接可用（深链行为不变）。
 * 输入：【数据】种子两宿主 app；【界面】打开任务模块「AI 开发」面板看会话入口。
 * 预期：会话入口不在被移除的头部行内；内容区渲染入口且两宿主深链 href 行为不变；入口位于
 * 左缘导航右侧（内容区顶部）。
 * 单号：REQ-20261212-002。 */
test('SC-TASK-RAIL-04 会话入口随迁内容区顶部且行为不变', async function test_SC_TASK_RAIL_04_会话入口随迁内容区顶部且行为不变(t) {
  // 输入：种子两宿主 app（卷内 /Applications），打开任务模块「AI 开发」面板
  const f = await i_openDevelop(t, { seed(fs) {
    fs.mkdirSync('/Applications/ZCode.app', { recursive: true });
    fs.writeFileSync('/Applications/ZCode.app/board', '1');
    fs.mkdirSync('/Applications/ChatGPT.app', { recursive: true });
    fs.writeFileSync('/Applications/ChatGPT.app/board', '1');
  } });
  // 预期 1（红灯面）：头部行被移除，会话入口不在 .drawer-head 内（当前实现恰在其中，应红）
  assert.equal(await f.page.locator('#batchDrawer .drawer-head .ws-entry').count(), 0, '会话入口不应在被移除的头部行 .drawer-head 内');
  // 预期 2：会话入口在内容区渲染且宿主检测到后链接可用（行为不变，护栏面）
  const ws = f.page.locator('#batchDrawer .ws-entry');
  assert.equal(await ws.count(), 1, '内容区应渲染会话入口容器 .ws-entry');
  const zc = ws.locator('[data-new-session="zcode"]');
  await zc.waitFor({ timeout: 10_000 });
  assert.equal(await zc.getAttribute('href'), 'zcode://workspace/open?path=%2Fmock%2Fproject', 'Zcode 链接深链行为不变');
  assert.equal(await ws.locator('[data-new-session="codex"]').getAttribute('href'), 'codex://threads/new?path=%2Fmock%2Fproject', 'Codex 链接深链行为不变');
  // 预期 3：入口位于内容区（左缘导航右侧、其 y 不高于启动区，保持在面板内容顶部）
  const railBox = await f_rail(f).boundingBox();
  const wsBox = await ws.boundingBox();
  assert.ok(railBox && wsBox, '左缘导航与会话入口均应可见并可量测');
  assert.ok(wsBox.x >= railBox.x + railBox.width - 2, `会话入口应位于左缘导航右侧（入口 x=${wsBox.x}，导航右缘 ${railBox.x + railBox.width}）`);
});

/** 场景：窄屏（≤720px）左缘导航保留、内容贴边占满（SPEC-05）——窄屏下左栏仍在且可切换，
 * 面板占满模块宽度（沿用窄屏去边框口径）；面板加载态文案不变（护栏面）。
 * 输入：【界面】640px 窄视口打开任务模块「AI 开发」面板。
 * 预期：窄屏下左缘导航仍在且可切换；面板贴边占满模块宽度；加载态文案不变。
 * 单号：REQ-20261212-002。 */
test('SC-TASK-RAIL-05 窄屏左栏保留且内容贴边', async function test_SC_TASK_RAIL_05_窄屏左栏保留且内容贴边(t) {
  // 输入：640px 窄视口打开任务模块「AI 开发」面板
  const f = await i_openDevelop(t, { viewport: { width: 640, height: 900 } });
  // 预期 1（红灯面）：窄屏左缘导航栏仍渲染、五入口可见（当前实现左缘导航不存在，应红）
  assert.equal(await f_rail(f).count(), 1, '窄屏左缘导航栏应保留');
  assert.equal(await f_railEntries(f).count(), 5, '窄屏五入口仍应可见');
  // 预期 2：窄屏面板贴边占满（沿用现窄屏口径，护栏面；边框去除属视觉细节，随 ui-demo 人工核对）
  const view = await f.page.locator('#runsView').boundingBox();
  const drawer = await f.page.locator('#batchDrawer').boundingBox();
  assert.ok(view && drawer, '窄屏任务模块与面板均应可见并可量测');
  assert.ok(drawer.width >= view.width * 0.85, `窄屏面板应贴边占满（${drawer.width}px / ${view.width}px）`);
  // 预期 3：面板加载/空态文案不变（护栏面）
  await f_rail(f).locator('[data-bmode="refine"]').click();
  await f.page.waitForSelector('#batchDrawer .refine-create, #batchDrawer .chip.batch-st');
  assert.ok((await f.page.locator('#batchDrawer').textContent() || '').includes('AI 分析 loop'), '窄屏 AI 分析面板内容照常渲染');
});
