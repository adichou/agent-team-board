// REQ-20261207-003 「人工决策」面板复制提示词加入「直接写入问题文件」指令，决策面板新增「加载答案」按钮。
// 与 REQ-20261203-004（分析确认面板加载答案）同口径：真实页面 + 生产前后端（lite 链），复制行为只
// 观察剪贴板与页面，问题文件作为环境边界经内存文件系统播种 / 读取，不 Mock 自研业务。
// 断言约定：新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_BOARD_ROOT, i_clipboard, i_item, i_openReqBoard, i_PROJECT_ROOT, i_seedHold } from '../../lib/lite-board.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_holdQuestion, i_holdQuestionNote, i_SEL } from '../../lib/req-selectors.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

const f_HELD = i_item(1, { status: 'in-progress', owner: 'codex' });
const f_HOLD_JSON = `${i_BOARD_ROOT}/runtime/holds/holds.json`;
const f_LOAD = '#holdLoadAnswersBtn';
const f_COPY = '#holdCopyQuestionsBtn';

// SPEC-02：决策面板独立问题文件——主仓条目目录下的 hold-answers.md，与分析面板 confirm-answers.md 分开
const f_ANSWER_FILE = `${i_PROJECT_ROOT}/agent-team-board/data/requirements/${f_HELD.id}/hold-answers.md`;

// 合法问题文件内容：每题一节，答复必填、补充说明可选
const f_ANSWER_FILE_OK = [
  `# ${f_HELD.id} 待人工决策答复`,
  '',
  '## q1',
  '答复：采用令牌鉴权',
  '',
  '## q2',
  '答复：暂不兼容',
  '补充说明：兼容旧格式',
  '',
].join('\n');

// 打开人工决策面板；patch 修改受阻记录（已保存答复 / 补充说明），answerFile 播种问题文件（缺省不播种，文件不存在）。
async function f_openHold(t, patch = () => {}, { answerFile = null } = {}) {
  const seed = (filesystem) => {
    i_seedHold(filesystem, f_HELD.id);
    const book = JSON.parse(filesystem.readTextFile(f_HOLD_JSON));
    patch(book.items[f_HELD.id]);
    filesystem.writeFileSync(f_HOLD_JSON, JSON.stringify(book));
    if (answerFile !== null) filesystem.writeFileSync(f_ANSWER_FILE, answerFile);
  };
  const f = await i_openReqBoard(t, i_boardData({ items: [f_HELD], seed }));
  await f.page.locator(`[data-hold-id="${f_HELD.id}"]`).locator(i_SEL.holdAnswerButton).click();
  await expect(f.page.locator(i_SEL.holdForm), '决策面板应已显示决策项').toBeVisible();
  return { ...f, load: f.page.locator(f_LOAD), copy: f.page.locator(f_COPY) };
}

const f_holdJson = (f) => f.environment.fs.readTextFile(f_HOLD_JSON);

/**
 * 场景：SPEC-01 / SPEC-02——决策面板复制提示词末尾追加「直接写入问题文件」指令与问题文件绝对路径。
 * 输入：【文件】带已保存 q1 答复的受阻记录。【界面】q2 输入未保存文字后点「复制问题与背景」。
 * 预期：剪贴板保留原固定格式（标题 / 受阻原因 / 逐题答复取当前显示值），末尾含写入指令与 hold-answers.md 绝对路径；零写请求。
 * 单号：REQ-20261207-003。
 */
test('SC-01 复制提示词追加写入指令与问题文件绝对路径', async function test_SC_01_复制提示词追加写入指令与问题文件绝对路径(t) {
  const f = await f_openHold(t, (h) => { h.questions[0].answer = '采用令牌鉴权'; });
  const before = f_holdJson(f);
  await f.page.locator(i_holdQuestion('q2')).fill('暂不兼容');

  // 输入：点击「复制问题与背景」，等成功 toast 出现即复制已完成，再一次性读剪贴板
  await f.copy.click();
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制问题和背景').toContainText('已复制问题和背景');
  const text = await i_clipboard(f);

  // 预期 1：原固定格式仍在（标题、受阻原因、答复取当前显示值）
  assert.ok(text.includes('人工决策 · REQ-20261001-001'), '剪贴板应保留标题行');
  assert.ok(text.includes('背景：等待产品决策'), '剪贴板应保留受阻原因行');
  assert.ok(text.includes('答复：采用令牌鉴权'), 'q1 答复应取已保存决策');
  assert.ok(text.includes('答复：暂不兼容'), 'q2 答复应取输入框当前显示值');

  // 预期 2（SPEC-01）：末尾追加写入指令，指明 Agent 直接写入问题文件
  assert.ok(text.includes('直接写入问题文件'), `提示词应包含「直接写入问题文件」指令，实际全文：\n${text}`);

  // 预期 3（SPEC-02）：指令给出主仓条目目录下 hold-answers.md 的绝对路径
  assert.ok(text.includes(f_ANSWER_FILE), `提示词应包含问题文件绝对路径 ${f_ANSWER_FILE}，实际全文：\n${text}`);

  // 预期 4：复制不产生写请求、受阻记录不变
  assert.equal(f.requests('POST').length, 0, '复制不应发送写请求');
  assert.equal(f_holdJson(f), before, '复制不能改动受阻记录');
});

