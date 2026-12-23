// BUG-20261124-003 核验任务进度的显示语言：浏览器黑盒用例（lite 链，真实页面 + 生产前后端）。
// 缺陷：任务页「待人工确认」卡片与侧拉面板的核验任务进度里，阶段名（核验 / 补交 / 测试 / 恢复队列）
// 和状态行里的阶段状态（测试运行中 等）在英文界面仍是中文，只有计时与用例计数被翻译。
// 覆盖面（均对应 README 预期行为 EXPECT-01）：运行中切换英文再切回中文（SC-01）；界面已是英文时
// 发起核验，进度直接以英文显示（SC-02）；核验 / 补交 / 恢复队列三个瞬态阶段的状态行，卡片与
// 侧拉面板两处（SC-03）。
// 装配：SC-01 / SC-02 经真实「确认并继续」「重新核验」入口驱动，node --test 用户命令替身输出用例行
// 后停在闸门（测试阶段由闸门保持）；SC-03 的三个阶段在真实任务里只停留几毫秒，测试命令替身的闸门
// 只拦得住测试阶段、留不住它们，于是沿用既有 SC-CONFIRM-15 的口径，把运行中的任务作为初始数据写进
// 任务账本、逐阶段推进。
// 操作约束：侧拉面板从右侧盖住顶栏，语言按钮只有面板关闭时才点得到——切换语言前要先关面板，
// 需要看面板进度时再打开（面板只在打开或发起任务那一刻渲染任务进度，运行期间不随轮询刷新）。
// 断言约定：基线与等待用 expect（自动重试；装配问题表现为等待超时），新行为的判定用 node:assert
//（红灯必须是断言失败）。用例注释格式：用例上方「场景 / 输入 / 预期」；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_CONFIRM_ID, i_confirmTaskRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

const f_VERIFY = `/api/confirms/${i_CONFIRM_ID}/verify`;
const f_CONTINUE = `/api/confirms/${i_CONFIRM_ID}/continue`;
const f_TASK = `/api/confirms/${i_CONFIRM_ID}/task`;
const f_TASK_LEDGER = `${i_BOARD_ROOT}/runtime/confirms/tasks.json`;
// 进度块所在位置：任务卡片内、侧拉面板尾区（按钮上方）
const f_CARD_PROGRESS = `[data-confirm-card="${i_CONFIRM_ID}"] .confirm-task`;
const f_PANEL_PROGRESS = '#confirmFormFoot .confirm-task';
// 本单涉及测试文件（仓库根相对路径）：以含单号消息提交入库后，成为核验测试的实际运行对象
const f_INVOLVED_TEST = 'scripts/tests/mock-progress-involved.test.mjs';
// 页面可见文本（空白已折叠）。计时部分的中 / 英文写法用作「面板已渲染出该语言进度」的就绪信号；
// 状态行与用例计数行的完整写法是用例断言的预期值（英文文案沿用词典既有词条）
const f_ZH_TIMER = '已运行 \\d+ 秒 / 超时上限 3600 秒';
const f_EN_TIMER = 'running \\d+ s / timeout limit 3600 s';
const f_ZH_TIMER_RE = new RegExp(f_ZH_TIMER);
const f_EN_TIMER_RE = new RegExp(f_EN_TIMER);
const f_ZH_TEST_STATUS = /^⟳ 测试运行中 · 已运行 \d+ 秒 \/ 超时上限 3600 秒$/;
const f_EN_TEST_STATUS = /^⟳ tests running · running \d+ s \/ timeout limit 3600 s$/;
const f_EN_VERIFY_STATUS = /^⟳ Verifying · running \d+ s \/ timeout limit 3600 s$/;
const f_EN_SUPPLEMENT_STATUS = /^⟳ Committing supplement · running \d+ s \/ timeout limit 3600 s$/;
const f_EN_RESTORE_STATUS = /^⟳ resuming queue · running \d+ s \/ timeout limit 3600 s$/;
const f_ZH_CASES = /^测试用例：\s*通过 7 · 失败 1$/;
const f_EN_CASES = /^Test cases:\s*Passed 7 · Failed 1$/;
// 测试阶段的完整阶段文本：确认并继续四个阶段、重新核验两个阶段
const f_ZH_CONTINUE_STAGES = ['核验✓', '补交✓', '测试●', '恢复队列○'];
const f_EN_CONTINUE_STAGES = ['verify✓', 'supplement✓', 'test●', 'resume queue○'];
const f_ZH_VERIFY_STAGES = ['核验✓', '测试●'];
const f_EN_VERIFY_STAGES = ['verify✓', 'test●'];
// 确认并继续另外三个阶段的完整阶段文本（英文）：当前阶段 ●、之前 ✓、之后 ○
const f_EN_VERIFYING_STAGES = ['verify●', 'supplement○', 'test○', 'resume queue○'];
const f_EN_SUPPLEMENTING_STAGES = ['verify✓', 'supplement●', 'test○', 'resume queue○'];
const f_EN_RESTORING_STAGES = ['verify✓', 'supplement✓', 'test✓', 'resume queue●'];

