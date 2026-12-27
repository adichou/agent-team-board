// BUG-20261222-009 复制提示词的书写格式写明各栏字数上限与长内容归属，「加载答案」回填时对超长栏即时提示。
// 覆盖两个面板：待人工决策（hold-answers.md，答复 ≤2000 字 / 补充说明 ≤200 字）与分析确认
// （confirm-answers.md，答复与补充说明各 ≤400 字）。与 REQ-20261207-003 / REQ-20261203-004 的
// 加载答案用例同口径：真实页面 + 生产前后端（lite 链），复制行为只观察剪贴板与页面，问题文件
// 作为环境边界经内存文件系统播种 / 读取，不 Mock 自研业务。
// 断言约定：新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_clipboard, i_item, i_openReqBoard, i_PROJECT_ROOT, i_seedHold } from '../../lib/lite-board.mjs';
import { i_CONFIRM_ID, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedAnalysisConfirm } from '../../lib/confirm-data.mjs';
import { i_holdQuestion, i_holdQuestionNote, i_SEL } from '../../lib/req-selectors.mjs';

const f_HELD = i_item(1, { status: 'in-progress', owner: 'codex' });
const f_HOLD_JSON = `${i_BOARD_ROOT}/runtime/holds/holds.json`;
const f_HOLD_ANSWER_FILE = `${i_PROJECT_ROOT}/agent-team-board/data/requirements/${f_HELD.id}/hold-answers.md`;
const f_CONFIRM_JSON = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
const f_CONFIRM_ANSWER_FILE = `${i_PROJECT_ROOT}/agent-team-board/data/requirements/${i_CONFIRM_ID}/confirm-answers.md`;
const f_HOLD_COPY = '#holdCopyQuestionsBtn';
const f_HOLD_LOAD = '#holdLoadAnswersBtn';
const f_CONFIRM_COPY = '#confirmCopyQuestionsBtn';
const f_CONFIRM_LOAD = '#confirmLoadAnswersBtn';
const f_CONFIRM_MSG = '#confirmPanelMsg';

// 测试数据用真实形状（步骤三）：模拟 Agent 按提示词格式把整段决策细节写进一栏的产物——
// 整句连写、长度超过对应上限，而不是随手一行干净短语。字数在断言里按实际长度取，不硬编码。
const f_NOTE_SENTENCE = '该决策影响下游三个仓库的兼容策略，需要先确认发布窗口与回滚口径，再评估旧格式数据的迁移成本。'; // 46 字
const f_NOTE_OVER = f_NOTE_SENTENCE.repeat(7); // 322 字，超过决策面板补充说明 200 字上限
const f_ANSWER_SENTENCE = '建议采用令牌鉴权并保留旧格式的只读兼容层，上线前用真实数据回归导入与导出链路，再灰度切换。'; // 45 字
const f_ANSWER_OVER = f_ANSWER_SENTENCE.repeat(50); // 2250 字，超过决策面板答复 2000 字上限
const f_NOTE_OVER_CONFIRM = f_NOTE_SENTENCE.repeat(10); // 460 字，超过分析确认面板 400 字上限

// 打开人工决策面板（与 hold-answer-file-req-20261207-003 同构）：patch 修改受阻记录，
// answerFile 播种问题文件（缺省不播种，文件不存在）。
async function f_openHold(t, patch = () => {}, { answerFile = null } = {}) {
  const seed = (filesystem) => {
    i_seedHold(filesystem, f_HELD.id);
    const book = JSON.parse(filesystem.readTextFile(f_HOLD_JSON));
    patch(book.items[f_HELD.id]);
    filesystem.writeFileSync(f_HOLD_JSON, JSON.stringify(book));
    if (answerFile !== null) filesystem.writeFileSync(f_HOLD_ANSWER_FILE, answerFile);
  };
  const f = await i_openReqBoard(t, i_boardData({ items: [f_HELD], seed }));
  await f.page.locator(`[data-hold-id="${f_HELD.id}"]`).locator(i_SEL.holdAnswerButton).click();
  await expect(f.page.locator(i_SEL.holdForm), '决策面板应已显示决策项').toBeVisible();
  return {
    ...f,
    load: f.page.locator(f_HOLD_LOAD),
    copy: f.page.locator(f_HOLD_COPY),
    message: f.page.locator(i_SEL.holdPanelMessage),
    holdJson: () => f.environment.fs.readTextFile(f_HOLD_JSON),
  };
}