/**
 * 场景：SPEC-01 分支——追加指令包含书写格式说明（## 问题ID / 答复： / 补充说明：），且位于原固定格式末尾。
 * 输入：【文件】带已保存 q1 答复的受阻记录。【界面】点「复制问题与背景」。
 * 预期：指令段含三行书写要素；指令出现在标题 / 受阻原因 / 逐题答复之后，全文以格式说明行收尾。
 * 单号：REQ-20261207-003。
 */
test('SC-02 追加指令含书写格式说明且位于原格式末尾', async function test_SC_02_追加指令含书写格式说明且位于原格式末尾(t) {
  const f = await f_openHold(t, (h) => { h.questions[0].answer = '采用令牌鉴权'; });
  await f.copy.click();
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制问题和背景').toContainText('已复制问题和背景');
  const text = await i_clipboard(f);

  // 预期 1：指令含书写格式三要素
  assert.ok(text.includes('## 问题ID'), `指令应说明「## 问题ID」标题格式，实际全文：\n${text}`);
  assert.ok(text.includes('答复：'), `指令应说明「答复：」行格式，实际全文：\n${text}`);
  assert.ok(text.includes('补充说明：'), `指令应说明「补充说明：」行格式，实际全文：\n${text}`);

  // 预期 2：指令位于原固定格式之后（末尾追加，不插在标题 / 受阻原因 / 逐题内容之间）
  const at = text.indexOf('直接写入问题文件');
  assert.ok(at >= 0, '剪贴板应包含写入指令');
  for (const earlier of ['人工决策 ·', '背景：等待产品决策', '答复：采用令牌鉴权']) {
    const head = text.indexOf(earlier);
    assert.ok(head >= 0 && head < at, `指令应在原内容「${earlier}」之后追加`);
  }

  // 预期 3：全文以格式说明行收尾（追加在末尾而非中部）
  assert.ok(text.trimEnd().split('\n').pop().includes('书写格式'), '指令段（含书写格式行）应在全文末尾');
});

/**
 * 场景：SPEC-03——决策面板提供「加载答案」按钮，点击后按问题 ID 回填答复，不写受阻记录。
 * 输入：【文件】合法问题文件（q1 / q2 均有答复）。
 * 预期：按钮存在且可点；点击后 q1 / q2 答复框变为文件中的答复；受阻记录不变，除 answers-file 读取通道外无写请求。
 * 单号：REQ-20261207-003。
 */
test('SC-03 加载答案按钮回填决策答复且不落盘', async function test_SC_03_加载答案按钮回填决策答复且不落盘(t) {
  const f = await f_openHold(t, () => {}, { answerFile: f_ANSWER_FILE_OK });
  const load = f.page.locator(f_LOAD);

  // 预期 1（SPEC-03）：表单态恰有一个「加载答案」按钮且可点
  assert.equal(await load.count(), 1, '人工决策面板表单态应提供一个「加载答案」按钮');
  await expect(load, '加载答案按钮应可点击').toBeEnabled();

  // 输入：点击加载
  await load.click();

  // 预期 2：按问题 ID 回填答复（q1 / q2 答复框）
  await expect(f.page.locator(i_holdQuestion('q1')), 'q1 应回填文件中的答复').toHaveValue('采用令牌鉴权');
  await expect(f.page.locator(i_holdQuestion('q2')), 'q2 应回填文件中的答复').toHaveValue('暂不兼容');

  // 预期 3：加载只改界面显示，不写受阻记录；除 answers-file 读取通道外无写请求
  const book = JSON.parse(f_holdJson(f));
  assert.equal(book.items[f_HELD.id].questions[0].answer, null, '加载不能把 q1 答复写入受阻记录');
  assert.equal(book.items[f_HELD.id].questions[1].answer, null, '加载不能把 q2 答复写入受阻记录');
  assert.equal(f.requests('POST').filter((r) => !r.url.includes('/answers-file')).length, 0, '加载不应产生决策写请求');
});

