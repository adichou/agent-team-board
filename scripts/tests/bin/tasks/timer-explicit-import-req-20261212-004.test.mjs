// REQ-20261212-004 Node 一侧定时器写法迁移到 lite-timer 的装载护栏用例：撤掉全部 lite-timer 注入
// 钩子、源码改为显式导入后，被迁移模块必须仍能正常加载（显式导入与注入并存会因重复声明直接报
// 语法错误——同类事故曾把注入串插到 server.mjs 的 shebang 前造成整文件语法错误）。覆盖两条：
// SC-01 冻结 lite-timer 时钟后真实 atb CLI 经模拟 Agent 宿主终端照常启动退出——atb 链上已迁移
// 模块（confirm-store、git-flow、test-rerun 等）加载无误、CLI 不被冻结时钟阻塞；SC-02 本单迁移
// 的 11 个 lib 模块逐个动态导入成功并抽查具名导出。server.mjs 不进 SC-02 清单：它模块顶层无条件
// listen 并注册信号处理器，在测试进程里导入会占端口，其加载由 serve 启动类用例（serve-boot-frozen-clock
// 等）经真实入口覆盖。环境边界：lite 五门面（fs/child mock，仓库源码 exclude 透传真实磁盘），
// CLI 经安装得到的 atb 命令启动（i_createMockAgent 内部 i_installedAtbEnv），不 Mock 自研业务函数。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 真实仓库根与 litenvi-node 安装源（fs mock 的 exclude 项：CLI 链读真实源码、npm 内存安装读安装源）。
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 本单迁移的 lib 模块清单与各自抽查的具名导出（证明加载到的是真实模块，不是空壳）。
const f_MIGRATED_MODULES = [
  ['scheduler', 'i_createScheduler'],
  ['codex-adapter', 'i_classifyFailure'],
  ['cron-tasks', 'i_ensureCronLoop'],
  ['beta-apple', 'i_makeAscJwt'],
  ['beta-flow', 'i_planVersionOf'],
  ['confirm-store', 'i_declareCommitConfirm'],
  ['case-run', 'i_runCase'],
  ['case-coverage', 'i_runCoverage'],
  ['perf-log', 'i_beginPerfRequest'],
  ['test-rerun', 'i_rerunTestFailures'],
  ['scheduled-release', 'i_scheduledReleaseTick'],
];

/**
 * 场景：撤掉全部 lite-timer 注入钩子、源码改为显式导入后，迁移模块装载无误——冻结时钟不阻塞
 * 真实 CLI（--help 只走参数面，不等任何定时器），本单迁移的 11 个 lib 模块逐个动态导入成功
 *（重复声明、语法错误在这里爆出）。
 * 输入：【时钟】lite-timer 先于 CLI 启动冻结在固定纪元（与 cron 系页面用例同序）；【执行】
 *       lite 进程内真实 `atb --help`（模拟 Agent 宿主终端发起，bin 分区入口），随后测试进程内
 *       逐个 await import() 迁移文件（真实加载，模块加载零副作用）。
 * 预期：CLI 退出码 0、输出含用法说明、自行退出不依赖真实时间推进；每个迁移模块导入不抛错且
 *       抽查的具名导出存在（证明加载到的是真实模块）。
 * 单号：REQ-20261212-004（SPEC-01；server.mjs 不进导入清单，见文件头说明）。
 */
test('冻结时钟下真实 atb CLI 正常启动且迁移模块逐个加载成功', async function testTimerExplicitImportCliBootsUnderFrozenClock(t) {
  // 输入：先在真实盘建临时项目目录（与 dev-loop 系装配同序：真实建目录 → 再 mock 内存世界），
  // 然后 lite 世界就位（fs/child mock、仓库源码透传真实磁盘），时钟先冻结再经宿主终端启动 CLI
  //（mock-agent 导入期已装配子进程世界，此处 t_mock 幂等复核；lite-timer 的冻结独立于子进程世界，
  // CLI 链的显式导入同享）
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'timer-explicit-import-')));
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  liteChildProcess.t_mock();
  t.after(() => { liteChildProcess.t_unmock(); fs.t_unmock(); });
  liteTimer.t_mock({ now: Date.parse('2026-12-17T08:00:00.000Z') });
  t.after(() => { liteTimer.t_unmock(); });
  fs.mkdirSync(f_ROOT, { recursive: true }); // 项目根在内存卷里就位（真实盘目录对内存世界不可见，钩子进程以它为 cwd）
  const agent = i_createMockAgent({ projectRoot: f_ROOT });

  // 预期 1：CLI 正常启动退出、输出用法
  const r = await agent.run(['--help']);
  assert.equal(r.code, 0, `atb --help 应退出码 0（迁移模块加载无重复声明等语法错误）：${r.err.slice(-400)}`);
  assert.match(r.out, /用法|Usage|atb/i, `应输出用法说明：${r.out.slice(0, 300)}`);

  // 预期 2：本单迁移的 11 个 lib 模块逐个动态导入成功并核对具名导出（世界已随 t.after 卸载，真实加载）
  for (const [name, exportName] of f_MIGRATED_MODULES) {
    const mod = await import(new URL(`../../../lib/${name}.mjs`, import.meta.url).href);
    assert.ok(mod, `${name}.mjs 应导入成功`);
    assert.strictEqual(typeof mod[exportName], 'function', `${name}.mjs 应导出 ${exportName}（加载到的是真实模块）`);
  }
});
