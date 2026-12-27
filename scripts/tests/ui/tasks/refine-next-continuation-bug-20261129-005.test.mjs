// 通过任务页面和代理 CLI 验证确认续跑后人工作答随文本领取回传、再次挂起沿用已确认答案；
// 并护栏验证分析挂起后队列继续派发且声明输出仍列出作答入口。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_CONFIRM_FILE = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;

/**
 * 装配：任务页 + 已接受的待完善条目 + 启用 litenvi 的内存 Git 仓库（dev 分支有基线提交）。
 * 只做装配和开出分析 loop（REQ-20261201-012：领取即开一轮，无批次账本与暂停控件），不含断言。
 */
async function f_prepare(t, items) {
  const f = await i_openRefine(t, i_boardData({
    items,
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ dependencies: { 'litenvi-node': '1.0.0' } }));
    },
    git: false,
    setup() {
      for (const args of [['init', '-b', 'dev'], ['add', '-A', '--', '.'], ['commit', '-q', '-m', '初始化']]) {
        liteChildProcess.execFileSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
      }
    },
  }));
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '装配：开出分析 loop 应成功');
  return f;
}

/**
 * 读取：确认账本全文（只读观测，供各用例自行断言）。
 */
function f_readConfirms(f) {
  return JSON.parse(f.environment.fs.readTextFile(f_CONFIRM_FILE));
}

/**
 * 操作：人工在任务页「待人工确认」面板逐题填写答案并点「确认并继续」，等到确认接口返回。
 * 只做页面操作，不含断言。
 */
async function f_answerOnBoard(f, itemId, answers) {
  await f.page.locator(`[data-confirm-panel="${itemId}"]`).click();
  for (const [id, answer] of Object.entries(answers)) {
    await f.page.locator(`[data-cq="${id}"]`).fill(answer);
  }
  const continued = f.page.waitForResponse((response) =>
    response.url().includes(`/api/confirms/${itemId}/continue`) && response.request().method() === 'POST');
  await f.page.locator('#confirmContinueBtn').click();
  await continued;
}

/**
 * 场景：人工在看板逐题作答并确认后，子代理用普通文本输出重新领取同一条目。
 * 输入：【文件】一条已接受需求与 litenvi-node 依赖清单；【Git】提交 dev 基线；
 * 【命令】refine hold 提两题 → 页面作答确认 → 不带 --json 的 refine next。
 * 预期：文本输出带出轮次、背景、原因和每题的人工答案，且 JSON 输出与之一致。
 * 单号：BUG-20261129-005（EXPECT-01）。
 */
test('SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答', async function testContinuationInTextOutput(t) {
  // 输入：装配条目和启用 litenvi 的内存 Git 仓库。
  const item = i_item(1, { status: 'accepted', description: '待补充' });
  const f = await f_prepare(t, [item]);
  const first = await f_agent.json(['refine', 'next', '--by', 'first-worker']);
  const answerA = '修复范围只含命令行文本输出';
  const answerB = '不改看板页面';

  // 预期 1：首轮领取之前没有作答，文本输出不应出现续跑作答区。
  assert.equal(first.itemId, item.id, '首轮应领取唯一条目');
  assert.equal(first.continuation, undefined, '首轮没有上一轮作答');

  // 输入：挂起提两题，人工在任务页作答并确认。
  await f_agent.call(['refine', 'hold', first.runId, '--reason', '修复范围待确认', '--background', '领取结果缺少人工作答',
    '--question', '修复范围选哪种？', '--question', '看板页面要不要改？']);
  await f_answerOnBoard(f, item.id, { q1: answerA, q2: answerB });

  // 输入：子代理按提示词原文执行不带 --json 的领取命令。
  const output = await f_agent.call(['refine', 'next', '--by', 'second-worker']);
  assert.match(output, /已预留/, '续跑领取应成功');

  // 预期 2：文本输出带出轮次、背景、原因与每题答案，子代理无需读账本或加 --json。
  assert.match(output, /第 1 轮/, '文本输出应说明作答来自第几轮');
  assert.ok(output.includes('领取结果缺少人工作答'), '文本输出应带出挂起背景');
  assert.ok(output.includes('修复范围待确认'), '文本输出应带出挂起原因');
  assert.ok(output.includes('修复范围选哪种？') && output.includes(answerA), '文本输出应带出第 1 题与人工答案');
  assert.ok(output.includes('看板页面要不要改？') && output.includes(answerB), '文本输出应带出第 2 题与人工答案');
  assert.match(output, /不要再问/, '有作答时下一步提示应说明按作答继续、已答问题不再问');

  // 预期 3：领取只读取不改写，确认账本的轮次、状态和答案保持原样。
  const ledger = f_readConfirms(f).items[item.id];
  assert.equal(ledger.round, 1, '领取不应新开一轮');
  assert.equal(ledger.state, 'confirmed', '领取不应改写确认状态');
  assert.deepEqual(ledger.questions.map((q) => q.answer), [answerA, answerB], '领取不应改写人工答案');
});

