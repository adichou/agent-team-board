// BUG-20261212-009 人工打开的账本文件头部说明不应出现需求/Bug 单号：经 Agent CLI 真实入口分别
// 触发两类留痕账本落盘——「atb hold declare」（待人工决策账本，runtime/holds/decisions/<ID>.md）
// 与「atb refine hold」（挂起确认账本，runtime/confirms/confirmations/<ID>.md）——账本全文除条目号
// 外不得出现完整单号，机制说明仍写清流程（全程留痕、落 runtime 不进 git、请勿手改）。
// 经 package.json bin 声明的 atb 命令驱动（mock-agent 虚拟子进程完整执行 CLI），环境边界为
// litenvi-node 内存世界：零真实进程，账本文件是真实生产逻辑写盘。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

// OS 命令集显式安装（导入不登记，mgr 不自动加载命令集）：atb 命令经目录安装生成 sh 启动器，
// 在假世界按真实退出码语义执行。
t_installOsCommands();

const f_ID = 'REQ-20261001-100';
const f_BOARD = `${i_MOCK_PROJECT_ROOT}/agent-team-board`;

// 私有：装配内存世界（卷复位 + 虚拟 cwd + 虚拟子进程）并播种一个条目状态文件与条目目录。
function f_setupWorld(t, { status, dirType = 'requirements' }) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  liteFs.mkdirSync(`${f_BOARD}/data/${dirType}/${f_ID}`, { recursive: true });
  liteFs.writeFileSync(`${f_BOARD}/data/${dirType}/${f_ID}/README.md`, `# ${f_ID} 账本示例\n`);
  liteFs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: dirType === 'bugs' ? 'bug' : 'requirement', status,
    title: '账本示例', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    parent: null, owner: null, agentCompletedAt: null, lastReport: null, history: [],
  }));
  return i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
}

// 私有：找出一篇文本里所有条目编号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 只认完整编号（REQ-/BUG- + 8 位日期 + 3 位序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
// 条目标题行里的条目号是账本归属引用（不是出处标注），扫描前剥离。
function f_itemIdHits(text) {
  const hits = [];
  for (const [index, line] of String(text ?? '').split('\n').entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 40)}`);
  }
  return hits;
}

/**
 * 场景：开发实施受阻时 Agent 声明待人工决策，决策账本文件全文（除条目号外）不含条目编号（CLI 真实入口）。
 * 输入：【文件】一条已计划条目；【命令】atb claim 进入实施后执行 atb hold declare 带一个决策问题。
 * 预期：声明成功（退出码 0）；runtime/holds/decisions/<ID>.md 真实落盘且含条目标题与机制说明；
 *       全文除条目号外搜不到完整单号。
 * 单号：BUG-20261212-009
 */
test('SC-01 决策账本头部说明除条目号外全文没有单号', async function testDecisionsLedgerHeaderHasNoItemIds(t) {
  // 输入：已计划条目认领进入实施后声明待人工决策
  const agent = f_setupWorld(t, { status: 'planned' });
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `装配：认领应进入实施，实际退出码 ${claimed.code}：${claimed.err}`);
  const declared = await agent.run(['hold', 'declare', f_ID, '--question', '示例决策问题：历史数据是否迁移？', '--reason', '实施受阻示例']);
  assert.equal(declared.code, 0, `装配：决策声明应成功，实际退出码 ${declared.code}：${declared.err}`);

  // 预期 1：决策账本真实落盘且含条目标题与机制说明（渲染入口真实执行基线）
  const docPath = `${f_BOARD}/runtime/holds/decisions/${f_ID}.md`;
  const doc = liteFs.readFileSync(docPath, 'utf8');
  assert.ok(doc.includes(`# 人工决策记录 — ${f_ID}`), '预期 1 基线：决策账本应含条目标题行');
  assert.ok(doc.includes('请勿手改'), '预期 1 基线：决策账本应保留机制说明（含义基线）');

  // 预期 2：账本全文（剥离条目号后）没有条目编号（登记时头部说明带两个规则单号，修复后应去编号）
  const hits = f_itemIdHits(doc.split(`${f_ID}`).join('<条目号>'));
  assert.deepEqual(hits, [], `预期 2：决策账本头部说明不应出现条目编号（条目号除外），命中：\n${hits.join('\n')}`);
});

/**
 * 场景：AI 分析遇到必须人工确认的问题时声明挂起，确认账本文件全文（除条目号外）不含条目编号（CLI 真实入口）。
 * 输入：【文件】一条已接受需求；【命令】atb refine next 领取后执行 atb refine hold 带原因与问题。
 * 预期：声明成功（退出码 0）；runtime/confirms/confirmations/<ID>.md 真实落盘且含条目标题与机制说明；
 *       全文除条目号外搜不到完整单号。
 * 单号：BUG-20261212-009
 */
test('SC-02 确认账本头部说明除条目号外全文没有单号', async function testConfirmationsLedgerHeaderHasNoItemIds(t) {
  // 输入：已接受需求经分析领取后声明分析挂起
  const agent = f_setupWorld(t, { status: 'accepted' });
  const next = await agent.run(['refine', 'next', '--by', 'analysis']);
  assert.equal(next.code, 0, `装配：分析领取应成功，实际退出码 ${next.code}：${next.err}`);
  const runMatch = next.out.match(/已预留 (\S+)（runId: (\S+?)，/);
  assert.ok(runMatch, `装配：应能从领取输出捕获运行编号，实际输出：${next.out.slice(0, 160)}`);
  const held = await agent.run(['refine', 'hold', runMatch[2], '--reason', '分析受阻示例', '--question', '示例确认问题：范围是否含历史数据？']);
  assert.equal(held.code, 0, `装配：分析挂起声明应成功，实际退出码 ${held.code}：${held.err}`);

  // 预期 1：确认账本真实落盘且含条目标题与机制说明（渲染入口真实执行基线）
  const docPath = `${f_BOARD}/runtime/confirms/confirmations/${f_ID}.md`;
  const doc = liteFs.readFileSync(docPath, 'utf8');
  assert.ok(doc.includes(`# 人工确认记录 — ${f_ID}`), '预期 1 基线：确认账本应含条目标题行');
  assert.ok(doc.includes('请勿手改'), '预期 1 基线：确认账本应保留机制说明（含义基线）');

  // 预期 2：账本全文（剥离条目号后）没有条目编号（登记时头部说明带两个规则单号，修复后应去编号）
  const hits = f_itemIdHits(doc.split(`${f_ID}`).join('<条目号>'));
  assert.deepEqual(hits, [], `预期 2：确认账本头部说明不应出现条目编号（条目号除外），命中：\n${hits.join('\n')}`);
});