// 打开分析确认面板（与 confirm-answer-file-req-20261203-004 同构）：patch 修改确认记录，
// answerFile 播种问题文件（缺省不播种，文件不存在）。
async function f_openAnalysis(t, patch = () => {}, { answerFile = null } = {}) {
  const seed = (filesystem) => {
    i_seedAnalysisConfirm(filesystem);
    const record = JSON.parse(filesystem.readTextFile(f_CONFIRM_JSON));
    patch(record.items[i_CONFIRM_ID]);
    filesystem.writeFileSync(f_CONFIRM_JSON, JSON.stringify(record));
    if (answerFile !== null) {
      filesystem.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/${i_CONFIRM_ID}`, { recursive: true });
      filesystem.writeFileSync(f_CONFIRM_ANSWER_FILE, answerFile);
    }
  };
  const f = await i_openConfirmation(t, 'analyze', { seed });
  return { ...f, message: f.page.locator(f_CONFIRM_MSG) };
}

/**
 * 场景：EXPECT-01——决策面板复制提示词的书写格式行写明各栏字数上限与长内容归属。
 * 输入：【文件】带受阻记录的条目；【界面】打开人工决策面板点「复制问题与背景」。
 * 预期：书写格式行仍以全文末行收尾（REQ-20261207-003 既有契约），行内写明「答复」上限 2000 字、
 * 「补充说明」上限 200 字，并引导较长的决策内容写在「答复」栏而不是补充说明。
 * 单号：BUG-20261222-009。
 */
test('SC-01 决策面板提示词写明两栏字数上限与长内容归属', async function test_SC_01_决策面板提示词写明两栏字数上限与长内容归属(t) {
  const f = await f_openHold(t);

  // 输入：点击「复制问题与背景」，等成功 toast 出现即复制已完成，再一次性读剪贴板
  await f.copy.click();
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制问题和背景').toContainText('已复制问题和背景');
  const text = await i_clipboard(f);

  // 预期 1：书写格式行仍在全文末尾（既有契约不变，本单在该行内补充说明）
  const lastLine = text.trimEnd().split('\n').pop();
  assert.ok(lastLine.includes('书写格式'), `提示词应以书写格式行收尾，实际末行：${lastLine}`);

  // 预期 2（本单新行为）：书写格式行写明「答复」上限 2000 字
  assert.match(lastLine, /答复[^]{0,40}2000\s*字/, `书写格式行应写明「答复」上限 2000 字，实际：${lastLine}`);

  // 预期 3（本单新行为）：书写格式行写明「补充说明」上限 200 字
  assert.match(lastLine, /补充说明[^]{0,40}200\s*字/, `书写格式行应写明「补充说明」上限 200 字，实际：${lastLine}`);

  // 预期 4（本单新行为）：引导较长的决策内容写在「答复」栏
  assert.match(lastLine, /较长[^]{0,40}答复/, `书写格式行应引导较长内容写在「答复」栏，实际：${lastLine}`);
});

/**
 * 场景：EXPECT-01——分析确认面板复制提示词的书写格式行同步写明各栏字数上限（答复与补充说明各 400 字）。
 * 输入：【文件】带背景与草稿的分析确认记录；【界面】打开分析确认面板点「复制问题与背景」。
 * 预期：书写格式行仍以全文末行收尾，行内写明「答复」与「补充说明」上限各 400 字（confirm-store 校验口径）。
 * 单号：BUG-20261222-009。
 */
test('SC-02 分析确认面板提示词写明两栏字数上限', async function test_SC_02_分析确认面板提示词写明两栏字数上限(t) {
  const f = await f_openAnalysis(t, (r) => { r.questions[0].answer = '先按方案 A'; });

  // 输入：点击「复制问题与背景」，等成功 toast 出现即复制已完成，再一次性读剪贴板
  await f.page.locator(f_CONFIRM_COPY).click();
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制问题和背景').toContainText('已复制问题和背景');
  const text = await i_clipboard(f);

  // 预期 1：书写格式行仍在全文末尾（既有契约不变，本单在该行内补充说明）
  const lastLine = text.trimEnd().split('\n').pop();
  assert.ok(lastLine.includes('书写格式'), `提示词应以书写格式行收尾，实际末行：${lastLine}`);

  // 预期 2（本单新行为）：书写格式行写明「答复」上限 400 字
  assert.match(lastLine, /答复[^]{0,40}400\s*字/, `书写格式行应写明「答复」上限 400 字，实际：${lastLine}`);

  // 预期 3（本单新行为）：书写格式行写明「补充说明」上限 400 字
  assert.match(lastLine, /补充说明[^]{0,40}400\s*字/, `书写格式行应写明「补充说明」上限 400 字，实际：${lastLine}`);
});

/**
 * 场景：EXPECT-02——决策面板「加载答案」回填时对超长栏即时提示，不再等「保存决策」才报错。
 * 输入：【文件】问题文件 q1 答复正常但补充说明超长（>200 字）、q2 答复超长（>2000 字）。
 * 预期：点加载当下面板反馈区逐处点名（题号 + 栏名 + 实际字数 + 上限）；超长内容仍回填对应输入框
 * 供人工修改；受阻记录不变。
 * 单号：BUG-20261222-009。
 */
test('SC-03 决策面板加载答案对超长栏即时提示', async function test_SC_03_决策面板加载答案对超长栏即时提示(t) {
  const noteOver = [...f_NOTE_OVER].length;
  const answerOver = [...f_ANSWER_OVER].length;
  const file = [
    `# ${f_HELD.id} 待人工决策答复`,
    '',
    '## q1',
    '答复：按方案 A 执行',
    `补充说明：${f_NOTE_OVER}`,
    '',
    '## q2',
    `答复：${f_ANSWER_OVER}`,
    '',
  ].join('\n');
  const f = await f_openHold(t, () => {}, { answerFile: file });
  const before = f.holdJson();

  // 输入：点击「加载答案」，等成功 toast 出现即加载回填链路已完成（既有行为），再校验超长提示
  await f.load.click();
  await expect(f.page.locator(i_SEL.toast), '加载完成应提示已从问题文件加载').toContainText('已从问题文件加载', { timeout: 5000 });

  // 预期 1：点加载当下即提示 q1 补充说明超长（题号 + 栏名 + 实际字数 + 上限 200 字）
  const text = await f.message.innerText();
  assert.match(text, /q1[^]{0,80}补充说明/, `提示应点名 q1 的补充说明栏，实际：${text}`);
  assert.ok(text.includes(`${noteOver}`), `提示应给出 q1 补充说明实际字数 ${noteOver}，实际：${text}`);
  assert.match(text, /200\s*字/, `提示应给出补充说明上限 200 字，实际：${text}`);

  // 预期 2：q2 答复超长（上限 2000 字）同样被点名
  assert.match(text, /q2[^]{0,80}答复/, `提示应点名 q2 的答复栏，实际：${text}`);
  assert.ok(text.includes(`${answerOver}`), `提示应给出 q2 答复实际字数 ${answerOver}，实际：${text}`);
  assert.match(text, /2000\s*字/, `提示应给出答复上限 2000 字，实际：${text}`);

  // 预期 3：超长内容仍回填对应输入框，供人工在两栏之间搬文字修改
  await expect(f.page.locator(i_holdQuestionNote('q1')), 'q1 超长补充说明应回填供修改').toHaveValue(f_NOTE_OVER);
  await expect(f.page.locator(i_holdQuestion('q2')), 'q2 超长答复应回填供修改').toHaveValue(f_ANSWER_OVER);
  await expect(f.page.locator(i_holdQuestion('q1')), 'q1 正常答复应照常回填').toHaveValue('按方案 A 执行');

  // 预期 4：加载不写受阻记录
  assert.equal(f.holdJson(), before, '加载不能改动受阻记录');
});

