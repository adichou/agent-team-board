// REQ-20261128-002：「待人工确认分析」与「人工决策」两个侧拉面板的「复制问题与背景」按钮。
// 真实页面 + 生产前后端；只模拟浏览器剪贴板接口拒绝这一环境边界，自研复制逻辑真实执行。
// REQ-20261203-004 修订：分析面板复制在原固定格式末尾追加「直接写入问题文件」指令（见
// REQ-20261203-004 test-cases.md 用例影响），因此分析面板三个用例对剪贴板全文的「整串相等」
// 断言改为「包含原固定格式全文」（原文与顺序逐行保留在断言里，未放宽任何原有内容）；
// 追加指令与路径的断言归 REQ-20261203-004 的 SC-AF-01。决策面板复制不变，SC-HOLD-COPY-01 不动。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_BOARD_ROOT, i_clipboard, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';
import { i_openConfirmation, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_seedAnalysisConfirm } from '../../lib/confirm-data.mjs';
import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';

const f_CONFIRM_COPY = '#confirmCopyQuestionsBtn';
const f_HOLD_COPY = '#holdCopyQuestionsBtn';
const f_HELD = i_item(1, { status: 'in-progress', owner: 'codex' });

// 打开「待人工确认分析」面板；patch 修改确认记录（背景、选项、已保存答复）——只播种初始条件。
async function f_openAnalysis(t, patch = () => {}) {
  const seed = (filesystem) => {
    i_seedAnalysisConfirm(filesystem);
    const file = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
    const record = JSON.parse(filesystem.readTextFile(file));
    patch(record.items[i_CONFIRM_ID]);
    filesystem.writeFileSync(file, JSON.stringify(record));
  };
  const f = await i_openConfirmation(t, 'analyze', { seed });
  return { ...f, copy: f.page.locator(f_CONFIRM_COPY) };
}

// 打开「人工决策」面板；patch 修改受阻记录（原因、已保存答复、补充说明）。
async function f_openHold(t, patch = () => {}) {
  const seed = (filesystem) => {
    i_seedHold(filesystem, f_HELD.id);
    const file = `${i_BOARD_ROOT}/runtime/holds/holds.json`;
    const book = JSON.parse(filesystem.readTextFile(file));
    patch(book.items[f_HELD.id]);
    filesystem.writeFileSync(file, JSON.stringify(book));
  };
  const f = await i_openReqBoard(t, i_boardData({ items: [f_HELD], seed }));
  await f.page.locator(`[data-hold-id="${f_HELD.id}"]`).locator(i_SEL.holdAnswerButton).click();
  await expect(f.page.locator(i_SEL.holdForm), '决策面板应已显示决策项').toBeVisible();
  return { ...f, copy: f.page.locator(f_HOLD_COPY) };
}

// 令浏览器两种复制方式都失败；返回值调用后恢复，供 finally 清理。
function f_breakClipboard(page) {
  return page.evaluateHandle(() => {
    const ownWriteText = Object.getOwnPropertyDescriptor(navigator.clipboard, 'writeText');
    const ownExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const execCommand = document.execCommand.bind(document);
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async () => { throw new DOMException('剪贴板权限被拒绝', 'NotAllowedError'); },
    });
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: (command, ...args) => (command === 'copy' ? false : execCommand(command, ...args)),
    });
    return () => {
      if (ownWriteText) Object.defineProperty(navigator.clipboard, 'writeText', ownWriteText);
      else delete navigator.clipboard.writeText;
      if (ownExecCommand) Object.defineProperty(document, 'execCommand', ownExecCommand);
      else delete document.execCommand;
    };
  });
}

const f_confirmJson = (f) => f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`);
const f_holdJson = (f) => f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/holds/holds.json`);

/**
 * 场景：分析面板复制标题、背景、带推荐与影响的选项，以及已保存的草稿答复。
 * 输入：【文件】分析确认记录：背景一段；Q1 必答、两个选项（方案 A 推荐并带影响说明）、已保存草稿答复；Q2 选答未答。
 * 预期：剪贴板得到按固定格式排列的全文，未答问题写「（未答复）」；提示已复制，不发送任何写请求。
 * 单号：REQ-20261128-002。
 */
