## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：2（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- c747272 test: 看板页面开着时服务 CPU 占满一个核、所有接口排队 20 秒以上：列表接口对每个条目都重读整份确认账本 BUG-20261202-002
  - `scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs`（新增文件）：新增用例「SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全」「SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致」；行 +120 −0
    - + // BUG-20261202-002：看板列表接口对每个条目都重读整份确认账本，请求耗时随「条目数 × 账本大小」
    - + // 增长。本文件从公开接口 GET /api/board 验证：一次请求内账本至多读一次；徽标内容不变；
    - + // 账本读不到时整份列表照常返回。
    - + // 观测手段：lite-fs 故障规则的 matches 谓词对卷内每次 readFileSync 都会被询问目标路径，
    - + // 用它做「只计数、不拦截」的读取计数器（控制的是文件系统边界，不碰业务函数）。
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import liteFs from 'litenvi-node/lite-fs.mjs';
    - + import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
    - + 
    - + const f_NOW = '2026-10-01T08:00:00.000Z';
    - + const f_LEDGER = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
    - + const f_IDS = ['REQ-20261001-001', 'REQ-20261001-002', 'REQ-20261001-003'];
    - + const f_REASON = '等待方案确认';
    - + 
    - + // 播种：三个已接受条目，每个都在账本里有一条「待人工确认分析」记录
    - + const f_seedWaitingConfirms = (fs) => {
    - +   const items = {};
    - +   for (const id of f_IDS) {
    - +     items[id] = {
    - +       state: 'waiting', round: 1, kind: 'analyze', blockType: 'analysis', itemId: id,
    - +       title: `需求 ${id.slice(-3)}`, runId: `run-${id}`, owner: null, declaredAt: f_NOW,
    - +       declaredBy: '分析代理', reason: f_REASON, questions: [], events: [{ at: f_NOW, kind: 'declared', by: '分析代理', note: f_REASON }],
    - +     };
    - +   }
    - +   fs.writeFileSync(f_LEDGER, JSON.stringify({ version: 1, items, archived: {} }));
    - + };
    - + 
    - + const f_openBoardWithConfirms = t => i_openBoard(t, i_boardData({
    - +   items: f_IDS.map((id, index) => i_item(index + 1, { id, status: 'accepted' })),
    - +   seed: f_seedWaitingConfirms,
    - + }));
    - + 
    - + // 页面离开看板（停掉 2 秒轮询），保证随后读取账本的只有本用例发出的那一次请求
    - + async function f_leaveBoardPage(f) {
    - +   const origin = await f.page.evaluate(() => location.origin);
    - +   await f.page.goto(`${origin}/api/health`);
    - + }
    - + 
    - + // 期望徽标：与账本记录逐字段对应
    - + const f_expectedConfirm = id => ({
    - +   state: 'waiting', kind: 'analyze', blockType: 'analysis', reason: f_REASON, declaredAt: f_NOW, runId: `run-${id}`,
    - + });
    - + 
    - + // 列表里带徽标的条目编号（按编号排序，便于比较）
    - + const f_board = async (f) => {
    - +   const res = await f.environment.http.request('GET', '/api/board');
    - +   assert.equal(res.status, 200, `列表接口应返回 200（实际 ${res.status}：${JSON.stringify(res.json).slice(0, 300)}）`);
    - +   return res.json;
    - + };
    - + 
    - + /**
    - +  * 场景：账本里 3 个条目都待人工确认时，一次 GET /api/board 请求内账本文件只被读取 1 次。
    - +  * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【接口】页面离开看板后直接请求
    - +  * GET /api/board 一次；【文件】lite-fs 读取计数器只统计 confirms.json 的 readFileSync。
    - +  * 预期：响应里 3 个条目都带徽标且内容与账本一致（基线）；计数器恰为 1。
    - +  * 单号：BUG-20261202-002（EXPECT-01、EXPECT-02）。
    - +  */
    - + test('SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全', async function testBoardReadsConfirmLedgerOncePerRequest(t) {
    - +   const f = await f_openBoardWithConfirms(t);
    - +   await f_leaveBoardPage(f);
    - +   // 输入：挂上「只计数不拦截」的读取计数器
    - +   let ledgerReads = 0;
    - +   const removeCounter = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => { if (target === f_LEDGER) ledgerReads += 1; return false; } });
    - +   t.after(removeCounter);
    - +   // 操作：直接请求一次列表接口
    - +   const body = await f_board(f);
    - +   // 预期 1：徽标内容与账本一致（修复不得改变）
    - +   const byId = new Map(body.items.map(it => [it.id, it]));
    - +   assert.deepEqual([...byId.keys()].sort(), [...f_IDS].sort(), `列表应恰含播种的 3 个条目（实际：${JSON.stringify([...byId.keys()])}）`);
    - +   for (const id of f_IDS) {
    - +     assert.deepEqual(byId.get(id).confirm, f_expectedConfirm(id), `条目 ${id} 的待确认徽标应与账本记录一致`);
    - +   }
    - +   // 预期 2：这一次请求里账本只读了一次（现状：每个条目读一次，共 3 次）
    - +   assert.equal(ledgerReads, 1, `一次 /api/board 请求应只读取账本 1 次（实际 ${ledgerReads} 次；读取次数随条目数增长会让请求耗时成倍增加）`);
    - + });
    - + 
    - + /**
    - +  * 场景：账本第一次读取失败（模拟文件暂时读不到）时，列表接口照常返回，且不会出现「部分条目有
    - +  * 徽标、部分没有」的不一致结果。
    - +  * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【文件】lite-fs 故障：账本的第一次
    - +  * readFileSync 报 EACCES，之后恢复正常；【接口】直接请求 GET /api/board 一次。
    - +  * 预期：200；3 个条目都在、不带徽标（读不到账本按既有口径视为无记录）；条目自身字段完整；
    - +  * 账本文件内容未被改动；移除故障后的下一次请求 3 个徽标全部恢复。
    - +  * 单号：BUG-20261202-002（EXPECT-03、EXPECT-01）。
    - +  */
    - + test('SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致', async function testBoardToleratesSingleLedgerReadFailure(t) {
    - +   const f = await f_openBoardWithConfirms(t);
    - +   await f_leaveBoardPage(f);
    - +   const ledgerBefore = f.environment.fs.readTextFile(f_LEDGER);
    - +   const itemBefore = (await f_board(f)).items.find(it => it.id === f_IDS[1]);
    - +   // 输入：账本第一次读取失败，其后恢复
    - +   let failedOnce = false;
    - +   const removeFault = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => {
    - +     if (target !== f_LEDGER || failedOnce) return false;
    - +     failedOnce = true;
    - +     return true;
    - +   } });
    - +   t.after(removeFault);
    - +   // 操作：直接请求一次列表接口
    - +   const body = await f_board(f);
    - +   removeFault();
    - +   // 预期 1：读失败被消费（否则下面的「无徽标」结论不成立）
    - +   assert.equal(failedOnce, true, '装配自检：账本的第一次读取应命中故障');
    - +   // 预期 2：3 个条目都在、都不带徽标（现状：第 1 个条目读失败无徽标，后 2 个读到 → 徽标不一致）
    - +   const withConfirm = body.items.filter(it => it.confirm !== undefined).map(it => it.id).sort();
    - +   assert.deepEqual(withConfirm, [], `账本读不到时不应有部分条目带徽标（实际带徽标：${JSON.stringify(withConfirm)}）`);
    - +   assert.deepEqual(body.items.map(it => it.id).sort(), [...f_IDS].sort(), '账本读不到时列表仍应包含全部条目');
    - +   const itemAfter = body.items.find(it => it.id === f_IDS[1]);
    - +   const { confirm: _omitBefore, ...restBefore } = itemBefore;
    - +   const { confirm: _omitAfter, ...restAfter } = itemAfter;
    - +   assert.deepEqual(restAfter, restBefore, '账本读不到时条目自身字段应与正常请求一致');
    - +   // 预期 3：读失败不改动账本
    - +   assert.equal(f.environment.fs.readTextFile(f_LEDGER), ledgerBefore, '列表接口只读，账本内容不得被改动');
    - +   // 预期 4：故障移除后下一次请求徽标全部恢复
    - +   const recovered = await f_board(f);
    - +   for (const it of recovered.items) {
    - +     assert.deepEqual(it.confirm, f_expectedConfirm(it.id), `故障移除后条目 ${it.id} 的徽标应恢复`);
    - +   }
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 4e5cc85 doc: 看板页面开着时服务 CPU 占满一个核、所有接口排队 20 秒以上：列表接口对每个条目都重读整份确认账本 BUG-20261202-002
  - `agent-team-board/data/bugs/BUG-20261202-002/README.md`（修改文件）：行 +37 −6
    - + > 分析修订（2026-12-02，AI 分析）：对照代码后，把登记时的「期望行为」整理成带编号的清单（见文末「预期行为」），改了两处：① 原 EXPECT-02「两次耗时接近、都在几十毫秒量级」是人工目测口径，自动化用例无法稳定断言耗时，改为断言它的直接原因「一次列表请求内账本至多读一次」（耗时的目测核对仍保留在 EXPECT-03，不进自动化用例）；② 新增 EXPECT-04（账本读失败时的异常流程），因为「只读一次」会让读失败的影响范围从「个别条目」变成「整份列表没有徽标」，需要写明这是预期结果。
    - + 
    - + ## 预期行为
    - + 先说修复后要达到的结果（EXPECT-01、EXPECT-02），再说整体效果（EXPECT-03），最后说异常流程（EXPECT-04）。每项都按「前置环境 → 操作 → 预期结果」书写；用例文档按同一编号逐项对应。
    - + ### EXPECT-01 待确认徽标不变
    - + - 前置环境：确认账本里有处于「待确认」（waiting 或已确认续跑 confirmed）状态的条目。
    - + - 操作：打开看板页面，或直接请求列表接口 `GET /api/board`。
    - + - 预期结果：这些条目照常带「待确认」徽标，徽标内容与修复前一致：`state`（状态）、`kind`（AI 开发 / AI 分析）、`blockType`（待人工确认提交 / 待人工确认分析）、`reason`（原因）、`declaredAt`（声明时间）、`runId`（运行号）六个字段逐项等于账本记录；账本里没有活动记录的条目不带徽标；人工处理后徽标按原规则消失。列表接口只读，不改动账本。
    - + 
    - + ### EXPECT-02 一次列表请求内账本至多读一次
    - + 
    - + - 前置环境：任意条目数（用例用 3 个条目、每个条目账本里都有一条待确认记录），账本文件 `runtime/confirms/confirms.json` 存在且可读。
    - + - 操作：请求一次 `GET /api/board`。
    - + - 预期结果：处理这一次请求期间，账本文件只被完整读取 1 次，不随条目数增加（现状是每个条目读 1 次，3 个条目读 3 次）。条目本身的列表内容与 EXPECT-01 一致。说明：这一条是 EXPECT-03 的直接原因，也是自动化用例的判定依据；只给「按编号取记录」的函数加缓存、但循环里仍逐条目去取的改法，不满足这一条（见文末「分析补充，待人工确认」第 1 点）。
    - + 
    - + ### EXPECT-03 页面开着时服务不再被占满
    - + 
    - + - 前置环境：本仓库数据规模（约 650 个条目、账本约 750 KB），一个看板页面持续打开。
    - + - 操作：观察 1 分钟；期间执行 `curl -s -o /dev/null -w '%{time_total}\n' http://127.0.0.1:8888/api/health`。
    - + - 预期结果：服务进程 CPU 明显低于一个核（`ps -o %cpu,time -p <pid>`）；`/api/health` 在 1 秒内返回 200；`/api/board` 单次耗时从秒级降到几十毫秒量级，条目从约 100 个涨到约 600 个时耗时不会成倍增长。这一项是人工目测核对，不进自动化用例（耗时数字随机器和负载波动，无法稳定断言）；自动化只验证它的直接原因 EXPECT-02。
    - + 
    - + ### EXPECT-04 账本读失败时不出现「部分条目有徽标」
    - + 
    - + - 前置环境：同 EXPECT-02；账本文件某一次读取失败（例如被临时占用、权限不足）。
    - + - 操作：请求一次 `GET /api/board`。
    - + - 预期结果：接口照常返回 200，全部条目都在、条目自身字段与正常请求一致；因为这一次只读一次账本且读失败，所以所有条目都不带徽标（沿用既有口径：账本读不到按「无记录」处理，不报错）；不会出现一部分条目有徽标、一部分没有。账本内容不被改动。读取恢复后的下一次请求，徽标全部恢复到 EXPECT-01 的结果。
    - + 
    - + - 与 REQ-20261201-012（去掉批次机制）的关系：012 改的是派发队列与批次相关界面，本单只改列表接口里挂徽标的一段循环，两边没有共用行为，没有口径冲突。
    - + ## 分析补充，待人工确认
    - + 
    - + 以下是分析阶段补充、登记人没有明确确认过的细节：
    - + 
    - + 1. 验收口径定为「一次 `/api/board` 请求内账本文件至多读 1 次」。这意味着设计文档里的「可选加固：给按编号取值的函数加缓存」不能单独作为修复方案（缓存未命中那一次仍会逐条目去读），只能作为方案 1 之上的附加项。如果希望只做缓存也算修好，需要把 EXPECT-02 和 SC-BUG-20261202-002-01 改写成别的判定方式。
    - + 2. EXPECT-04 把「账本读失败 → 整份列表都没有徽标」写成了预期结果。它的前提是账本读取失败本来就按「无记录」静默处理（现状如此）；是否要在读失败时给页面一个提示，本单没有要求，属于另一个话题。
    - + 3. 自动化用例用「3 个条目」代表「多个条目」，没有按真实规模（650 个条目、750 KB 账本）搭场景；真实规模的耗时只保留在 EXPECT-03 的人工核对里。
    - + 
    - + 不涉及界面改动。本单只影响服务端 `/api/board` 的处理耗时，看板页面没有新增或调整的元素，因此不建 ui-demo.html。
    - − ## 期望行为
    - − 先说修复后要达到的结果，再说哪些行为不能变。每项写明：前置环境 → 操作 → 预期结果。
    - − - **EXPECT-01 待确认徽标不变**：前置：账本里有处于「待确认」状态的条目。操作：打开看板页面。预期：这些条目的卡片照常显示「待确认」徽标，徽标内容（类型、原因、声明时间）与修复前一致；人工处理后徽标按原规则消失。
    - − - **EXPECT-02 列表接口耗时不随条目数成倍增长**：前置：账本约 750 KB。操作：分别在条目约 100 个和约 600 个时请求 `/api/board`。预期：两次的服务端处理耗时接近，都在几十毫秒量级。
    - − - **EXPECT-03 页面开着时服务不再被占满**：前置：一个看板页面持续打开。操作：观察 1 分钟。预期：服务进程 CPU 明显低于一个核，`/api/health` 在 1 秒内返回。
    - − 不涉及界面改动。本单只影响服务端 `/api/board` 的处理耗时，看板页面没有新增或调整的元素。
  - `agent-team-board/data/bugs/BUG-20261202-002/design.md`（修改文件）：行 +13 −0
    - + > 分析阶段补充（2026-12-02）：验收口径是「一次 `/api/board` 请求内账本文件至多读 1 次」，由用例 `scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs` 验证。因此第 2 点的缓存不能单独作为修复（缓存未命中那一次仍逐条目读取，用例仍红），只能作为第 1 点之上的附加项；是否纳入本单仍待人工确认（见 README「分析补充，待人工确认」）。
    - + 
    - + ## 实施记录（2026-12-02）
    - + 
    - + - **改动范围**：只有 `scripts/server.mjs` 三处。① 从 `confirm-states.mjs` 增加导入 `i_readConfirms`；② `/api/board` 处理器在遍历条目之前调用一次 `i_readConfirms(dataDir)`，与同一段里 `holds` 的读法对齐；③ 循环内把 `i_confirmOf(dataDir, it.id)` 换成 `confirms.items[it.id] || null`。徽标的六个字段和「waiting 或 confirmed 才显示」的判定条件原样未动。
    - + - **「可选加固：按编号取值加缓存」没有纳入**，原因有三：验收口径「一次请求内账本至多读 1 次」靠循环外读一次已经满足；这种缓存是跨进程的（命令行 `atb` 写账本、看板服务读账本），按文件修改时间判断有读到旧数据的风险；分析文档也写明它是否纳入还待人工确认。需要的话另行处理。
    - + - **其余调用点核对**：`i_confirmOf` 的其他调用（`core.mjs` 里状态流转前的守卫、`confirm-store.mjs` 里的单条目操作、服务端按单个条目查询的接口）都是对单个条目使用，不在循环里，没有同样的放大。
    - + - **验证**：
    - +   - 本单 2 例由红转绿。读取次数 3 → 1；账本读失败一次时带徽标的条目 2 个 → 0 个，恢复后 3 个徽标全部回来。
    - +   - lint：`scripts/server.mjs` 与本单测试文件 0 错误 0 警告。
    - +   - 关联回归：`confirms`、`confirm-project-isolation`、`requirements-list`、`site-poll-badge`、`board-isolation-bug-20261117-001`、`hold-panel-isolation`、`requirements-holds` 共 7 个文件 67 例，66 例通过。唯一失败的是 `confirms.test.mjs` 的 SC-CONFIRM-11「六十秒超时释放忙态」。做了对照：在同一工作区把 `server.mjs` 换回修复前的版本再跑这一条，失败信息完全相同，所以它是 dev 上既有的红灯，不是本单引入；BUG-20261127-004 的文档里从 11 月 27 日起就记录了它「原因尚未排查」。
    - + - **EXPECT-03（真实规模下的 CPU 与接口耗时）**：自动化不覆盖，实测结果写在 test-report.md。
    - + 

