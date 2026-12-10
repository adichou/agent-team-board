## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：8 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：2（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- d046c7f test: 打开看板条目详情时长时间显示加载中 BUG-20261130-003
  - `scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs`（新增文件）：新增用例「SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示」「SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示」；行 +90 −0
    - + // BUG-20261130-003 看板条目详情被同步 Git 查询拖住的黑盒用例：条目工作区记录带收口待复验信息时，
    - + // 详情读取路径在主线程同步执行 Git（复验视图核对目标检出与当前提交）。本单验收（2026-12-02 作答）：
    - + // 不设固定加载秒数，以「Git 查询保持进行中时，不依赖它的请求能在 Git 结束前返回」为准。
    - + // 用例用 litenvi 命令钩子控制 Git：rev-parse 被闸门挡住保持进行中（同步钩子返回 Promise 会立即失败，
    - + // 这正是同步实现的缺陷形态）或注入失败，经直调请求面打真实详情接口断言首屏可用性。
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import liteFs from 'litenvi-node/lite-fs.mjs';
    - + import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
    - + import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
    - + 
    - + // 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下，与 worktree 用例同口径）。
    - + const f_recordFile = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;
    - + 
    - + // 私有：播种一个「收口待复验」条目——工作区记录带 cleanup.verification，工作区目录有效；
    - + // target 取看板目录当前分支，使复验视图按「目标即当前检出」路径核对。
    - + async function f_openReverifyItem(t, overrides = {}) {
    - +   const a = i_item(1, { status: 'in-progress', ...overrides });
    - +   const plain = i_item(2);
    - +   const f = await i_openReqBoard(t, i_boardData({ items: [a, plain], seed(fs) {
    - +     fs.mkdirSync('/mock/wt-detail-load/.git', { recursive: true });
    - +     fs.mkdirSync(`${i_BOARD_ROOT}/runtime/workspaces`, { recursive: true });
    - +   } }));
    - +   const branch = f.environment.git.i_run(['branch', '--show-current']).stdout.trim();
    - +   assert.ok(branch, '前置：看板目录应处于具名分支（lite 基线仓库）');
    - +   liteFs.writeFileSync(f_recordFile(a.id), JSON.stringify({
    - +     itemId: a.id,
    - +     path: '/mock/wt-detail-load',
    - +     branch: `atb/${a.id}`,
    - +     targetBranch: branch,
    - +     baseCommit: 'base0000000000000000000000000000000000000',
    - +     state: 'active',
    - +     cleanup: { target: branch, mergedTip: 'merged000000000000000000000000000000000000', files: [], verification: { at: '2026-12-02T00:00:00.000Z' } },
    - +   }));
    - +   return { f, a, plain, branch };
    - + }
    - + 
    - + // 私有：条目详情直调请求（与详情抽屉同一公开接口）。
    - + const f_detail = (f, id) =>
    - +   f.environment.http.request('GET', `/api/item/${id}?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
    - + 
    - + /** 场景：EXPECT-01 详情首屏不等 Git——工作区收口待复验的条目，在一条 Git 查询保持进行中时打开详情。
    - +  * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 被闸门挡住保持进行中；
    - +  * 【接口】发起 GET 详情请求。
    - +  * 预期：详情照常成功返回并携带条目编号；同场景下无工作区记录条目的详情也照常返回（不被拖慢）。
    - +  * 修复前详情读取内联同步 Git，闸门形态直接失败（红灯登记）。
    - +  * 单号：BUG-20261130-003。 */
    - + test('SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示', async function test_SC_DETAIL_LOAD_01_详情首屏在Git查询保持进行中时照常显示(t) {
    - +   const { f, a, plain } = await f_openReverifyItem(t);
    - +   // 输入：一条 Git 查询保持进行中（rev-parse 闸门不结束；其余 Git 调用回落真实语义）
    - +   let release;
    - +   const gate = new Promise((resolve) => { release = resolve; });
    - +   t.after(() => { release?.(); mgr.command('git').t_onRun(null); });
    - +   mgr.command('git').t_onRun((call, runBuiltin) => {
    - +     if (call.argv[1] === 'rev-parse') return gate.then(() => runBuiltin());
    - +     return undefined;
    - +   });
    - +   // 预期 1：受影响条目详情照常成功返回且携带条目编号（Git 未结束时即返回）
    - +   const res = await f_detail(f, a.id);
    - +   assert.equal(res.status, 200, `Git 查询保持进行中时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）`);
    - +   assert.equal(res.json?.id, a.id, '详情应返回条目编号');
    - +   // 预期 2：同场景下无工作区记录条目的详情照常返回，不被详情读取拖慢
    - +   const plainRes = await f_detail(f, plain.id);
    - +   assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');
    - +   assert.equal(plainRes.json?.id, plain.id, '无工作区记录条目详情应返回其编号');
    - +   release();
    - + });
    - + 
    - + /** 场景：EXPECT-03 异常分支——工作区复验的 Git 查询失败时详情首屏照常可用。
    - +  * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 注入失败；
    - +  * 【接口】发起受影响条目与无记录条目的详情请求。
    - +  * 预期：受影响条目详情照常成功返回并携带条目编号（失败只影响工作区复验信息区）；无记录条目详情照常返回。
    - +  * 修复前复验视图的 Git 失败会让整个详情请求失败（红灯登记）。
    - +  * 单号：BUG-20261130-003。 */
    - + test('SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示', async function test_SC_DETAIL_LOAD_02_Git查询失败时详情首屏照常显示(t) {
    - +   const { f, a, plain } = await f_openReverifyItem(t);
    - +   // 输入：复验视图的 Git 查询注入失败
    - +   mgr.command('git').t_onRun((call) => {
    - +     if (call.argv[1] === 'rev-parse') return { status: 1, stderr: '注入的 Git 查询失败' };
    - +     return undefined;
    - +   });
    - +   t.after(() => mgr.command('git').t_onRun(null));
    - +   // 预期 1：受影响条目详情照常成功返回并携带条目编号
    - +   const res = await f_detail(f, a.id);
    - +   assert.equal(res.status, 200, `Git 查询失败时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）`);
    - +   assert.equal(res.json?.id, a.id, '详情应返回条目编号');
    - +   // 预期 2：无工作区记录条目的详情照常返回
    - +   const plainRes = await f_detail(f, plain.id);
    - +   assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- e4a23bd doc: 打开看板条目详情时长时间显示加载中 BUG-20261130-003
  - `agent-team-board/data/bugs/BUG-20261130-003/README.md`（修改文件）：行 +12 −14
    - + - 状态：accepted（已接受，完善中）
    - + 2026-11-30 在本地看板打开 REQ-20261130-004「支持定时任务立即运行」时，左侧卡片已显示，右侧详情持续显示「加载中…」。直接请求本地服务实测：详情四次耗时 3.9–4.9 秒；后续复测中详情、README 和首页的首字节分别用时 5.11、5.95 和 10.52 秒。
    - + 进程采样多次发现 Node HTTP 主线程在 spawnSync 中等待子进程，同期观察到该进程反复启动 Git。现有记录无法确认复现时该条目是否处于「工作区待复验」状态（2026-12-02 人工作答）：当时该条目正处于多轮认领、人工撤单重排（08:29–10:28 四次退回重排、两次自动转计划），工作区停放/复验状态切换频繁。
    - + 代码核对已定位到一条确定的阻塞路径：条目工作区记录带有收口待复验信息（`cleanup.verification`，BUG-20261129-008 引入）时，每一次条目详情读取都会在主线程同步执行 1–3 次 Git 子进程调用（`f_reverifyView` → `f_targetCheckout` 的 branch --show-current / worktree list / rev-parse HEAD，`spawnSync` 实现）。Git 慢或排队时，详情响应被整体拖住；主线程被同步等待占住期间，README、首页等无关请求也一并排队——与实测的多接口首字节同时变慢吻合。
    - + 1. 准备环境与数据：本地运行看板服务，项目里有一个已认领、工作区记录处于「收口待复验」状态的条目（`runtime/workspaces/<编号>.json` 含 `cleanup.verification`），看板目录在目标分支上有可用检出；同时让一条 Git 查询保持进行中或明显变慢（真实场景对应 Git 锁竞争、网络盘慢等）。
    - + 2. 从真实入口操作：浏览器打开看板，点击该条目卡片，观察右侧详情从「加载中…」到出现内容的时间；或直接请求 `GET /api/item/<编号>` 记录首字节耗时。
    - + 3. 记录出现问题的位置及结果：详情响应等待 Git 完成才返回（实测 3.9–4.9 秒起）；Git 排队期间 README、首页等不依赖该 Git 结果的请求同样被拖到 5–10 秒。
    - + ## 预期行为
    - + 
    - + - **EXPECT-01 详情首屏不等 Git。** 条目工作区处于收口待复验等需要 Git 核对的状态时，点击卡片后详情请求不等待 Git 完成：保持一条 Git 查询进行中（Git 调用被闸门挡住不结束），此时发起详情请求，详情首屏（条目编号、标题、状态、文档页签等基本信息）照常返回并显示；详情读取本身不得执行内联 Git 查询（以 Git 调用账本为独立观测：详情响应完成时账本无新增）。可接受的加载时限按 2026-12-02 人工作答不设固定秒数。
    - + - **EXPECT-02 不依赖 Git 的请求不被阻塞。** Git 查询进行中时，README、首页等不依赖该 Git 结果的请求各自在 Git 结束前返回正确内容，不被详情读取的同步等待拖慢。
    - + - **EXPECT-03 Git 结果与失败的呈现。** 正常分支：工作区复验信息（待复验提示、目标检出提交）在对应 Git 查询完成后呈现，内容与仓库事实一致（mergedTip/targetTip 正确），不因改为异步加载而丢失。异常分支：Git 查询失败（如 rev-parse 失败）时，详情首屏照常显示、其余区块可用（README、首页请求同时成功），失败只影响工作区复验信息区，不得让整个详情请求失败。
    - − - 状态：submitted（待人工接受）
    - − ## 现象
    - − 
    - − 在本地看板打开 REQ-20261130-004「支持定时任务立即运行」时，左侧卡片已显示，右侧详情持续显示「加载中…」。直接请求本地服务，详情四次耗时 3.9–4.9 秒。后续复测中，详情、README 和首页收到首字节分别用时 5.11、5.95 和 10.52 秒。
    - − ## 复现步骤
    - − 1. 打开本地项目看板，进入显示 REQ-20261130-004 的列表。
    - − 2. 点击卡片，观察右侧详情从显示「加载中…」到出现内容的时间。
    - − 3. 在问题发生时分别计时同一条目的详情、README 和首页请求，观察首字节耗时。
    - − ## 预期行为
    - − 点击卡片后，右侧基本信息及时显示。一个请求在等待 Git 时，本地服务仍可响应其他请求。
    - − ## 排查记录
    - − 进程采样多次发现 Node HTTP 主线程在 spawnSync 中等待子进程，同期观察到该进程反复启动 Git。具体 Git 命令及触发入口尚待定位。需区分详情自身等待与被其他请求阻塞，再决定是否将对应查询改为异步，以及是否需要将 Git 查询从详情首屏读取路径移出。
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261130-003/design.md`（修改文件）：行 +21 −12
    - + - 引入来源：BUG-20261129-008（「合回复验失败后 dev 已前进，修复入库仍无法重试复验」）。该单为支持「在当前 dev 上重新复验」，在 `scripts/lib/worktree.mjs` 新增 `f_reverifyView`（提交 6d728727），并把工作区复验视图挂进 `i_worktreeView`；从此凡是工作区记录带 `cleanup.verification` 的条目，每一次条目详情读取都会在主线程同步执行 1–3 次 Git 子进程调用（`f_targetCheckout` 的 `branch --show-current`、`worktree list`、`rev-parse HEAD`，`spawnSync` 实现）。Git 慢或排队时详情响应被整体拖住，主线程被同步等待占住期间 README、首页等无关请求一并排队。登记时的排查（进程采样见 Node 主线程在 spawnSync 中等待、同期反复启动 Git）与该路径吻合。
    - + - 条目详情的读取路径（`core.mjs` 组装 `detail.worktree = i_worktreeView(...)`）里嵌了同步 Git 查询：工作区带收口待复验信息时，`f_reverifyView` 每次都实时核对目标检出目录与当前提交。
    - + - 这些查询用 `liteChildProcess.spawnSync`（生产实现）在 HTTP 主线程内联执行；Git 变慢（锁竞争、慢盘）时详情响应被拖住，主线程被占住后其他请求也排队——与 2026-11-30 实测的详情 3.9–4.9 秒、README/首页 5–10.5 秒首字节一致。
    - + - 复现现场的「当时是否处于待复验状态」已不可考（2026-12-02 人工作答：现有记录无法确认），但代码路径的存在使该症状在任一条目进入收口待复验后必然可复现，无需依赖对当时现场的确证。
    - + 
    - + 方向（实现细节由开发定）：把 Git 核对从详情读取路径移出——详情首屏立即返回基本信息；工作区复验视图改为详情返回后的独立异步加载（或按需触发），Git 失败只影响工作区复验信息区，不影响详情其余部分与无关请求。既有「在当前 dev 上重新复验」入口的行为保持不变（该操作仍显式执行 Git）。
    - + ### 实施记录
    - + 
    - + - `worktree.mjs`：`i_worktreeView` 增加 `{ reverify }` 选项——`reverify: false` 时跳过目标检出核对（同步 Git），以 `targetTipPending: true` 标记待异步补齐，`mergedTip` 是记录字段读取仍随视图下发；默认（省略选项）保持原同步口径，CLI `atb show`、收口重试等场景行为不变。
    - + - `core.mjs`：`i_getItemDetail` 以 `reverify: false` 取工作区视图，详情首屏零内联 Git。
    - + - `server.mjs`：新增只读端点 `GET /api/item/<编号>/worktree`，返回完整工作区视图（含核对）。
    - + - `actions/items.mjs`：新增 `fetchWorktreeView(id)` 动作。
    - + - `app.js`：提示条在 `targetTipPending` 时同步渲染等待态按钮与「正在核对 dev 提交…」提示，抽屉装配后经 `f_loadWtTargetTip` 异步补齐（每条目在途去重；成功并入视图重渲染，失败降级为 `targetTipFailed` 提示「Git 查询失败，复验信息暂不可用」）；「在当前 dev 上重新复验」点击时先等待在途核对再弹确认框，避免空提交信息确认。
    - + - `i18n.js`：新增两句话中英文（「正在核对 dev 提交…」「Git 查询失败，复验信息暂不可用」）。
    - + 
    - + **开源选型（REQ-20260909-015）**：本单为行为修复，不引入新依赖；未使用开源库，不创建 licenses.md。
    - + 
    - + 
    - + - 详情的工作区视图改为异步后，既有依赖「详情同步携带复验信息」的用例需按加载完成后的最终状态断言（Playwright 等待语义不破坏既有交互断言）。
    - + - 详情接口不再内联 Git 后，Git 调用账本在详情响应完成时不应有新增——这是验收的独立观测口径（见 test-cases.md SC-01）。
    - + - 范围仅限详情读取路径；收口、认领、同步等其他 Git 操作入口不在本单范围。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − 
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。

## 本次合回的文件

- `scripts/lib/core.mjs`
- `scripts/lib/worktree.mjs`
- `scripts/server.mjs`
- `scripts/web/actions/items.mjs`
- `scripts/web/app.js`
- `scripts/web/i18n.js`
- `scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs`
- `agent-team-board/data/bugs/BUG-20261130-003/README.md`
- `agent-team-board/data/bugs/BUG-20261130-003/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261130-003","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"e4a23bd","subject":"doc: 打开看板条目详情时长时间显示加载中 BUG-20261130-003","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261130-003/README.md","status":"M","lines":{"added":["- 状态：accepted（已接受，完善中）","2026-11-30 在本地看板打开 REQ-20261130-004「支持定时任务立即运行」时，左侧卡片已显示，右侧详情持续显示「加载中…」。直接请求本地服务实测：详情四次耗时 3.9–4.9 秒；后续复测中详情、README 和首页的首字节分别用时 5.11、5.95 和 10.52 秒。","进程采样多次发现 Node HTTP 主线程在 spawnSync 中等待子进程，同期观察到该进程反复启动 Git。现有记录无法确认复现时该条目是否处于「工作区待复验」状态（2026-12-02 人工作答）：当时该条目正处于多轮认领、人工撤单重排（08:29–10:28 四次退回重排、两次自动转计划），工作区停放/复验状态切换频繁。","代码核对已定位到一条确定的阻塞路径：条目工作区记录带有收口待复验信息（\u0060cleanup.verification\u0060，BUG-20261129-008 引入）时，每一次条目详情读取都会在主线程同步执行 1–3 次 Git 子进程调用（\u0060f_reverifyView\u0060 → \u0060f_targetCheckout\u0060 的 branch --show-current / worktree list / rev-parse HEAD，\u0060spawnSync\u0060 实现）。Git 慢或排队时，详情响应被整体拖住；主线程被同步等待占住期间，README、首页等无关请求也一并排队——与实测的多接口首字节同时变慢吻合。","1. 准备环境与数据：本地运行看板服务，项目里有一个已认领、工作区记录处于「收口待复验」状态的条目（\u0060runtime/workspaces/<编号>.json\u0060 含 \u0060cleanup.verification\u0060），看板目录在目标分支上有可用检出；同时让一条 Git 查询保持进行中或明显变慢（真实场景对应 Git 锁竞争、网络盘慢等）。","2. 从真实入口操作：浏览器打开看板，点击该条目卡片，观察右侧详情从「加载中…」到出现内容的时间；或直接请求 \u0060GET /api/item/<编号>\u0060 记录首字节耗时。","3. 记录出现问题的位置及结果：详情响应等待 Git 完成才返回（实测 3.9–4.9 秒起）；Git 排队期间 README、首页等不依赖该 Git 结果的请求同样被拖到 5–10 秒。","## 预期行为","","- **EXPECT-01 详情首屏不等 Git。** 条目工作区处于收口待复验等需要 Git 核对的状态时，点击卡片后详情请求不等待 Git 完成：保持一条 Git 查询进行中（Git 调用被闸门挡住不结束），此时发起详情请求，详情首屏（条目编号、标题、状态、文档页签等基本信息）照常返回并显示；详情读取本身不得执行内联 Git 查询（以 Git 调用账本为独立观测：详情响应完成时账本无新增）。可接受的加载时限按 2026-12-02 人工作答不设固定秒数。","- **EXPECT-02 不依赖 Git 的请求不被阻塞。** Git 查询进行中时，README、首页等不依赖该 Git 结果的请求各自在 Git 结束前返回正确内容，不被详情读取的同步等待拖慢。","- **EXPECT-03 Git 结果与失败的呈现。** 正常分支：工作区复验信息（待复验提示、目标检出提交）在对应 Git 查询完成后呈现，内容与仓库事实一致（mergedTip/targetTip 正确），不因改为异步加载而丢失。异常分支：Git 查询失败（如 rev-parse 失败）时，详情首屏照常显示、其余区块可用（README、首页请求同时成功），失败只影响工作区复验信息区，不得让整个详情请求失败。"],"removed":["- 状态：submitted（待人工接受）","## 现象","","在本地看板打开 REQ-20261130-004「支持定时任务立即运行」时，左侧卡片已显示，右侧详情持续显示「加载中…」。直接请求本地服务，详情四次耗时 3.9–4.9 秒。后续复测中，详情、README 和首页收到首字节分别用时 5.11、5.95 和 10.52 秒。","## 复现步骤","1. 打开本地项目看板，进入显示 REQ-20261130-004 的列表。","2. 点击卡片，观察右侧详情从显示「加载中…」到出现内容的时间。","3. 在问题发生时分别计时同一条目的详情、README 和首页请求，观察首字节耗时。","## 预期行为","点击卡片后，右侧基本信息及时显示。一个请求在等待 Git 时，本地服务仍可响应其他请求。","## 排查记录","进程采样多次发现 Node HTTP 主线程在 spawnSync 中等待子进程，同期观察到该进程反复启动 Git。具体 Git 命令及触发入口尚待定位。需区分详情自身等待与被其他请求阻塞，再决定是否将对应查询改为异步，以及是否需要将 Git 查询从详情首屏读取路径移出。","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# BUG-20261130-003 打开看板条目详情时长时间显示加载中"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"add","t":"- 状态：accepted（已接受，完善中）"},{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-11-30T08:43:07.737Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"del","t":""},{"k":"ctx","t":"## 问题现象"},{"k":"del","t":"在本地看板打开 REQ-20261130-004「支持定时任务立即运行」时，左侧卡片已显示，右侧详情持续显示「加载中…」。直接请求本地服务，详情四次耗时 3.9–4.9 秒。后续复测中，详情、README 和首页收到首字节分别用时 5.11、5.95 和 10.52 秒。"},{"k":"ctx","t":""},{"k":"del","t":"## 复现步骤"},{"k":"del","t":"1. 打开本地项目看板，进入显示 REQ-20261130-004 的列表。"},{"k":"del","t":"2. 点击卡片，观察右侧详情从显示「加载中…」到出现内容的时间。"},{"k":"del","t":"3. 在问题发生时分别计时同一条目的详情、README 和首页请求，观察首字节耗时。"},{"k":"add","t":"2026-11-30 在本地看板打开 REQ-20261130-004「支持定时任务立即运行」时，左侧卡片已显示，右侧详情持续显示「加载中…」。直接请求本地服务实测：详情四次耗时 3.9–4.9 秒；后续复测中详情、README 和首页的首字节分别用时 5.11、5.95 和 10.52 秒。"},{"k":"ctx","t":""},{"k":"del","t":"## 预期行为"},{"k":"del","t":"点击卡片后，右侧基本信息及时显示。一个请求在等待 Git 时，本地服务仍可响应其他请求。"},{"k":"add","t":"进程采样多次发现 Node HTTP 主线程在 spawnSync 中等待子进程，同期观察到该进程反复启动 Git。现有记录无法确认复现时该条目是否处于「工作区待复验」状态（2026-12-02 人工作答）：当时该条目正处于多轮认领、人工撤单重排（08:29–10:28 四次退回重排、两次自动转计划），工作区停放/复验状态切换频繁。"},{"k":"ctx","t":""},{"k":"del","t":"## 排查记录"},{"k":"del","t":"进程采样多次发现 Node HTTP 主线程在 spawnSync 中等待子进程，同期观察到该进程反复启动 Git。具体 Git 命令及触发入口尚待定位。需区分详情自身等待与被其他请求阻塞，再决定是否将对应查询改为异步，以及是否需要将 Git 查询从详情首屏读取路径移出。"},{"k":"add","t":"代码核对已定位到一条确定的阻塞路径：条目工作区记录带有收口待复验信息（\u0060cleanup.verification\u0060，BUG-20261129-008 引入）时，每一次条目详情读取都会在主线程同步执行 1–3 次 Git 子进程调用（\u0060f_reverifyView\u0060 → \u0060f_targetCheckout\u0060 的 branch --show-current / worktree list / rev-parse HEAD，\u0060spawnSync\u0060 实现）。Git 慢或排队时，详情响应被整体拖住；主线程被同步等待占住期间，README、首页等无关请求也一并排队——与实测的多接口首字节同时变慢吻合。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 准备环境与数据：本地运行看板服务，项目里有一个已认领、工作区记录处于「收口待复验」状态的条目（\u0060runtime/workspaces/<编号>.json\u0060 含 \u0060cleanup.verification\u0060），看板目录在目标分支上有可用检出；同时让一条 Git 查询保持进行中或明显变慢（真实场景对应 Git 锁竞争、网络盘慢等）。"},{"k":"add","t":"2. 从真实入口操作：浏览器打开看板，点击该条目卡片，观察右侧详情从「加载中…」到出现内容的时间；或直接请求 \u0060GET /api/item/<编号>\u0060 记录首字节耗时。"},{"k":"add","t":"3. 记录出现问题的位置及结果：详情响应等待 Git 完成才返回（实测 3.9–4.9 秒起）；Git 排队期间 README、首页等不依赖该 Git 结果的请求同样被拖到 5–10 秒。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"- **EXPECT-01 详情首屏不等 Git。** 条目工作区处于收口待复验等需要 Git 核对的状态时，点击卡片后详情请求不等待 Git 完成：保持一条 Git 查询进行中（Git 调用被闸门挡住不结束），此时发起详情请求，详情首屏（条目编号、标题、状态、文档页签等基本信息）照常返回并显示；详情读取本身不得执行内联 Git 查询（以 Git 调用账本为独立观测：详情响应完成时账本无新增）。可接受的加载时限按 2026-12-02 人工作答不设固定秒数。"},{"k":"add","t":"- **EXPECT-02 不依赖 Git 的请求不被阻塞。** Git 查询进行中时，README、首页等不依赖该 Git 结果的请求各自在 Git 结束前返回正确内容，不被详情读取的同步等待拖慢。"},{"k":"add","t":"- **EXPECT-03 Git 结果与失败的呈现。** 正常分支：工作区复验信息（待复验提示、目标检出提交）在对应 Git 查询完成后呈现，内容与仓库事实一致（mergedTip/targetTip 正确），不因改为异步加载而丢失。异常分支：Git 查询失败（如 rev-parse 失败）时，详情首屏照常显示、其余区块可用（README、首页请求同时成功），失败只影响工作区复验信息区，不得让整个详情请求失败。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261130-003/design.md","status":"M","lines":{"added":["- 引入来源：BUG-20261129-008（「合回复验失败后 dev 已前进，修复入库仍无法重试复验」）。该单为支持「在当前 dev 上重新复验」，在 \u0060scripts/lib/worktree.mjs\u0060 新增 \u0060f_reverifyView\u0060（提交 6d728727），并把工作区复验视图挂进 \u0060i_worktreeView\u0060；从此凡是工作区记录带 \u0060cleanup.verification\u0060 的条目，每一次条目详情读取都会在主线程同步执行 1–3 次 Git 子进程调用（\u0060f_targetCheckout\u0060 的 \u0060branch --show-current\u0060、\u0060worktree list\u0060、\u0060rev-parse HEAD\u0060，\u0060spawnSync\u0060 实现）。Git 慢或排队时详情响应被整体拖住，主线程被同步等待占住期间 README、首页等无关请求一并排队。登记时的排查（进程采样见 Node 主线程在 spawnSync 中等待、同期反复启动 Git）与该路径吻合。","- 条目详情的读取路径（\u0060core.mjs\u0060 组装 \u0060detail.worktree = i_worktreeView(...)\u0060）里嵌了同步 Git 查询：工作区带收口待复验信息时，\u0060f_reverifyView\u0060 每次都实时核对目标检出目录与当前提交。","- 这些查询用 \u0060liteChildProcess.spawnSync\u0060（生产实现）在 HTTP 主线程内联执行；Git 变慢（锁竞争、慢盘）时详情响应被拖住，主线程被占住后其他请求也排队——与 2026-11-30 实测的详情 3.9–4.9 秒、README/首页 5–10.5 秒首字节一致。","- 复现现场的「当时是否处于待复验状态」已不可考（2026-12-02 人工作答：现有记录无法确认），但代码路径的存在使该症状在任一条目进入收口待复验后必然可复现，无需依赖对当时现场的确证。","","方向（实现细节由开发定）：把 Git 核对从详情读取路径移出——详情首屏立即返回基本信息；工作区复验视图改为详情返回后的独立异步加载（或按需触发），Git 失败只影响工作区复验信息区，不影响详情其余部分与无关请求。既有「在当前 dev 上重新复验」入口的行为保持不变（该操作仍显式执行 Git）。","### 实施记录","","- \u0060worktree.mjs\u0060：\u0060i_worktreeView\u0060 增加 \u0060{ reverify }\u0060 选项——\u0060reverify: false\u0060 时跳过目标检出核对（同步 Git），以 \u0060targetTipPending: true\u0060 标记待异步补齐，\u0060mergedTip\u0060 是记录字段读取仍随视图下发；默认（省略选项）保持原同步口径，CLI \u0060atb show\u0060、收口重试等场景行为不变。","- \u0060core.mjs\u0060：\u0060i_getItemDetail\u0060 以 \u0060reverify: false\u0060 取工作区视图，详情首屏零内联 Git。","- \u0060server.mjs\u0060：新增只读端点 \u0060GET /api/item/<编号>/worktree\u0060，返回完整工作区视图（含核对）。","- \u0060actions/items.mjs\u0060：新增 \u0060fetchWorktreeView(id)\u0060 动作。","- \u0060app.js\u0060：提示条在 \u0060targetTipPending\u0060 时同步渲染等待态按钮与「正在核对 dev 提交…」提示，抽屉装配后经 \u0060f_loadWtTargetTip\u0060 异步补齐（每条目在途去重；成功并入视图重渲染，失败降级为 \u0060targetTipFailed\u0060 提示「Git 查询失败，复验信息暂不可用」）；「在当前 dev 上重新复验」点击时先等待在途核对再弹确认框，避免空提交信息确认。","- \u0060i18n.js\u0060：新增两句话中英文（「正在核对 dev 提交…」「Git 查询失败，复验信息暂不可用」）。","","**开源选型（REQ-20260909-015）**：本单为行为修复，不引入新依赖；未使用开源库，不创建 licenses.md。","","","- 详情的工作区视图改为异步后，既有依赖「详情同步携带复验信息」的用例需按加载完成后的最终状态断言（Playwright 等待语义不破坏既有交互断言）。","- 详情接口不再内联 Git 后，Git 调用账本在详情响应完成时不应有新增——这是验收的独立观测口径（见 test-cases.md SC-01）。","- 范围仅限详情读取路径；收口、认领、同步等其他 Git 操作入口不在本单范围。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：BUG-20261129-008（「合回复验失败后 dev 已前进，修复入库仍无法重试复验」）。该单为支持「在当前 dev 上重新复验」，在 \u0060scripts/lib/worktree.mjs\u0060 新增 \u0060f_reverifyView\u0060（提交 6d728727），并把工作区复验视图挂进 \u0060i_worktreeView\u0060；从此凡是工作区记录带 \u0060cleanup.verification\u0060 的条目，每一次条目详情读取都会在主线程同步执行 1–3 次 Git 子进程调用（\u0060f_targetCheckout\u0060 的 \u0060branch --show-current\u0060、\u0060worktree list\u0060、\u0060rev-parse HEAD\u0060，\u0060spawnSync\u0060 实现）。Git 慢或排队时详情响应被整体拖住，主线程被同步等待占住期间 README、首页等无关请求一并排队。登记时的排查（进程采样见 Node 主线程在 spawnSync 中等待、同期反复启动 Git）与该路径吻合。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"- 条目详情的读取路径（\u0060core.mjs\u0060 组装 \u0060detail.worktree = i_worktreeView(...)\u0060）里嵌了同步 Git 查询：工作区带收口待复验信息时，\u0060f_reverifyView\u0060 每次都实时核对目标检出目录与当前提交。"},{"k":"add","t":"- 这些查询用 \u0060liteChildProcess.spawnSync\u0060（生产实现）在 HTTP 主线程内联执行；Git 变慢（锁竞争、慢盘）时详情响应被拖住，主线程被占住后其他请求也排队——与 2026-11-30 实测的详情 3.9–4.9 秒、README/首页 5–10.5 秒首字节一致。"},{"k":"add","t":"- 复现现场的「当时是否处于待复验状态」已不可考（2026-12-02 人工作答：现有记录无法确认），但代码路径的存在使该症状在任一条目进入收口待复验后必然可复现，无需依赖对当时现场的确证。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"方向（实现细节由开发定）：把 Git 核对从详情读取路径移出——详情首屏立即返回基本信息；工作区复验视图改为详情返回后的独立异步加载（或按需触发），Git 失败只影响工作区复验信息区，不影响详情其余部分与无关请求。既有「在当前 dev 上重新复验」入口的行为保持不变（该操作仍显式执行 Git）。"},{"k":"ctx","t":""},{"k":"add","t":"### 实施记录"},{"k":"add","t":""},{"k":"add","t":"- \u0060worktree.mjs\u0060：\u0060i_worktreeView\u0060 增加 \u0060{ reverify }\u0060 选项——\u0060reverify: false\u0060 时跳过目标检出核对（同步 Git），以 \u0060targetTipPending: true\u0060 标记待异步补齐，\u0060mergedTip\u0060 是记录字段读取仍随视图下发；默认（省略选项）保持原同步口径，CLI \u0060atb show\u0060、收口重试等场景行为不变。"},{"k":"add","t":"- \u0060core.mjs\u0060：\u0060i_getItemDetail\u0060 以 \u0060reverify: false\u0060 取工作区视图，详情首屏零内联 Git。"},{"k":"add","t":"- \u0060server.mjs\u0060：新增只读端点 \u0060GET /api/item/<编号>/worktree\u0060，返回完整工作区视图（含核对）。"},{"k":"add","t":"- \u0060actions/items.mjs\u0060：新增 \u0060fetchWorktreeView(id)\u0060 动作。"},{"k":"add","t":"- \u0060app.js\u0060：提示条在 \u0060targetTipPending\u0060 时同步渲染等待态按钮与「正在核对 dev 提交…」提示，抽屉装配后经 \u0060f_loadWtTargetTip\u0060 异步补齐（每条目在途去重；成功并入视图重渲染，失败降级为 \u0060targetTipFailed\u0060 提示「Git 查询失败，复验信息暂不可用」）；「在当前 dev 上重新复验」点击时先等待在途核对再弹确认框，避免空提交信息确认。"},{"k":"add","t":"- \u0060i18n.js\u0060：新增两句话中英文（「正在核对 dev 提交…」「Git 查询失败，复验信息暂不可用」）。"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：本单为行为修复，不引入新依赖；未使用开源库，不创建 licenses.md。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 详情的工作区视图改为异步后，既有依赖「详情同步携带复验信息」的用例需按加载完成后的最终状态断言（Playwright 等待语义不破坏既有交互断言）。"},{"k":"add","t":"- 详情接口不再内联 Git 后，Git 调用账本在详情响应完成时不应有新增——这是验收的独立观测口径（见 test-cases.md SC-01）。"},{"k":"add","t":"- 范围仅限详情读取路径；收口、认领、同步等其他 Git 操作入口不在本单范围。"}]}]}}],"entryFields":[]},{"short":"d046c7f","subject":"test: 打开看板条目详情时长时间显示加载中 BUG-20261130-003","config":[],"tests":[{"path":"scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs","status":"A","added":["SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示","SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["// BUG-20261130-003 看板条目详情被同步 Git 查询拖住的黑盒用例：条目工作区记录带收口待复验信息时，","// 详情读取路径在主线程同步执行 Git（复验视图核对目标检出与当前提交）。本单验收（2026-12-02 作答）：","// 不设固定加载秒数，以「Git 查询保持进行中时，不依赖它的请求能在 Git 结束前返回」为准。","// 用例用 litenvi 命令钩子控制 Git：rev-parse 被闸门挡住保持进行中（同步钩子返回 Promise 会立即失败，","// 这正是同步实现的缺陷形态）或注入失败，经直调请求面打真实详情接口断言首屏可用性。","import assert from 'node:assert/strict';","import { test } from 'node:test';","import liteFs from 'litenvi-node/lite-fs.mjs';","import mgr from 'litenvi-node/lite-cmd-mgr.mjs';","import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';","","// 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下，与 worktree 用例同口径）。","const f_recordFile = (id) => \u0060${i_BOARD_ROOT}/runtime/workspaces/${id}.json\u0060;","","// 私有：播种一个「收口待复验」条目——工作区记录带 cleanup.verification，工作区目录有效；","// target 取看板目录当前分支，使复验视图按「目标即当前检出」路径核对。","async function f_openReverifyItem(t, overrides = {}) {","  const a = i_item(1, { status: 'in-progress', ...overrides });","  const plain = i_item(2);","  const f = await i_openReqBoard(t, i_boardData({ items: [a, plain], seed(fs) {","    fs.mkdirSync('/mock/wt-detail-load/.git', { recursive: true });","    fs.mkdirSync(\u0060${i_BOARD_ROOT}/runtime/workspaces\u0060, { recursive: true });","  } }));","  const branch = f.environment.git.i_run(['branch', '--show-current']).stdout.trim();","  assert.ok(branch, '前置：看板目录应处于具名分支（lite 基线仓库）');","  liteFs.writeFileSync(f_recordFile(a.id), JSON.stringify({","    itemId: a.id,","    path: '/mock/wt-detail-load',","    branch: \u0060atb/${a.id}\u0060,","    targetBranch: branch,","    baseCommit: 'base0000000000000000000000000000000000000',","    state: 'active',","    cleanup: { target: branch, mergedTip: 'merged000000000000000000000000000000000000', files: [], verification: { at: '2026-12-02T00:00:00.000Z' } },","  }));","  return { f, a, plain, branch };","}","","// 私有：条目详情直调请求（与详情抽屉同一公开接口）。","const f_detail = (f, id) =>","  f.environment.http.request('GET', \u0060/api/item/${id}?project=${encodeURIComponent(i_PROJECT_ROOT)}\u0060);","","/** 场景：EXPECT-01 详情首屏不等 Git——工作区收口待复验的条目，在一条 Git 查询保持进行中时打开详情。"," * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 被闸门挡住保持进行中；"," * 【接口】发起 GET 详情请求。"," * 预期：详情照常成功返回并携带条目编号；同场景下无工作区记录条目的详情也照常返回（不被拖慢）。"," * 修复前详情读取内联同步 Git，闸门形态直接失败（红灯登记）。"," * 单号：BUG-20261130-003。 */","test('SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示', async function test_SC_DETAIL_LOAD_01_详情首屏在Git查询保持进行中时照常显示(t) {","  const { f, a, plain } = await f_openReverifyItem(t);","  // 输入：一条 Git 查询保持进行中（rev-parse 闸门不结束；其余 Git 调用回落真实语义）","  let release;","  const gate = new Promise((resolve) => { release = resolve; });","  t.after(() => { release?.(); mgr.command('git').t_onRun(null); });","  mgr.command('git').t_onRun((call, runBuiltin) => {","    if (call.argv[1] === 'rev-parse') return gate.then(() => runBuiltin());","    return undefined;","  });","  // 预期 1：受影响条目详情照常成功返回且携带条目编号（Git 未结束时即返回）","  const res = await f_detail(f, a.id);","  assert.equal(res.status, 200, \u0060Git 查询保持进行中时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）\u0060);","  assert.equal(res.json?.id, a.id, '详情应返回条目编号');","  // 预期 2：同场景下无工作区记录条目的详情照常返回，不被详情读取拖慢","  const plainRes = await f_detail(f, plain.id);","  assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');","  assert.equal(plainRes.json?.id, plain.id, '无工作区记录条目详情应返回其编号');","  release();","});","","/** 场景：EXPECT-03 异常分支——工作区复验的 Git 查询失败时详情首屏照常可用。"," * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 注入失败；"," * 【接口】发起受影响条目与无记录条目的详情请求。"," * 预期：受影响条目详情照常成功返回并携带条目编号（失败只影响工作区复验信息区）；无记录条目详情照常返回。"," * 修复前复验视图的 Git 失败会让整个详情请求失败（红灯登记）。"," * 单号：BUG-20261130-003。 */","test('SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示', async function test_SC_DETAIL_LOAD_02_Git查询失败时详情首屏照常显示(t) {","  const { f, a, plain } = await f_openReverifyItem(t);","  // 输入：复验视图的 Git 查询注入失败","  mgr.command('git').t_onRun((call) => {","    if (call.argv[1] === 'rev-parse') return { status: 1, stderr: '注入的 Git 查询失败' };","    return undefined;","  });","  t.after(() => mgr.command('git').t_onRun(null));","  // 预期 1：受影响条目详情照常成功返回并携带条目编号","  const res = await f_detail(f, a.id);","  assert.equal(res.status, 200, \u0060Git 查询失败时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）\u0060);","  assert.equal(res.json?.id, a.id, '详情应返回条目编号');","  // 预期 2：无工作区记录条目的详情照常返回","  const plainRes = await f_detail(f, plain.id);","  assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"// BUG-20261130-003 看板条目详情被同步 Git 查询拖住的黑盒用例：条目工作区记录带收口待复验信息时，"},{"k":"add","t":"// 详情读取路径在主线程同步执行 Git（复验视图核对目标检出与当前提交）。本单验收（2026-12-02 作答）："},{"k":"add","t":"// 不设固定加载秒数，以「Git 查询保持进行中时，不依赖它的请求能在 Git 结束前返回」为准。"},{"k":"add","t":"// 用例用 litenvi 命令钩子控制 Git：rev-parse 被闸门挡住保持进行中（同步钩子返回 Promise 会立即失败，"},{"k":"add","t":"// 这正是同步实现的缺陷形态）或注入失败，经直调请求面打真实详情接口断言首屏可用性。"},{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import liteFs from 'litenvi-node/lite-fs.mjs';"},{"k":"add","t":"import mgr from 'litenvi-node/lite-cmd-mgr.mjs';"},{"k":"add","t":"import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":""},{"k":"add","t":"// 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下，与 worktree 用例同口径）。"},{"k":"add","t":"const f_recordFile = (id) => \u0060${i_BOARD_ROOT}/runtime/workspaces/${id}.json\u0060;"},{"k":"add","t":""},{"k":"add","t":"// 私有：播种一个「收口待复验」条目——工作区记录带 cleanup.verification，工作区目录有效；"},{"k":"add","t":"// target 取看板目录当前分支，使复验视图按「目标即当前检出」路径核对。"},{"k":"add","t":"async function f_openReverifyItem(t, overrides = {}) {"},{"k":"add","t":"  const a = i_item(1, { status: 'in-progress', ...overrides });"},{"k":"add","t":"  const plain = i_item(2);"},{"k":"add","t":"  const f = await i_openReqBoard(t, i_boardData({ items: [a, plain], seed(fs) {"},{"k":"add","t":"    fs.mkdirSync('/mock/wt-detail-load/.git', { recursive: true });"},{"k":"add","t":"    fs.mkdirSync(\u0060${i_BOARD_ROOT}/runtime/workspaces\u0060, { recursive: true });"},{"k":"add","t":"  } }));"},{"k":"add","t":"  const branch = f.environment.git.i_run(['branch', '--show-current']).stdout.trim();"},{"k":"add","t":"  assert.ok(branch, '前置：看板目录应处于具名分支（lite 基线仓库）');"},{"k":"add","t":"  liteFs.writeFileSync(f_recordFile(a.id), JSON.stringify({"},{"k":"add","t":"    itemId: a.id,"},{"k":"add","t":"    path: '/mock/wt-detail-load',"},{"k":"add","t":"    branch: \u0060atb/${a.id}\u0060,"},{"k":"add","t":"    targetBranch: branch,"},{"k":"add","t":"    baseCommit: 'base0000000000000000000000000000000000000',"},{"k":"add","t":"    state: 'active',"},{"k":"add","t":"    cleanup: { target: branch, mergedTip: 'merged000000000000000000000000000000000000', files: [], verification: { at: '2026-12-02T00:00:00.000Z' } },"},{"k":"add","t":"  }));"},{"k":"add","t":"  return { f, a, plain, branch };"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"// 私有：条目详情直调请求（与详情抽屉同一公开接口）。"},{"k":"add","t":"const f_detail = (f, id) =>"},{"k":"add","t":"  f.environment.http.request('GET', \u0060/api/item/${id}?project=${encodeURIComponent(i_PROJECT_ROOT)}\u0060);"},{"k":"add","t":""},{"k":"add","t":"/** 场景：EXPECT-01 详情首屏不等 Git——工作区收口待复验的条目，在一条 Git 查询保持进行中时打开详情。"},{"k":"add","t":" * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 被闸门挡住保持进行中；"},{"k":"add","t":" * 【接口】发起 GET 详情请求。"},{"k":"add","t":" * 预期：详情照常成功返回并携带条目编号；同场景下无工作区记录条目的详情也照常返回（不被拖慢）。"},{"k":"add","t":" * 修复前详情读取内联同步 Git，闸门形态直接失败（红灯登记）。"},{"k":"add","t":" * 单号：BUG-20261130-003。 */"},{"k":"add","t":"test('SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示', async function test_SC_DETAIL_LOAD_01_详情首屏在Git查询保持进行中时照常显示(t) {"},{"k":"add","t":"  const { f, a, plain } = await f_openReverifyItem(t);"},{"k":"add","t":"  // 输入：一条 Git 查询保持进行中（rev-parse 闸门不结束；其余 Git 调用回落真实语义）"},{"k":"add","t":"  let release;"},{"k":"add","t":"  const gate = new Promise((resolve) => { release = resolve; });"},{"k":"add","t":"  t.after(() => { release?.(); mgr.command('git').t_onRun(null); });"},{"k":"add","t":"  mgr.command('git').t_onRun((call, runBuiltin) => {"},{"k":"add","t":"    if (call.argv[1] === 'rev-parse') return gate.then(() => runBuiltin());"},{"k":"add","t":"    return undefined;"},{"k":"add","t":"  });"},{"k":"add","t":"  // 预期 1：受影响条目详情照常成功返回且携带条目编号（Git 未结束时即返回）"},{"k":"add","t":"  const res = await f_detail(f, a.id);"},{"k":"add","t":"  assert.equal(res.status, 200, \u0060Git 查询保持进行中时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）\u0060);"},{"k":"add","t":"  assert.equal(res.json?.id, a.id, '详情应返回条目编号');"},{"k":"add","t":"  // 预期 2：同场景下无工作区记录条目的详情照常返回，不被详情读取拖慢"},{"k":"add","t":"  const plainRes = await f_detail(f, plain.id);"},{"k":"add","t":"  assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');"},{"k":"add","t":"  assert.equal(plainRes.json?.id, plain.id, '无工作区记录条目详情应返回其编号');"},{"k":"add","t":"  release();"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/** 场景：EXPECT-03 异常分支——工作区复验的 Git 查询失败时详情首屏照常可用。"},{"k":"add","t":" * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 注入失败；"},{"k":"add","t":" * 【接口】发起受影响条目与无记录条目的详情请求。"},{"k":"add","t":" * 预期：受影响条目详情照常成功返回并携带条目编号（失败只影响工作区复验信息区）；无记录条目详情照常返回。"},{"k":"add","t":" * 修复前复验视图的 Git 失败会让整个详情请求失败（红灯登记）。"},{"k":"add","t":" * 单号：BUG-20261130-003。 */"},{"k":"add","t":"test('SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示', async function test_SC_DETAIL_LOAD_02_Git查询失败时详情首屏照常显示(t) {"},{"k":"add","t":"  const { f, a, plain } = await f_openReverifyItem(t);"},{"k":"add","t":"  // 输入：复验视图的 Git 查询注入失败"},{"k":"add","t":"  mgr.command('git').t_onRun((call) => {"},{"k":"add","t":"    if (call.argv[1] === 'rev-parse') return { status: 1, stderr: '注入的 Git 查询失败' };"},{"k":"add","t":"    return undefined;"},{"k":"add","t":"  });"},{"k":"add","t":"  t.after(() => mgr.command('git').t_onRun(null));"},{"k":"add","t":"  // 预期 1：受影响条目详情照常成功返回并携带条目编号"},{"k":"add","t":"  const res = await f_detail(f, a.id);"},{"k":"add","t":"  assert.equal(res.status, 200, \u0060Git 查询失败时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）\u0060);"},{"k":"add","t":"  assert.equal(res.json?.id, a.id, '详情应返回条目编号');"},{"k":"add","t":"  // 预期 2：无工作区记录条目的详情照常返回"},{"k":"add","t":"  const plainRes = await f_detail(f, plain.id);"},{"k":"add","t":"  assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"f91f09d","subject":"fix: 打开看板条目详情时长时间显示加载中 BUG-20261130-003","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261130-003/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261130-003/design.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":2,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
