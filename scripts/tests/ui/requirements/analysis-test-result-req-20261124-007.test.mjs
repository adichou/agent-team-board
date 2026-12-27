// 从 Agent 分析上报到需求基本信息的黑盒用例。命令门面只承接外部工具输出。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { expect } from '@playwright/test';
import { Linter } from 'eslint';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_drawerAct, i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';
import { i_dependencyRoot } from '../../lib/installed-atb.mjs';

const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-analysis-test-result-')));
const f_REPO = new URL('../../../../', import.meta.url);
const f_BOARD = path.join(f_ROOT, 'agent-team-board');
const f_FILE = 'scripts/tests/bin/tasks/ledger-sample.test.mjs';
const f_LABEL = 'AI 开发前的用例执行情况';
const f_CASES = [
  { name: '账本用例甲', method: 'testLedgerAlpha' },
  { name: '账本用例乙', method: 'testLedgerBeta' },
];
const f_AGENT = i_createMockAgent({ projectRoot: f_ROOT });
const f_ENTRY = fileURLToPath(new URL('scripts/atb.mjs', f_REPO));
const f_CONFIG = fs.readFileSync(fileURLToPath(new URL('eslint.config.mjs', f_REPO)), 'utf8');
// 样例清单：依赖等字段取自仓库清单，命令入口声明样例自己的桩入口 scripts/atb.mjs（样例用例驱动的正是它）。
// name 必须覆写成普通项目名：REQ-20261206-002 起默认模式看板拒绝 agent-team-board 本体项目
// （?project= 深链过模式闸门返回 400），不覆写则页面停在无项目空态、需求档位筛选条不渲染。
const f_MANIFEST = JSON.stringify({ ...JSON.parse(fs.readFileSync(fileURLToPath(new URL('package.json', f_REPO)), 'utf8')), name: 'ledger-sample', bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n';

// require.resolve 使用原生模块解析，临时项目只把依赖链接留在真实磁盘；链接目标经共享助手
// i_dependencyRoot() 定位仓库依赖（与运行布局无关——BUG-20261227-004），不再从仓库根常量再取。
fs.symlinkSync(i_dependencyRoot(), path.join(f_ROOT, 'node_modules'), 'dir');
after(() => {
  fs.t_unmock();
  fs.rmSync(f_ROOT, { recursive: true, force: true });
});

const f_SOURCE = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  "import { fileURLToPath } from 'node:url';",
  "import child from 'litenvi-node/lite-child_process.mjs';",
  "import { t_install } from 'litenvi-node/lite-cmd-node.mjs';",
  ...f_CASES.map(({ name, method }) => `/** 场景：样本 CLI 帮助尚不包含账本功能（样例红灯输入）。 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。 预期：退出码 1，样本期望与实际不符。 单号：REQ-20261124-007 */
test('${name}', async function ${method}(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '样本帮助命令尚未返回所需退出码');
});`),
  '',
].join('\n');

// 私有：运行外部 ESLint 的同一引擎与配置，文档引用和回执仍由真实 CLI 核验。
function f_lintCommand(argv) {
  const filename = argv.at(-1);
  const messages = new Linter({ cwd: f_ROOT }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
  const errorCount = messages.filter(message => message.severity === 2).length;
  const warningCount = messages.filter(message => message.severity === 1).length;
  const diagnostic = { filePath: filename, messages, errorCount, warningCount };
  return { status: errorCount || warningCount ? 1 : 0, stdout: JSON.stringify([diagnostic]), stderr: '' };
}

// 私有：提供 Node runner 的原始 TAP。真实核验器解析它并选择是否接受上报。
function f_runnerOutput(argv) {
  const pattern = new RegExp(argv[argv.indexOf('--test-name-pattern') + 1]);
  const selected = f_CASES.filter(({ name }) => pattern.test(name));
  const rows = selected.map(({ name }, index) =>
    `not ok ${index + 1} - ${name}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n`);
  return { status: selected.length > 0 ? 1 : 0, stdout: `TAP version 13\n${rows.join('')}1..${selected.length}\n`, stderr: '' };
}

// 私有：装配一个独立项目；调用方只改命令边界是否返回取消信号。
async function f_openFixture(t, { litenvi = true } = {}) {
  const item = i_item(1, { status: 'accepted', title: '账本条目' });
  const board = await i_openReqBoard(t, i_boardData({
    projectRoot: f_ROOT, items: [item], git: false,
    seed(seed) {
      seed.mkdirSync(`${f_ROOT}/hooks`);
      seed.writeFileSync(`${f_ROOT}/package.json`, litenvi ? f_MANIFEST : '{}');
      seed.writeFileSync(`${f_ROOT}/eslint.config.mjs`, f_CONFIG);
      seed.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(f_ENTRY)};\n`);
      seed.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SOURCE);
    },
  }));
  const control = { cancelled: false };
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (call.options.cwd !== f_ROOT) return undefined;
    if (call.argv[0]?.endsWith('eslint.js')) return f_lintCommand(call.argv);
    if (call.argv[0] !== '--test') return undefined;
    if (control.cancelled) return { status: null, signal: 'SIGTERM', stdout: '', stderr: '' };
    return f_runnerOutput(call.argv);
  });
  t.after(() => node.t_onRun(null));
  return { board, item, control };
}

// 私有：以 Agent 真实领取并填写文档，样本文件的引用可以逐轮变化。
// REQ-20261201-012：批次创建入口取消——AI 分析是实时 loop，直接 refine next 领取即开新一轮。
async function f_prepareRound(item, count) {
  const round = await f_AGENT.json(['refine', 'next', '--by', 'test-worker']);
  const directory = i_itemDirectory(item, f_ROOT);
  fs.appendFileSync(`${directory}/README.md`, `\n完善记录 ${round.runId}\n`);
  const refs = f_CASES.slice(0, count).map(({ method }) =>
    ['```code-ref-js', JSON.stringify({ path: f_FILE, method }), '```'].join('\n'));
  fs.writeFileSync(`${directory}/test-cases.md`, ['# 测试用例', ...refs, ''].join('\n\n'));
  return round.runId;
}

// 私有：人工重新接受同一需求，允许 Agent 领取下一轮。
async function f_acceptAgain(board, item) {
  await i_openItem(board, item.id);
  await board.page.locator(i_drawerAct('submitted')).click();
  await board.page.locator(i_drawerAct('accepted')).click();
  await board.page.locator(i_drawerAct('planned')).waitFor();
  await board.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(board, 'accepted');
}

// 私有：从真实详情字段读取摘要。
function f_resultLine(board) {
  return board.page.locator(`${i_SEL.drawerInfoPane} .meta-grid > div`).filter({ hasText: f_LABEL });
}

// 私有：读取回执账本，或读取命令启动记录。
const f_ledger = (board, runId) => JSON.parse(board.environment.fs.readTextFile(`${f_BOARD}/runtime/refine/runs/${runId}/run.json`));
const f_testCalls = () => child.t_calls().filter(call => call.command === 'node' && call.args[0] === '--test');

/**
 * 场景：先上报一条红灯，再上报两条，打开需求详情并刷新。
 * 输入：【文件】已接受的「账本条目」，两轮依次引用甲、甲和乙；【界面】重新接受，打开基本信息并刷新。
 * 预期：第二轮只执行新登记的乙（领取时已有的甲登记按 REQ-20261125-004 SPEC-05 不重复执行，
 * 2026-12-03 分析裁决对齐现行语义）；只显示最新一轮的执行摘要和完成时间；刷新读到账本留档，读取不运行用例。
 * 单号：REQ-20261124-007。
 */
test('SC-01 最近一次成功上报覆盖旧摘要且重读不重跑', async function testLatestCompletedAnalysis(t) {
  // 输入：已接受需求及前后两次真实上报。
  const { board, item } = await f_openFixture(t);
  await i_lane(board, 'accepted');
  assert.equal(f_testCalls().length, 0, '首次上报前不能已有测试执行记录');
  const first = await f_prepareRound(item, 1);
  await f_AGENT.json(['refine', 'done', first, '--summary', '仅执行甲']);
  await f_acceptAgain(board, item);
  const latest = await f_prepareRound(item, 2);
  await f_AGENT.json(['refine', 'done', latest, '--summary', '执行甲和乙']);

  // 预期 1：独立命令账本分别执行一轮一条和一轮一条（第二轮甲为领取时已有登记，只执行新登记的乙），最后一次真实落账。
  const calls = f_testCalls();
  assert.equal(calls.length, 2, '两轮上报应各执行一次 Node 测试命令');
  const selected = calls.map(call => {
    const names = new RegExp(call.args[call.args.indexOf('--test-name-pattern') + 1]);
    return ['账本用例甲', '账本用例乙', '无关用例'].filter(name => names.test(name));
  });
  assert.deepEqual(selected, [['账本用例甲'], ['账本用例乙']], '每轮只执行该轮新登记的用例名称（领取时已有登记不重复执行）');
  const persisted = f_ledger(board, latest);
  assert.equal(persisted.phase, 'done', '最新轮次已实际完成并保存');

  // 预期 2：可见结果仅来自最新成功上报；关闭后刷新再查仍显示相同摘要。
  await i_openItem(board, item.id);
  const result = f_resultLine(board);
  assert.equal(await result.count(), 1, '基本信息应显示唯一的 AI 开发前用例字段');
  const timestamp = await board.page.evaluate(iso => {
    const date = new Date(iso);
    const pad = n => String(n).padStart(2, '0');
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }, persisted.finishedAt);
  await expect(result, '基本信息应按最新一轮显示本轮实际执行的 1 条和 1 条预期红灯').toHaveText(/已执行\s*1\s*条.*预期红灯\s*1\s*条/);
  await expect(result, '应显示第二轮上报时间').toContainText(timestamp);
  await board.page.locator(i_SEL.drawerCloseButton).click();
  await board.page.reload();
  await i_openItem(board, item.id);
  await expect(result, '刷新后仍应保留最新一轮的执行结果').toHaveText(/已执行\s*1\s*条.*预期红灯\s*1\s*条/);
  assert.deepEqual(f_ledger(board, latest), persisted, '详情重读不应改写上报账本');
  assert.equal(f_testCalls().length, 2, '两次详情读取不能额外执行测试');
});

/**
 * 场景：第二轮核验的测试进程取消时，上轮有效结果仍可查看。
 * 输入：【文件】第一轮引用甲，第二轮引用甲与乙；【命令】第二轮执行注入 SIGTERM 并提交失败回执。
 * 预期：看板显示上轮的一条执行及预期红灯，取消轮次独立记录为失败。
 * 单号：REQ-20261124-007。
 */
test('SC-02 未完成核验保留上轮结果', async function testRejectedAnalysisKeepsCompletedResult(t) {
  // 输入：先真实上报一轮，再让下一轮测试命令取消。
  const { board, item, control } = await f_openFixture(t);
  await i_lane(board, 'accepted');
  const first = await f_prepareRound(item, 1);
  await f_AGENT.json(['refine', 'done', first, '--summary', '第一次有效上报']);
  const persisted = f_ledger(board, first);
  await f_acceptAgain(board, item);
  const cancelled = await f_prepareRound(item, 2);
  control.cancelled = true;
  const response = await f_AGENT.run(['refine', 'done', cancelled, '--summary', '第二次运行']);

  // 预期 1：核验真实拒绝取消结果，CLI 失败回执落账，旧完成记录未被改写。
  assert.notEqual(response.code, 0, '测试进程取消时分析上报必须失败');
  assert.match(response.err + response.out, /SIGTERM.*取消/, '取消反馈应保留所收到的信号');
  await f_AGENT.json(['refine', 'fail', cancelled, '--reason', '环境停止了测试进程']);
  assert.equal(f_ledger(board, cancelled).phase, 'failed', '取消的轮次应独立记为失败');
  assert.deepEqual(f_ledger(board, first), persisted, '失败回执不能修改上一次有效记录');
  assert.equal(f_testCalls().length, 2, '两轮核验均实际启动了外部测试命令');

  // 预期 2：供人查看的摘要保留上轮有效结果。
  await i_openItem(board, item.id);
  const result = f_resultLine(board);
  assert.equal(await result.count(), 1, '取消后基本信息仍应显示唯一的 AI 开发前用例字段');
  await expect(result, '后续取消不得替换上一次一条的用例结果').toHaveText(/已执行\s*1\s*条.*预期红灯\s*1\s*条/);
  assert.equal(f_testCalls().length, 2, '打开详情不能因缺少新结果而自动重跑');
});

/**
 * 场景：上报时声明无红灯，详情应展示原声明。
 * 输入：【文件】已接受需求无用例引用；【命令】refine done 声明只核对已有装配。
 * 预期：没有调用测试 runner；基本信息显示未执行与声明原因。
 * 单号：REQ-20261124-007。
 */
test('SC-03 无红灯声明显示未执行及原因', async function testDeclaredNoExecution(t) {
  // 输入：不含用例引用，Agent 显式声明没有新红灯。
  const { board, item } = await f_openFixture(t);
  const runId = await f_prepareRound(item, 0);
  const reason = '只核对已有装配，无需新增红灯';
  await f_AGENT.json(['refine', 'done', runId, '--summary', '整理装配说明', '--no-red-tests', '--reason', reason]);

  // 预期 1：系统留存声明；没有启动测试、也没有流转需求状态。
  const recorded = f_ledger(board, runId);
  assert.equal(recorded.noRedTests, true, '账本应标记该轮声明无红灯');
  assert.equal(recorded.reason, reason, '留存的声明理由应与 Agent 输入一致');
  const status = JSON.parse(board.environment.fs.readTextFile(`${f_BOARD}/runtime/status/${item.id}.json`));
  assert.equal(status.status, 'accepted', '无红灯声明后仍待人工核对');
  assert.equal(f_testCalls().length, 0, '声明未执行后不能启动测试命令');

  // 预期 2：详情如实显示未执行原因。
  await i_lane(board, 'accepted');
  await i_openItem(board, item.id);
  const result = f_resultLine(board);
  assert.equal(await result.count(), 1, '声明无红灯后基本信息应显示唯一的 AI 开发前用例字段');
  await expect(result, '有明确声明时显示未执行并带原原因').toHaveText(/未执行.*已声明无红灯用例.*只核对已有装配，无需新增红灯/);
  assert.equal(f_testCalls().length, 0, '打开声明记录时不能执行测试');
});

/**
 * 场景：历史上报存在，但该项目未启用分析核验。
 * 输入：【文件】项目清单未声明 litenvi-node，条目仍登记一个用例；【命令】正常完成上报。
 * 预期：基本信息显示暂无记录，不靠文档推断历史执行，读详情后账本不变。
 * 单号：REQ-20261124-007。
 */
test('SC-04 无历史执行证据时展示空态', async function testLegacyAnalysisHasNoRecordedResult(t) {
  // 输入：非核验流程上报仍成功，尽管用例文档写了引用。
  const { board, item } = await f_openFixture(t, { litenvi: false });
  const runId = await f_prepareRound(item, 1);
  await f_AGENT.json(['refine', 'done', runId, '--summary', '旧流程完善说明']);

  // 预期 1：完成事实存在，执行事实不存在。
  const persisted = f_ledger(board, runId);
  assert.equal(persisted.phase, 'done', '旧流程应成功完成分析上报');
  assert.equal(f_testCalls().length, 0, '旧流程没有实际运行样本用例');

  // 预期 2：只读详情显示无记录。
  await i_lane(board, 'accepted');
  await i_openItem(board, item.id);
  const result = f_resultLine(board);
  assert.equal(await result.count(), 1, '没有历史执行证据的需求也应显示 AI 开发前用例字段');
  await expect(result, '缺少运行证据时显示暂无分析用例执行记录').toContainText('暂无分析用例执行记录');
  assert.deepEqual(f_ledger(board, runId), persisted, '打开详情不得为历史账本补写执行记录');
  assert.equal(f_testCalls().length, 0, '打开历史记录不能执行测试');
});