/**
 * 场景：SPEC-03 分支——答复与补充说明各回各框；文件里没有该题或该项时对应输入框保持不动；未知问题 ID 不回填。
 * 输入：【文件】q1 有答复与补充说明、q2 仅答复、q9 为面板不存在的问题；【界面】q1 答复框与 q2 补充说明框预置未保存文字。
 * 预期：q1 两框均被文件内容替换；q2 补充说明保持不动；q9 不产生回填；成功反馈计 2 项并说明保存决策后生效；进度不因加载变化；受阻记录不变。
 * 单号：REQ-20261207-003。
 */
test('SC-04 答复与补充说明各回各框且缺项保持不动', async function test_SC_04_答复与补充说明各回各框且缺项保持不动(t) {
  const mixedFile = [
    `# ${f_HELD.id} 待人工决策答复`,
    '',
    '## q1',
    '答复：采用令牌鉴权',
    '补充说明：兼容旧格式',
    '',
    '## q2',
    '答复：暂不兼容',
    '',
    '## q9',
    '答复：面板里不存在的问题的答复',
    '',
  ].join('\n');
  const f = await f_openHold(t, () => {}, { answerFile: mixedFile });
  assert.equal(await f.load.count(), 1, '人工决策面板表单态应提供一个「加载答案」按钮');
  await f.page.locator(i_holdQuestion('q1')).fill('手工先填的答复');
  await f.page.locator(i_holdQuestionNote('q2')).fill('手工补充说明草稿');
  const before = f_holdJson(f);

  // 输入：点击加载
  await f.load.click();

  // 预期 1：q1 答复与补充说明各回各框（未保存文字按文件内容替换）
  await expect(f.page.locator(i_holdQuestion('q1')), 'q1 答复框应回填文件答复').toHaveValue('采用令牌鉴权');
  await expect(f.page.locator(i_holdQuestionNote('q1')), 'q1 补充说明框应回填文件补充说明').toHaveValue('兼容旧格式');

  // 预期 2：q2 文件里没有补充说明项——补充说明框保持不动
  await expect(f.page.locator(i_holdQuestion('q2')), 'q2 答复框应回填文件答复').toHaveValue('暂不兼容');
  await expect(f.page.locator(i_holdQuestionNote('q2')), '文件里没有该项时补充说明应保持不动').toHaveValue('手工补充说明草稿');

  // 预期 3：文件里未知的问题 ID（q9）不回填面板
  assert.equal(await f.page.locator(i_holdQuestion('q9')).count(), 0, '未知问题 ID 不应产生新输入框');
  assert.equal(await f.page.locator(i_holdQuestionNote('q9')).count(), 0, '未知问题 ID 不应产生新补充说明框');

  // 预期 4：成功反馈计数只算匹配题（2 项），并说明保存决策后生效；进度按已保存决策算，不因加载变化
  await expect(f.page.locator(i_SEL.toast), '成功反馈应说明加载项数与生效条件').toContainText('已从问题文件加载 2 项答复，保存决策后生效', { timeout: 5000 });
  await expect(f.page.locator('#holdProgress'), '回填不应改变未答进度（按已保存决策算）').toContainText('未答 2/2');

  // 预期 5：加载不写受阻记录、无决策写请求
  assert.equal(f_holdJson(f), before, '加载不能改动受阻记录');
  assert.equal(f.requests('POST').filter((r) => !r.url.includes('/answers-file')).length, 0, '加载不应产生决策写请求');
});

/**
 * 场景：SPEC-05——问题文件不存在时给出明确反馈，表单保持原状，按钮可重试。
 * 输入：【界面】不播种问题文件；q1 预置未保存文字。
 * 预期：点击加载后反馈说明文件不存在，q1 输入内容不变，受阻记录不变，按钮仍可重试。
 * 单号：REQ-20261207-003。
 */
