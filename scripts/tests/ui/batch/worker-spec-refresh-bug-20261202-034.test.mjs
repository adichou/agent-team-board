// BUG-20261202-034：批量开发的执行规范副本（runtime/dispatch/worker-spec.md）只在缺失时复制，
// 插件规范升级后存量项目的旧副本（文案仍指向 docs/agent-team-board 旧布局）永远不刷新，新批次
// 继续按旧快照把运行材料写进 docs 旧目录。真实入口黑盒：页面「AI 开发」点「启动」开出实时
// loop（REQ-20261201-012：无批次账本，派发目录初始化照常刷新 runtime 副本），断言落盘的副本内容。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_boardData, i_item } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_SPEC = `${i_BOARD_ROOT}/runtime/dispatch/worker-spec.md`;
// 旧布局文案的存量副本（2026-12-01 实际留存形态：标题与 runs 路径都指向 docs/agent-team-board）
const f_STALE_SPEC = [
  '# 批量实施执行规范（Zcode worker）',
  '',
  '本文件由看板创建批次时快照到项目 `docs/agent-team-board/dispatch/worker-spec.md`。',
  '完整错误与测试输出写入 `docs/agent-team-board/dispatch/runs/<runId>/` 下文件后引用。',
  '',
].join('\n');

async function f_startLoop(t, seed) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed }));
  const created = f.page.waitForResponse((r) => r.url().includes('/api/batch/create') && r.request().method() === 'POST');
  await f.page.locator('#devStart').click();
  assert.equal((await created).status(), 200, '装配：启动应开出开发 loop');
  return f;
}

/** 场景：存量项目 runtime 里留着指向 docs 旧布局的执行规范副本，开出新的开发轮。
 * 输入：【文件】runtime/dispatch/worker-spec.md 为旧文案副本；【界面】打开「AI 开发」点「启动」。
 * 预期：runtime 副本被刷新为插件当前规范（不再引用 docs/agent-team-board，指向
 * agent-team-board/runtime 路径）；历史运行记录不被改写。
 * 单号：BUG-20261202-034。 */
test('SC-WS-01 存量旧规范副本在开出新轮时刷新为插件当前版本', async function testStaleWorkerSpecRefreshed(t) {
  const f = await f_startLoop(t, (fs) => {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(f_SPEC, f_STALE_SPEC);
    // 存量历史记录来自批次时代（带 batchId）：loop 视图不把它当作在途/已处理轮次，
    // 面板停在启动区，点「启动」才能开出新轮（REQ-20261201-012 运行账本口径）。
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-historic-1`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-historic-1/run.json`, JSON.stringify({ version: 1, runId: 'run-historic-1', batchId: 'batch-20261101-040000-00c1', itemId: 'REQ-20261001-001', owner: 'w0', executor: 'subagent', phase: 'reported', createdAt: '2026-11-01T04:00:00Z', finishedAt: '2026-11-01T04:10:00Z' }));
  });
  const historicBefore = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-historic-1/run.json`);

  // 预期 1：runtime 副本被刷新，不再含旧布局路径
  const refreshed = f.environment.fs.readTextFile(f_SPEC);
  assert.notEqual(refreshed, f_STALE_SPEC, 'runtime 副本应被刷新而不是保留旧文案');
  assert.ok(!refreshed.includes('docs/agent-team-board'), `runtime 副本不应再引用 docs 旧布局路径，实际开头：${refreshed.slice(0, 120)}`);
  assert.ok(refreshed.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '刷新后的副本应指向 runtime 新路径');

  // 预期 2：历史运行记录保持原样（历史证据不被刷新覆盖）
  assert.equal(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-historic-1/run.json`), historicBefore, '历史运行记录不应被刷新覆盖');
});

/** 场景：首次初始化（runtime 没有规范副本），开出新的开发轮。
 * 输入：【文件】不预置 worker-spec.md；【界面】启动开发轮。
 * 预期：runtime 副本来自插件当前规范——指向 runtime 新路径、不含旧布局路径（调度提示词
 * 引用的就是这份副本）。
 * 单号：BUG-20261202-034（回归护栏，既有行为）。 */
test('SC-WS-02 首次初始化的副本来自插件当前规范', async function testFreshCopyFromPluginSpec(t) {
  const f = await f_startLoop(t, () => {});
  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);
  assert.ok(runtimeCopy.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '副本应指向 runtime 新路径');
  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), '副本不应含旧布局路径');
});

/** 场景：runtime 已有旧文案副本与历史运行记录，再经 atb loop check（派发目录初始化入口）核对。
 * 输入：【文件】runtime 预置旧文案副本 + 一条 loop 运行记录；【命令】i_createMockAgent 经 atb CLI loop check。
 * 预期：历史运行记录保持原样（历史证据不变），runtime 副本刷新为新文案。
 * 单号：BUG-20261202-034（回归护栏，既有行为）。 */
test('SC-WS-03 已有运行记录与历史不被初始化覆盖', async function testExistingBatchSnapshotUntouched(t) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(f_SPEC, f_STALE_SPEC);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-historic-2`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-historic-2/run.json`, JSON.stringify({ version: 1, runId: 'run-historic-2', itemId: 'REQ-20261001-001', owner: 'w0', executor: 'subagent', phase: 'failed', reason: '历史失败留证', createdAt: '2026-11-01T04:00:00Z', finishedAt: '2026-11-01T04:10:00Z' }));
  } }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const checked = await agent.run(['loop', 'check', '--json']);
  assert.equal(checked.code, 0, `loop check 应成功：${checked.out} ${checked.err}`);

  // 预期 1：历史运行记录保持原样（历史证据不被覆盖）
  const historic = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-historic-2/run.json`));
  assert.equal(historic.reason, '历史失败留证', '历史运行记录不应被初始化改写');

  // 预期 2：runtime 副本刷新为新文案
  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);
  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), 'runtime 副本应刷新为新文案');
});