test('SC-CONFIRM-COPY-01 分析面板复制背景与问题全文', async function test_SC_CONFIRM_COPY_01_分析面板复制背景与问题全文(t) {
  // 输入：背景、推荐选项与影响说明、Q1 已保存草稿
  const f = await f_openAnalysis(t, (r) => {
    r.background = '复制出来的文字要贴到 Agent 中分析，手动框选选不全。';
    r.questions[0].options[0].impact = '无需额外依赖';
    r.questions[0].options[1].impact = '需要引入新库';
    r.questions[0].answer = '方案 A（补充：兼容旧格式）';
  });
  const before = f_confirmJson(f);
  // 预期 1：基线——面板表单态恰好有一个复制问题与背景按钮，尚未发出写请求
  assert.equal(await f.copy.count(), 1, '分析面板表单态应提供一个复制问题与背景按钮');
  assert.equal(f.requests('POST').length, 0, '打开面板不应产生写请求');

  // 输入：点击「复制问题与背景」
  await f.copy.click();
  // 预期 2：剪贴板包含固定格式的全文（REQ-20261203-004 起末尾另追加写入指令，见 SC-AF-01）
  await expect.poll(() => i_clipboard(f), { message: '应复制标题、背景、选项与已保存答复' }).toContain([
    '待人工确认分析 · REQ-20261008-001',
    '',
    '背景：复制出来的文字要贴到 Agent 中分析，手动框选选不全。',
    '',
    'Q1 · 采用哪种存储方案？',
    '  选项：',
    '  - 方案 A（推荐）——无需额外依赖',
    '  - 方案 B——需要引入新库',
    '  答复：方案 A（补充：兼容旧格式）',
    '',
    'Q2 · 补充兼容要求（选答）',
    '  答复：（未答复）',
  ].join('\n'));
  // 预期 3：成功反馈；复制不写任何数据
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制问题和背景').toContainText('已复制问题和背景');
  assert.equal(f.requests('POST').length, 0, '复制不应发送写请求');
  assert.equal(f_confirmJson(f), before, '复制不能改动确认记录');
});

/**
 * 场景：背景为空时不输出「背景」行；输入框里尚未保存的答复也按当前显示复制；连点不产生副作用。
 * 输入：【文件】背景为空的分析确认记录。【界面】Q2 输入未保存文字后连点两次复制。
 * 预期：剪贴板没有「背景」行，Q2 答复为刚输入的文字；两次点击内容一致，零写请求，记录不变。
 * 单号：REQ-20261128-002。
 */
test('SC-CONFIRM-COPY-02 分析面板无背景并复制未保存答复', async function test_SC_CONFIRM_COPY_02_分析面板无背景并复制未保存答复(t) {
  // 输入：Q2 输入尚未保存的答复
  const f = await f_openAnalysis(t);
  assert.equal(await f.copy.count(), 1, '分析面板表单态应提供一个复制问题与背景按钮');
  const before = f_confirmJson(f);
  await f.page.locator('[data-cq="Q2"]').fill('继续支持导入');
  await f.page.locator('[data-cq="Q1"]').fill('先按方案 A');

  // 输入：连点两次
  await f.copy.dblclick();
  // 预期 1：无背景行，答复取输入框当前显示值（REQ-20261203-004 起末尾另追加写入指令）
  await expect.poll(() => i_clipboard(f), { message: '应复制输入框中尚未保存的答复' }).toContain([
    '待人工确认分析 · REQ-20261008-001',
    '',
    'Q1 · 采用哪种存储方案？',
    '  选项：',
    '  - 方案 A（推荐）',
    '  - 方案 B',
    '  答复：先按方案 A',
    '',
    'Q2 · 补充兼容要求（选答）',
    '  答复：继续支持导入',
  ].join('\n'));
  // 预期 2：连点与未保存输入都不落盘、不发请求，按钮仍可用
  const first = await i_clipboard(f);
  await f.copy.click();
  await expect.poll(() => i_clipboard(f), { message: '重复点击应得到同样内容' }).toBe(first);
  assert.equal(f.requests('POST').length, 0, '复制与连点都不能保存草稿或确认');
  assert.equal(f_confirmJson(f), before, '未保存的答复不得因复制而落盘');
  await expect(f.copy, '复制后按钮应保持可用').toBeEnabled();
  await expect(f.page.locator('[data-cq="Q2"]'), '复制后输入内容应保留').toHaveValue('继续支持导入');
});

/**
 * 场景：分析面板复制失败时的反馈与重试。
 * 输入：【界面】剪贴板原文「复制前的内容」；浏览器写入与备用复制均失败后点击复制；恢复后再点。
 * 预期：提示复制失败并建议手动框选，剪贴板保留原内容，面板与按钮不变；恢复后重试得到全文。
 * 单号：REQ-20261128-002。
 */