test('SC-05 问题文件不存在时反馈明确且表单不变', async function test_SC_05_问题文件不存在时反馈明确且表单不变(t) {
  const f = await f_openHold(t);
  const load = f.page.locator(f_LOAD);
  assert.equal(await load.count(), 1, '人工决策面板表单态应提供一个「加载答案」按钮');
  await f.page.locator(i_holdQuestion('q1')).fill('手工先填的草稿');
  const before = f_holdJson(f);

  // 输入：点击加载（文件不存在）
  await load.click();

  // 预期 1：反馈说明问题文件不存在
  await expect(f.page.locator(i_SEL.toast), '缺失反馈应提到问题文件不存在').toContainText('问题文件', { timeout: 5000 });

  // 预期 2：表单内容与受阻记录保持原状，按钮可重试
  await expect(f.page.locator(i_holdQuestion('q1')), '加载失败不能改动输入内容').toHaveValue('手工先填的草稿');
  assert.equal(f_holdJson(f), before, '加载失败不能改动受阻记录');
  await expect(load, '失败后按钮应可重试').toBeEnabled();
});

/**
 * 场景：SPEC-05「格式不合法」分支——问题文件存在但解析不出任何问题答复，反馈说明格式要求，表单不动。
 * 输入：【文件】播种不含任何「## 问题ID / 答复：」节的文本文件；【界面】q1 预置未保存文字。
 * 预期：反馈提到格式不合法；q1 输入保持原状；受阻记录不变；按钮可重试。
 * 单号：REQ-20261207-003。
 */
test('SC-06 问题文件格式不合法时反馈明确且表单不变', async function test_SC_06_问题文件格式不合法时反馈明确且表单不变(t) {
  const f = await f_openHold(t, () => {}, { answerFile: '随手写的说明，没有问题小节，也没有答复行。\n' });
  const load = f.page.locator(f_LOAD);
  assert.equal(await load.count(), 1, '人工决策面板表单态应提供一个「加载答案」按钮');
  await f.page.locator(i_holdQuestion('q1')).fill('手工先填的草稿');
  const before = f_holdJson(f);

  // 输入：点击加载（文件存在但格式不合法）
  await load.click();

  // 预期 1：反馈说明格式不合法（区别于文件缺失的反馈）
  await expect(f.page.locator(i_SEL.toast), '格式不合法反馈应明确提示').toContainText('格式不合法', { timeout: 5000 });

  // 预期 2：表单内容与受阻记录保持原状，按钮可重试
  await expect(f.page.locator(i_holdQuestion('q1')), '加载失败不能改动输入内容').toHaveValue('手工先填的草稿');
  assert.equal(f_holdJson(f), before, '加载失败不能改动受阻记录');
  await expect(load, '失败后按钮应可重试').toBeEnabled();
});

/**
 * 场景：SPEC-06——问题文件里没有任何一题与当前决策问题 ID 匹配，面板提示没有对应答复，输入框不动。
 * 输入：【文件】播种仅含面板不存在的问题（q9）的问题文件；【界面】q1 预置未保存文字。
 * 预期：面板反馈「问题文件里没有与当前问题对应的答复」，q1 输入不变，受阻记录不变，按钮可重试。
 * 单号：REQ-20261207-003。
 */
test('SC-07 题目对不上时提示没有对应答复', async function test_SC_07_题目对不上时提示没有对应答复(t) {
  const mismatchFile = [
    `# ${f_HELD.id} 待人工决策答复`,
    '',
    '## q9',
    '答复：面板里不存在的问题的答复',
    '',
  ].join('\n');
  const f = await f_openHold(t, () => {}, { answerFile: mismatchFile });
  assert.equal(await f.load.count(), 1, '人工决策面板表单态应提供一个「加载答案」按钮');
  await f.page.locator(i_holdQuestion('q1')).fill('手工先填的草稿');
  const before = f_holdJson(f);

  // 输入：点击加载（文件问题与当前问题对不上）
  await f.load.click();

  // 预期 1：面板反馈没有与当前问题对应的答复（区别于文件缺失 / 格式不合法）
  await expect(f.page.locator(i_SEL.holdPanelMessage), '对不上时面板应提示没有对应答复').toContainText('没有与当前问题对应的答复', { timeout: 5000 });

  // 预期 2：表单内容与受阻记录保持原状，按钮可重试
  await expect(f.page.locator(i_holdQuestion('q1')), '加载失败不能改动输入内容').toHaveValue('手工先填的草稿');
  assert.equal(f_holdJson(f), before, '加载不能改动受阻记录');
  await expect(f.page.locator(f_LOAD), '失败后按钮应可重试').toBeEnabled();
});