/**
 * 场景：子代理拿到作答后再次挂起，问题清单里两题与上一轮逐字相同、一题改了措辞。
 * 输入：【文件】一条已接受需求与 litenvi-node 依赖清单；【Git】提交 dev 基线；
 * 【命令】hold 两题 → 页面作答确认 → next → 再次 hold（两题原文 + 一题改写）→ 页面只答新题并确认 → next。
 * 预期：逐字相同的问题沿用已确认答案且不计入必答未答；改写的问题仍需人工作答；旧轮答案留在历史轮次。
 * 单号：BUG-20261129-005（EXPECT-02）。
 */
test('SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案', async function testReholdCarriesConfirmedAnswers(t) {
  // 输入：装配并走完第一轮「挂起 → 作答确认 → 续跑领取」。
  const item = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await f_prepare(t, [item]);
  const first = await f_agent.json(['refine', 'next', '--by', 'first-worker']);
  const answerA = '选 A+D';
  const answerB = '不改看板页面';
  await f_agent.call(['refine', 'hold', first.runId, '--reason', '修复范围待确认',
    '--question', '修复范围选哪种？', '--question', '看板页面要不要改？']);
  await f_answerOnBoard(f, item.id, { q1: answerA, q2: answerB });
  const second = await f_agent.json(['refine', 'next', '--by', 'second-worker']);
  assert.equal(second.itemId, item.id, '续跑应领回同一条目');

  // 输入：再次挂起——前两题与上一轮逐字相同，第三题是对第二题的改写（问题有实质变化）。
  const rewritten = '修复范围要不要含看板列表显示？';
  const holdOutput = await f_agent.call(['refine', 'hold', second.runId, '--reason', '新增一处范围待确认',
    '--question', '修复范围选哪种？', '--question', '看板页面要不要改？', '--question', rewritten]);

  // 预期 1：声明输出说明新开第 2 轮、3 项问题里有 2 项沿用了已确认答案。
  assert.match(holdOutput, /第 2 轮/, '再次挂起应开新一轮');
  assert.match(holdOutput, /3 项问题/, '声明输出应给出本轮问题总数');
  assert.match(holdOutput, /2 项沿用/, '声明输出应说明沿用已确认答案的题数');

  // 预期 2：账本里新一轮为待确认；逐字相同的两题带着原答案，改写的一题答案为空。
  const ledger = f_readConfirms(f);
  const current = ledger.items[item.id];
  assert.equal(current.state, 'waiting', '再次挂起后新一轮应等待人工确认');
  assert.deepEqual(current.questions.map((q) => q.text), ['修复范围选哪种？', '看板页面要不要改？', rewritten], '新一轮问题按提交顺序保存');
  assert.deepEqual(current.questions.map((q) => q.answer), [answerA, answerB, null], '逐字相同的问题沿用答案，改写的问题不沿用');

  // 预期 3：上一轮连同答案留在历史轮次，没有被删除。
  const history = ledger.archived[item.id];
  assert.equal(history.length, 1, '旧一轮应归档为 1 条历史');
  assert.equal(history[0].round, 1, '归档的是第 1 轮');
  assert.deepEqual(history[0].questions.map((q) => q.answer), [answerA, answerB], '历史轮次保留第 1 轮答案');

  // 预期 4：沿用的题不算必答未答——确认清单只剩改写的那一题待答。
  const list = await f_agent.json(['confirm', 'list']);
  const entry = list.items.find((it) => it.itemId === item.id);
  assert.equal(entry.total, 3, '确认清单应列出本轮 3 项问题');
  assert.deepEqual(entry.unansweredRequired, ['q3'], '只有改写的一题计入必答未答');

  // 预期 5：看板面板回显沿用的答案，新题空白；必答未答齐时不能确认。
  await f.page.locator(`[data-confirm-panel="${item.id}"]`).click();
  assert.equal(await f.page.locator('[data-cq="q1"]').inputValue(), answerA, '面板应回显沿用的第 1 题答案');
  assert.equal(await f.page.locator('[data-cq="q2"]').inputValue(), answerB, '面板应回显沿用的第 2 题答案');
  assert.equal(await f.page.locator('[data-cq="q3"]').inputValue(), '', '改写的问题不应带入旧答案');
  // 现有行为（本单不改）：按钮不置灰，点了之后在面板里提示缺哪一题，且不发确认请求。
  await f.page.locator('#confirmContinueBtn').click();
  assert.match(await f.page.locator('#confirmPanelMsg').textContent(), /必答项未完成（缺 q3）/, '改写的必答题未答时不能确认');
  const stillWaiting = f_readConfirms(f).items[item.id];
  assert.equal(stillWaiting.state, 'waiting', '必答题没答齐时确认不生效');
  assert.equal(stillWaiting.round, 2, '必答题没答齐时轮次不变');

  // 输入：人工只答新题并确认，子代理再次领取。
  await f_answerOnBoard(f, item.id, { q3: '含看板列表显示' });
  const output = await f_agent.call(['refine', 'next', '--by', 'third-worker']);
  assert.match(output, /已预留/, '第 2 轮确认后应能续跑领取');

  // 预期 6：续跑领取带出第 2 轮全部三题答案，沿用与新增都在；领取不改写账本。
  assert.match(output, /第 2 轮/, '文本输出应说明作答来自第 2 轮');
  assert.ok(output.includes(answerA) && output.includes(answerB), '沿用的答案应随领取带出');
  assert.ok(output.includes(rewritten) && output.includes('含看板列表显示'), '新答的题与答案应随领取带出');
  const after = f_readConfirms(f);
  assert.equal(after.archived[item.id].length, 1, '领取不应改写历史轮次');
  assert.equal(after.items[item.id].round, 2, '领取不应新开一轮');
});

