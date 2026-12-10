// BUG-20261204-008 「待人工确认分析」弹窗按钮区布局：AI 测试（QA）补充的路径分支用例。
// 与 confirm-foot-layout-bug-20261204-008.test.mjs（SC-01～03：桌面 / 窄窗 / 英文三种基础形态）配套，
// 本文件补的是基础三条没走到的分支：英文 + 窄窗交叉、极窄视口边界、默认态的按钮高度 / 未答点击
// 拦截 / 悬停说明 / 主按钮强调、可确认态、确认成功后的按钮保持可用、语言来回切换与反复开关面板。
// SC-06 / SC-08 原把「必答未答时主按钮禁用」「确认成功后按钮禁用」写进断言，与既有已确认用例
// SC-CONFIRM-04 / SC-CONFIRM-20（必答未答可点、点击后前端拦截）和 SC-CONFIRM-34（确认成功后
// 按钮保持可用）互斥——2026-12-06 调和修订为按既有行为断言（本单只调布局与字号，不改确认 /
// 拦截行为），修订依据见条目 test-cases.md「用例影响」与 design.md「用例互斥调和记录」。
// SC-06 / SC-08 的测试回调标识符沿用原登记名（code-ref-js 引用块按方法名解析，保持领取时
// 登记可解析）；用例标题与断言已按调和口径更新。
// 黑盒口径不变：lite 装配开真实页面，播种一条分析挂起，只读测量布局与字号，不检查源码、不 Mock 业务。
// 断言约定：判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openConfirmation, i_confirmRecord } from '../../lib/confirms-util.mjs';
import { i_seedAnalysisConfirm, i_CONFIRM_ID } from '../../lib/confirm-data.mjs';

const f_FOOT = '#confirmFormFoot .modal-foot';
// 分析挂起种子对应的运行记录目录（已确认态用例沿既有口径去掉批次编号，使续跑提示词可生成）
const f_RUN_DIR = '/mock/project/agent-team-board/runtime/refine/runs/run-20261008-120000-0202';
const f_IDS = ['confirmCopyQuestionsBtn', 'confirmLoadAnswersBtn', 'confirmPanelCancel', 'confirmKeepBtn', 'confirmDraftBtn', 'confirmContinueBtn'];
const f_TEXTS_ZH = ['复制问题与背景', '加载答案', '关闭', '保持挂起', '保存草稿', '确认并继续'];
const f_TEXTS_EN = ['Copy questions and background', 'Load answers', 'Close', 'Keep suspended', 'Save draft', 'Confirm & continue'];

// 私有：读分析确认面板尾区按钮区的布局事实（真实页面测量），比基础版多取 id、高度、悬停说明、
// 禁用态、主按钮配色与字重、行内排布（每行按钮不重叠且行末按钮贴齐按钮区右缘）。
async function f_footLayout(page) {
  return page.locator(f_FOOT).evaluate((foot) => {
    const btns = [...foot.querySelectorAll('button')];
    const range = document.createRange();
    const styleOf = (b) => getComputedStyle(b);
    const lineCount = (b) => {
      range.selectNodeContents(b);
      return range.getClientRects().length;
    };
    const panelBody = document.querySelector('#confirmPanel .side-panel-body');
    const footStyle = styleOf(foot);
    const footRight = foot.getBoundingClientRect().right - parseFloat(footStyle.paddingRight || '0');
    // 行内排布：按顶部位置分行，行内按左缘排序，检查相邻按钮不重叠、行末按钮右缘贴齐按钮区内容右缘
    const rows = new Map();
    for (const b of btns) {
      const key = Math.round(b.getBoundingClientRect().top);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(b);
    }
    const tidyRows = [...rows.values()].map((row) => {
      const sorted = row.map((b) => b.getBoundingClientRect()).sort((a, c) => a.left - c.left);
      const overlap = sorted.slice(1).some((r, i) => r.left < sorted[i].left + sorted[i].width - 0.5);
      const flushRight = Math.abs(sorted[sorted.length - 1].right - footRight) <= 1.5;
      const sameHeight = sorted.every((r) => Math.abs(r.height - sorted[0].height) <= 1);
      return { overlap, flushRight, sameHeight };
    });
    const primary = btns[btns.length - 1];
    const secondary = btns[2];
    return {
      count: btns.length,
      ids: btns.map((b) => b.id),
      texts: btns.map((b) => b.textContent.trim()),
      lines: btns.map(lineCount),
      fontSizes: btns.map((b) => parseFloat(styleOf(b).fontSize)),
      baselinePx: parseFloat(styleOf(document.querySelector('#btnLang')).fontSize),
      footOverflow: foot.scrollWidth - foot.clientWidth,
      panelOverflow: panelBody ? panelBody.scrollWidth - panelBody.clientWidth : 0,
      primaryRightmost: primary.classList.contains('primary'),
      rowCount: rows.size,
      tidyRows,
      heights: btns.map((b) => b.getBoundingClientRect().height),
      widths: btns.map((b) => b.getBoundingClientRect().width),
      footClientWidth: foot.clientWidth,
      lefts: btns.map((b) => Math.round(b.getBoundingClientRect().left * 10) / 10),
      disabled: btns.map((b) => b.disabled),
      titles: btns.map((b) => (b.getAttribute('title') || '').trim()),
      primaryWeight: parseFloat(styleOf(primary).fontWeight),
      secondaryWeight: parseFloat(styleOf(secondary).fontWeight),
      primaryBg: styleOf(primary).backgroundColor,
      secondaryBg: styleOf(secondary).backgroundColor,
    };
  });
}