/**
 * 场景：SPEC-04——新增「加载答案」文案中英同步：英文界面下按钮显示英文。
 * 输入：【界面】英文界面重新打开人工决策面板。
 * 预期：面板中「加载答案」按钮以英文文案出现（id 不随语言变化）。
 * 单号：REQ-20261207-003。
 */
test('SC-08 英文界面加载答案按钮文案同步', async function test_SC_08_英文界面加载答案按钮文案同步(t) {
  const f = await f_openHold(t);
  // 关闭面板 → 点顶栏语言按钮切换语言并等 <html lang> 落定（面板盖住顶栏，须先关闭）
  await f.page.locator(i_SEL.holdPanelCancel).click();
  await expect(f.page.locator(i_SEL.holdForm), '关闭后面板应隐藏').toBeHidden();
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言应为 en').toHaveAttribute('lang', 'en');
  await f.page.locator(`[data-hold-id="${f_HELD.id}"]`).locator(i_SEL.holdAnswerButton).click();
  await expect(f.page.locator(i_SEL.holdForm), '重新打开后应显示决策面板').toBeVisible();

  // 预期：英文文案的加载答案按钮存在且可点（中文按钮在英文界面不应残留）
  const enLoad = f.page.getByRole('button', { name: 'Load answers', exact: true });
  assert.equal(await enLoad.count(), 1, '英文界面应显示英文的「加载答案」按钮');
  await expect(f.page.locator(f_LOAD), '按钮 id 不随语言变化').toHaveCount(1);
  await expect(enLoad, '英文加载答案按钮应可点击').toBeEnabled();
});

/**
 * 场景：并发与竞态——加载响应迟到（面板已关闭重开）时不回填新面板，新面板重新点击可正常加载。
 * 输入：【文件】合法问题文件；【网络】hold 面板 answers-file 响应经闸门挂起；【界面】点击加载后立即关闭面板再重开。
 * 预期：放行迟到响应后新面板输入框不被旧回包回填、无残留忙态；再次点击加载能正常回填（面板代 token 隔离）。
 * 单号：REQ-20261207-003。加载读取通道按与确认面板同口径的 /api/hold/<条目>/answers-file 约定（见条目 test-cases.md）。
 */
test('SC-09 迟到加载响应不回填重开的面板', async function test_SC_09_迟到加载响应不回填重开的面板(t) {
  const f = await f_openHold(t, () => {}, { answerFile: f_ANSWER_FILE_OK });
  const gate = Promise.withResolvers();
  const answersPath = `/api/hold/${f_HELD.id}/answers-file`;
  await f.environment.http.injectFault({ method: 'POST', path: answersPath, phase: 'response', wait: gate.promise, once: true });
  assert.equal(await f.page.locator(f_LOAD).count(), 1, '人工决策面板表单态应提供一个「加载答案」按钮');

  // 输入：点击加载（响应被挂起）→ 立即关闭面板并重开
  await f.page.locator(f_LOAD).click();
  await f.page.locator(i_SEL.holdPanelCancel).click();
  await expect(f.page.locator(i_SEL.holdForm), '关闭后面板应隐藏').toBeHidden();
  await f.page.locator(`[data-hold-id="${f_HELD.id}"]`).locator(i_SEL.holdAnswerButton).click();
  await expect(f.page.locator(i_SEL.holdForm), '重开后应显示决策面板').toBeVisible();

  // 放行迟到响应
  gate.resolve();
  await expect.poll(() => f.requests('POST', answersPath).length, { message: '迟到响应应已到达服务端账本' }).toBe(1);

  // 预期 1：旧回包不回填重开的面板（输入框保持空）
  await expect(f.page.locator(i_holdQuestion('q1')), '迟到回包不能回填重开面板').toHaveValue('', { timeout: 5000 });
  await expect(f.page.locator(i_holdQuestion('q2')), '迟到回包不能回填重开面板').toHaveValue('');

  // 预期 2：新面板加载按钮不被旧请求的忙态卡住，重新点击可正常加载
  const load = f.page.locator(f_LOAD);
  await expect(load, '重开面板后加载按钮应可点').toBeEnabled();
  await load.click();
  await expect(f.page.locator(i_holdQuestion('q1')), '重开面板再次加载应正常回填').toHaveValue('采用令牌鉴权');
  assert.equal(f.requests('POST', `/api/hold/${f_HELD.id}/answer`).length, 0, '加载仍不写决策记录');
});

