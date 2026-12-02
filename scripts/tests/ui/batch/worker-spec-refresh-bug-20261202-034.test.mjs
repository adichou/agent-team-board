// BUG-20261202-034：批量开发的执行规范副本（runtime/dispatch/worker-spec.md）只在缺失时复制，
// 插件规范升级后存量项目的旧副本（文案仍指向 docs/agent-team-board 旧布局）永远不刷新，新批次
// 继续按旧快照把运行材料写进 docs 旧目录。真实入口黑盒：页面「AI 开发」点「启动」走真实
// batch create，断言落盘的 runtime 副本与批次快照内容。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_boardData, i_item, i_seedBatch } from '../../lib/batch-util.mjs';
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

function f_batches(fs) {
  return fs.listDir(`${i_BOARD_ROOT}/runtime/dispatch/batches`);
}

async function f_startBatch(t, seed) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed }));
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), '启动后应显示批次状态').toBeVisible();
  return f;
}

/** 场景：存量项目 runtime 里留着指向 docs 旧布局的执行规范副本，启动新批次。
 * 输入：【文件】runtime/dispatch/worker-spec.md 为旧文案副本；【界面】打开「AI 开发」点「启动」。
 * 预期：runtime 副本与新批次快照都被刷新为插件当前规范（不再引用 docs/agent-team-board，指向
 * agent-team-board/runtime 路径）。
 * 单号：BUG-20261202-034。 */
test('SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本', async function testStaleWorkerSpecRefreshed(t) {
  const f = await f_startBatch(t, (fs) => {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(f_SPEC, f_STALE_SPEC);
  });

  // 预期 1：runtime 副本被刷新，不再含旧布局路径
  const refreshed = f.environment.fs.readTextFile(f_SPEC);
  assert.notEqual(refreshed, f_STALE_SPEC, 'runtime 副本应被刷新而不是保留旧文案');
  assert.ok(!refreshed.includes('docs/agent-team-board'), `runtime 副本不应再引用 docs 旧布局路径，实际开头：${refreshed.slice(0, 120)}`);
  assert.ok(refreshed.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '刷新后的副本应指向 runtime 新路径');

  // 预期 2：新批次账本落盘；若本轮为规范冻结生成了批次内快照，快照同样不含旧布局路径
  const batches = f_batches(f.environment.fs);
  assert.equal(batches.length, 1, '启动后应恰有一份批次账本');
  const snapPath = `${i_BOARD_ROOT}/runtime/dispatch/batches/${batches[0]}/worker-spec.md`;
  if (f.environment.fs.exists(snapPath)) {
    const snap = f.environment.fs.readTextFile(snapPath);
    assert.ok(!snap.includes('docs/agent-team-board'), `批次快照不应沿用旧副本内容，实际开头：${snap.slice(0, 120)}`);
  }
});

/** 场景：首次初始化（runtime 没有规范副本），启动新批次。
 * 输入：【文件】不预置 worker-spec.md；【界面】启动批次。
 * 预期：runtime 副本来自插件当前规范——指向 runtime 新路径、不含旧布局路径（新批次提示词
 * 引用的就是这份副本）。
 * 单号：BUG-20261202-034（回归护栏，既有行为）。 */
test('SC-WS-02 首次初始化的副本来自插件当前规范', async function testFreshCopyFromPluginSpec(t) {
  const f = await f_startBatch(t, () => {});
  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);
  assert.ok(runtimeCopy.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '副本应指向 runtime 新路径');
  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), '副本不应含旧布局路径');
});

/** 场景：已有一份历史批次账本（目录里带自己的规范快照与旧文案），再经 atb batch create 创建新批次。
 * 输入：【文件】runtime 预置旧文案副本 + 种子历史批次（目录内 worker-spec.md 为旧文案快照）；
 * 【界面/命令】i_openDevelop 打开开发面板（面板启动真实看板服务），i_createMockAgent 经 atb CLI batch create。
 * 预期：历史批次的账本与快照保持原样（历史证据不变），runtime 副本刷新为新文案。
 * 单号：BUG-20261202-034（回归护栏，既有行为）。 */
test('SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖', async function testExistingBatchSnapshotUntouched(t) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(f_SPEC, f_STALE_SPEC);
    const historic = i_seedBatch(fs, { batchId: 'batch-20261101-040000-00c1', status: 'finished' });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/batches/${historic.batchId}/worker-spec.md`, f_STALE_SPEC);
  } }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const created = await agent.run(['batch', 'create', '--json']);
  assert.equal(created.code, 0, `batch create 应成功：${created.out} ${created.err}`);

  // 预期 1：历史批次账本与快照保持原样（历史证据不被覆盖）
  assert.equal(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/batches/batch-20261101-040000-00c1/worker-spec.md`), f_STALE_SPEC, '历史批次的规范快照不应被覆盖');
  const newBatches = f_batches(f.environment.fs).filter((name) => name !== 'batch-20261101-040000-00c1');
  assert.equal(newBatches.length, 1, '创建后应恰新增一份批次账本');

  // 预期 2：runtime 副本刷新为新文案
  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);
  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), 'runtime 副本应刷新为新文案');
});