// 私有：布局不变量（六按钮齐全、id 不变、主按钮末位、文字单行、无横向溢出、字号小于通用基线）。
// 与文案分开断言：已确认态这类「文案先于布局出问题」的现场，布局事实仍能被完整检查到。
function f_assertLayout(layout, label) {
  assert.equal(layout.count, 6, `${label}：按钮区应有 6 个按钮（实际 ${layout.count} 个）`);
  assert.deepEqual(layout.ids, f_IDS, `${label}：按钮 id 应保持既有不变且不随语言 / 状态变化`);
  assert.equal(layout.primaryRightmost, true, `${label}：主按钮应是末位 primary`);
  assert.ok(layout.footOverflow <= 1, `${label}：按钮区不应横向溢出（超出 ${layout.footOverflow}px）`);
  assert.ok(layout.panelOverflow <= 1, `${label}：面板内容区不应出现横向滚动（超出 ${layout.panelOverflow}px）`);
  const wrapped = layout.lines
    .map((n, i) => ({ n, text: layout.texts[i] }))
    .filter((x) => x.n !== 1)
    .map((x) => `「${x.text}」${x.n} 行`)
    .join('、');
  assert.deepEqual(layout.lines, layout.lines.map(() => 1), `${label}：每个按钮文字都应单行显示，不出现按钮内折行（${wrapped}）`);
  const tooBig = layout.fontSizes
    .map((px, i) => ({ px, text: layout.texts[i] }))
    .filter((x) => x.px >= layout.baselinePx)
    .map((x) => `「${x.text}」${x.px}px`)
    .join('、');
  assert.ok(
    layout.fontSizes.every((px) => px < layout.baselinePx),
    `${label}：按钮字号应小于通用 .btn 基线 ${layout.baselinePx}px（按要求适当小一点），未达标：${tooBig}`,
  );
}

// 私有：在布局不变量之上再断言文案与顺序不变（六按钮齐全语义不变）。
function f_assertInvariants(layout, texts, label) {
  f_assertLayout(layout, label);
  assert.deepEqual(layout.texts, texts, `${label}：按钮文案与顺序应保持既有不变`);
}

// 私有：整颗换行的排布规则——每行内按钮不重叠、行末按钮贴齐按钮区右缘（右对齐 flex 形态）、同一行按钮等高。
function f_assertRowsTidy(layout, label) {
  const bad = layout.tidyRows
    .map((r, i) => ({ i: i + 1, ...r }))
    .filter((r) => r.overlap || !r.flushRight || !r.sameHeight)
    .map((r) => `第 ${r.i} 行（重叠 ${r.overlap} / 未贴齐右缘 ${!r.flushRight} / 高度不齐 ${!r.sameHeight}）`)
    .join('、');
  assert.ok(layout.tidyRows.length > 0, `${label}：按钮区至少应有一行按钮`);
  assert.equal(bad, '', `${label}：整颗换行后每行按钮应不重叠、行末贴齐按钮区右缘、行内等高，不达标：${bad}`);
}