/**
 * 场景：SPEC-07 再次声明并入上一次未答复的问题——上一轮声明还有未答复问题时再次 declare，
 * 旧题自动并入新一轮问题清单（排在新问题之后顺延重号），草稿补充说明随题带过来；面板看到的
 * 就是合并后的清单（复制提示词同源）。
 * 输入：【文件】活动中的第一轮声明（q1 未答复但已存草稿补充说明、q2 已答复）；【生产入口】
 * i_declareHold（CLI `atb hold declare` 与看板补登记共用的同一声明函数）声明第二轮两问。
 * 预期：声明成功不再抛「已有待人工决策声明」；面板问题清单为 q1 新问题A、q2 新问题B、q3 旧题
 * （文字原样、草稿补充说明带过来、答复框为空），「未答 3/3」。
 * 单号：REQ-20261207-003（SPEC-07，开发轮补登记的红灯用例）。
 */
test('SC-10 再次声明并入上一次未答复问题', async function test_SC_10_再次声明并入上一次未答复问题(t) {
  const f = await i_openReqBoard(t, i_boardData({
    items: [f_HELD],
    seed: (filesystem) => {
      i_seedHold(filesystem, f_HELD.id);
      // 第一轮现场：q2 已答复（随旧轮归档消失），q1 未答复但保存过草稿补充说明（应随题并入）
      const book = JSON.parse(filesystem.readTextFile(f_HOLD_JSON));
      const round1 = book.items[f_HELD.id];
      round1.questions[1].answer = '按旧轮口径兼容';
      round1.questions[1].answeredAt = '2026-12-07T10:00:00.000Z';
      round1.questions[1].answeredBy = 'human';
      round1.questions[0].note = '旧题草稿补充说明';
      filesystem.writeFileSync(f_HOLD_JSON, JSON.stringify(book));
    },
  }));
  // 生产入口：真实 CLI `atb hold declare`（Agent 复工受阻声明与人工补登记同一条命令链路；
  // lite 的 node 入口只有异步 spawn 形态，装配后在世界内执行）
  const child = liteChildProcess.spawn('atb', [
    'hold', 'declare', f_HELD.id,
    '--question', `第二轮新问题A（${f_HELD.id}）`,
    '--question', `第二轮新问题B（${f_HELD.id}）`,
    '--reason', '第二轮决策',
  ], { cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env }) });
  let cliOutput = '';
  child.stderr.on('data', (c) => { cliOutput += c; });
  child.stdout.on('data', (c) => { cliOutput += c; });
  const closed = await liteChildProcess.waitForClose(child);
  assert.equal(closed.code, 0, `再次声明应成功并入旧题（退出码 ${closed.code}：${cliOutput.slice(0, 300)}）`);

  // 面板看到的即合并后的清单：打开人工决策面板断言
  await f.page.locator(`[data-hold-id="${f_HELD.id}"]`).locator(i_SEL.holdAnswerButton).click();
  await expect(f.page.locator(i_SEL.holdForm), '决策面板应已显示决策项').toBeVisible();

  // 预期 1：新问题排前、旧题顺延重号排后（q1/q2 新问题，q3 旧题文字原样）
  const legends = await f.page.locator('#holdQuestions .hold-q legend').evaluateAll(
    (ns) => ns.map((n) => n.textContent.trim().replace(/^[○✓]\s*/, '')));
  assert.deepEqual(legends, [
    `q1 · 第二轮新问题A（${f_HELD.id}）`,
    `q2 · 第二轮新问题B（${f_HELD.id}）`,
    'q3 · 接口采用哪种鉴权？',
  ], `问题清单应合并旧题并顺延重号（实际：${JSON.stringify(legends)}）`);

  // 预期 2：旧题草稿补充说明随题带过来，答复框为空（未答复）
  assert.equal(await f.page.locator(i_holdQuestion('q3')).count(), 1, '旧题并入后应有 q3 答复框');
  assert.equal(await f.page.locator(i_holdQuestion('q3')).inputValue(), '', '旧题未答复，答复框应为空');
  assert.equal(await f.page.locator(i_holdQuestionNote('q3')).inputValue(), '旧题草稿补充说明', '旧题草稿补充说明应随题并入');

  // 预期 3：进度按合并后清单算
  await expect(f.page.locator('#holdProgress'), '未答进度应按合并清单计算').toContainText('未答 3/3');
});