/**
 * 场景：人工答案里有引号、换行、井号、美元符号等普通字符，并对照 --json 与文本输出是否一致。
 * 输入：【文件】一条已接受需求与 litenvi-node 依赖清单；【Git】提交 dev 基线；
 * 【命令】hold 两题 → 页面填入含特殊字符的答案并确认 → 不带 --json 的 next → 释放 → 带 --json 的 next。
 * 预期：特殊字符原样带出、不截断不转义；--json 的 continuation 与账本保存的答案一致。
 * 单号：BUG-20261129-005（EXPECT-01）。
 */
test('SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致', async function testSpecialCharactersKeptVerbatim(t) {
  // 输入：装配并走完「挂起 → 作答确认」。
  const item = i_item(3, { status: 'accepted', description: '待补充' });
  const f = await f_prepare(t, [item]);
  const first = await f_agent.json(['refine', 'next', '--by', 'first-worker']);
  const answerA = '只改 "命令行" 输出\n第二行 # 含井号与 $美元';
  const answerB = "不改看板页面（含 '单引号'）";
  await f_agent.call(['refine', 'hold', first.runId, '--reason', '输出格式待确认',
    '--question', '输出格式怎么定？', '--question', '看板页面要不要改？']);
  await f_answerOnBoard(f, item.id, { q1: answerA, q2: answerB });

  // 预期 1：不带 --json 的领取把含特殊字符的答案原样打印。
  const textRun = await f_agent.call(['refine', 'next', '--by', 'second-worker']);
  assert.match(textRun, /已预留/, '续跑领取应成功');
  assert.ok(textRun.includes(answerA), '含引号、换行、井号、美元符的答案应原样带出');
  assert.ok(textRun.includes(answerB), '含单引号的答案应原样带出');

  // 输入：释放本次预留后用 --json 再领一次，取结构化结果对照。
  const textRunId = /runId: (run-[\w-]+)/.exec(textRun)[1];
  await f_agent.call(['refine', 'release', textRunId]);
  const jsonRun = await f_agent.json(['refine', 'next', '--by', 'third-worker']);

  // 预期 2：--json 的 continuation 与账本保存的答案一致，且领取没有改写账本。
  const ledger = f_readConfirms(f).items[item.id];
  assert.equal(jsonRun.continuation.round, 1, 'JSON 输出应带出作答轮次');
  assert.deepEqual(jsonRun.continuation.questions.map((q) => q.answer), [answerA, answerB], 'JSON 输出的答案应与填写内容一致');
  assert.deepEqual(ledger.questions.map((q) => q.answer), [answerA, answerB], '账本保存的答案应与填写内容一致');
  assert.equal(ledger.state, 'confirmed', '两次领取都不应改写确认状态');
});

