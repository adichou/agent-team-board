// REQ-20261210-011 AI 测试功能下线（命令黑盒）：atb test 整组子命令停用——执行给出下线说明与迁移提示、
// 退出码非 0、零副作用（不建认领锁、不写运行账本、不改条目状态）；已分发在外的旧调度提示词（领取命令即
// atb test next）在新版得到同样的可解释失败（SC-3 / SC-7）。
// 入口：bin 分区——经 package.json bin 声明的 atb 命令驱动（mock-agent 虚拟子进程完整执行 CLI），
// 环境边界为 litenvi-node 内存世界（lite 卷 + lite-child_process），零真实进程；输出与落账都是真实
// 生产逻辑产生。不 Mock 业务函数、不预置业务结果。
// 断言约定：本单新行为的判定用 node:assert（红灯必须是断言失败）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

// OS 命令集显式安装（导入不登记，mgr 不自动加载命令集）：atb 经目录安装生成 sh 启动器，
// 在假世界按真实退出码语义执行（f_die → liteProcess.exit(1) 与真实终端一致）。
t_installOsCommands();

const f_BOARD = `${i_MOCK_PROJECT_ROOT}/agent-team-board`;
const f_ITEM_ID = 'REQ-20261001-201';
const f_STATUS_FILE = `${f_BOARD}/runtime/status/${f_ITEM_ID}.json`;
const f_ITEM_DIR = `${f_BOARD}/data/requirements/${f_ITEM_ID}`;
const f_TEST_DIR = `${f_BOARD}/runtime/test`;
const f_RUNS_DIR = `${f_TEST_DIR}/runs`;

// 私有：逐例装配内存世界并播种一条「待测试」条目（in-progress 且已上报）与历史 AI 测试账本
//（一条已完结运行 + loop 状态文件）；断言留在各用例中。
function f_setupWorld(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteProcess.t_unmock(); liteFs.t_unmock(); });
  liteFs.writeFileSync(f_STATUS_FILE, JSON.stringify({
    id: f_ITEM_ID, type: 'requirement', status: 'in-progress', title: '待测试条目',
    createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-11T01:00:00.000Z',
    agentCompletedAt: '2026-12-11T01:00:00.000Z', history: [],
  }));
  liteFs.mkdirSync(f_ITEM_DIR, { recursive: true });
  liteFs.writeFileSync(`${f_ITEM_DIR}/README.md`, `# ${f_ITEM_ID} 待测试条目\n`);
  liteFs.mkdirSync(`${f_RUNS_DIR}/run-20261211-010000-0a01`, { recursive: true });
  liteFs.writeFileSync(`${f_RUNS_DIR}/run-20261211-010000-0a01/run.json`, JSON.stringify({
    runId: 'run-20261211-010000-0a01', itemId: f_ITEM_ID, owner: 'qa-历史',
    createdAt: '2026-12-11T01:00:00.000Z', reportedAt: '2026-12-11T01:00:00.000Z', phase: 'done',
    merge: { status: 'committed' },
  }));
  liteFs.writeFileSync(`${f_TEST_DIR}/loop.json`, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-11T01:00:00.000Z', finishedAt: '2026-12-11T02:00:00.000Z', specifiedItemId: null }));
  return i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
}

// 私有：运行记录目录清单（不存在时为空数组），供「零副作用」的独立观测。
function f_runDirs() {
  if (!liteFs.existsSync(f_RUNS_DIR)) return [];
  return liteFs.readdirSync(f_RUNS_DIR).sort();
}