test('SC-CONFIRM-COPY-03 分析面板复制失败保留原剪贴板并可重试', async function test_SC_CONFIRM_COPY_03_分析面板复制失败保留原剪贴板并可重试(t) {
  // 输入：预置剪贴板原文，再令两种复制方式失败
  const f = await f_openAnalysis(t, (r) => { r.background = '用于分析的问题背景'; });
  assert.equal(await f.copy.count(), 1, '分析面板表单态应提供一个复制问题与背景按钮');
  await f.page.evaluate(async () => { await navigator.clipboard.writeText('复制前的内容'); });
  assert.equal(await i_clipboard(f), '复制前的内容', '操作前剪贴板应有原内容');
  const restore = await f_breakClipboard(f.page);
  try {
    await f.copy.click();
    // 预期 1：失败反馈，原剪贴板内容未被覆盖，面板仍可操作
    await expect(f.page.locator(i_SEL.toast), '复制失败应提示手动框选').toContainText('复制失败，请手动框选');
    assert.equal(await i_clipboard(f), '复制前的内容', '复制失败不能覆盖原剪贴板内容');
    await expect(f.copy, '复制失败后按钮应可重试').toBeEnabled();
    await expect(f.page.locator('#confirmForm'), '复制失败后应仍停留在分析面板').toBeVisible();
  } finally {
    await restore.evaluate((reset) => reset());
    await restore.dispose();
  }

  // 输入：恢复剪贴板后重试
  await f.copy.click();
  // 预期 2：重试得到全文（REQ-20261203-004 起末尾另追加写入指令）
  await expect.poll(() => i_clipboard(f), { message: '恢复后重试应复制全文' }).toContain([
    '待人工确认分析 · REQ-20261008-001',
    '',
    '背景：用于分析的问题背景',
    '',
    'Q1 · 采用哪种存储方案？',
    '  选项：',
    '  - 方案 A（推荐）',
    '  - 方案 B',
    '  答复：（未答复）',
    '',
    'Q2 · 补充兼容要求（选答）',
    '  答复：（未答复）',
  ].join('\n'));
  assert.equal(f.requests('POST').length, 0, '失败与重试都不应发送写请求');
});

/**
 * 场景：人工决策面板复制标题、受阻原因、问题、已保存答复与补充说明。
 * 输入：【文件】受阻记录：原因「等待产品决策」；q1 已保存答复与补充说明；q2 未答。【界面】q2 输入未保存文字后点击复制。
 * 预期：剪贴板为固定格式全文；零写请求，受阻记录不变。
 * 单号：REQ-20261128-002。
 */
test('SC-HOLD-COPY-01 人工决策面板复制原因与决策项', async function test_SC_HOLD_COPY_01_人工决策面板复制原因与决策项(t) {
  // 输入：已保存的答复与补充说明，加上一处未保存输入
  const f = await f_openHold(t, (h) => {
    h.questions[0].answer = '采用令牌鉴权';
    h.questions[0].note = '下周前给出文档';
  });
  assert.equal(await f.copy.count(), 1, '决策面板表单态应提供一个复制问题与背景按钮');
  const before = f_holdJson(f);
  await f.page.locator(i_holdQuestion('q2')).fill('暂不兼容');
  assert.equal(f.requests('POST').length, 0, '打开决策面板不应产生写请求');

  // 输入：点击「复制问题与背景」
  await f.copy.click();
  // 预期 1：标题为「人工决策 · 单号」，受阻原因作背景，答复取当前显示值
  // REQ-20261207-003 修订：决策面板复制在原固定格式末尾追加「直接写入问题文件」指令（见
  // REQ-20261207-003 test-cases.md 用例影响），「整串相等」改「包含原固定格式全文」（原文与
  // 顺序逐行保留在断言里，未放宽任何原有内容）；追加指令与路径的断言归 REQ-20261207-003 的 SC-HL-01。
  await expect.poll(() => i_clipboard(f), { message: '应复制标题、原因、决策项、答复与补充说明' }).toContain([
    '人工决策 · REQ-20261001-001',
    '',
    '背景：等待产品决策',
    '',
    'q1 · 接口采用哪种鉴权？',
    '  答复：采用令牌鉴权',
    '  补充说明：下周前给出文档',
    '',
    'q2 · 是否兼容历史数据？',
    '  答复：暂不兼容',
  ].join('\n'));
  // 预期 2：成功反馈，不写数据、不保存、不复工
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制问题和背景').toContainText('已复制问题和背景');
  assert.equal(f.requests('POST').length, 0, '复制不能保存决策或触发复工');
  assert.equal(f_holdJson(f), before, '复制不能改动受阻记录');
  await expect(f.copy, '复制后按钮应保持可用').toBeEnabled();
});