// 私有：关闭面板 → 点顶栏语言按钮 → 等界面语言落定（面板盖住顶栏，切换须先关闭）。
async function f_toggleLanguage(page, lang) {
  const prevLang = await page.locator('html').getAttribute('lang');
  await page.locator('#confirmPanelCancel').click();
  await expect(page.locator('#confirmForm'), '关闭后面板表单应隐藏').toBeHidden();
  await page.locator('#btnLang').click();
  await expect(page.locator('html'), '切换后界面语言应变化').not.toHaveAttribute('lang', prevLang);
  await expect(page.locator('html'), `切换后界面语言应为 ${lang}`).toHaveAttribute('lang', lang);
  await page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`).locator('[data-confirm-panel]').click();
  await expect(page.locator('#confirmForm'), '重新打开后应显示确认面板').toBeVisible();
}

/**
 * 场景：SC-04 英文界面 + 480px 窄窗口交叉（EXPECT-02 与 EXPECT-03 同时成立）。
 * 输入：【界面】480×900 视口打开分析确认面板，切英文后重新打开，测量按钮区。
 * 预期：英文长文案在最窄的验收宽度下仍文字单行、无横向溢出、字号小于通用基线；
 * 一行放不下时整颗按钮换行——行数不少于 2 行、每行按钮不重叠、行末按钮贴齐按钮区右缘；
 * 按钮 id 与中文界面一致（id 不随语言变化）。
 * 单号：BUG-20261204-008。
 */
test('SC-04 英文界面窄窗口下按钮文字单行且整颗换行排布整齐', async function testAnalysisFootButtonsWrapTidilyInEnglishNarrowViewport(t) {
  const f = await i_openConfirmation(t, 'analyze', { viewport: { width: 480, height: 900 } });
  await f_toggleLanguage(f.page, 'en');
  const layout = await f_footLayout(f.page);
  f_assertInvariants(layout, f_TEXTS_EN, '英文界面 480px 窄窗口');
  f_assertRowsTidy(layout, '英文界面 480px 窄窗口');
  assert.ok(layout.rowCount >= 2, `英文界面 480px 窄窗口：六个英文按钮一行放不下时应整颗换行成多行（实际 ${layout.rowCount} 行）`);
});

/**
 * 场景：SC-05 极窄视口边界（320px，比 EXPECT-02 的 480px 更窄，英文最长文案为最坏情况）。
 * 输入：【界面】320×700 视口打开分析确认面板，切英文后重新打开，测量按钮区。
 * 预期：更窄时不设行数门槛，但每个按钮文字仍单行、不被裁切、按钮区与面板无横向溢出、
 * 字号小于通用基线；每行按钮不重叠、行末贴齐右缘。
 * 单号：BUG-20261204-008。
 */
test('SC-05 极窄视口（320px）英文界面下按钮文字仍单行且无裁切', async function testAnalysisFootButtonsSingleLineAtExtremeNarrowViewport(t) {
  const f = await i_openConfirmation(t, 'analyze', { viewport: { width: 320, height: 700 } });
  await f_toggleLanguage(f.page, 'en');
  const layout = await f_footLayout(f.page);
  f_assertInvariants(layout, f_TEXTS_EN, '英文界面 320px 极窄视口');
  f_assertRowsTidy(layout, '英文界面 320px 极窄视口');
  const widest = Math.max(...layout.widths);
  assert.ok(widest <= layout.footClientWidth, `英文界面 320px 极窄视口：最宽按钮不应宽于按钮区而被裁切（按钮 ${widest.toFixed(1)}px / 按钮区 ${layout.footClientWidth}px）`);
});

/**
 * 场景：SC-06 默认态（未作答）的按钮区细节：按钮等高可点、未答点击主按钮被拦截提示、
 * 悬停说明保留、主按钮保持实心强调。
 * 输入：【界面】默认桌面宽度打开分析确认面板（Q1 必答未答），未答直接点击「确认并继续」，
 * 断言拦截提示与操作不生效后再测量按钮区（前端拦截不改变按钮区）。
 * 预期：未答点击后面板出现必答拦截提示、确认记录保持待确认、不发出确认请求（与既有
 * SC-CONFIRM-04 / SC-CONFIRM-20 同口径——主按钮不禁用）；六个按钮高度一致（差不超过 1px）
 * 且都可点；五个动作按钮都有非空悬停说明（title，「关闭」按钮既有实现即无悬停说明）；
 * 主按钮仍是实心强调——背景色不同于次级描边按钮、字重不低于 600 且大于次级按钮；
 * 基础不变量（单行、无溢出、字号小于基线）同时成立。
 * 单号：BUG-20261204-008。
 */
test('SC-06 默认态下六按钮可点等高、未答点击被拦截、主按钮保持实心强调', async function testAnalysisFootButtonsHeightDisabledAndPrimaryEmphasis(t) {
  const f = await i_openConfirmation(t, 'analyze');
  // 调和口径（既有已确认行为）：必答未答时主按钮不禁用，点击后前端拦截提示、确认操作不生效。
  await f.page.locator('#confirmContinueBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), '未答必答点击确认后面板应出现拦截提示').toContainText(/必答|未答/);
  assert.equal(i_confirmRecord(f).state, 'waiting', '未答必答点击确认后记录应保持待确认（操作不生效）');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '未答必答点击确认不得发出确认请求');
  const layout = await f_footLayout(f.page);
  f_assertInvariants(layout, f_TEXTS_ZH, '默认态 1440px 桌面宽度');
  const [minH, maxH] = [Math.min(...layout.heights), Math.max(...layout.heights)];
  assert.ok(maxH - minH <= 1, `默认态：六个按钮高度应一致（最矮 ${minH.toFixed(1)}px、最高 ${maxH.toFixed(1)}px）`);
  assert.deepEqual(layout.disabled, [false, false, false, false, false, false], '默认态：必答未答时六个按钮都应可点（主按钮不禁用，点击时拦截提示）');
  // 悬停说明保持既有：五个动作按钮都有非空 title；「关闭」按钮既有实现就没有悬停说明
  //（本单不改文案与交互，不在断言范围）。
  const noTitle = layout.texts
    .map((text, i) => ({ text, title: layout.titles[i] }))
    .filter((x) => x.text !== '关闭' && x.title === '')
    .map((x) => x.text);
  assert.deepEqual(noTitle, [], '默认态：五个动作按钮都应有非空悬停说明（title）——「关闭」按钮既有实现即无悬停说明，不在断言范围');
  assert.notEqual(layout.primaryBg, layout.secondaryBg, '默认态：主按钮应保持实心强调（背景色应不同于次级描边按钮）');
  assert.ok(layout.primaryWeight >= 600, `默认态：主按钮字重应不低于 600（实际 ${layout.primaryWeight}）`);
  assert.ok(layout.primaryWeight > layout.secondaryWeight, `默认态：主按钮字重应大于次级按钮（主 ${layout.primaryWeight} / 次 ${layout.secondaryWeight}）`);
});

/**
 * 场景：SC-07 可确认态（必答已答、「确认并继续」解禁）下同一布局规则不变。
 * 输入：【界面】打开分析确认面板，在 Q1 答复框输入方案，等「确认并继续」解禁后测量按钮区。
 * 预期：解禁后六个按钮仍齐全、文字单行、无横向溢出、字号小于通用基线、高度一致、id 与文案不变；
 * 「确认并继续」为可点状态（禁用态解除），其余按钮禁用态不变。
 * 单号：BUG-20261204-008。
 */
test('SC-07 必答已答的可确认态下按钮区布局不变', async function testAnalysisFootButtonsStayTidyWhenConfirmEnabled(t) {
  const f = await i_openConfirmation(t, 'analyze');
  await f.page.locator('[data-cq="Q1"]').fill('采用方案 A');
  await expect(f.page.locator('#confirmContinueBtn'), '必答已答后「确认并继续」应解禁').toBeEnabled();
  const layout = await f_footLayout(f.page);
  f_assertInvariants(layout, f_TEXTS_ZH, '可确认态 1440px 桌面宽度');
  const [minH, maxH] = [Math.min(...layout.heights), Math.max(...layout.heights)];
  assert.ok(maxH - minH <= 1, `可确认态：六个按钮高度应一致（最矮 ${minH.toFixed(1)}px、最高 ${maxH.toFixed(1)}px）`);
  assert.deepEqual(layout.disabled, [false, false, false, false, false, false], '可确认态：必答已答后六个按钮都应可点');
  assert.equal(i_confirmRecord(f).state, 'waiting', '只输入未点击确认时记录不得被确认');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '只输入不点击确认时不得发出确认请求');
});

/**
 * 场景：SC-08 确认成功后的面板内即时状态：主按钮保持可用、按钮区布局不变。
 * 输入：【界面】分析运行不带批次编号（续跑提示词可生成的真实口径），填 Q1 答复后点「确认并继续」，
 * 等确认记录变为已确认续跑、面板重绘出已确认结论后断言按钮状态并测量按钮区。
 * 预期：确认成功后主按钮保持可用、文字维持「确认并继续」（SC-CONFIRM-34 现状——「已确认续跑」
 * 文字与动作按钮禁用只出现在重新打开已确认记录时的重开渲染，不在确认成功的面板内即时状态）；
 * 六个按钮文字单行、无横向溢出、字号小于通用基线、高度一致、按钮 id 与文案不变（续跑卡出现
 * 不影响尾区按钮区）。
 * 单号：BUG-20261204-008。
 */
test('SC-08 确认成功后按钮保持可用且按钮区布局不变', async function testAnalysisFootButtonsStayTidyWhenConfirmed(t) {
  const f = await i_openConfirmation(t, 'analyze', { seed(fs) {
    i_seedAnalysisConfirm(fs);
    const runPath = `${f_RUN_DIR}/run.json`;
    const run = JSON.parse(fs.readTextFile(runPath));
    delete run.batchId;
    fs.writeFileSync(runPath, JSON.stringify(run));
  } });
  await f.page.locator('[data-cq="Q1"]').fill('采用方案 A');
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { message: '点击确认并继续后确认记录应变为已确认续跑' }).toBe('confirmed');
  // 面板重绘落定（内容区计数行先出现「已确认」），再断言按钮状态——红灯必须是断言红灯
  await expect(f.page.locator('#confirmForm .confirm-counts'), '确认后面板内容区应重绘为已确认').toContainText('已确认');
  // 调和口径（SC-CONFIRM-34 现状）：确认成功后主按钮保持可用，不因确认成功而禁用。
  await expect(f.page.locator('#confirmContinueBtn'), '确认成功后主按钮应保持可用').toBeEnabled();
  assert.equal((await f.page.locator('#confirmContinueBtn').textContent()).trim(), '确认并继续', '已确认态：确认成功后面板内主按钮文字应维持「确认并继续」');
  const layout = await f_footLayout(f.page);
  f_assertLayout(layout, '已确认态 1440px 桌面宽度');
  assert.deepEqual(layout.disabled, [false, false, false, false, false, false], '已确认态：确认成功后六个按钮都应可点（主按钮保持可用）');
  assert.deepEqual(layout.texts, f_TEXTS_ZH, '已确认态：确认成功后面板内主按钮文字维持「确认并继续」，其余文案与顺序不变');
  const [minH, maxH] = [Math.min(...layout.heights), Math.max(...layout.heights)];
  assert.ok(maxH - minH <= 1, `已确认态：六个按钮高度应一致（最矮 ${minH.toFixed(1)}px、最高 ${maxH.toFixed(1)}px）`);
});

/**
 * 场景：SC-09 重复操作——语言来回切换（中 → 英 → 中）并反复开关面板后，按钮区布局不回退、不叠加。
 * 输入：【界面】桌面宽度打开面板测量 → 关闭重开测量 → 切英文重开测量 → 切回中文重开测量。
 * 预期：每一步都是六个按钮（重复渲染不叠加按钮）、文字单行、无横向溢出、字号小于通用基线；
 * 切回中文后文案恢复中文、id 全程一致；同为中文桌面宽度下，关闭重开与切回中文后的行数、
 * 各按钮左缘位置与首次打开完全一致（布局与开关、语言切换历史无关）。
 * 单号：BUG-20261204-008。
 */
test('SC-09 语言来回切换与反复开关面板后按钮区布局不回退不叠加', async function testAnalysisFootButtonsStableAcrossRepeatedLanguageToggles(t) {
  const f = await i_openConfirmation(t, 'analyze');
  const first = await f_footLayout(f.page);
  f_assertInvariants(first, f_TEXTS_ZH, '重复操作·首次打开');
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`).locator('[data-confirm-panel]').click();
  await expect(f.page.locator('#confirmForm'), '重开后应显示确认面板').toBeVisible();
  const reopened = await f_footLayout(f.page);
  f_assertInvariants(reopened, f_TEXTS_ZH, '重复操作·关闭后重开');
  await f_toggleLanguage(f.page, 'en');
  const english = await f_footLayout(f.page);
  f_assertInvariants(english, f_TEXTS_EN, '重复操作·切英文');
  await f_toggleLanguage(f.page, 'zh-CN');
  const back = await f_footLayout(f.page);
  f_assertInvariants(back, f_TEXTS_ZH, '重复操作·切回中文');
  for (const [label, layout] of [['关闭后重开', reopened], ['切回中文后', back]]) {
    assert.equal(layout.rowCount, first.rowCount, `重复操作·${label}：按钮区行数应与首次打开一致`);
    assert.deepEqual(layout.lefts, first.lefts, `重复操作·${label}：各按钮左缘位置应与首次打开完全一致`);
  }
});