// 私有：读取文件文本（不存在返回 null），供字节级对照。
function f_readOrNull(file) {
  try {
    return liteFs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/**
 * 场景：SC-3 / SC-7 旧调度提示词的领取命令执行——Agent 经宿主终端执行完整 atb 命令（SC-7：已分发
 * 在外的旧调度提示词，其领取命令即本命令）。
 * 输入：待测试队列非空（一条待测试条目）+ 历史运行账本（一条已完结运行、loop 状态文件），执行 atb test next --by qa-1。
 * 预期：失败退出且输出「已下线」说明与人工测试迁移提示（全文无条目编号）；条目状态、历史运行记录、
 *       loop 状态文件字节不变，无新增运行目录、无认领锁。
 * 单号：REQ-20261210-011。
 */
test('TEST-RETIRED-01 atb test next给出下线说明且零副作用', async function testAtbTestNextPrintsRetiredNoticeWithZeroSideEffects(t) {
  // 输入：内存世界装配后执行旧调度提示词里的领取命令
  const agent = f_setupWorld(t);
  const statusBefore = f_readOrNull(f_STATUS_FILE);
  const runBefore = f_readOrNull(`${f_RUNS_DIR}/run-20261211-010000-0a01/run.json`);
  const loopBefore = f_readOrNull(`${f_TEST_DIR}/loop.json`);
  const result = await agent.run(['test', 'next', '--by', 'qa-1']);

  // 预期 1：失败退出（现状领取成功退出 0）——下线后不再派发任何 AI 测试轮
  assert.notEqual(result.code, 0, `下线后 atb test next 应失败退出（实得退出码 ${result.code}）`);
  // 预期 2：输出下线说明与迁移提示（待测试走人工测试；存量记录保留只读）
  const output = `${result.out}\n${result.err}`;
  assert.ok(output.includes('已下线'), `输出应包含「已下线」下线说明（实际输出：${output.slice(0, 400)}）`);
  assert.ok(output.includes('人工测试') || output.includes('人工'), '迁移提示应写明待测试条目改走人工测试');
  assert.doesNotMatch(output, /(?:REQ|BUG)-\d{8}-\d+/, '下线说明全文不应出现条目编号');
  // 预期 3：零副作用——条目状态文件、历史运行记录、loop 状态文件全部字节不变，无新增运行目录与认领锁
  assert.equal(f_readOrNull(f_STATUS_FILE), statusBefore, '条目状态文件必须字节不变（下线命令不得改状态）');
  assert.equal(f_readOrNull(`${f_RUNS_DIR}/run-20261211-010000-0a01/run.json`), runBefore, '历史运行记录必须字节不变');
  assert.equal(f_readOrNull(`${f_TEST_DIR}/loop.json`), loopBefore, 'loop 状态文件必须字节不变');
  assert.deepEqual(f_runDirs(), ['run-20261211-010000-0a01'], `不得新增或删除运行目录（实得 ${JSON.stringify(f_runDirs())}）`);
  assert.deepEqual(
    liteFs.existsSync(`${f_BOARD}/runtime/.locks`) ? liteFs.readdirSync(`${f_BOARD}/runtime/.locks`).filter((n) => !n.startsWith('.')) : [],
    [],
    '下线命令不得创建认领锁',
  );
});

/**
 * 场景：SC-3 全部子命令一致停用——同一命令入口逐个执行 atb test 的既有子命令与一个未知子命令。
 * 输入：check / prompt / abort / release / done / fail（带历史运行编号实参）/ no-such-sub 七组实参。
 * 预期：每个子命令都失败退出且输出含「已下线」说明；全程历史运行记录与条目状态保持原样。
 * 单号：REQ-20261210-011。
 */
test('TEST-RETIRED-02 全部子命令一致给出下线说明', async function testAllAtbTestSubcommandsPrintRetiredNotice(t) {
  // 输入：内存世界装配后逐个执行 atb test 的既有子命令与一个未知子命令（done/fail 带运行编号实参）
  const agent = f_setupWorld(t);
  const probes = [
    ['check'],
    ['prompt'],
    ['abort'],
    ['release', 'run-20261211-010000-0a01', '--reason', '换单等'],
    ['done', 'run-20261211-010000-0a01', '--summary', '补齐用例'],
    ['fail', 'run-20261211-010000-0a01', '--reason', '无法补用例'],
    ['no-such-sub'],
  ];
  for (const args of probes) {
    const result = await agent.run(['test', ...args]);
    // 预期：每个子命令都失败退出且输出下线说明（现状 check 退出 0、release 可释放成功等，逐个红灯）
    assert.notEqual(result.code, 0, `atb test ${args[0]} 应随功能下线失败退出（实得退出码 ${result.code}）`);
    const output = `${result.out}\n${result.err}`;
    assert.ok(output.includes('已下线'), `atb test ${args[0]} 的输出应包含「已下线」下线说明（实际输出：${output.slice(0, 300)}）`);
  }
  // 预期 2：全程零回执副作用——历史运行记录与条目状态保持原样
  const run = JSON.parse(liteFs.readFileSync(`${f_RUNS_DIR}/run-20261211-010000-0a01/run.json`, 'utf8'));
  assert.equal(run.phase, 'done', '下线后执行回执类子命令不得改写历史运行记录');
  const status = JSON.parse(liteFs.readFileSync(f_STATUS_FILE, 'utf8'));
  assert.equal(status.status, 'in-progress', '条目必须仍在待测试（下线命令不改状态机）');
});
