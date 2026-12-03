// REQ-20261203-004 「复制问题与背景」提示词加入「直接写入问题文件」指令，分析确认面板新增「加载答案」按钮。
// 真实页面 + 生产前后端（lite 链）：复制行为沿用 REQ-20261128-002 的黑盒口径（只观察剪贴板与页面），
// 问题文件作为环境边界经内存文件系统播种 / 读取，不 Mock 自研业务。
// 断言约定：新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_clipboard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openConfirmation, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_seedAnalysisConfirm } from '../../lib/confirm-data.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

// SPEC-02：问题文件固定为主仓条目目录下的 confirm-answers.md
const f_ANSWER_FILE = `${i_PROJECT_ROOT}/agent-team-board/data/requirements/${i_CONFIRM_ID}/confirm-answers.md`;
const f_CONFIRM_JSON = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
const f_LOAD = '#confirmLoadAnswersBtn';
const f_COPY = '#confirmCopyQuestionsBtn';

// 合法问题文件内容：每题一节，答复必填、补充说明可选
const f_ANSWER_FILE_OK = [
  `# ${i_CONFIRM_ID} 待人工确认答复`,
  '',
  '## Q1',
  '答复：方案 A',
  '',
  '## Q2',
  '答复：继续支持导入',
  '补充说明：兼容旧格式',
  '',
].join('\n');