// 模拟的测试输出（node --test 的 TAP 形态）：8 个用例、1 个失败——页面显示的通过 / 失败计数由此而来
const f_TAP_LINES = [
  'TAP version 13\n',
  'ok 1 - 保存后重新打开仍为新值\n',
  'ok 2 - 写入失败保留原数据和草稿\n',
  'not ok 3 - 导出文件包含正确元信息\n',
  'ok 4 - 重复点击不重复创建实体\n',
  'ok 5 - 取消后停止后续副作用\n',
  'ok 6 - 旧响应不覆盖新输入\n',
  'ok 7 - 读取不引起额外业务写入\n',
  'ok 8 - 失败重试仅提交约定次数\n',
];

// 私有：涉及测试文件入库（模拟本单收口 test 组提交），核验才会实际运行测试并停留在测试阶段。
function f_commitInvolvedTest(env) {
  env.fs.writeTextFile(`/mock/project/${f_INVOLVED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例（语言演示）', () => {});\n");
  const added = env.git.i_run(['add', '--', f_INVOLVED_TEST]);
  const committed = env.git.i_run(['commit', '-m', `test: 涉及用例 ${i_CONFIRM_ID}`]);
  return { added, committed };
}

// 私有：测试命令替身——node --test 分块输出用例行后停在闸门，放行后才以 exitCode 退出；npm 即时成功。
function f_holdTestStage(gate, exitCode) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      for (const chunk of f_TAP_LINES) proc.stdout.write(chunk);
      gate.promise.then(() => { proc.emit('exit', exitCode, null); proc.emit('close', exitCode, null); });
    },
  });
}

// 私有：任务端点最近一次响应里的任务视图（页面观察循环每秒读取一次；尚无响应时为 null，交给 expect.poll 重试）。
const f_lastTask = (f) => f.requests('GET', f_TASK).at(-1)?.serverResponse?.json?.task || null;

// 私有：点顶栏语言按钮并等界面语言落定。<html lang> 与整页就地翻译在同一个同步任务里完成，
// 属性变化可见时翻译已经做完。
async function f_switchLanguage(page, lang) {
  await page.locator('#btnLang').click();
  await expect(page.locator('html'), `切换后界面语言应为 ${lang}`).toHaveAttribute('lang', lang);
}

// 私有：关闭侧拉面板并等它收起（面板盖住顶栏，不关就点不到语言按钮）。
async function f_closePanel(page) {
  await page.locator('#confirmPanelClose').click();
  await expect(page.locator('#confirmPanel'), '侧拉面板应已关闭').toBeHidden();
}

// 私有：从卡片打开侧拉面板，并等面板渲染出进度（timer 为当前语言下计时部分的写法）。
async function f_openPanel(page, timer) {
  await page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await expect(page.locator(f_PANEL_PROGRESS), '侧拉面板应显示核验任务进度').toContainText(timer, { timeout: 15_000 });
}

// 私有：等进度按指定阶段重绘（第 index 个阶段为当前阶段——类名与语言无关），用于任务推进后的同步。
async function f_waitStage(page, selector, index, label) {
  await expect(page.locator(`${selector} .task-stage`).nth(index), `进度应停在第 ${index + 1} 个阶段：${label}`).toHaveClass(/\bcur\b/);
}

// 私有：读取页面上一处核验进度的可见文本（空白折叠、首尾去空白），位置由 selector 指定并每次重查——
// 卡片随主轮询（2 秒）整体重绘，握着旧元素会一直读到被换下的旧内容。
// 就绪条件由 want 给出，三者同时成立才返回：阶段名逐项等于 want.stages、状态行匹配 want.status、
// 用例计数行匹配 want.cases（null 表示该阶段没有计数行，不参与判定）。不能只看计时部分：语言切换后
// 计时部分会立刻就地翻译，而阶段名和阶段状态可能要等下一次主轮询重绘才整体换成目标语言（README 的
// 口径是至多一次页面刷新）。不就绪则逐帧重读，最多等 3 秒（覆盖一次主轮询重绘）；到时返回最后一次
// 读数，交给用例断言判红灯——持续显示错误语言才是缺陷。
async function f_readProgress(page, selector, { stages, status, cases = null }) {
  return page.evaluate(({ where, want }) => new Promise((resolve) => {
    const tidy = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
    const read = () => {
      const root = document.querySelector(where);
      if (!root) return { stages: [], status: null, cases: null };
      const text = (part) => { const el = root.querySelector(part); return el ? tidy(el) : null; };
      return { stages: [...root.querySelectorAll('.task-stage')].map(tidy), status: text('.task-elapsed'), cases: text('.tp-count') };
    };
    const deadline = Date.now() + 3000;
    const step = () => {
      const snap = read();
      const settled = snap.stages.length === want.stages.length && snap.stages.every((v, i) => v === want.stages[i])
        && snap.status !== null && new RegExp(want.status).test(snap.status)
        && (want.cases === null || (snap.cases !== null && new RegExp(want.cases).test(snap.cases)));
      if (settled || Date.now() > deadline) return resolve(snap);
      requestAnimationFrame(() => requestAnimationFrame(step));
    };
    step();
  }), { where: selector, want: { stages, status: status.source, cases: cases ? cases.source : null } });
}

// 私有：状态行里的已运行秒数（中 / 英文写法都认；读不到为 NaN）。
function f_elapsedSeconds(snap) {
  const m = /running (\d+) s|已运行 (\d+) 秒/.exec(snap.status || '');
  return Number(m ? (m[1] ?? m[2]) : NaN);
}

// 私有：任务账本写入一条运行中的「确认并继续」任务（开始于 5 秒前）——只作为进度的初始数据。
function f_seedRunningTask(fs, stage) {
  const task = { taskId: 'task-i18n-stages', itemId: i_CONFIRM_ID, action: 'continue', status: 'running', stage, startedAt: new Date(Date.now() - 5_000).toISOString(), timeoutMs: 3_600_000, by: 'board', result: null, error: null, reason: null };
  fs.writeFileSync(f_TASK_LEDGER, JSON.stringify({ version: 1, tasks: { [i_CONFIRM_ID]: task } }));
}

// 私有：任务账本里的运行中任务推进到指定阶段（只改 stage）。
function f_advanceStage(f, stage) {
  const ledger = JSON.parse(f.environment.fs.readTextFile(f_TASK_LEDGER));
  f.environment.fs.writeTextFile(f_TASK_LEDGER, JSON.stringify({ ...ledger, tasks: { ...ledger.tasks, [i_CONFIRM_ID]: { ...ledger.tasks[i_CONFIRM_ID], stage } } }));
}

/**
 * 场景：「确认并继续」的核验任务停在测试阶段时切换界面语言——卡片与侧拉面板的四个阶段名和状态行
 * 随语言显示英文，切回中文后恢复中文。
 * 输入：【文件】开发确认种子 + 以含单号消息入库的涉及测试文件；【命令】node --test 替身输出用例行后
 * 停在闸门；【界面】点「确认并继续」，任务到测试阶段后关闭侧拉面板，点顶栏语言按钮切英文并重新打开
 * 面板，再关面板切回中文、重新打开面板。
 * 预期：英文时两处显示 verify✓ supplement✓ test● resume queue○ 与 tests running；切回中文后两处恢复
 * 「核验✓ 补交✓ 测试● 恢复队列○」与「测试运行中」；服务端仍是同一个运行中的任务，没有再次提交。
 * 单号 BUG-20261124-003（预期行为 EXPECT-01）。
 * 单号：BUG-20261124-003。
 * 单号：BUG-20261124-003。 */
test('SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文', async function testSwitchLanguageWhileTaskRunning(t) {
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve()); // 断言失败（红灯）也必须放行虚拟测试子进程，防服务端任务悬挂
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup(env) {
      prepared = f_commitInvolvedTest(env);
      f_holdTestStage(gate, 1);
    },
  });
  const card = f.page.locator(f_CARD_PROGRESS);
  // 预期 0：涉及文件已实际入库——入库失败在此暴露，不假装测了进度
  assert.equal(prepared.added.status, 0, `涉及测试文件应成功暂存：${prepared.added.stderr}`);
  assert.equal(prepared.committed.status, 0, `涉及测试文件应以含单号消息成功提交：${prepared.committed.stderr}`);
  // 基线：触发前没有运行中的任务
  await expect(card, '基线：触发前卡片没有运行中进度').toHaveCount(0);
  // 输入：点「确认并继续」，测试阶段由闸门保持
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_lastTask(f)?.stage, { timeout: 15_000, message: '确认并继续任务应进入测试阶段' }).toBe('test');
  const started = i_confirmTaskRecord(f);
  // 输入（续）：关闭侧拉面板（面板盖住顶栏的语言按钮）
  await f_closePanel(f.page);
  // 基线：中文界面下卡片的四个阶段名与用例计数行
  await expect(card.locator('.task-stage'), '基线：中文卡片的四个阶段名与标记').toHaveText(f_ZH_CONTINUE_STAGES);
  await expect(card.locator('.tp-count'), '基线：中文卡片显示用例计数').toHaveText('测试用例：通过 7 · 失败 1');
  // 输入：点顶栏语言按钮切到英文
  await f_switchLanguage(f.page, 'en');
  // 预期 1：卡片显示英文阶段名与状态行，标记位置不变；用例计数行保持英文
  const cardEn = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_EN_CONTINUE_STAGES, status: f_EN_TEST_STATUS, cases: f_EN_CASES });
  assert.deepEqual(cardEn.stages, f_EN_CONTINUE_STAGES, `英文卡片应翻译四个阶段名并保留阶段标记：${JSON.stringify(cardEn.stages)}`);
  assert.match(cardEn.status, f_EN_TEST_STATUS, `英文卡片的状态行应翻译阶段状态：${cardEn.status}`);
  assert.match(cardEn.cases, f_EN_CASES, `英文卡片的用例计数应保持英文：${cardEn.cases}`);
  // 输入（续）：重新打开侧拉面板
  await f_openPanel(f.page, f_EN_TIMER_RE);
  // 预期 2：侧拉面板同样是英文阶段名与状态行
  const panelEn = await f_readProgress(f.page, f_PANEL_PROGRESS, { stages: f_EN_CONTINUE_STAGES, status: f_EN_TEST_STATUS, cases: f_EN_CASES });
  assert.deepEqual(panelEn.stages, f_EN_CONTINUE_STAGES, `英文侧拉面板应翻译四个阶段名并保留阶段标记：${JSON.stringify(panelEn.stages)}`);
  assert.match(panelEn.status, f_EN_TEST_STATUS, `英文侧拉面板的状态行应翻译阶段状态：${panelEn.status}`);
  assert.match(panelEn.cases, f_EN_CASES, `英文侧拉面板的用例计数应保持英文：${panelEn.cases}`);
  // 预期 3：切换语言与开关面板没有重新提交——服务端仍是同一个运行中的任务
  const running = i_confirmTaskRecord(f);
  assert.equal(running?.taskId, started?.taskId, '切换语言不应另起一个确认任务');
  assert.equal(running?.status, 'running', '切换语言不应中断运行中的任务');
  assert.equal(running?.startedAt, started?.startedAt, '切换语言不应重新开始计时');
  assert.equal(f.requests('POST', f_CONTINUE).length, 1, '切换语言不应再次提交确认并继续');
  assert.equal(f.requests('POST', f_VERIFY).length, 0, '切换语言不应触发重新核验');
  // 输入：关闭侧拉面板后点顶栏语言按钮切回中文
  await f_closePanel(f.page);
  await f_switchLanguage(f.page, 'zh-CN');
  // 预期 4：卡片恢复中文阶段名与状态行，用例计数行恢复中文
  const cardZh = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_ZH_CONTINUE_STAGES, status: f_ZH_TEST_STATUS, cases: f_ZH_CASES });
  assert.deepEqual(cardZh.stages, f_ZH_CONTINUE_STAGES, `切回中文后卡片应恢复中文阶段名：${JSON.stringify(cardZh.stages)}`);
  assert.match(cardZh.status, f_ZH_TEST_STATUS, `切回中文后卡片应恢复中文状态行：${cardZh.status}`);
  assert.match(cardZh.cases, f_ZH_CASES, `切回中文后卡片应恢复中文用例计数：${cardZh.cases}`);
  // 输入（续）：重新打开侧拉面板
  await f_openPanel(f.page, f_ZH_TIMER_RE);
  // 预期 5：侧拉面板恢复中文阶段名与状态行
  const panelZh = await f_readProgress(f.page, f_PANEL_PROGRESS, { stages: f_ZH_CONTINUE_STAGES, status: f_ZH_TEST_STATUS, cases: f_ZH_CASES });
  assert.deepEqual(panelZh.stages, f_ZH_CONTINUE_STAGES, `切回中文后侧拉面板应恢复中文阶段名：${JSON.stringify(panelZh.stages)}`);
  assert.match(panelZh.status, f_ZH_TEST_STATUS, `切回中文后侧拉面板应恢复中文状态行：${panelZh.status}`);
  assert.match(panelZh.cases, f_ZH_CASES, `切回中文后侧拉面板应恢复中文用例计数：${panelZh.cases}`);
  // 收尾：放行闸门，任务落定不跨用例悬挂（退出码 1 → 核验未通过，记录保持挂起）
  gate.resolve();
  await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000, message: '放行后确认并继续任务应结束' }).toBe('done');
});

/**
 * 场景：界面已经是英文时发起核验——进度直接以英文显示；运行中切回中文后恢复中文。
 * 输入：【文件】开发确认种子 + 以含单号消息入库的涉及测试文件；【命令】node --test 替身输出用例行后
 * 停在闸门；【界面】切到英文，从卡片点「重新核验」，打开侧拉面板查看，再关面板切回中文并重新打开面板。
 * 预期：英文时卡片与侧拉面板显示 verify✓ test● 与 tests running；卡片重绘后仍是英文、计时继续更新、
 * 没有重复提交；切回中文后两处恢复「核验✓ 测试●」与「测试运行中」，计时没有重新开始。
 * 单号 BUG-20261124-003（预期行为 EXPECT-01）。
 * 单号：BUG-20261124-003。
 * 单号：BUG-20261124-003。 */
test('SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文', async function testStartVerifyInEnglish(t) {
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve()); // 断言失败（红灯）也必须放行虚拟测试子进程，防任务观察循环悬挂
  let prepared;
  const f = await i_openBoard(t, {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup(env) {
      prepared = f_commitInvolvedTest(env);
      f_holdTestStage(gate, 1);
    },
  });
  await f.page.locator('.view-tab[data-view="runs"]').click();
  const card = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  const progress = f.page.locator(f_CARD_PROGRESS);
  await expect(card, '任务页应出现待人工确认卡片').toBeVisible();
  // 预期 0：涉及文件已实际入库
  assert.equal(prepared.committed.status, 0, `涉及测试文件应以含单号消息成功提交：${prepared.committed.stderr}`);
  // 输入：先切到英文
  await f_switchLanguage(f.page, 'en');
  // 基线：发起前没有运行中的任务
  await expect(progress, '基线：发起前卡片没有运行中进度').toHaveCount(0);
  // 输入（续）：从卡片点「重新核验」，测试阶段由闸门保持
  await card.locator(`[data-confirm-verify="${i_CONFIRM_ID}"]`).click();
  await expect.poll(() => f_lastTask(f)?.stage, { timeout: 15_000, message: '重新核验任务应进入测试阶段' }).toBe('test');
  const started = i_confirmTaskRecord(f);
  // 预期 1：英文界面下卡片直接显示英文（重新核验只有核验、测试两个阶段）
  const cardEn = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_EN_VERIFY_STAGES, status: f_EN_TEST_STATUS, cases: f_EN_CASES });
  assert.deepEqual(cardEn.stages, f_EN_VERIFY_STAGES, `英文界面发起核验后，卡片的阶段名应显示英文并保留阶段标记：${JSON.stringify(cardEn.stages)}`);
  assert.match(cardEn.status, f_EN_TEST_STATUS, `英文界面下卡片的状态行应显示英文：${cardEn.status}`);
  assert.match(cardEn.cases, f_EN_CASES, `英文界面下卡片的用例计数应显示英文：${cardEn.cases}`);
  // 输入（续）：打开侧拉面板（此时任务已在测试阶段）
  await f_openPanel(f.page, f_EN_TIMER_RE);
  // 预期 2：侧拉面板同样是英文阶段名与状态行
  const panelEn = await f_readProgress(f.page, f_PANEL_PROGRESS, { stages: f_EN_VERIFY_STAGES, status: f_EN_TEST_STATUS, cases: f_EN_CASES });
  assert.deepEqual(panelEn.stages, f_EN_VERIFY_STAGES, `英文界面下侧拉面板的阶段名应显示英文并保留阶段标记：${JSON.stringify(panelEn.stages)}`);
  assert.match(panelEn.status, f_EN_TEST_STATUS, `英文界面下侧拉面板的状态行应显示英文：${panelEn.status}`);
  assert.match(panelEn.cases, f_EN_CASES, `英文界面下侧拉面板的用例计数应显示英文：${panelEn.cases}`);
  // 输入（续）：关闭侧拉面板（面板盖住顶栏的语言按钮）
  await f_closePanel(f.page);
  // 预期 3：查看与开关面板不打断任务——卡片计时继续前进（等它换成新的秒数，不靠固定等待猜时序），
  // 重绘后的卡片仍是英文；服务端仍是同一个运行中的任务，没有重复提交
  await expect(progress.locator('.task-elapsed'), '查看面板后卡片计时应继续更新').toContainText(new RegExp(`running (?!${f_elapsedSeconds(cardEn)} s /)\\d+ s /`), { timeout: 15_000 });
  const cardLater = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_EN_VERIFY_STAGES, status: f_EN_TEST_STATUS, cases: f_EN_CASES });
  assert.ok(f_elapsedSeconds(cardLater) > f_elapsedSeconds(cardEn), `查看面板期间计时与阶段状态应继续更新：${cardEn.status} → ${cardLater.status}`);
  assert.deepEqual(cardLater.stages, f_EN_VERIFY_STAGES, `卡片重绘后阶段名应保持英文：${JSON.stringify(cardLater.stages)}`);
  assert.match(cardLater.status, f_EN_TEST_STATUS, `卡片重绘后状态行应保持英文：${cardLater.status}`);
  const running = i_confirmTaskRecord(f);
  assert.equal(running?.taskId, started?.taskId, '查看面板不应另起一个核验任务');
  assert.equal(running?.status, 'running', '查看面板不应中断运行中的任务');
  assert.equal(f.requests('POST', f_VERIFY).length, 1, '查看面板与切换语言不应再次提交核验');
  assert.equal(f.requests('POST', f_CONTINUE).length, 0, '查看面板与切换语言不应触发确认并继续');
  // 输入：点顶栏语言按钮切回中文
  await f_switchLanguage(f.page, 'zh-CN');
  // 预期 4：卡片恢复中文阶段名、状态行与用例计数
  const cardZh = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_ZH_VERIFY_STAGES, status: f_ZH_TEST_STATUS, cases: f_ZH_CASES });
  assert.deepEqual(cardZh.stages, f_ZH_VERIFY_STAGES, `切回中文后卡片应恢复中文阶段名：${JSON.stringify(cardZh.stages)}`);
  assert.match(cardZh.status, f_ZH_TEST_STATUS, `切回中文后卡片应恢复中文状态行：${cardZh.status}`);
  assert.match(cardZh.cases, f_ZH_CASES, `切回中文后卡片应恢复中文用例计数：${cardZh.cases}`);
  // 预期 4（续）：切换语言没有让任务重新开始——已运行秒数不回退，并且接着往上涨（等它换成新的秒数；
  // 切换前后可能落在同一秒内，所以不能要求立刻严格变大）
  assert.ok(f_elapsedSeconds(cardZh) >= f_elapsedSeconds(cardLater), `切换语言不应让计时重新开始：${cardLater.status} → ${cardZh.status}`);
  await expect(progress.locator('.task-elapsed'), '切换语言后卡片计时应继续更新').toContainText(new RegExp(`已运行 (?!${f_elapsedSeconds(cardZh)} 秒)\\d+ 秒`), { timeout: 15_000 });
  // 输入（续）：重新打开侧拉面板
  await f_openPanel(f.page, f_ZH_TIMER_RE);
  // 预期 5：侧拉面板恢复中文阶段名、状态行与用例计数
  const panelZh = await f_readProgress(f.page, f_PANEL_PROGRESS, { stages: f_ZH_VERIFY_STAGES, status: f_ZH_TEST_STATUS, cases: f_ZH_CASES });
  assert.deepEqual(panelZh.stages, f_ZH_VERIFY_STAGES, `切回中文后侧拉面板应恢复中文阶段名：${JSON.stringify(panelZh.stages)}`);
  assert.match(panelZh.status, f_ZH_TEST_STATUS, `切回中文后侧拉面板应恢复中文状态行：${panelZh.status}`);
  assert.match(panelZh.cases, f_ZH_CASES, `切回中文后侧拉面板应恢复中文用例计数：${panelZh.cases}`);
  // 收尾：放行闸门，任务落定不跨用例悬挂（退出码 1 → 核验未通过，记录保持挂起）
  gate.resolve();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '放行后重新核验任务应结束' }).toBe('done');
});

/**
 * 场景：「确认并继续」的另外三个阶段（核验 / 补交 / 恢复队列）在英文界面下的状态行，卡片与侧拉面板两处。
 * 输入：【文件】开发确认种子 + 任务账本一条运行中的确认任务（依次处于核验、补交、恢复队列阶段）；
 * 【界面】任务页卡片；顶栏语言按钮切到英文；每个阶段从卡片打开侧拉面板查看后关闭。
 * 预期：三个阶段的状态行分别为 Verifying、Committing supplement、resuming queue，阶段名与标记位置正确，
 * 侧拉面板与卡片一致。
 * 单号 BUG-20261124-003（预期行为 EXPECT-01）。
 * 单号：BUG-20261124-003。
 * 单号：BUG-20261124-003。 */
test('SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文', async function testTransientStageStatusInEnglish(t) {
  const f = await i_openBoard(t, {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      f_seedRunningTask(fs, 'verify');
    },
  });
  await f.page.locator('.view-tab[data-view="runs"]').click();
  const card = f.page.locator(f_CARD_PROGRESS);
  // 基线：账本里的运行中任务（核验阶段）驱动卡片显示中文进度
  await expect(card.locator('.task-elapsed'), '基线：中文卡片显示核验中的状态行').toHaveText(/⟳ 正在核验 · 已运行 \d+ 秒 \/ 超时上限 3600 秒/);
  // 输入：点顶栏语言按钮切到英文
  await f_switchLanguage(f.page, 'en');
  // 预期 1：核验阶段——卡片的状态行与四个阶段名显示英文，标记位置正确
  const verifying = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_EN_VERIFYING_STAGES, status: f_EN_VERIFY_STATUS });
  assert.match(verifying.status, f_EN_VERIFY_STATUS, `英文界面下核验阶段卡片的状态行应显示英文：${verifying.status}`);
  assert.deepEqual(verifying.stages, f_EN_VERIFYING_STAGES, `英文界面下核验阶段卡片的四个阶段名应显示英文：${JSON.stringify(verifying.stages)}`);
  // 预期 1（续）：侧拉面板的同一阶段同样显示英文
  await f_openPanel(f.page, f_EN_TIMER_RE);
  const verifyingPanel = await f_readProgress(f.page, f_PANEL_PROGRESS, { stages: f_EN_VERIFYING_STAGES, status: f_EN_VERIFY_STATUS });
  assert.match(verifyingPanel.status, f_EN_VERIFY_STATUS, `英文界面下核验阶段侧拉面板的状态行应显示英文：${verifyingPanel.status}`);
  assert.deepEqual(verifyingPanel.stages, f_EN_VERIFYING_STAGES, `英文界面下核验阶段侧拉面板的四个阶段名应显示英文：${JSON.stringify(verifyingPanel.stages)}`);
  await f_closePanel(f.page);
  // 输入（续）：任务推进到补交阶段
  f_advanceStage(f, 'supplement');
  await f_waitStage(f.page, f_CARD_PROGRESS, 1, '补交');
  // 预期 2：补交阶段——卡片与侧拉面板的状态行、阶段名与标记
  const supplementing = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_EN_SUPPLEMENTING_STAGES, status: f_EN_SUPPLEMENT_STATUS });
  assert.match(supplementing.status, f_EN_SUPPLEMENT_STATUS, `英文界面下补交阶段卡片的状态行应显示英文：${supplementing.status}`);
  assert.deepEqual(supplementing.stages, f_EN_SUPPLEMENTING_STAGES, `英文界面下补交阶段卡片的四个阶段名与标记应正确：${JSON.stringify(supplementing.stages)}`);
  await f_openPanel(f.page, f_EN_TIMER_RE);
  const supplementingPanel = await f_readProgress(f.page, f_PANEL_PROGRESS, { stages: f_EN_SUPPLEMENTING_STAGES, status: f_EN_SUPPLEMENT_STATUS });
  assert.match(supplementingPanel.status, f_EN_SUPPLEMENT_STATUS, `英文界面下补交阶段侧拉面板的状态行应显示英文：${supplementingPanel.status}`);
  assert.deepEqual(supplementingPanel.stages, f_EN_SUPPLEMENTING_STAGES, `英文界面下补交阶段侧拉面板的四个阶段名与标记应正确：${JSON.stringify(supplementingPanel.stages)}`);
  await f_closePanel(f.page);
  // 输入（续）：任务推进到恢复队列阶段
  f_advanceStage(f, 'restore');
  await f_waitStage(f.page, f_CARD_PROGRESS, 3, '恢复队列');
  // 预期 3：恢复队列阶段——卡片与侧拉面板的状态行、阶段名与标记
  const restoring = await f_readProgress(f.page, f_CARD_PROGRESS, { stages: f_EN_RESTORING_STAGES, status: f_EN_RESTORE_STATUS });
  assert.match(restoring.status, f_EN_RESTORE_STATUS, `英文界面下恢复队列阶段卡片的状态行应显示英文：${restoring.status}`);
  assert.deepEqual(restoring.stages, f_EN_RESTORING_STAGES, `英文界面下恢复队列阶段卡片的四个阶段名与标记应正确：${JSON.stringify(restoring.stages)}`);
  await f_openPanel(f.page, f_EN_TIMER_RE);
  const restoringPanel = await f_readProgress(f.page, f_PANEL_PROGRESS, { stages: f_EN_RESTORING_STAGES, status: f_EN_RESTORE_STATUS });
  assert.match(restoringPanel.status, f_EN_RESTORE_STATUS, `英文界面下恢复队列阶段侧拉面板的状态行应显示英文：${restoringPanel.status}`);
  assert.deepEqual(restoringPanel.stages, f_EN_RESTORING_STAGES, `英文界面下恢复队列阶段侧拉面板的四个阶段名与标记应正确：${JSON.stringify(restoringPanel.stages)}`);
});