## 本次合回的文件

- `scripts/server.mjs`
- `scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs`
- `agent-team-board/data/bugs/BUG-20261202-002/README.md`
- `agent-team-board/data/bugs/BUG-20261202-002/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261202-002","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"4e5cc85","subject":"doc: 看板页面开着时服务 CPU 占满一个核、所有接口排队 20 秒以上：列表接口对每个条目都重读整份确认账本 BUG-20261202-002","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-002/README.md","status":"M","lines":{"added":["> 分析修订（2026-12-02，AI 分析）：对照代码后，把登记时的「期望行为」整理成带编号的清单（见文末「预期行为」），改了两处：① 原 EXPECT-02「两次耗时接近、都在几十毫秒量级」是人工目测口径，自动化用例无法稳定断言耗时，改为断言它的直接原因「一次列表请求内账本至多读一次」（耗时的目测核对仍保留在 EXPECT-03，不进自动化用例）；② 新增 EXPECT-04（账本读失败时的异常流程），因为「只读一次」会让读失败的影响范围从「个别条目」变成「整份列表没有徽标」，需要写明这是预期结果。","","## 预期行为","先说修复后要达到的结果（EXPECT-01、EXPECT-02），再说整体效果（EXPECT-03），最后说异常流程（EXPECT-04）。每项都按「前置环境 → 操作 → 预期结果」书写；用例文档按同一编号逐项对应。","### EXPECT-01 待确认徽标不变","- 前置环境：确认账本里有处于「待确认」（waiting 或已确认续跑 confirmed）状态的条目。","- 操作：打开看板页面，或直接请求列表接口 \u0060GET /api/board\u0060。","- 预期结果：这些条目照常带「待确认」徽标，徽标内容与修复前一致：\u0060state\u0060（状态）、\u0060kind\u0060（AI 开发 / AI 分析）、\u0060blockType\u0060（待人工确认提交 / 待人工确认分析）、\u0060reason\u0060（原因）、\u0060declaredAt\u0060（声明时间）、\u0060runId\u0060（运行号）六个字段逐项等于账本记录；账本里没有活动记录的条目不带徽标；人工处理后徽标按原规则消失。列表接口只读，不改动账本。","","### EXPECT-02 一次列表请求内账本至多读一次","","- 前置环境：任意条目数（用例用 3 个条目、每个条目账本里都有一条待确认记录），账本文件 \u0060runtime/confirms/confirms.json\u0060 存在且可读。","- 操作：请求一次 \u0060GET /api/board\u0060。","- 预期结果：处理这一次请求期间，账本文件只被完整读取 1 次，不随条目数增加（现状是每个条目读 1 次，3 个条目读 3 次）。条目本身的列表内容与 EXPECT-01 一致。说明：这一条是 EXPECT-03 的直接原因，也是自动化用例的判定依据；只给「按编号取记录」的函数加缓存、但循环里仍逐条目去取的改法，不满足这一条（见文末「分析补充，待人工确认」第 1 点）。","","### EXPECT-03 页面开着时服务不再被占满","","- 前置环境：本仓库数据规模（约 650 个条目、账本约 750 KB），一个看板页面持续打开。","- 操作：观察 1 分钟；期间执行 \u0060curl -s -o /dev/null -w '%{time_total}\\n' http://127.0.0.1:8888/api/health\u0060。","- 预期结果：服务进程 CPU 明显低于一个核（\u0060ps -o %cpu,time -p <pid>\u0060）；\u0060/api/health\u0060 在 1 秒内返回 200；\u0060/api/board\u0060 单次耗时从秒级降到几十毫秒量级，条目从约 100 个涨到约 600 个时耗时不会成倍增长。这一项是人工目测核对，不进自动化用例（耗时数字随机器和负载波动，无法稳定断言）；自动化只验证它的直接原因 EXPECT-02。","","### EXPECT-04 账本读失败时不出现「部分条目有徽标」","","- 前置环境：同 EXPECT-02；账本文件某一次读取失败（例如被临时占用、权限不足）。","- 操作：请求一次 \u0060GET /api/board\u0060。","- 预期结果：接口照常返回 200，全部条目都在、条目自身字段与正常请求一致；因为这一次只读一次账本且读失败，所以所有条目都不带徽标（沿用既有口径：账本读不到按「无记录」处理，不报错）；不会出现一部分条目有徽标、一部分没有。账本内容不被改动。读取恢复后的下一次请求，徽标全部恢复到 EXPECT-01 的结果。","","- 与 REQ-20261201-012（去掉批次机制）的关系：012 改的是派发队列与批次相关界面，本单只改列表接口里挂徽标的一段循环，两边没有共用行为，没有口径冲突。","## 分析补充，待人工确认","","以下是分析阶段补充、登记人没有明确确认过的细节：","","1. 验收口径定为「一次 \u0060/api/board\u0060 请求内账本文件至多读 1 次」。这意味着设计文档里的「可选加固：给按编号取值的函数加缓存」不能单独作为修复方案（缓存未命中那一次仍会逐条目去读），只能作为方案 1 之上的附加项。如果希望只做缓存也算修好，需要把 EXPECT-02 和 SC-BUG-20261202-002-01 改写成别的判定方式。","2. EXPECT-04 把「账本读失败 → 整份列表都没有徽标」写成了预期结果。它的前提是账本读取失败本来就按「无记录」静默处理（现状如此）；是否要在读失败时给页面一个提示，本单没有要求，属于另一个话题。","3. 自动化用例用「3 个条目」代表「多个条目」，没有按真实规模（650 个条目、750 KB 账本）搭场景；真实规模的耗时只保留在 EXPECT-03 的人工核对里。","","不涉及界面改动。本单只影响服务端 \u0060/api/board\u0060 的处理耗时，看板页面没有新增或调整的元素，因此不建 ui-demo.html。"],"removed":["## 期望行为","先说修复后要达到的结果，再说哪些行为不能变。每项写明：前置环境 → 操作 → 预期结果。","- **EXPECT-01 待确认徽标不变**：前置：账本里有处于「待确认」状态的条目。操作：打开看板页面。预期：这些条目的卡片照常显示「待确认」徽标，徽标内容（类型、原因、声明时间）与修复前一致；人工处理后徽标按原规则消失。","- **EXPECT-02 列表接口耗时不随条目数成倍增长**：前置：账本约 750 KB。操作：分别在条目约 100 个和约 600 个时请求 \u0060/api/board\u0060。预期：两次的服务端处理耗时接近，都在几十毫秒量级。","- **EXPECT-03 页面开着时服务不再被占满**：前置：一个看板页面持续打开。操作：观察 1 分钟。预期：服务进程 CPU 明显低于一个核，\u0060/api/health\u0060 在 1 秒内返回。","不涉及界面改动。本单只影响服务端 \u0060/api/board\u0060 的处理耗时，看板页面没有新增或调整的元素。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":7,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"> 登记说明（2026-12-02）：本单在登记前已经做过定位，现象、原因和证据写在下面。「引入来源」因为已有 git 凭据，登记时一并写明（\u0060/bug\u0060 流程默认留到修复阶段再填）。预期行为是登记时的初步整理，具体数值和验证方式由分析阶段确定，可修订。"},{"k":"ctx","t":""},{"k":"add","t":"> 分析修订（2026-12-02，AI 分析）：对照代码后，把登记时的「期望行为」整理成带编号的清单（见文末「预期行为」），改了两处：① 原 EXPECT-02「两次耗时接近、都在几十毫秒量级」是人工目测口径，自动化用例无法稳定断言耗时，改为断言它的直接原因「一次列表请求内账本至多读一次」（耗时的目测核对仍保留在 EXPECT-03，不进自动化用例）；② 新增 EXPECT-04（账本读失败时的异常流程），因为「只读一次」会让读失败的影响范围从「个别条目」变成「整份列表没有徽标」，需要写明这是预期结果。"},{"k":"add","t":""},{"k":"ctx","t":"名词说明："},{"k":"ctx","t":""},{"k":"ctx","t":"- **确认账本**：文件 \u0060agent-team-board/runtime/confirms/confirms.json\u0060，记录每个条目「待人工确认」的挂起事项（例如自动提交不完整、AI 分析有待回答的问题）及其历史轮次。全看板只有这一份，所有条目共用，按条目编号查找。"}]},{"start":80,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"推断、未实测：关闭全部看板页面后不再有轮询请求，服务 CPU 应回落到接近 0，\u0060/api/health\u0060 毫秒级返回。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"ctx","t":""},{"k":"del","t":"先说修复后要达到的结果，再说哪些行为不能变。每项写明：前置环境 → 操作 → 预期结果。"},{"k":"add","t":"先说修复后要达到的结果（EXPECT-01、EXPECT-02），再说整体效果（EXPECT-03），最后说异常流程（EXPECT-04）。每项都按「前置环境 → 操作 → 预期结果」书写；用例文档按同一编号逐项对应。"},{"k":"ctx","t":""},{"k":"del","t":"- **EXPECT-01 待确认徽标不变**：前置：账本里有处于「待确认」状态的条目。操作：打开看板页面。预期：这些条目的卡片照常显示「待确认」徽标，徽标内容（类型、原因、声明时间）与修复前一致；人工处理后徽标按原规则消失。"},{"k":"del","t":"- **EXPECT-02 列表接口耗时不随条目数成倍增长**：前置：账本约 750 KB。操作：分别在条目约 100 个和约 600 个时请求 \u0060/api/board\u0060。预期：两次的服务端处理耗时接近，都在几十毫秒量级。"},{"k":"del","t":"- **EXPECT-03 页面开着时服务不再被占满**：前置：一个看板页面持续打开。操作：观察 1 分钟。预期：服务进程 CPU 明显低于一个核，\u0060/api/health\u0060 在 1 秒内返回。"},{"k":"add","t":"### EXPECT-01 待确认徽标不变"},{"k":"ctx","t":""},{"k":"add","t":"- 前置环境：确认账本里有处于「待确认」（waiting 或已确认续跑 confirmed）状态的条目。"},{"k":"add","t":"- 操作：打开看板页面，或直接请求列表接口 \u0060GET /api/board\u0060。"},{"k":"add","t":"- 预期结果：这些条目照常带「待确认」徽标，徽标内容与修复前一致：\u0060state\u0060（状态）、\u0060kind\u0060（AI 开发 / AI 分析）、\u0060blockType\u0060（待人工确认提交 / 待人工确认分析）、\u0060reason\u0060（原因）、\u0060declaredAt\u0060（声明时间）、\u0060runId\u0060（运行号）六个字段逐项等于账本记录；账本里没有活动记录的条目不带徽标；人工处理后徽标按原规则消失。列表接口只读，不改动账本。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-02 一次列表请求内账本至多读一次"},{"k":"add","t":""},{"k":"add","t":"- 前置环境：任意条目数（用例用 3 个条目、每个条目账本里都有一条待确认记录），账本文件 \u0060runtime/confirms/confirms.json\u0060 存在且可读。"},{"k":"add","t":"- 操作：请求一次 \u0060GET /api/board\u0060。"},{"k":"add","t":"- 预期结果：处理这一次请求期间，账本文件只被完整读取 1 次，不随条目数增加（现状是每个条目读 1 次，3 个条目读 3 次）。条目本身的列表内容与 EXPECT-01 一致。说明：这一条是 EXPECT-03 的直接原因，也是自动化用例的判定依据；只给「按编号取记录」的函数加缓存、但循环里仍逐条目去取的改法，不满足这一条（见文末「分析补充，待人工确认」第 1 点）。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-03 页面开着时服务不再被占满"},{"k":"add","t":""},{"k":"add","t":"- 前置环境：本仓库数据规模（约 650 个条目、账本约 750 KB），一个看板页面持续打开。"},{"k":"add","t":"- 操作：观察 1 分钟；期间执行 \u0060curl -s -o /dev/null -w '%{time_total}\\n' http://127.0.0.1:8888/api/health\u0060。"},{"k":"add","t":"- 预期结果：服务进程 CPU 明显低于一个核（\u0060ps -o %cpu,time -p <pid>\u0060）；\u0060/api/health\u0060 在 1 秒内返回 200；\u0060/api/board\u0060 单次耗时从秒级降到几十毫秒量级，条目从约 100 个涨到约 600 个时耗时不会成倍增长。这一项是人工目测核对，不进自动化用例（耗时数字随机器和负载波动，无法稳定断言）；自动化只验证它的直接原因 EXPECT-02。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-04 账本读失败时不出现「部分条目有徽标」"},{"k":"add","t":""},{"k":"add","t":"- 前置环境：同 EXPECT-02；账本文件某一次读取失败（例如被临时占用、权限不足）。"},{"k":"add","t":"- 操作：请求一次 \u0060GET /api/board\u0060。"},{"k":"add","t":"- 预期结果：接口照常返回 200，全部条目都在、条目自身字段与正常请求一致；因为这一次只读一次账本且读失败，所以所有条目都不带徽标（沿用既有口径：账本读不到按「无记录」处理，不报错）；不会出现一部分条目有徽标、一部分没有。账本内容不被改动。读取恢复后的下一次请求，徽标全部恢复到 EXPECT-01 的结果。"},{"k":"add","t":""},{"k":"ctx","t":"## 关联问题"},{"k":"ctx","t":""},{"k":"ctx","t":"- 前端主轮询缺少在途保护（见上文「为什么所有接口都慢」第 1 点）。它是放大器：任何原因导致接口变慢，请求都会堆积。已单独登记为 BUG-20261202-003，不在本单范围。"},{"k":"ctx","t":"- 接口性能回归的发现与守护（慢请求日志、资源用量回归用例、测试规范）已登记为 REQ-20261202-001，不在本单范围。"},{"k":"add","t":"- 与 REQ-20261201-012（去掉批次机制）的关系：012 改的是派发队列与批次相关界面，本单只改列表接口里挂徽标的一段循环，两边没有共用行为，没有口径冲突。"},{"k":"ctx","t":""},{"k":"add","t":"## 分析补充，待人工确认"},{"k":"add","t":""},{"k":"add","t":"以下是分析阶段补充、登记人没有明确确认过的细节："},{"k":"add","t":""},{"k":"add","t":"1. 验收口径定为「一次 \u0060/api/board\u0060 请求内账本文件至多读 1 次」。这意味着设计文档里的「可选加固：给按编号取值的函数加缓存」不能单独作为修复方案（缓存未命中那一次仍会逐条目去读），只能作为方案 1 之上的附加项。如果希望只做缓存也算修好，需要把 EXPECT-02 和 SC-BUG-20261202-002-01 改写成别的判定方式。"},{"k":"add","t":"2. EXPECT-04 把「账本读失败 → 整份列表都没有徽标」写成了预期结果。它的前提是账本读取失败本来就按「无记录」静默处理（现状如此）；是否要在读失败时给页面一个提示，本单没有要求，属于另一个话题。"},{"k":"add","t":"3. 自动化用例用「3 个条目」代表「多个条目」，没有按真实规模（650 个条目、750 KB 账本）搭场景；真实规模的耗时只保留在 EXPECT-03 的人工核对里。"},{"k":"add","t":""},{"k":"ctx","t":"## 界面展示"},{"k":"ctx","t":""},{"k":"del","t":"不涉及界面改动。本单只影响服务端 \u0060/api/board\u0060 的处理耗时，看板页面没有新增或调整的元素。"},{"k":"add","t":"不涉及界面改动。本单只影响服务端 \u0060/api/board\u0060 的处理耗时，看板页面没有新增或调整的元素，因此不建 ui-demo.html。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261202-002/design.md","status":"M","lines":{"added":["> 分析阶段补充（2026-12-02）：验收口径是「一次 \u0060/api/board\u0060 请求内账本文件至多读 1 次」，由用例 \u0060scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs\u0060 验证。因此第 2 点的缓存不能单独作为修复（缓存未命中那一次仍逐条目读取，用例仍红），只能作为第 1 点之上的附加项；是否纳入本单仍待人工确认（见 README「分析补充，待人工确认」）。","","## 实施记录（2026-12-02）","","- **改动范围**：只有 \u0060scripts/server.mjs\u0060 三处。① 从 \u0060confirm-states.mjs\u0060 增加导入 \u0060i_readConfirms\u0060；② \u0060/api/board\u0060 处理器在遍历条目之前调用一次 \u0060i_readConfirms(dataDir)\u0060，与同一段里 \u0060holds\u0060 的读法对齐；③ 循环内把 \u0060i_confirmOf(dataDir, it.id)\u0060 换成 \u0060confirms.items[it.id] || null\u0060。徽标的六个字段和「waiting 或 confirmed 才显示」的判定条件原样未动。","- **「可选加固：按编号取值加缓存」没有纳入**，原因有三：验收口径「一次请求内账本至多读 1 次」靠循环外读一次已经满足；这种缓存是跨进程的（命令行 \u0060atb\u0060 写账本、看板服务读账本），按文件修改时间判断有读到旧数据的风险；分析文档也写明它是否纳入还待人工确认。需要的话另行处理。","- **其余调用点核对**：\u0060i_confirmOf\u0060 的其他调用（\u0060core.mjs\u0060 里状态流转前的守卫、\u0060confirm-store.mjs\u0060 里的单条目操作、服务端按单个条目查询的接口）都是对单个条目使用，不在循环里，没有同样的放大。","- **验证**：","  - 本单 2 例由红转绿。读取次数 3 → 1；账本读失败一次时带徽标的条目 2 个 → 0 个，恢复后 3 个徽标全部回来。","  - lint：\u0060scripts/server.mjs\u0060 与本单测试文件 0 错误 0 警告。","  - 关联回归：\u0060confirms\u0060、\u0060confirm-project-isolation\u0060、\u0060requirements-list\u0060、\u0060site-poll-badge\u0060、\u0060board-isolation-bug-20261117-001\u0060、\u0060hold-panel-isolation\u0060、\u0060requirements-holds\u0060 共 7 个文件 67 例，66 例通过。唯一失败的是 \u0060confirms.test.mjs\u0060 的 SC-CONFIRM-11「六十秒超时释放忙态」。做了对照：在同一工作区把 \u0060server.mjs\u0060 换回修复前的版本再跑这一条，失败信息完全相同，所以它是 dev 上既有的红灯，不是本单引入；BUG-20261127-004 的文档里从 11 月 27 日起就记录了它「原因尚未排查」。","- **EXPECT-03（真实规模下的 CPU 与接口耗时）**：自动化不覆盖，实测结果写在 test-report.md。",""],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":33,"rows":[{"k":"ctx","t":"1. \u0060/api/board\u0060 处理器：循环外调用一次 \u0060i_readConfirms(dataDir)\u0060，循环内改为按条目编号取值。这一项开销预期从约 1.5~2.8 秒降到约 2 毫秒。"},{"k":"ctx","t":"2. 可选加固：给 \u0060i_confirmOf\u0060 这类按编号取值的函数加「账本没变就不重读」的缓存（按文件修改时间或大小判断）。其他调用点如果也在循环里调用，会出现同样的放大。是否纳入本单由人工决定。"},{"k":"ctx","t":""},{"k":"add","t":"> 分析阶段补充（2026-12-02）：验收口径是「一次 \u0060/api/board\u0060 请求内账本文件至多读 1 次」，由用例 \u0060scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs\u0060 验证。因此第 2 点的缓存不能单独作为修复（缓存未命中那一次仍逐条目读取，用例仍红），只能作为第 1 点之上的附加项；是否纳入本单仍待人工确认（见 README「分析补充，待人工确认」）。"},{"k":"add","t":""},{"k":"ctx","t":"自研理由：改动是把循环内的重复读取提到循环外，只调整既有代码的组织方式，没有需要引入的第三方库。"},{"k":"ctx","t":""},{"k":"add","t":"## 实施记录（2026-12-02）"},{"k":"add","t":""},{"k":"add","t":"- **改动范围**：只有 \u0060scripts/server.mjs\u0060 三处。① 从 \u0060confirm-states.mjs\u0060 增加导入 \u0060i_readConfirms\u0060；② \u0060/api/board\u0060 处理器在遍历条目之前调用一次 \u0060i_readConfirms(dataDir)\u0060，与同一段里 \u0060holds\u0060 的读法对齐；③ 循环内把 \u0060i_confirmOf(dataDir, it.id)\u0060 换成 \u0060confirms.items[it.id] || null\u0060。徽标的六个字段和「waiting 或 confirmed 才显示」的判定条件原样未动。"},{"k":"add","t":"- **「可选加固：按编号取值加缓存」没有纳入**，原因有三：验收口径「一次请求内账本至多读 1 次」靠循环外读一次已经满足；这种缓存是跨进程的（命令行 \u0060atb\u0060 写账本、看板服务读账本），按文件修改时间判断有读到旧数据的风险；分析文档也写明它是否纳入还待人工确认。需要的话另行处理。"},{"k":"add","t":"- **其余调用点核对**：\u0060i_confirmOf\u0060 的其他调用（\u0060core.mjs\u0060 里状态流转前的守卫、\u0060confirm-store.mjs\u0060 里的单条目操作、服务端按单个条目查询的接口）都是对单个条目使用，不在循环里，没有同样的放大。"},{"k":"add","t":"- **验证**："},{"k":"add","t":"  - 本单 2 例由红转绿。读取次数 3 → 1；账本读失败一次时带徽标的条目 2 个 → 0 个，恢复后 3 个徽标全部回来。"},{"k":"add","t":"  - lint：\u0060scripts/server.mjs\u0060 与本单测试文件 0 错误 0 警告。"},{"k":"add","t":"  - 关联回归：\u0060confirms\u0060、\u0060confirm-project-isolation\u0060、\u0060requirements-list\u0060、\u0060site-poll-badge\u0060、\u0060board-isolation-bug-20261117-001\u0060、\u0060hold-panel-isolation\u0060、\u0060requirements-holds\u0060 共 7 个文件 67 例，66 例通过。唯一失败的是 \u0060confirms.test.mjs\u0060 的 SC-CONFIRM-11「六十秒超时释放忙态」。做了对照：在同一工作区把 \u0060server.mjs\u0060 换回修复前的版本再跑这一条，失败信息完全相同，所以它是 dev 上既有的红灯，不是本单引入；BUG-20261127-004 的文档里从 11 月 27 日起就记录了它「原因尚未排查」。"},{"k":"add","t":"- **EXPECT-03（真实规模下的 CPU 与接口耗时）**：自动化不覆盖，实测结果写在 test-report.md。"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："}]}]}}],"entryFields":[]},{"short":"c747272","subject":"test: 看板页面开着时服务 CPU 占满一个核、所有接口排队 20 秒以上：列表接口对每个条目都重读整份确认账本 BUG-20261202-002","config":[],"tests":[{"path":"scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs","status":"A","added":["SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全","SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["// BUG-20261202-002：看板列表接口对每个条目都重读整份确认账本，请求耗时随「条目数 × 账本大小」","// 增长。本文件从公开接口 GET /api/board 验证：一次请求内账本至多读一次；徽标内容不变；","// 账本读不到时整份列表照常返回。","// 观测手段：lite-fs 故障规则的 matches 谓词对卷内每次 readFileSync 都会被询问目标路径，","// 用它做「只计数、不拦截」的读取计数器（控制的是文件系统边界，不碰业务函数）。","import assert from 'node:assert/strict';","import { test } from 'node:test';","import liteFs from 'litenvi-node/lite-fs.mjs';","import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';","","const f_NOW = '2026-10-01T08:00:00.000Z';","const f_LEDGER = \u0060${i_BOARD_ROOT}/runtime/confirms/confirms.json\u0060;","const f_IDS = ['REQ-20261001-001', 'REQ-20261001-002', 'REQ-20261001-003'];","const f_REASON = '等待方案确认';","","// 播种：三个已接受条目，每个都在账本里有一条「待人工确认分析」记录","const f_seedWaitingConfirms = (fs) => {","  const items = {};","  for (const id of f_IDS) {","    items[id] = {","      state: 'waiting', round: 1, kind: 'analyze', blockType: 'analysis', itemId: id,","      title: \u0060需求 ${id.slice(-3)}\u0060, runId: \u0060run-${id}\u0060, owner: null, declaredAt: f_NOW,","      declaredBy: '分析代理', reason: f_REASON, questions: [], events: [{ at: f_NOW, kind: 'declared', by: '分析代理', note: f_REASON }],","    };","  }","  fs.writeFileSync(f_LEDGER, JSON.stringify({ version: 1, items, archived: {} }));","};","","const f_openBoardWithConfirms = t => i_openBoard(t, i_boardData({","  items: f_IDS.map((id, index) => i_item(index + 1, { id, status: 'accepted' })),","  seed: f_seedWaitingConfirms,","}));","","// 页面离开看板（停掉 2 秒轮询），保证随后读取账本的只有本用例发出的那一次请求","async function f_leaveBoardPage(f) {","  const origin = await f.page.evaluate(() => location.origin);","  await f.page.goto(\u0060${origin}/api/health\u0060);","}","","// 期望徽标：与账本记录逐字段对应","const f_expectedConfirm = id => ({","  state: 'waiting', kind: 'analyze', blockType: 'analysis', reason: f_REASON, declaredAt: f_NOW, runId: \u0060run-${id}\u0060,","});","","// 列表里带徽标的条目编号（按编号排序，便于比较）","const f_board = async (f) => {","  const res = await f.environment.http.request('GET', '/api/board');","  assert.equal(res.status, 200, \u0060列表接口应返回 200（实际 ${res.status}：${JSON.stringify(res.json).slice(0, 300)}）\u0060);","  return res.json;","};","","/**"," * 场景：账本里 3 个条目都待人工确认时，一次 GET /api/board 请求内账本文件只被读取 1 次。"," * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【接口】页面离开看板后直接请求"," * GET /api/board 一次；【文件】lite-fs 读取计数器只统计 confirms.json 的 readFileSync。"," * 预期：响应里 3 个条目都带徽标且内容与账本一致（基线）；计数器恰为 1。"," * 单号：BUG-20261202-002（EXPECT-01、EXPECT-02）。"," */","test('SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全', async function testBoardReadsConfirmLedgerOncePerRequest(t) {","  const f = await f_openBoardWithConfirms(t);","  await f_leaveBoardPage(f);","  // 输入：挂上「只计数不拦截」的读取计数器","  let ledgerReads = 0;","  const removeCounter = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => { if (target === f_LEDGER) ledgerReads += 1; return false; } });","  t.after(removeCounter);","  // 操作：直接请求一次列表接口","  const body = await f_board(f);","  // 预期 1：徽标内容与账本一致（修复不得改变）","  const byId = new Map(body.items.map(it => [it.id, it]));","  assert.deepEqual([...byId.keys()].sort(), [...f_IDS].sort(), \u0060列表应恰含播种的 3 个条目（实际：${JSON.stringify([...byId.keys()])}）\u0060);","  for (const id of f_IDS) {","    assert.deepEqual(byId.get(id).confirm, f_expectedConfirm(id), \u0060条目 ${id} 的待确认徽标应与账本记录一致\u0060);","  }","  // 预期 2：这一次请求里账本只读了一次（现状：每个条目读一次，共 3 次）","  assert.equal(ledgerReads, 1, \u0060一次 /api/board 请求应只读取账本 1 次（实际 ${ledgerReads} 次；读取次数随条目数增长会让请求耗时成倍增加）\u0060);","});","","/**"," * 场景：账本第一次读取失败（模拟文件暂时读不到）时，列表接口照常返回，且不会出现「部分条目有"," * 徽标、部分没有」的不一致结果。"," * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【文件】lite-fs 故障：账本的第一次"," * readFileSync 报 EACCES，之后恢复正常；【接口】直接请求 GET /api/board 一次。"," * 预期：200；3 个条目都在、不带徽标（读不到账本按既有口径视为无记录）；条目自身字段完整；"," * 账本文件内容未被改动；移除故障后的下一次请求 3 个徽标全部恢复。"," * 单号：BUG-20261202-002（EXPECT-03、EXPECT-01）。"," */","test('SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致', async function testBoardToleratesSingleLedgerReadFailure(t) {","  const f = await f_openBoardWithConfirms(t);","  await f_leaveBoardPage(f);","  const ledgerBefore = f.environment.fs.readTextFile(f_LEDGER);","  const itemBefore = (await f_board(f)).items.find(it => it.id === f_IDS[1]);","  // 输入：账本第一次读取失败，其后恢复","  let failedOnce = false;","  const removeFault = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => {","    if (target !== f_LEDGER || failedOnce) return false;","    failedOnce = true;","    return true;","  } });","  t.after(removeFault);","  // 操作：直接请求一次列表接口","  const body = await f_board(f);","  removeFault();","  // 预期 1：读失败被消费（否则下面的「无徽标」结论不成立）","  assert.equal(failedOnce, true, '装配自检：账本的第一次读取应命中故障');","  // 预期 2：3 个条目都在、都不带徽标（现状：第 1 个条目读失败无徽标，后 2 个读到 → 徽标不一致）","  const withConfirm = body.items.filter(it => it.confirm !== undefined).map(it => it.id).sort();","  assert.deepEqual(withConfirm, [], \u0060账本读不到时不应有部分条目带徽标（实际带徽标：${JSON.stringify(withConfirm)}）\u0060);","  assert.deepEqual(body.items.map(it => it.id).sort(), [...f_IDS].sort(), '账本读不到时列表仍应包含全部条目');","  const itemAfter = body.items.find(it => it.id === f_IDS[1]);","  const { confirm: _omitBefore, ...restBefore } = itemBefore;","  const { confirm: _omitAfter, ...restAfter } = itemAfter;","  assert.deepEqual(restAfter, restBefore, '账本读不到时条目自身字段应与正常请求一致');","  // 预期 3：读失败不改动账本","  assert.equal(f.environment.fs.readTextFile(f_LEDGER), ledgerBefore, '列表接口只读，账本内容不得被改动');","  // 预期 4：故障移除后下一次请求徽标全部恢复","  const recovered = await f_board(f);","  for (const it of recovered.items) {","    assert.deepEqual(it.confirm, f_expectedConfirm(it.id), \u0060故障移除后条目 ${it.id} 的徽标应恢复\u0060);","  }","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"// BUG-20261202-002：看板列表接口对每个条目都重读整份确认账本，请求耗时随「条目数 × 账本大小」"},{"k":"add","t":"// 增长。本文件从公开接口 GET /api/board 验证：一次请求内账本至多读一次；徽标内容不变；"},{"k":"add","t":"// 账本读不到时整份列表照常返回。"},{"k":"add","t":"// 观测手段：lite-fs 故障规则的 matches 谓词对卷内每次 readFileSync 都会被询问目标路径，"},{"k":"add","t":"// 用它做「只计数、不拦截」的读取计数器（控制的是文件系统边界，不碰业务函数）。"},{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import liteFs from 'litenvi-node/lite-fs.mjs';"},{"k":"add","t":"import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_NOW = '2026-10-01T08:00:00.000Z';"},{"k":"add","t":"const f_LEDGER = \u0060${i_BOARD_ROOT}/runtime/confirms/confirms.json\u0060;"},{"k":"add","t":"const f_IDS = ['REQ-20261001-001', 'REQ-20261001-002', 'REQ-20261001-003'];"},{"k":"add","t":"const f_REASON = '等待方案确认';"},{"k":"add","t":""},{"k":"add","t":"// 播种：三个已接受条目，每个都在账本里有一条「待人工确认分析」记录"},{"k":"add","t":"const f_seedWaitingConfirms = (fs) => {"},{"k":"add","t":"  const items = {};"},{"k":"add","t":"  for (const id of f_IDS) {"},{"k":"add","t":"    items[id] = {"},{"k":"add","t":"      state: 'waiting', round: 1, kind: 'analyze', blockType: 'analysis', itemId: id,"},{"k":"add","t":"      title: \u0060需求 ${id.slice(-3)}\u0060, runId: \u0060run-${id}\u0060, owner: null, declaredAt: f_NOW,"},{"k":"add","t":"      declaredBy: '分析代理', reason: f_REASON, questions: [], events: [{ at: f_NOW, kind: 'declared', by: '分析代理', note: f_REASON }],"},{"k":"add","t":"    };"},{"k":"add","t":"  }"},{"k":"add","t":"  fs.writeFileSync(f_LEDGER, JSON.stringify({ version: 1, items, archived: {} }));"},{"k":"add","t":"};"},{"k":"add","t":""},{"k":"add","t":"const f_openBoardWithConfirms = t => i_openBoard(t, i_boardData({"},{"k":"add","t":"  items: f_IDS.map((id, index) => i_item(index + 1, { id, status: 'accepted' })),"},{"k":"add","t":"  seed: f_seedWaitingConfirms,"},{"k":"add","t":"}));"},{"k":"add","t":""},{"k":"add","t":"// 页面离开看板（停掉 2 秒轮询），保证随后读取账本的只有本用例发出的那一次请求"},{"k":"add","t":"async function f_leaveBoardPage(f) {"},{"k":"add","t":"  const origin = await f.page.evaluate(() => location.origin);"},{"k":"add","t":"  await f.page.goto(\u0060${origin}/api/health\u0060);"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"// 期望徽标：与账本记录逐字段对应"},{"k":"add","t":"const f_expectedConfirm = id => ({"},{"k":"add","t":"  state: 'waiting', kind: 'analyze', blockType: 'analysis', reason: f_REASON, declaredAt: f_NOW, runId: \u0060run-${id}\u0060,"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"// 列表里带徽标的条目编号（按编号排序，便于比较）"},{"k":"add","t":"const f_board = async (f) => {"},{"k":"add","t":"  const res = await f.environment.http.request('GET', '/api/board');"},{"k":"add","t":"  assert.equal(res.status, 200, \u0060列表接口应返回 200（实际 ${res.status}：${JSON.stringify(res.json).slice(0, 300)}）\u0060);"},{"k":"add","t":"  return res.json;"},{"k":"add","t":"};"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：账本里 3 个条目都待人工确认时，一次 GET /api/board 请求内账本文件只被读取 1 次。"},{"k":"add","t":" * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【接口】页面离开看板后直接请求"},{"k":"add","t":" * GET /api/board 一次；【文件】lite-fs 读取计数器只统计 confirms.json 的 readFileSync。"},{"k":"add","t":" * 预期：响应里 3 个条目都带徽标且内容与账本一致（基线）；计数器恰为 1。"},{"k":"add","t":" * 单号：BUG-20261202-002（EXPECT-01、EXPECT-02）。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全', async function testBoardReadsConfirmLedgerOncePerRequest(t) {"},{"k":"add","t":"  const f = await f_openBoardWithConfirms(t);"},{"k":"add","t":"  await f_leaveBoardPage(f);"},{"k":"add","t":"  // 输入：挂上「只计数不拦截」的读取计数器"},{"k":"add","t":"  let ledgerReads = 0;"},{"k":"add","t":"  const removeCounter = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => { if (target === f_LEDGER) ledgerReads += 1; return false; } });"},{"k":"add","t":"  t.after(removeCounter);"},{"k":"add","t":"  // 操作：直接请求一次列表接口"},{"k":"add","t":"  const body = await f_board(f);"},{"k":"add","t":"  // 预期 1：徽标内容与账本一致（修复不得改变）"},{"k":"add","t":"  const byId = new Map(body.items.map(it => [it.id, it]));"},{"k":"add","t":"  assert.deepEqual([...byId.keys()].sort(), [...f_IDS].sort(), \u0060列表应恰含播种的 3 个条目（实际：${JSON.stringify([...byId.keys()])}）\u0060);"},{"k":"add","t":"  for (const id of f_IDS) {"},{"k":"add","t":"    assert.deepEqual(byId.get(id).confirm, f_expectedConfirm(id), \u0060条目 ${id} 的待确认徽标应与账本记录一致\u0060);"},{"k":"add","t":"  }"},{"k":"add","t":"  // 预期 2：这一次请求里账本只读了一次（现状：每个条目读一次，共 3 次）"},{"k":"add","t":"  assert.equal(ledgerReads, 1, \u0060一次 /api/board 请求应只读取账本 1 次（实际 ${ledgerReads} 次；读取次数随条目数增长会让请求耗时成倍增加）\u0060);"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：账本第一次读取失败（模拟文件暂时读不到）时，列表接口照常返回，且不会出现「部分条目有"},{"k":"add","t":" * 徽标、部分没有」的不一致结果。"},{"k":"add","t":" * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【文件】lite-fs 故障：账本的第一次"},{"k":"add","t":" * readFileSync 报 EACCES，之后恢复正常；【接口】直接请求 GET /api/board 一次。"},{"k":"add","t":" * 预期：200；3 个条目都在、不带徽标（读不到账本按既有口径视为无记录）；条目自身字段完整；"},{"k":"add","t":" * 账本文件内容未被改动；移除故障后的下一次请求 3 个徽标全部恢复。"},{"k":"add","t":" * 单号：BUG-20261202-002（EXPECT-03、EXPECT-01）。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致', async function testBoardToleratesSingleLedgerReadFailure(t) {"},{"k":"add","t":"  const f = await f_openBoardWithConfirms(t);"},{"k":"add","t":"  await f_leaveBoardPage(f);"},{"k":"add","t":"  const ledgerBefore = f.environment.fs.readTextFile(f_LEDGER);"},{"k":"add","t":"  const itemBefore = (await f_board(f)).items.find(it => it.id === f_IDS[1]);"},{"k":"add","t":"  // 输入：账本第一次读取失败，其后恢复"},{"k":"add","t":"  let failedOnce = false;"},{"k":"add","t":"  const removeFault = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => {"},{"k":"add","t":"    if (target !== f_LEDGER || failedOnce) return false;"},{"k":"add","t":"    failedOnce = true;"},{"k":"add","t":"    return true;"},{"k":"add","t":"  } });"},{"k":"add","t":"  t.after(removeFault);"},{"k":"add","t":"  // 操作：直接请求一次列表接口"},{"k":"add","t":"  const body = await f_board(f);"},{"k":"add","t":"  removeFault();"},{"k":"add","t":"  // 预期 1：读失败被消费（否则下面的「无徽标」结论不成立）"},{"k":"add","t":"  assert.equal(failedOnce, true, '装配自检：账本的第一次读取应命中故障');"},{"k":"add","t":"  // 预期 2：3 个条目都在、都不带徽标（现状：第 1 个条目读失败无徽标，后 2 个读到 → 徽标不一致）"},{"k":"add","t":"  const withConfirm = body.items.filter(it => it.confirm !== undefined).map(it => it.id).sort();"},{"k":"add","t":"  assert.deepEqual(withConfirm, [], \u0060账本读不到时不应有部分条目带徽标（实际带徽标：${JSON.stringify(withConfirm)}）\u0060);"},{"k":"add","t":"  assert.deepEqual(body.items.map(it => it.id).sort(), [...f_IDS].sort(), '账本读不到时列表仍应包含全部条目');"},{"k":"add","t":"  const itemAfter = body.items.find(it => it.id === f_IDS[1]);"},{"k":"add","t":"  const { confirm: _omitBefore, ...restBefore } = itemBefore;"},{"k":"add","t":"  const { confirm: _omitAfter, ...restAfter } = itemAfter;"},{"k":"add","t":"  assert.deepEqual(restAfter, restBefore, '账本读不到时条目自身字段应与正常请求一致');"},{"k":"add","t":"  // 预期 3：读失败不改动账本"},{"k":"add","t":"  assert.equal(f.environment.fs.readTextFile(f_LEDGER), ledgerBefore, '列表接口只读，账本内容不得被改动');"},{"k":"add","t":"  // 预期 4：故障移除后下一次请求徽标全部恢复"},{"k":"add","t":"  const recovered = await f_board(f);"},{"k":"add","t":"  for (const it of recovered.items) {"},{"k":"add","t":"    assert.deepEqual(it.confirm, f_expectedConfirm(it.id), \u0060故障移除后条目 ${it.id} 的徽标应恢复\u0060);"},{"k":"add","t":"  }"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"3c7be89","subject":"fix: 看板页面开着时服务 CPU 占满一个核、所有接口排队 20 秒以上：列表接口对每个条目都重读整份确认账本 BUG-20261202-002","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-002/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261202-002/design.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":2,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
