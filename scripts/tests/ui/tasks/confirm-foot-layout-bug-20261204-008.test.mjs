// BUG-20261204-008 「待人工确认分析」弹窗按钮区布局需要优化，按钮文字适当小一点。
// 现状（修复前）：分析确认面板尾区 .modal-foot 一行挤 6 个标准 .btn（13px 字号 + 7px/14px 内距），
// 面板内容区约 528px 放不下，flex 无 wrap 且按钮文字无 nowrap——按钮被压缩后文字在按钮内折成
// 多行（截图现象）。修复后预期：每个按钮文字单行不折行、按钮区不横向溢出；宽度不足时整颗按钮
// 换行排列；按钮字号小于站点通用 .btn 基线；中英文界面同样成立。
// 黑盒口径：lite 装配开真实页面，播种一条分析挂起（confirms-util 种子），只读测量布局与字号，
// 不检查源码、不 Mock 业务；六个按钮的行为语义由 confirms.test.mjs 与 confirm-answer-file 系列
// 既有用例守护，本单只登记布局与字号的新行为红灯。
// 断言约定：本单新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_CONFIRM_ID } from '../../lib/confirm-data.mjs';

const f_FOOT = '#confirmFormFoot .modal-foot';
// 英文界面下六个按钮的文案（i18n.js 既有键，id 不随语言变化）。
const f_TEXTS_EN = ['Copy questions and background', 'Load answers', 'Close', 'Keep suspended', 'Save draft', 'Confirm & continue'];

// 私有：读分析确认面板尾区按钮区的布局事实（真实页面测量）。
// lines 用 Range 行盒数量判断按钮文字是否在按钮内折行；baselinePx 取站点通用 .btn（顶栏语言按钮）
// 的当前字号作为「适当小一点」的比较基线。
async function f_footLayout(page) {
  return page.locator(f_FOOT).evaluate((foot) => {
    const btns = [...foot.querySelectorAll('button')];
    const range = document.createRange();
    const lineCount = (b) => {
      range.selectNodeContents(b);
      return range.getClientRects().length;
    };
    const panelBody = document.querySelector('#confirmPanel .side-panel-body');
    return {
      count: btns.length,
      texts: btns.map((b) => b.textContent.trim()),
      lines: btns.map(lineCount),
      fontSizes: btns.map((b) => parseFloat(getComputedStyle(b).fontSize)),
      baselinePx: parseFloat(getComputedStyle(document.querySelector('#btnLang')).fontSize),
      footOverflow: foot.scrollWidth - foot.clientWidth,
      panelOverflow: panelBody ? panelBody.scrollWidth - panelBody.clientWidth : 0,
      primaryRightmost: btns.length > 0 && btns[btns.length - 1].classList.contains('primary'),
      rows: new Set(btns.map((b) => Math.round(b.getBoundingClientRect().top))).size,
    };
  });
}

// 私有：断言「按钮区布局规整」的公共不变量（EXPECT-01 / EXPECT-02 / EXPECT-03 共用口径）。
// 六个按钮齐全、文案与顺序不变、主按钮仍居末位是修复不得回退的基线；文字单行、无横向溢出、
// 字号小于通用基线是本单新行为（修复前红灯）。
function f_assertFootTidy(layout, texts, label) {
  assert.equal(layout.count, 6, `${label}：按钮区应有 6 个按钮（实际 ${layout.count} 个）`);
  assert.deepEqual(layout.texts, texts, `${label}：按钮文案与顺序应保持既有不变`);
  assert.equal(layout.primaryRightmost, true, `${label}：主按钮「确认并继续」应仍是末位 primary`);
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

/**
 * 场景：SC-01 桌面宽度（1440px）下分析确认按钮区每颗按钮文字单行、字号小于通用基线（EXPECT-01）。
 * 输入：【界面】播种一条分析挂起，默认视口打开「待人工确认分析」面板，测量尾区按钮区布局与字号。
 * 预期：六个按钮文字全部单行、按钮区与面板无横向溢出；按钮字号小于站点通用 .btn 基线；
 * 按钮数量、文案顺序与主按钮位置不变。
 * 单号：BUG-20261204-008。
 */
test('SC-01 桌面宽度下按钮文字单行且字号小于通用基线', async function testAnalysisFootButtonsSingleLineAndSmallerAtDesktop(t) {
  const f = await i_openConfirmation(t, 'analyze');
  const foot = f.page.locator(f_FOOT);
  await expect(foot, '分析确认面板尾区按钮区应可见').toBeVisible();
  const layout = await f_footLayout(f.page);
  f_assertFootTidy(layout, ['复制问题与背景', '加载答案', '关闭', '保持挂起', '保存草稿', '确认并继续'], '1440px 桌面宽度');
});

/**
 * 场景：SC-02 窄窗口（480px，面板 100vw）下同样成立（EXPECT-02）。
 * 输入：【界面】视口 480×900 打开分析确认面板，测量同一按钮区。
 * 预期：与 SC-01 相同的不变量成立；可用宽度不足时允许整颗按钮换行排列（行数不限），
 * 但每个按钮文字仍单行、无横向溢出、字号仍小于通用基线。
 * 单号：BUG-20261204-008。
 */
test('SC-02 窄窗口下按钮文字仍单行且无横向溢出', async function testAnalysisFootButtonsSingleLineAndSmallerAtNarrowViewport(t) {
  const f = await i_openConfirmation(t, 'analyze', { viewport: { width: 480, height: 900 } });
  const foot = f.page.locator(f_FOOT);
  await expect(foot, '窄窗口下分析确认面板尾区按钮区应可见').toBeVisible();
  const layout = await f_footLayout(f.page);
  f_assertFootTidy(layout, ['复制问题与背景', '加载答案', '关闭', '保持挂起', '保存草稿', '确认并继续'], '480px 窄窗口');
});

/**
 * 场景：SC-03 英文界面下同样成立（EXPECT-03，中英文同步）。
 * 输入：【界面】打开面板后关闭，顶栏切英文，重新打开分析确认面板测量按钮区。
 * 预期：英文文案的六个按钮（更长文字）同样文字单行、无横向溢出、字号小于通用基线；
 * 文案与顺序对应既有 i18n 键、主按钮仍居末位。
 * 单号：BUG-20261204-008。
 */
test('SC-03 英文界面下按钮文字仍单行且字号小于通用基线', async function testAnalysisFootButtonsSingleLineAndSmallerInEnglish(t) {
  const f = await i_openConfirmation(t, 'analyze');
  // 关闭面板 → 切英文 → 重开（面板盖住顶栏，语言切换须先关闭；沿用既有语言切换口径）
  await f.page.locator('#confirmPanelCancel').click();
  await expect(f.page.locator('#confirmForm'), '关闭后面板表单应隐藏').toBeHidden();
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言应为英文').toHaveAttribute('lang', 'en');
  await f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`).locator('[data-confirm-panel]').click();
  await expect(f.page.locator('#confirmForm'), '重新打开后应显示确认面板').toBeVisible();

  const layout = await f_footLayout(f.page);
  f_assertFootTidy(layout, f_TEXTS_EN, '英文界面 1440px');
});
