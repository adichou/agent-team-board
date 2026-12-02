## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：1（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- c51c17b test: 批量开发沿用旧执行规范，将新日志写入 docs 旧目录 BUG-20261202-034
  - `scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs`（新增文件）：新增用例「SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本」「SC-WS-02 首次初始化的副本来自插件当前规范」「SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖」；行 +95 −0
    - + // BUG-20261202-034：批量开发的执行规范副本（runtime/dispatch/worker-spec.md）只在缺失时复制，
    - + // 插件规范升级后存量项目的旧副本（文案仍指向 docs/agent-team-board 旧布局）永远不刷新，新批次
    - + // 继续按旧快照把运行材料写进 docs 旧目录。真实入口黑盒：页面「AI 开发」点「启动」走真实
    - + // batch create，断言落盘的 runtime 副本与批次快照内容。
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import { expect } from '@playwright/test';
    - + import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_boardData, i_item, i_seedBatch } from '../../lib/batch-util.mjs';
    - + import { i_createMockAgent } from '../../lib/mock-agent.mjs';
    - + 
    - + const f_SPEC = `${i_BOARD_ROOT}/runtime/dispatch/worker-spec.md`;
    - + // 旧布局文案的存量副本（2026-12-01 实际留存形态：标题与 runs 路径都指向 docs/agent-team-board）
    - + const f_STALE_SPEC = [
    - +   '# 批量实施执行规范（Zcode worker）',
    - +   '',
    - +   '本文件由看板创建批次时快照到项目 `docs/agent-team-board/dispatch/worker-spec.md`。',
    - +   '完整错误与测试输出写入 `docs/agent-team-board/dispatch/runs/<runId>/` 下文件后引用。',
    - +   '',
    - + ].join('\n');
    - + 
    - + function f_batches(fs) {
    - +   return fs.listDir(`${i_BOARD_ROOT}/runtime/dispatch/batches`);
    - + }
    - + 
    - + async function f_startBatch(t, seed) {
    - +   const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed }));
    - +   await f.page.locator('#devStart').click();
    - +   await expect(f.page.locator('#batchDrawer .chip.batch-st'), '启动后应显示批次状态').toBeVisible();
    - +   return f;
    - + }
    - + 
    - + /** 场景：存量项目 runtime 里留着指向 docs 旧布局的执行规范副本，启动新批次。
    - +  * 输入：【文件】runtime/dispatch/worker-spec.md 为旧文案副本；【界面】打开「AI 开发」点「启动」。
    - +  * 预期：runtime 副本与新批次快照都被刷新为插件当前规范（不再引用 docs/agent-team-board，指向
    - +  * agent-team-board/runtime 路径）。
    - +  * 单号：BUG-20261202-034。 */
    - + test('SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本', async function testStaleWorkerSpecRefreshed(t) {
    - +   const f = await f_startBatch(t, (fs) => {
    - +     fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    - +     fs.writeFileSync(f_SPEC, f_STALE_SPEC);
    - +   });
    - + 
    - +   // 预期 1：runtime 副本被刷新，不再含旧布局路径
    - +   const refreshed = f.environment.fs.readTextFile(f_SPEC);
    - +   assert.notEqual(refreshed, f_STALE_SPEC, 'runtime 副本应被刷新而不是保留旧文案');
    - +   assert.ok(!refreshed.includes('docs/agent-team-board'), `runtime 副本不应再引用 docs 旧布局路径，实际开头：${refreshed.slice(0, 120)}`);
    - +   assert.ok(refreshed.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '刷新后的副本应指向 runtime 新路径');
    - + 
    - +   // 预期 2：新批次账本落盘；若本轮为规范冻结生成了批次内快照，快照同样不含旧布局路径
    - +   const batches = f_batches(f.environment.fs);
    - +   assert.equal(batches.length, 1, '启动后应恰有一份批次账本');
    - +   const snapPath = `${i_BOARD_ROOT}/runtime/dispatch/batches/${batches[0]}/worker-spec.md`;
    - +   if (f.environment.fs.exists(snapPath)) {
    - +     const snap = f.environment.fs.readTextFile(snapPath);
    - +     assert.ok(!snap.includes('docs/agent-team-board'), `批次快照不应沿用旧副本内容，实际开头：${snap.slice(0, 120)}`);
    - +   }
    - + });
    - + 
    - + /** 场景：首次初始化（runtime 没有规范副本），启动新批次。
    - +  * 输入：【文件】不预置 worker-spec.md；【界面】启动批次。
    - +  * 预期：runtime 副本来自插件当前规范——指向 runtime 新路径、不含旧布局路径（新批次提示词
    - +  * 引用的就是这份副本）。
    - +  * 单号：BUG-20261202-034（回归护栏，既有行为）。 */
    - + test('SC-WS-02 首次初始化的副本来自插件当前规范', async function testFreshCopyFromPluginSpec(t) {
    - +   const f = await f_startBatch(t, () => {});
    - +   const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);
    - +   assert.ok(runtimeCopy.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '副本应指向 runtime 新路径');
    - +   assert.ok(!runtimeCopy.includes('docs/agent-team-board'), '副本不应含旧布局路径');
    - + });
    - + 
    - + /** 场景：已有一份历史批次账本（目录里带自己的规范快照与旧文案），再经 atb batch create 创建新批次。
    - +  * 输入：【文件】runtime 预置旧文案副本 + 种子历史批次（目录内 worker-spec.md 为旧文案快照）；
    - +  * 【界面/命令】i_openDevelop 打开开发面板（面板启动真实看板服务），i_createMockAgent 经 atb CLI batch create。
    - +  * 预期：历史批次的账本与快照保持原样（历史证据不变），runtime 副本刷新为新文案。
    - +  * 单号：BUG-20261202-034（回归护栏，既有行为）。 */
    - + test('SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖', async function testExistingBatchSnapshotUntouched(t) {
    - +   const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    - +     fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    - +     fs.writeFileSync(f_SPEC, f_STALE_SPEC);
    - +     const historic = i_seedBatch(fs, { batchId: 'batch-20261101-040000-00c1', status: 'finished' });
    - +     fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/batches/${historic.batchId}/worker-spec.md`, f_STALE_SPEC);
    - +   } }));
    - +   const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
    - +   const created = await agent.run(['batch', 'create', '--json']);
    - +   assert.equal(created.code, 0, `batch create 应成功：${created.out} ${created.err}`);
    - + 
    - +   // 预期 1：历史批次账本与快照保持原样（历史证据不被覆盖）
    - +   assert.equal(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/batches/batch-20261101-040000-00c1/worker-spec.md`), f_STALE_SPEC, '历史批次的规范快照不应被覆盖');
    - +   const newBatches = f_batches(f.environment.fs).filter((name) => name !== 'batch-20261101-040000-00c1');
    - +   assert.equal(newBatches.length, 1, '创建后应恰新增一份批次账本');
    - + 
    - +   // 预期 2：runtime 副本刷新为新文案
    - +   const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);
    - +   assert.ok(!runtimeCopy.includes('docs/agent-team-board'), 'runtime 副本应刷新为新文案');
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- a517687 doc: 批量开发沿用旧执行规范，将新日志写入 docs 旧目录 BUG-20261202-034
  - `agent-team-board/data/bugs/BUG-20261202-034/design.md`（修改文件）：行 +16 −12
    - + - **引入来源：REQ-20260916-007**（状态 done，`atb show` 核验真实存在）——「用户数据 / 应用数据分离」把运行目录从 `docs/agent-team-board/` 迁到 `agent-team-board/runtime/`，并提供 `atb migrate` 迁移既有数据；但批量开发「执行规范快照进项目数据目录」的初始化逻辑是**只在副本缺失时复制**（`scripts/lib/batch.mjs` 的 `f_ensureDispatch`：`if (!fs.existsSync(specDst)) copyFileSync(...)`），迁移后的存量项目里旧文案副本一直留存，插件规范升级后不再更新——旧副本连同「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/」的旧指引一起被后续批次继续快照使用。
    - + ## 根因分析（2026-12-02 AI 分析，逐条实测核实）
    - + 1. **副本只增不改**：`f_ensureDispatch` 只在 `runtime/dispatch/worker-spec.md` 不存在时才从插件源 `skills/agent-team-board/worker-spec.md` 复制；插件升级后两边内容不一致也不会刷新。
    - + 2. **本仓实测的旧副本**：`agent-team-board/runtime/dispatch/worker-spec.md` 仍是旧版文案（标题「批量实施执行规范（Zcode worker）」），两处引用 `docs/agent-team-board/dispatch/...`（第 4 行快照路径说明、第 26 行「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/<runId>/」）；与插件当前规范（标题「批量开发执行规范（batch worker）」、引用 `agent-team-board/runtime/dispatch/worker-spec.md`）内容不同。
    - + 3. **新批次确实沿用旧文案**：`batch create` 的主调度提示词与 worker 指引都指向 `runtime/dispatch/batches/<batchId>/`（litenvi 冻结）或直接引用 runtime 副本；批次 164/165 的快照文件内容与旧副本逐字一致（含 docs 路径），worker 按指引把受阻说明写进了 `docs/agent-team-board/dispatch/runs/run-20261201-638/`、`run-20261201-642/`（本仓 docs 旧目录实测存在这两份 blocked-detail.md）。
    - + 4. **真实浏览器不受影响的部分**：运行账本本体（run.json）一直在 `agent-team-board/runtime/dispatch/runs/` 落账（batch.mjs 的 `f_runsDir`）；写错位置的只是 worker 按**规范文本指引**落盘的附属文件（完整日志、受阻说明）。
    - + 1. **副本刷新（EXPECT-01 核心）**：`f_ensureDispatch` 改为「缺失时复制、存在但内容与插件源不同时刷新」——读插件源比对内容，不一致才写（避免无谓重写）；副本刷新后，新批次（无论经页面「启动」还是 `atb batch create`）引用与冻结的规范都是当前插件版本。
    - + 2. **历史证据不动（EXPECT-03 回归边界）**：刷新只作用于 `runtime/dispatch/worker-spec.md` 这一份副本；`batches/<已结束或在途批次>/worker-spec.md` 快照与 batch.json 不被改动（已启动批次的规范快照按 REQ-20261124-004 冻结口径保留）。
    - + 3. **本仓旧目录清理（登记「旧目录清理」节）**：开发收口后在**主仓**执行——把 `docs/agent-team-board/dispatch/runs/` 下的历史运行材料（blocked 说明、测试日志）迁入 `agent-team-board/runtime/dispatch/runs/`（同名不覆盖，逐份核对后移动），确认迁移完整后删除 `docs/agent-team-board/` 整目录并提交（属仓库文档/数据整理，随开发收口的 doc/业务组提交口径处理）；迁移后在 dev 上跑一轮批量创建验证不再重建 docs 目录。注意：runtime 不进版本控制，迁移后的运行材料仅本地留存（与 REQ-20260916-007 口径一致），如需长期留证由人工决定是否另行归档。
    - + 4. **验证**：SC-WS-01（红灯登记）转绿；SC-WS-02 / SC-WS-03 护栏保持通过；`scripts/tests/ui/tasks/` 下既有 dispatch / batch 用例不回归。
    - + **开源选型（REQ-20260909-015）**：未引入开源库——修复是对本项目既有初始化逻辑的内容比对刷新，无外部能力需求，不创建 licenses.md。
    - + 
    - + 
    - + - 刷新会使**在途 worker 正在读的副本内容变化**：理论上有会话正在按旧副本执行时被更新（读到混合内容）。缓解：副本只在创建批次时读取/快照，执行中的 worker 已拿到自己的提示词与路径；刷新发生在下一次 init（创建批次）时，与本仓现状（批次间隔自然错开）一致，不再额外加锁。
    - + - 内容比对以「逐字节相等」为准：插件规范任何更新（含措辞）都会触发刷新，符合「升级后的存量项目刷新旧副本」的预期。
    - + - `atb migrate`（REQ-20260916-007）继续负责旧布局数据迁移；本单不改动 migrate 行为，只处理「迁移后副本内容陈旧」这一缺口。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − ## 根因分析
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。

