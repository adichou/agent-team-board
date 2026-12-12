// BUG-20261212-009 命令行帮助与报错不应出现需求/Bug 单号：主用法已由 REQ-20261207-005 清理，
// 本单清各子命令用法（refine 等）与迁移提示 / 报错输出（batch / test / commit / summary /
// translate / docscheck / skillscheck / init / run receipt / status 非法流转）。
// 经 package.json bin 声明的 atb 命令驱动（mock-agent 虚拟子进程完整执行 CLI），环境边界为
// litenvi-node 内存世界：零真实进程，全部输出都是真实生产逻辑打印。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent, i_createHumanTerminal, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

// OS 命令集显式安装（导入不登记，mgr 不自动加载命令集）：atb 命令经目录安装生成 sh 启动器，
// 在假世界按真实退出码语义执行（f_die → liteProcess.exit(1) 与真实终端一致）。
t_installOsCommands();

// 私有：逐例装配内存世界（卷复位 + 虚拟 cwd + 虚拟子进程），断言留在各用例中。
function f_setupWorld(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
}

// 私有：找出一篇文本里所有条目编号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 只认完整编号（REQ-/BUG- + 8 位日期 + 3 位序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
function f_itemIdHits(text) {
  const hits = [];
  for (const [index, line] of String(text ?? '').replace(/\n$/, '').split('\n').entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 40)}`);
  }
  return hits;
}

// 私有：汇总一批命令输出的单号命中，供失败信息逐行列出。
function f_assertNoIds(label, outputs) {
  const hits = outputs.flatMap((o) => f_itemIdHits(`${o.out}\n${o.err}`));
  assert.deepEqual(hits, [], `${label}不应出现条目编号，命中：\n${hits.join('\n')}`);
}

/**
 * 场景：Agent 查看 refine 子命令用法（无子命令与 --help 两种入口），确认输出没有看板条目编号（CLI 真实入口）。
 * 输入：内存世界装配后执行 atb refine 与 atb refine --help（空看板，无前置数据）。
 * 预期：两者都退出码 0、输出用法主体；全文搜不到任何 REQ-/BUG- 完整编号（含挂起、完善口径等条款行）。
 * 单号：BUG-20261212-009
 */
test('SC-01 atb refine 子命令用法全文没有条目编号', async function testRefineUsageHasNoItemIds(t) {
  // 输入：两种用法入口依次执行
  const agent = f_setupWorld(t);
  const viaNoSub = await agent.run(['refine']);
  const viaFlag = await agent.run(['refine', '--help']);

  // 预期 1：命令真实执行——退出码 0 且输出用法主体
  assert.equal(viaNoSub.code, 0, `atb refine 应打印用法退出（退出码 0）：${viaNoSub.err || viaNoSub.out}`);
  assert.ok(viaNoSub.out.includes('atb refine next'), '用法应包含 refine next 命令行（命令真实执行基线）');
  assert.equal(viaFlag.out, viaNoSub.out, 'atb refine --help 输出应与无子命令形态逐字相同');

  // 预期 2：全文都没有条目编号（完善口径与 hold 条款行是本单清理的登记位置）
  f_assertNoIds('atb refine 用法全文', [viaNoSub, viaFlag]);
});

/**
 * 场景：Agent 执行各子命令的迁移提示 / 报错 / 结果输出与 init 初始化，确认全文没有条目编号（CLI 真实入口）。
 * 输入：内存世界装配后依次执行 batch / test / commit which / summary / translate / docscheck /
 *       skillscheck / run receipt（缺参数）、init、new req、status 对新条目做非法流转。
 * 预期：各入口退出码与改前一致（报错 1、init 与 new 为 0、status 非法流转为 1）、输出非空；
 *       全部输出合并搜不到任何 REQ-/BUG- 完整编号。
 * 单号：BUG-20261212-009
 */
test('SC-02 子命令迁移提示报错与初始化输出全文没有条目编号', async function testCliErrorsHaveNoItemIds(t) {
  // 输入：各报错入口依次执行（退出码语义是「行为不变」预期的独立证据）
  const agent = f_setupWorld(t);
  const batch = await agent.run(['batch', 'pause', 'b1']);
  const testCmd = await agent.run(['test', 'next']);
  const commitWhich = await agent.run(['commit', 'which']);
  const summary = await agent.run(['summary']);
  const translate = await agent.run(['translate']);
  const docscheck = await agent.run(['docscheck']);
  const skillscheck = await agent.run(['skillscheck']);
  const runReceipt = await agent.run(['run', 'receipt']);

  // 预期 1：报错入口退出码 1 且输出非空（迁移提示 / 用法块真实打印）
  const errored = [['batch', batch], ['test', testCmd], ['commit which', commitWhich], ['summary', summary],
    ['translate', translate], ['docscheck', docscheck], ['skillscheck', skillscheck], ['run receipt', runReceipt]];
  for (const [label, r] of errored) {
    assert.equal(r.code, 1, `atb ${label} 应以报错退出（退出码 1），实际 ${r.code}`);
    assert.ok(String(`${r.out}${r.err}`).trim().length > 0, `atb ${label} 应打印报错或用法内容`);
  }

  // 预期 2：init 与 new 正常创建（退出码 0），捕获真实单号供非法流转用例使用
  // （世界骨架已播种看板目录：先移除再初始化，让 init 走真实初始化路径并打印 Git 工作流说明行）
  liteFs.rmSync(`${i_MOCK_PROJECT_ROOT}/agent-team-board`, { recursive: true, force: true });
  const init = await agent.run(['init']);
  assert.equal(init.code, 0, `atb init 应正常退出（退出码 0）：${init.err || init.out}`);
  assert.ok(init.out.includes('Git 工作流已就绪'), 'init 应输出 Git 工作流说明行（本单登记位置之一）');
  const created = await agent.run(['new', 'req', '文案清理示例']);
  assert.equal(created.code, 0, `atb new req 应正常退出（退出码 0）：${created.err || created.out}`);
  const idMatch = created.out.match(/已创建 ((?:REQ|BUG)-\d{8}-\d{3})/);
  assert.ok(idMatch, `装配：应能从创建输出捕获真实单号，实际输出：${created.out.slice(0, 120)}`);

  // 预期 3：status 非法流转报错退出码 1 且带「非法流转」说明（core 层登记位置）。Agent 侧改状态
  // 会被守卫拦截（属守卫自身行为），非法流转文案走人工终端通道触发。
  const terminal = i_createHumanTerminal({ projectRoot: i_MOCK_PROJECT_ROOT });
  const statusDone = await terminal.run(['status', idMatch[1], 'done']);
  assert.equal(statusDone.code, 1, `submitted 条目直接置完成应被拒绝（退出码 1），实际 ${statusDone.code}`);
  assert.ok(`${statusDone.out}${statusDone.err}`.includes('非法流转'), '非法流转报错应说明合法路径（提示含义保留基线）');

  // 预期 4：全部输出合并搜不到任何条目编号——new 与 status 输出里的动态创建单号是条目本体
  // 引用（不是出处标注），先剥掉再扫描；init 与各报错输出原样全文扫描。
  const createdId = idMatch[1];
  const stripDynamicId = (r) => ({
    out: String(r.out).split(createdId).join('<动态单号>'),
    err: String(r.err).split(createdId).join('<动态单号>'),
  });
  f_assertNoIds('子命令报错与初始化输出全文',
    [...errored.map(([, r]) => r), init, stripDynamicId(created), stripDynamicId(statusDone)]);
});