/**
 * 场景：条目分析挂起后队列继续派发，用户仍能从挂起声明的文本输出
 * 找到作答入口，atb hold list 的范围不变（护栏用例，不登记为红灯用例）。
 * 输入：【文件】两条已接受需求与 litenvi-node 依赖清单；【Git】提交 dev 基线；
 * 【命令】next → hold（文本输出）→ 另一会话 next → hold list。
 * 预期：另一会话领到第二条（REQ-20261129-001：挂起只针对单条）；挂起声明文本输出同时列出
 * 看板「待人工确认」与 atb confirm list；hold list 仍不列分析挂起。
 * 单号：BUG-20261129-005（EXPECT-03，经 REQ-20261129-001 修订）。
 */
test('护栏：分析挂起不拦队列且声明输出列出确认入口', async function testPauseNoticePointsToConfirmEntry(t) {
  // 输入：装配后领取并挂起第一条，声明用文本输出。
  const items = [i_item(4, { status: 'accepted', description: '待补充' }), i_item(5, { status: 'accepted', description: '待补充' })];
  await f_prepare(t, items);
  const first = await f_agent.json(['refine', 'next', '--by', 'first-worker']);
  const declared = await f_agent.run(['refine', 'hold', first.runId, '--reason', '范围待确认', '--question', '修复范围选哪种？']);

  // 预期 1：挂起只针对当前条目，另一会话照常领到第二条。
  const second = await f_agent.json(['refine', 'next', '--by', 'other-worker']);
  assert.equal(second.itemId, items[1].id, '分析挂起不应拦住队列派发后面的条目');

  // 预期 2：挂起声明的文本输出同时给出看板面板与 atb confirm list 两个入口。
  assert.equal(declared.code, 0, '声明挂起应成功');
  assert.ok(declared.out.includes(items[0].id), '声明输出应点名挂起的条目');
  assert.match(declared.out, /atb confirm list/, '声明输出应指向 atb confirm list');
  assert.match(declared.out, /待人工确认/, '声明输出应指向看板「待人工确认」面板');

  // 预期 3：hold list 的清单范围保持现状，不列分析挂起。
  const holdList = await f_agent.call(['hold', 'list']);
  assert.match(holdList, /当前没有待人工确认的条目/, 'hold list 仍只列人工决策挂起，不含分析挂起');
  assert.ok(!holdList.includes(items[0].id), 'hold list 不应列出分析挂起的条目');
});