## 本次合回的文件

- `scripts/lib/batch.mjs`
- `scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs`
- `agent-team-board/data/bugs/BUG-20261202-034/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261202-034","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"a517687","subject":"doc: 批量开发沿用旧执行规范，将新日志写入 docs 旧目录 BUG-20261202-034","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-034/design.md","status":"M","lines":{"added":["- **引入来源：REQ-20260916-007**（状态 done，\u0060atb show\u0060 核验真实存在）——「用户数据 / 应用数据分离」把运行目录从 \u0060docs/agent-team-board/\u0060 迁到 \u0060agent-team-board/runtime/\u0060，并提供 \u0060atb migrate\u0060 迁移既有数据；但批量开发「执行规范快照进项目数据目录」的初始化逻辑是**只在副本缺失时复制**（\u0060scripts/lib/batch.mjs\u0060 的 \u0060f_ensureDispatch\u0060：\u0060if (!fs.existsSync(specDst)) copyFileSync(...)\u0060），迁移后的存量项目里旧文案副本一直留存，插件规范升级后不再更新——旧副本连同「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/」的旧指引一起被后续批次继续快照使用。","## 根因分析（2026-12-02 AI 分析，逐条实测核实）","1. **副本只增不改**：\u0060f_ensureDispatch\u0060 只在 \u0060runtime/dispatch/worker-spec.md\u0060 不存在时才从插件源 \u0060skills/agent-team-board/worker-spec.md\u0060 复制；插件升级后两边内容不一致也不会刷新。","2. **本仓实测的旧副本**：\u0060agent-team-board/runtime/dispatch/worker-spec.md\u0060 仍是旧版文案（标题「批量实施执行规范（Zcode worker）」），两处引用 \u0060docs/agent-team-board/dispatch/...\u0060（第 4 行快照路径说明、第 26 行「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/<runId>/」）；与插件当前规范（标题「批量开发执行规范（batch worker）」、引用 \u0060agent-team-board/runtime/dispatch/worker-spec.md\u0060）内容不同。","3. **新批次确实沿用旧文案**：\u0060batch create\u0060 的主调度提示词与 worker 指引都指向 \u0060runtime/dispatch/batches/<batchId>/\u0060（litenvi 冻结）或直接引用 runtime 副本；批次 164/165 的快照文件内容与旧副本逐字一致（含 docs 路径），worker 按指引把受阻说明写进了 \u0060docs/agent-team-board/dispatch/runs/run-20261201-638/\u0060、\u0060run-20261201-642/\u0060（本仓 docs 旧目录实测存在这两份 blocked-detail.md）。","4. **真实浏览器不受影响的部分**：运行账本本体（run.json）一直在 \u0060agent-team-board/runtime/dispatch/runs/\u0060 落账（batch.mjs 的 \u0060f_runsDir\u0060）；写错位置的只是 worker 按**规范文本指引**落盘的附属文件（完整日志、受阻说明）。","1. **副本刷新（EXPECT-01 核心）**：\u0060f_ensureDispatch\u0060 改为「缺失时复制、存在但内容与插件源不同时刷新」——读插件源比对内容，不一致才写（避免无谓重写）；副本刷新后，新批次（无论经页面「启动」还是 \u0060atb batch create\u0060）引用与冻结的规范都是当前插件版本。","2. **历史证据不动（EXPECT-03 回归边界）**：刷新只作用于 \u0060runtime/dispatch/worker-spec.md\u0060 这一份副本；\u0060batches/<已结束或在途批次>/worker-spec.md\u0060 快照与 batch.json 不被改动（已启动批次的规范快照按 REQ-20261124-004 冻结口径保留）。","3. **本仓旧目录清理（登记「旧目录清理」节）**：开发收口后在**主仓**执行——把 \u0060docs/agent-team-board/dispatch/runs/\u0060 下的历史运行材料（blocked 说明、测试日志）迁入 \u0060agent-team-board/runtime/dispatch/runs/\u0060（同名不覆盖，逐份核对后移动），确认迁移完整后删除 \u0060docs/agent-team-board/\u0060 整目录并提交（属仓库文档/数据整理，随开发收口的 doc/业务组提交口径处理）；迁移后在 dev 上跑一轮批量创建验证不再重建 docs 目录。注意：runtime 不进版本控制，迁移后的运行材料仅本地留存（与 REQ-20260916-007 口径一致），如需长期留证由人工决定是否另行归档。","4. **验证**：SC-WS-01（红灯登记）转绿；SC-WS-02 / SC-WS-03 护栏保持通过；\u0060scripts/tests/ui/tasks/\u0060 下既有 dispatch / batch 用例不回归。","**开源选型（REQ-20260909-015）**：未引入开源库——修复是对本项目既有初始化逻辑的内容比对刷新，无外部能力需求，不创建 licenses.md。","","","- 刷新会使**在途 worker 正在读的副本内容变化**：理论上有会话正在按旧副本执行时被更新（读到混合内容）。缓解：副本只在创建批次时读取/快照，执行中的 worker 已拿到自己的提示词与路径；刷新发生在下一次 init（创建批次）时，与本仓现状（批次间隔自然错开）一致，不再额外加锁。","- 内容比对以「逐字节相等」为准：插件规范任何更新（含措辞）都会触发刷新，符合「升级后的存量项目刷新旧副本」的预期。","- \u0060atb migrate\u0060（REQ-20260916-007）继续负责旧布局数据迁移；本单不改动 migrate 行为，只处理「迁移后副本内容陈旧」这一缺口。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","## 根因分析","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- **引入来源：REQ-20260916-007**（状态 done，\u0060atb show\u0060 核验真实存在）——「用户数据 / 应用数据分离」把运行目录从 \u0060docs/agent-team-board/\u0060 迁到 \u0060agent-team-board/runtime/\u0060，并提供 \u0060atb migrate\u0060 迁移既有数据；但批量开发「执行规范快照进项目数据目录」的初始化逻辑是**只在副本缺失时复制**（\u0060scripts/lib/batch.mjs\u0060 的 \u0060f_ensureDispatch\u0060：\u0060if (!fs.existsSync(specDst)) copyFileSync(...)\u0060），迁移后的存量项目里旧文案副本一直留存，插件规范升级后不再更新——旧副本连同「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/」的旧指引一起被后续批次继续快照使用。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"## 根因分析（2026-12-02 AI 分析，逐条实测核实）"},{"k":"ctx","t":""},{"k":"del","t":"## 根因分析"},{"k":"add","t":"1. **副本只增不改**：\u0060f_ensureDispatch\u0060 只在 \u0060runtime/dispatch/worker-spec.md\u0060 不存在时才从插件源 \u0060skills/agent-team-board/worker-spec.md\u0060 复制；插件升级后两边内容不一致也不会刷新。"},{"k":"add","t":"2. **本仓实测的旧副本**：\u0060agent-team-board/runtime/dispatch/worker-spec.md\u0060 仍是旧版文案（标题「批量实施执行规范（Zcode worker）」），两处引用 \u0060docs/agent-team-board/dispatch/...\u0060（第 4 行快照路径说明、第 26 行「完整错误与测试输出写入 docs/agent-team-board/dispatch/runs/<runId>/」）；与插件当前规范（标题「批量开发执行规范（batch worker）」、引用 \u0060agent-team-board/runtime/dispatch/worker-spec.md\u0060）内容不同。"},{"k":"add","t":"3. **新批次确实沿用旧文案**：\u0060batch create\u0060 的主调度提示词与 worker 指引都指向 \u0060runtime/dispatch/batches/<batchId>/\u0060（litenvi 冻结）或直接引用 runtime 副本；批次 164/165 的快照文件内容与旧副本逐字一致（含 docs 路径），worker 按指引把受阻说明写进了 \u0060docs/agent-team-board/dispatch/runs/run-20261201-638/\u0060、\u0060run-20261201-642/\u0060（本仓 docs 旧目录实测存在这两份 blocked-detail.md）。"},{"k":"add","t":"4. **真实浏览器不受影响的部分**：运行账本本体（run.json）一直在 \u0060agent-team-board/runtime/dispatch/runs/\u0060 落账（batch.mjs 的 \u0060f_runsDir\u0060）；写错位置的只是 worker 按**规范文本指引**落盘的附属文件（完整日志、受阻说明）。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"1. **副本刷新（EXPECT-01 核心）**：\u0060f_ensureDispatch\u0060 改为「缺失时复制、存在但内容与插件源不同时刷新」——读插件源比对内容，不一致才写（避免无谓重写）；副本刷新后，新批次（无论经页面「启动」还是 \u0060atb batch create\u0060）引用与冻结的规范都是当前插件版本。"},{"k":"add","t":"2. **历史证据不动（EXPECT-03 回归边界）**：刷新只作用于 \u0060runtime/dispatch/worker-spec.md\u0060 这一份副本；\u0060batches/<已结束或在途批次>/worker-spec.md\u0060 快照与 batch.json 不被改动（已启动批次的规范快照按 REQ-20261124-004 冻结口径保留）。"},{"k":"add","t":"3. **本仓旧目录清理（登记「旧目录清理」节）**：开发收口后在**主仓**执行——把 \u0060docs/agent-team-board/dispatch/runs/\u0060 下的历史运行材料（blocked 说明、测试日志）迁入 \u0060agent-team-board/runtime/dispatch/runs/\u0060（同名不覆盖，逐份核对后移动），确认迁移完整后删除 \u0060docs/agent-team-board/\u0060 整目录并提交（属仓库文档/数据整理，随开发收口的 doc/业务组提交口径处理）；迁移后在 dev 上跑一轮批量创建验证不再重建 docs 目录。注意：runtime 不进版本控制，迁移后的运行材料仅本地留存（与 REQ-20260916-007 口径一致），如需长期留证由人工决定是否另行归档。"},{"k":"add","t":"4. **验证**：SC-WS-01（红灯登记）转绿；SC-WS-02 / SC-WS-03 护栏保持通过；\u0060scripts/tests/ui/tasks/\u0060 下既有 dispatch / batch 用例不回归。"},{"k":"ctx","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：未引入开源库——修复是对本项目既有初始化逻辑的内容比对刷新，无外部能力需求，不创建 licenses.md。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 刷新会使**在途 worker 正在读的副本内容变化**：理论上有会话正在按旧副本执行时被更新（读到混合内容）。缓解：副本只在创建批次时读取/快照，执行中的 worker 已拿到自己的提示词与路径；刷新发生在下一次 init（创建批次）时，与本仓现状（批次间隔自然错开）一致，不再额外加锁。"},{"k":"add","t":"- 内容比对以「逐字节相等」为准：插件规范任何更新（含措辞）都会触发刷新，符合「升级后的存量项目刷新旧副本」的预期。"},{"k":"add","t":"- \u0060atb migrate\u0060（REQ-20260916-007）继续负责旧布局数据迁移；本单不改动 migrate 行为，只处理「迁移后副本内容陈旧」这一缺口。"}]}]}}],"entryFields":[]},{"short":"c51c17b","subject":"test: 批量开发沿用旧执行规范，将新日志写入 docs 旧目录 BUG-20261202-034","config":[],"tests":[{"path":"scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs","status":"A","added":["SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本","SC-WS-02 首次初始化的副本来自插件当前规范","SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["// BUG-20261202-034：批量开发的执行规范副本（runtime/dispatch/worker-spec.md）只在缺失时复制，","// 插件规范升级后存量项目的旧副本（文案仍指向 docs/agent-team-board 旧布局）永远不刷新，新批次","// 继续按旧快照把运行材料写进 docs 旧目录。真实入口黑盒：页面「AI 开发」点「启动」走真实","// batch create，断言落盘的 runtime 副本与批次快照内容。","import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_boardData, i_item, i_seedBatch } from '../../lib/batch-util.mjs';","import { i_createMockAgent } from '../../lib/mock-agent.mjs';","","const f_SPEC = \u0060${i_BOARD_ROOT}/runtime/dispatch/worker-spec.md\u0060;","// 旧布局文案的存量副本（2026-12-01 实际留存形态：标题与 runs 路径都指向 docs/agent-team-board）","const f_STALE_SPEC = [","  '# 批量实施执行规范（Zcode worker）',","  '',","  '本文件由看板创建批次时快照到项目 \u0060docs/agent-team-board/dispatch/worker-spec.md\u0060。',","  '完整错误与测试输出写入 \u0060docs/agent-team-board/dispatch/runs/<runId>/\u0060 下文件后引用。',","  '',","].join('\\n');","","function f_batches(fs) {","  return fs.listDir(\u0060${i_BOARD_ROOT}/runtime/dispatch/batches\u0060);","}","","async function f_startBatch(t, seed) {","  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed }));","  await f.page.locator('#devStart').click();","  await expect(f.page.locator('#batchDrawer .chip.batch-st'), '启动后应显示批次状态').toBeVisible();","  return f;","}","","/** 场景：存量项目 runtime 里留着指向 docs 旧布局的执行规范副本，启动新批次。"," * 输入：【文件】runtime/dispatch/worker-spec.md 为旧文案副本；【界面】打开「AI 开发」点「启动」。"," * 预期：runtime 副本与新批次快照都被刷新为插件当前规范（不再引用 docs/agent-team-board，指向"," * agent-team-board/runtime 路径）。"," * 单号：BUG-20261202-034。 */","test('SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本', async function testStaleWorkerSpecRefreshed(t) {","  const f = await f_startBatch(t, (fs) => {","    fs.mkdirSync(\u0060${i_BOARD_ROOT}/runtime/dispatch\u0060, { recursive: true });","    fs.writeFileSync(f_SPEC, f_STALE_SPEC);","  });","","  // 预期 1：runtime 副本被刷新，不再含旧布局路径","  const refreshed = f.environment.fs.readTextFile(f_SPEC);","  assert.notEqual(refreshed, f_STALE_SPEC, 'runtime 副本应被刷新而不是保留旧文案');","  assert.ok(!refreshed.includes('docs/agent-team-board'), \u0060runtime 副本不应再引用 docs 旧布局路径，实际开头：${refreshed.slice(0, 120)}\u0060);","  assert.ok(refreshed.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '刷新后的副本应指向 runtime 新路径');","","  // 预期 2：新批次账本落盘；若本轮为规范冻结生成了批次内快照，快照同样不含旧布局路径","  const batches = f_batches(f.environment.fs);","  assert.equal(batches.length, 1, '启动后应恰有一份批次账本');","  const snapPath = \u0060${i_BOARD_ROOT}/runtime/dispatch/batches/${batches[0]}/worker-spec.md\u0060;","  if (f.environment.fs.exists(snapPath)) {","    const snap = f.environment.fs.readTextFile(snapPath);","    assert.ok(!snap.includes('docs/agent-team-board'), \u0060批次快照不应沿用旧副本内容，实际开头：${snap.slice(0, 120)}\u0060);","  }","});","","/** 场景：首次初始化（runtime 没有规范副本），启动新批次。"," * 输入：【文件】不预置 worker-spec.md；【界面】启动批次。"," * 预期：runtime 副本来自插件当前规范——指向 runtime 新路径、不含旧布局路径（新批次提示词"," * 引用的就是这份副本）。"," * 单号：BUG-20261202-034（回归护栏，既有行为）。 */","test('SC-WS-02 首次初始化的副本来自插件当前规范', async function testFreshCopyFromPluginSpec(t) {","  const f = await f_startBatch(t, () => {});","  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);","  assert.ok(runtimeCopy.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '副本应指向 runtime 新路径');","  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), '副本不应含旧布局路径');","});","","/** 场景：已有一份历史批次账本（目录里带自己的规范快照与旧文案），再经 atb batch create 创建新批次。"," * 输入：【文件】runtime 预置旧文案副本 + 种子历史批次（目录内 worker-spec.md 为旧文案快照）；"," * 【界面/命令】i_openDevelop 打开开发面板（面板启动真实看板服务），i_createMockAgent 经 atb CLI batch create。"," * 预期：历史批次的账本与快照保持原样（历史证据不变），runtime 副本刷新为新文案。"," * 单号：BUG-20261202-034（回归护栏，既有行为）。 */","test('SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖', async function testExistingBatchSnapshotUntouched(t) {","  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {","    fs.mkdirSync(\u0060${i_BOARD_ROOT}/runtime/dispatch\u0060, { recursive: true });","    fs.writeFileSync(f_SPEC, f_STALE_SPEC);","    const historic = i_seedBatch(fs, { batchId: 'batch-20261101-040000-00c1', status: 'finished' });","    fs.writeFileSync(\u0060${i_BOARD_ROOT}/runtime/dispatch/batches/${historic.batchId}/worker-spec.md\u0060, f_STALE_SPEC);","  } }));","  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });","  const created = await agent.run(['batch', 'create', '--json']);","  assert.equal(created.code, 0, \u0060batch create 应成功：${created.out} ${created.err}\u0060);","","  // 预期 1：历史批次账本与快照保持原样（历史证据不被覆盖）","  assert.equal(f.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/dispatch/batches/batch-20261101-040000-00c1/worker-spec.md\u0060), f_STALE_SPEC, '历史批次的规范快照不应被覆盖');","  const newBatches = f_batches(f.environment.fs).filter((name) => name !== 'batch-20261101-040000-00c1');","  assert.equal(newBatches.length, 1, '创建后应恰新增一份批次账本');","","  // 预期 2：runtime 副本刷新为新文案","  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);","  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), 'runtime 副本应刷新为新文案');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"// BUG-20261202-034：批量开发的执行规范副本（runtime/dispatch/worker-spec.md）只在缺失时复制，"},{"k":"add","t":"// 插件规范升级后存量项目的旧副本（文案仍指向 docs/agent-team-board 旧布局）永远不刷新，新批次"},{"k":"add","t":"// 继续按旧快照把运行材料写进 docs 旧目录。真实入口黑盒：页面「AI 开发」点「启动」走真实"},{"k":"add","t":"// batch create，断言落盘的 runtime 副本与批次快照内容。"},{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_boardData, i_item, i_seedBatch } from '../../lib/batch-util.mjs';"},{"k":"add","t":"import { i_createMockAgent } from '../../lib/mock-agent.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_SPEC = \u0060${i_BOARD_ROOT}/runtime/dispatch/worker-spec.md\u0060;"},{"k":"add","t":"// 旧布局文案的存量副本（2026-12-01 实际留存形态：标题与 runs 路径都指向 docs/agent-team-board）"},{"k":"add","t":"const f_STALE_SPEC = ["},{"k":"add","t":"  '# 批量实施执行规范（Zcode worker）',"},{"k":"add","t":"  '',"},{"k":"add","t":"  '本文件由看板创建批次时快照到项目 \u0060docs/agent-team-board/dispatch/worker-spec.md\u0060。',"},{"k":"add","t":"  '完整错误与测试输出写入 \u0060docs/agent-team-board/dispatch/runs/<runId>/\u0060 下文件后引用。',"},{"k":"add","t":"  '',"},{"k":"add","t":"].join('\\n');"},{"k":"add","t":""},{"k":"add","t":"function f_batches(fs) {"},{"k":"add","t":"  return fs.listDir(\u0060${i_BOARD_ROOT}/runtime/dispatch/batches\u0060);"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"async function f_startBatch(t, seed) {"},{"k":"add","t":"  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed }));"},{"k":"add","t":"  await f.page.locator('#devStart').click();"},{"k":"add","t":"  await expect(f.page.locator('#batchDrawer .chip.batch-st'), '启动后应显示批次状态').toBeVisible();"},{"k":"add","t":"  return f;"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/** 场景：存量项目 runtime 里留着指向 docs 旧布局的执行规范副本，启动新批次。"},{"k":"add","t":" * 输入：【文件】runtime/dispatch/worker-spec.md 为旧文案副本；【界面】打开「AI 开发」点「启动」。"},{"k":"add","t":" * 预期：runtime 副本与新批次快照都被刷新为插件当前规范（不再引用 docs/agent-team-board，指向"},{"k":"add","t":" * agent-team-board/runtime 路径）。"},{"k":"add","t":" * 单号：BUG-20261202-034。 */"},{"k":"add","t":"test('SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本', async function testStaleWorkerSpecRefreshed(t) {"},{"k":"add","t":"  const f = await f_startBatch(t, (fs) => {"},{"k":"add","t":"    fs.mkdirSync(\u0060${i_BOARD_ROOT}/runtime/dispatch\u0060, { recursive: true });"},{"k":"add","t":"    fs.writeFileSync(f_SPEC, f_STALE_SPEC);"},{"k":"add","t":"  });"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：runtime 副本被刷新，不再含旧布局路径"},{"k":"add","t":"  const refreshed = f.environment.fs.readTextFile(f_SPEC);"},{"k":"add","t":"  assert.notEqual(refreshed, f_STALE_SPEC, 'runtime 副本应被刷新而不是保留旧文案');"},{"k":"add","t":"  assert.ok(!refreshed.includes('docs/agent-team-board'), \u0060runtime 副本不应再引用 docs 旧布局路径，实际开头：${refreshed.slice(0, 120)}\u0060);"},{"k":"add","t":"  assert.ok(refreshed.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '刷新后的副本应指向 runtime 新路径');"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：新批次账本落盘；若本轮为规范冻结生成了批次内快照，快照同样不含旧布局路径"},{"k":"add","t":"  const batches = f_batches(f.environment.fs);"},{"k":"add","t":"  assert.equal(batches.length, 1, '启动后应恰有一份批次账本');"},{"k":"add","t":"  const snapPath = \u0060${i_BOARD_ROOT}/runtime/dispatch/batches/${batches[0]}/worker-spec.md\u0060;"},{"k":"add","t":"  if (f.environment.fs.exists(snapPath)) {"},{"k":"add","t":"    const snap = f.environment.fs.readTextFile(snapPath);"},{"k":"add","t":"    assert.ok(!snap.includes('docs/agent-team-board'), \u0060批次快照不应沿用旧副本内容，实际开头：${snap.slice(0, 120)}\u0060);"},{"k":"add","t":"  }"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/** 场景：首次初始化（runtime 没有规范副本），启动新批次。"},{"k":"add","t":" * 输入：【文件】不预置 worker-spec.md；【界面】启动批次。"},{"k":"add","t":" * 预期：runtime 副本来自插件当前规范——指向 runtime 新路径、不含旧布局路径（新批次提示词"},{"k":"add","t":" * 引用的就是这份副本）。"},{"k":"add","t":" * 单号：BUG-20261202-034（回归护栏，既有行为）。 */"},{"k":"add","t":"test('SC-WS-02 首次初始化的副本来自插件当前规范', async function testFreshCopyFromPluginSpec(t) {"},{"k":"add","t":"  const f = await f_startBatch(t, () => {});"},{"k":"add","t":"  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);"},{"k":"add","t":"  assert.ok(runtimeCopy.includes('agent-team-board/runtime/dispatch/worker-spec.md'), '副本应指向 runtime 新路径');"},{"k":"add","t":"  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), '副本不应含旧布局路径');"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/** 场景：已有一份历史批次账本（目录里带自己的规范快照与旧文案），再经 atb batch create 创建新批次。"},{"k":"add","t":" * 输入：【文件】runtime 预置旧文案副本 + 种子历史批次（目录内 worker-spec.md 为旧文案快照）；"},{"k":"add","t":" * 【界面/命令】i_openDevelop 打开开发面板（面板启动真实看板服务），i_createMockAgent 经 atb CLI batch create。"},{"k":"add","t":" * 预期：历史批次的账本与快照保持原样（历史证据不变），runtime 副本刷新为新文案。"},{"k":"add","t":" * 单号：BUG-20261202-034（回归护栏，既有行为）。 */"},{"k":"add","t":"test('SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖', async function testExistingBatchSnapshotUntouched(t) {"},{"k":"add","t":"  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {"},{"k":"add","t":"    fs.mkdirSync(\u0060${i_BOARD_ROOT}/runtime/dispatch\u0060, { recursive: true });"},{"k":"add","t":"    fs.writeFileSync(f_SPEC, f_STALE_SPEC);"},{"k":"add","t":"    const historic = i_seedBatch(fs, { batchId: 'batch-20261101-040000-00c1', status: 'finished' });"},{"k":"add","t":"    fs.writeFileSync(\u0060${i_BOARD_ROOT}/runtime/dispatch/batches/${historic.batchId}/worker-spec.md\u0060, f_STALE_SPEC);"},{"k":"add","t":"  } }));"},{"k":"add","t":"  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });"},{"k":"add","t":"  const created = await agent.run(['batch', 'create', '--json']);"},{"k":"add","t":"  assert.equal(created.code, 0, \u0060batch create 应成功：${created.out} ${created.err}\u0060);"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：历史批次账本与快照保持原样（历史证据不被覆盖）"},{"k":"add","t":"  assert.equal(f.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/dispatch/batches/batch-20261101-040000-00c1/worker-spec.md\u0060), f_STALE_SPEC, '历史批次的规范快照不应被覆盖');"},{"k":"add","t":"  const newBatches = f_batches(f.environment.fs).filter((name) => name !== 'batch-20261101-040000-00c1');"},{"k":"add","t":"  assert.equal(newBatches.length, 1, '创建后应恰新增一份批次账本');"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：runtime 副本刷新为新文案"},{"k":"add","t":"  const runtimeCopy = f.environment.fs.readTextFile(f_SPEC);"},{"k":"add","t":"  assert.ok(!runtimeCopy.includes('docs/agent-team-board'), 'runtime 副本应刷新为新文案');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"25cd3ed","subject":"fix: 批量开发沿用旧执行规范，将新日志写入 docs 旧目录 BUG-20261202-034","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-034/design.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":1,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