/**
 * 场景：EXPECT-02——分析确认面板「加载答案」对超长题即时提示（补充说明兜底回填的内容超过 400 字）。
 * 输入：【文件】问题文件 Q1 无答复、仅补充说明超长（>400 字，走「答复优先、补充说明兜底」的兜底路径），
 * Q2 答复正常。
 * 预期：点加载当下面板反馈区点名 Q1（含实际字数与 400 字上限）；超长内容仍回填 Q1 输入框供修改；
 * Q2 照常回填且不被点名；确认记录不变。
 * 单号：BUG-20261222-009。
 */
test('SC-04 分析确认面板加载答案对超长题即时提示', async function test_SC_04_分析确认面板加载答案对超长题即时提示(t) {
  const noteOver = [...f_NOTE_OVER_CONFIRM].length;
  const file = [
    `# ${i_CONFIRM_ID} 待人工确认答复`,
    '',
    '## Q1',
    `补充说明：${f_NOTE_OVER_CONFIRM}`,
    '',
    '## Q2',
    '答复：继续支持导入',
    '',
  ].join('\n');
  const f = await f_openAnalysis(t, () => {}, { answerFile: file });
  const before = f.environment.fs.readTextFile(f_CONFIRM_JSON);

  // 输入：点击「加载答案」，等成功 toast 出现即加载回填链路已完成（既有行为），再校验超长提示
  await f.page.locator(f_CONFIRM_LOAD).click();
  await expect(f.page.locator(i_SEL.toast), '加载完成应提示已从问题文件加载').toContainText('已从问题文件加载', { timeout: 5000 });

  // 预期 1：点加载当下即提示 Q1 超长（题号 + 实际字数 + 上限 400 字）
  const text = await f.message.innerText();
  assert.ok(text.includes(`${noteOver}`), `提示应给出 Q1 实际字数 ${noteOver}，实际：${text}`);
  assert.match(text, /400\s*字/, `提示应给出 400 字上限，实际：${text}`);

  // 预期 2：Q1 超长内容仍回填输入框供修改；Q2 照常回填且不被点名
  await expect(f.page.locator('[data-cq="Q1"]'), 'Q1 超长内容应回填供修改').toHaveValue(f_NOTE_OVER_CONFIRM);
  await expect(f.page.locator('[data-cq="Q2"]'), 'Q2 正常答复应照常回填').toHaveValue('继续支持导入');
  assert.equal(text.includes('Q2'), false, `正常题 Q2 不应被点名，实际：${text}`);

  // 预期 3：加载不写确认记录
  assert.equal(f.environment.fs.readTextFile(f_CONFIRM_JSON), before, '加载不能改动确认记录');
});