// 打开分析确认面板；patch 修改确认记录（背景 / 草稿答复），answerFile 播种问题文件（缺省不播种，文件不存在）。
async function f_openAnalysis(t, patch = () => {}, { answerFile = null } = {}) {
  const seed = (filesystem) => {
    i_seedAnalysisConfirm(filesystem);
    const record = JSON.parse(filesystem.readTextFile(f_CONFIRM_JSON));
    patch(record.items[i_CONFIRM_ID]);
    filesystem.writeFileSync(f_CONFIRM_JSON, JSON.stringify(record));
    if (answerFile !== null) {
      filesystem.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/${i_CONFIRM_ID}`, { recursive: true });
      filesystem.writeFileSync(f_ANSWER_FILE, answerFile);
    }
  };
  return i_openConfirmation(t, 'analyze', { seed });
}

// 关闭确认面板 → 点顶栏语言按钮切换语言并等 <html lang> 落定（面板盖住顶栏，须先关闭）。
async function f_closeAndSwitchLanguage(page, lang) {
  await page.locator('#confirmPanelCancel').click();
  await expect(page.locator('#confirmForm'), '关闭后面板应隐藏').toBeHidden();
  await page.locator('#btnLang').click();
  await expect(page.locator('html'), `切换后界面语言应为 ${lang}`).toHaveAttribute('lang', lang);
}

/**
 * 场景：SPEC-01 / SPEC-02——复制提示词末尾追加「直接写入问题文件」指令与问题文件绝对路径。
 * 输入：【文件】带背景与已保存草稿的分析确认记录。【界面】在 Q2 输入未保存答复后点「复制问题与背景」。
 * 预期：剪贴板保留原有标题 / 背景 / 逐题内容，且包含写入指令、confirm-answers.md 绝对路径与格式说明；零写请求。
 * 单号：REQ-20261203-004。
 */
test('SC-AF-01 复制提示词包含写入问题文件指令与绝对路径', async function test_SC_AF_01_复制提示词包含写入问题文件指令与绝对路径(t) {
  const f = await f_openAnalysis(t, (r) => {
    r.background = '等待方案确认——需要人工拍板存储方案。';
    r.questions[0].answer = '先按方案 A';
  });
  const before = f.environment.fs.readTextFile(f_CONFIRM_JSON);
  await f.page.locator('[data-cq="Q2"]').fill('继续支持导入');

  // 输入：点击「复制问题与背景」，等成功 toast 出现即复制已完成，再一次性读剪贴板
  await f.page.locator(f_COPY).click();
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制问题和背景').toContainText('已复制问题和背景');
  const text = await i_clipboard(f);

  // 预期 1：原固定格式仍在（标题、背景、答复取当前显示值）
  assert.ok(text.includes('待人工确认分析 · REQ-20261008-001'), '剪贴板应保留标题行');
  assert.ok(text.includes('背景：等待方案确认——需要人工拍板存储方案。'), '剪贴板应保留背景行');
  assert.ok(text.includes('答复：先按方案 A'), 'Q1 答复应取已保存草稿');
  assert.ok(text.includes('答复：继续支持导入'), 'Q2 答复应取输入框当前显示值');

  // 预期 2（SPEC-01）：末尾追加写入指令，指明 Agent 直接写入问题文件
  assert.ok(text.includes('直接写入问题文件'), `提示词应包含「直接写入问题文件」指令，实际全文：\n${text}`);

  // 预期 3（SPEC-02）：指令给出主仓条目目录下 confirm-answers.md 的绝对路径
  assert.ok(text.includes(f_ANSWER_FILE), `提示词应包含问题文件绝对路径 ${f_ANSWER_FILE}，实际全文：\n${text}`);

  // 预期 4：复制不产生任何写请求、确认记录不变
  assert.equal(f.requests('POST').length, 0, '复制不应发送写请求');
  assert.equal(f.environment.fs.readTextFile(f_CONFIRM_JSON), before, '复制不能改动确认记录');
});

/**
 * 场景：SPEC-03——面板提供「加载答案」按钮，点击后按问题 ID 回填答复与补充说明，不写确认记录。
 * 输入：【文件】合法问题文件（Q1 / Q2 均有答复，Q2 带补充说明）。
 * 预期：按钮存在且可点；点击后 Q1 / Q2 输入框变为文件中的答复；确认记录不变，反馈提示需保存或确认后生效。
 * 单号：REQ-20261203-004。
 */
test('SC-AF-02 加载答案按钮回填文件答复且不落盘', async function test_SC_AF_02_加载答案按钮回填文件答复且不落盘(t) {
  const f = await f_openAnalysis(t, () => {}, { answerFile: f_ANSWER_FILE_OK });
  const load = f.page.locator(f_LOAD);

  // 预期 1（SPEC-03）：表单态恰有一个「加载答案」按钮且可点
  assert.equal(await load.count(), 1, '分析确认面板表单态应提供一个「加载答案」按钮');
  await expect(load, '加载答案按钮应可点击').toBeEnabled();

  // 输入：点击加载
  await load.click();

  // 预期 2：按问题 ID 回填答复与补充说明（Q1 / Q2 输入框）
  await expect(f.page.locator('[data-cq="Q1"]'), 'Q1 应回填文件中的答复').toHaveValue('方案 A');
  await expect(f.page.locator('[data-cq="Q2"]'), 'Q2 应回填文件中的答复').toHaveValue('继续支持导入');

  // 预期 3：加载只改界面显示，不写确认记录；反馈提示需人工保存草稿或确认才生效
  const record = JSON.parse(f.environment.fs.readTextFile(f_CONFIRM_JSON)).items[i_CONFIRM_ID];
  assert.equal(record.questions[0].answer, null, '加载不能把 Q1 答复写入确认记录');
  assert.equal(record.questions[1].answer, null, '加载不能把 Q2 答复写入确认记录');
  assert.equal(f.requests('POST').filter((r) => !r.url.includes('/answers-file')).length, 0, '加载不应产生确认记录写请求');
});

/**
 * 场景：SPEC-05——问题文件不存在时给出明确反馈，表单保持原状，按钮可重试。
 * 输入：【界面】不播种问题文件；Q1 预置未保存文字。
 * 预期：点击加载后反馈说明文件不存在，Q1 输入内容不变，确认记录不变，按钮仍可重试。
 * 单号：REQ-20261203-004。
 */
test('SC-AF-03 问题文件缺失时反馈明确且表单不变', async function test_SC_AF_03_问题文件缺失时反馈明确且表单不变(t) {
  const f = await f_openAnalysis(t);
  const load = f.page.locator(f_LOAD);
  assert.equal(await load.count(), 1, '分析确认面板表单态应提供一个「加载答案」按钮');
  await f.page.locator('[data-cq="Q1"]').fill('手工先填的草稿');
  const before = f.environment.fs.readTextFile(f_CONFIRM_JSON);

  // 输入：点击加载（文件不存在）
  await load.click();

  // 预期 1：反馈说明问题文件不存在
  await expect(f.page.locator(i_SEL.toast), '缺失反馈应提到问题文件不存在')
    .toContainText('问题文件', { timeout: 5000 });

  // 预期 2：表单内容与确认记录保持原状，按钮可重试
  await expect(f.page.locator('[data-cq="Q1"]'), '加载失败不能改动输入内容').toHaveValue('手工先填的草稿');
  assert.equal(f.environment.fs.readTextFile(f_CONFIRM_JSON), before, '加载失败不能改动确认记录');
  await expect(load, '失败后按钮应可重试').toBeEnabled();
});

/**
 * 场景：SPEC-04——新增「加载答案」文案中英同步：英文界面下按钮显示英文。
 * 输入：【界面】英文界面重新打开分析确认面板。
 * 预期：面板中「加载答案」按钮以英文文案出现（id 不随语言变化）。
 * 单号：REQ-20261203-004。
 */
test('SC-AF-04 英文界面加载答案按钮文案同步', async function test_SC_AF_04_英文界面加载答案按钮文案同步(t) {
  const f = await f_openAnalysis(t);
  await f_closeAndSwitchLanguage(f.page, 'en');
  await f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`).locator('[data-confirm-panel]').click();
  await expect(f.page.locator('#confirmForm'), '重新打开后应显示确认面板').toBeVisible();

  // 预期：英文文案的加载答案按钮存在且可点（中文按钮在英文界面不应残留）
  const enLoad = f.page.getByRole('button', { name: 'Load answers', exact: true });
  assert.equal(await enLoad.count(), 1, '英文界面应显示英文的「加载答案」按钮');
  await expect(f.page.locator(f_LOAD), '按钮 id 不随语言变化').toHaveCount(1);
  await expect(enLoad, '英文加载答案按钮应可点击').toBeEnabled();
});
