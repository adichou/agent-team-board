## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：3 个
- 变更行数：无变更

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 2e62dd5 test: 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传 BUG-20261220-020
  - `scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`（修改文件）：行 +4 −1
    - +   // BUG-20261220-020：重载后恢复现场可能同时渲染顶栏「发布」模块页签与发布启动按钮（data-rel-start，
    - +   // 可访问名称同为「发布」），按角色裸定位会偶发 strict mode violation；改按页签自身的
    - +   // data-view 属性定位，意图（回到发布模块）不变且无歧义。
    - +   await f.page.locator('.view-tab[data-view="build"]').click();
    - −   await f.page.getByRole('button', { name: '发布', exact: true }).click();

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 792e3d9 doc: 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传 BUG-20261220-020
  - `agent-team-board/data/bugs/BUG-20261220-020/README.md`（修改文件）：行 +28 −13
    - + ## 问题现象
    - + 看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。两天内出现两次（14:43 与 18:01），均为第 1 轮重跑转通过。
    - + - 转通过用例：SC-03 缺失版本可发起原运行补传（方法 `testMissingVersionOffersUpload`）
    - + - 转通过轮次：第 1 轮（两次记录一致）
    - + - 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements
    - + - 当次运行：fulltest-2026-12-20T14-43-42-390Z.log、fulltest-2026-12-20T18-01-31-914Z.log
    - + - 输出位置：全量测试日志 agent-team-board/runtime/dispatch/
    - + ### 定位结论（分析阶段已查实，非猜测）
    - + 失败点在用例 SC-03 第 106 行：`await f.page.reload()` 之后用
    - + `getByRole('button', { name: '发布', exact: true })` 点击「发布」，偶发命中两个元素。页面上可访问名称恰为「发布」的 role=button 有两个（已逐一核对前端源码 `scripts/web/`）：
    - + 
    - + 1. 顶栏模块页签「发布」（`index.html` 的 `.view-tab[data-view="build"]`，恒在）；
    - + 2. 版本计划「发布」页签内的发布启动按钮（`scripts/web/build.js` 的 `[data-rel-start]`，选中版本并进入发布页签后渲染，与加载状态无关）。
    - + 
    - + 版本计划页签「发布」（`[data-step="release"]`）带 `role="tab"`，不参与 button 角色匹配，与本次冲突无关。
    - + 
    - + 用例先 `page.reload()`，看板按恢复逻辑（`build.js` restoreView）把页面还原到「已选版本 + 发布页签」需要一点时间：点击先执行时页面上只有顶栏页签一个「发布」按钮（通过）；恢复渲染先完成时启动按钮已出现，同角色同名按钮变两个（strict mode violation，失败）。重跑时点击抢先于渲染，于是「转通过」。这是用例定位器歧义加时序竞争导致的偶发失败（flaky），产品行为本身没有错误，也不会影响线上用户。
    - + 
    - + 不必依赖偶发时序，按恢复渲染后的页面状态即可确定性复现：
    - + 1. 准备环境与数据：按用例 SC-03 的装配打开看板发布模块（`f_openRelease`：已发布版本 + 一条 Git 成功、npm 跳过的历史运行，npm 桩按 E404 回复）。
    - + 2. 从实际入口执行操作：发起一次缺失查询后执行 `page.reload()`，等看板把页面恢复到「已选版本 + 发布页签、发布数据已加载」（此时 `[data-rel-start]`「发布」启动按钮已在页面上）。
    - + 3. 记录出现问题的位置及结果：执行 `getByRole('button', { name: '发布', exact: true }).click()`，Playwright 严格模式报「resolved to 2 elements」。原用例失败与否取决于恢复渲染与点击的先后，因此只在全量测试中偶发。
    - + 
    - + - EXPECT-01 用例对「发布」模块页签的定位无歧义且确定通过：SC-03 重载后点击模块页签应使用页签自身的稳定属性定位（`.view-tab[data-view="build"]`），不再按可访问名称裸定位；修订后的 SC-03 连续多次运行全部通过，不再出现 strict mode violation，用例意图（回到发布模块继续操作版本与发布页签）不变。验收：修订后的用例文件连续运行（本分析实跑 4 轮）每轮 4 例全绿、ESLint 0 错误 0 警告。
    - + - EXPECT-02 被测产品行为不变：本单只修用例定位方式，不修改任何产品源码——SC-01 ～ SC-04 验证的产品行为（跳过运行保留查询入口、精确查询、缺失补传、超时重试）保持原断言、原预期，全部继续通过。
    - + ### 界面展示
    - + 
    - + 不涉及界面改动：本单只消除测试用例的定位器歧义，产品界面、控件与文案均不调整。
    - − ## 现象
    - − 看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。
    - − - 转通过用例：SC-03 缺失版本可发起原运行补传
    - − - 转通过轮次：第 1 轮
    - − - 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:
    - − - 当次运行：fulltest-2026-12-20T14-43-42-390Z.log
    - − - 输出位置：全量测试日志 agent-team-board/runtime/dispatch/fulltest-2026-12-20T14-43-42-390Z.log
    - − 重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。
    - − 1.
    - − ## 追加出现记录 2026-12-20T18:01:35.606Z
    - − - 运行：fulltest-2026-12-20T18-01-31-914Z.log
    - − - 转通过轮次：第 1 轮
    - − - 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:
  - `agent-team-board/data/bugs/BUG-20261220-020/design.md`（修改文件）：行 +31 −13
    - + > 由 Agent 在分析阶段补充，人可随时批注。
    - + - 引入来源：BUG-20261218-019（已核实存在）。该单修复「npm 跳过的历史运行保留查询 / 补传入口」时新增了本用例文件，SC-03 在补传路径里写入了对「发布」模块页签的角色裸定位（`getByRole('button', { name: '发布', exact: true })`，文件第 106 行）——偶发失败的定位器随该单进入仓库。
    - + 按「上下文调用链」把同一能力（点击「发布」）的所有使用点列全，逐一核查：
    - + 
    - + | 使用点 | 位置 | 点击时的页面状态 | 是否受影响 |
    - + | --- | --- | --- | --- |
    - + | SC-03 补传路径 | `scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`（原 106 行） | `page.reload()` 后页面恢复到「已选版本 + 发布页签」，启动按钮 `[data-rel-start]`（可访问名称同为「发布」）与顶栏页签并存，恢复渲染与点击存在时序竞争 | 受影响（本单根因，两次全量失败均在此） |
    - + | 共享装配 `i_openBuild` | `scripts/tests/lib/lite-build-util.mjs` 第 17 行 | 看板刚打开、尚未进入发布模块，页面只有顶栏「发布」页签一个同名按钮，时机确定 | 不受影响（写明核查依据，不改动） |
    - + | `release-items-detail-req-20261216-015.test.mjs` 第 130 行 | 同文件 | 点击时停留在「需求和 Bug」页签且抽屉打开，发布启动按钮未渲染，同名按钮只有顶栏一个，时机确定 | 不受影响（写明核查依据，不改动） |
    - + 
    - + 根因：页面同时存在两个可访问名称恰为「发布」的 role=button（顶栏模块页签 `.view-tab[data-view="build"]`、发布启动按钮 `[data-rel-start]`，后者见 `scripts/web/build.js` renderReleasePane，与加载状态无关恒渲染）；SC-03 用角色裸定位点击模块页签，重载恢复渲染快于点击时即报 strict mode violation，重跑时点击抢先则转通过——偶发（flaky），产品行为无错。
    - + 
    - + 只修用例，不改产品：
    - + 1. SC-03 的模块页签点击改为按页签自身稳定属性定位 `.view-tab[data-view="build"]`，意图不变（重载后回到发布模块），定位无歧义且与恢复渲染时序无关；在用例处留注释说明原因（BUG-20261220-020）。
    - + 2. 产品侧不调整（两处「发布」按钮语义不同、各自场景下名称合理；给启动按钮改可访问名称会牵动现有定位与无障碍文案，收益不抵风险）。若后续流程再出现重载后点同名按钮的需求，应直接沿用属性定位（本条作为约定留档）。
    - + 3. `i_openBuild` 与 release-items-detail 两处角色定位当前时机确定，本单不动，避免扩大改动面；其风险已在根因表中留档，将来出现同类偶发时按同一方式改为属性定位。
    - + 
    - + **开源选型（REQ-20260909-015）**：本单不引入任何依赖，纯用例定位方式修订，不涉及开源库引入（无 licenses.md）。
    - + 
    - + ## 实施记录（开发阶段）
    - + 
    - + - 现场核对：分析阶段已在条目工作区完成修订——`scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs` 的 SC-03 重载后模块页签点击由角色裸定位改为 `.view-tab[data-view="build"]` 属性定位并留 BUG-20261220-020 注释；`git diff dev...HEAD` 确认本单改动只有该测试文件 1 处定位语句（+3 行注释）与条目文档，产品源码零改动（EXPECT-02 成立）。
    - + - 验证（v2 口径，只跑 lint 与本单关联用例）：
    - +   - `npm run lint`（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。
    - +   - `node --test scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs` 连续 4 轮：每轮 4/4 通过，0 失败。
    - +   - 稳定性复核：单跑 4 轮全绿后，与相邻同族文件（`release-items-detail-req-20261216-015`、`release-npm-effective-target-bug-20261219-004`、`release-auto-refresh-bug-20261219-003`）并行跑一次，4 文件 13/13 全部通过，无并行失败。
    - + - 结论：修订满足 EXPECT-01（定位无歧义、多轮确定通过）与 EXPECT-02（既有断言、种子与桩逐字未动），无需新增用例，test-cases.md 维持分析阶段登记不变。
    - + 
    - + 
    - + - 修订只改一行定位语句，四个用例的产品断言、种子与桩全部不变；已实跑 4 轮均 4/4 通过，ESLint 0 错误 0 警告。
    - + - 全量测试中其余用例不引用本文件的定位语句，无连带影响；`npm run lint` 与全量由开发 / 发布流程照常把关。
    - − > 由 Agent 在 /dev 开发前补充，人可随时批注。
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
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`
- `agent-team-board/data/bugs/BUG-20261220-020/README.md`
- `agent-team-board/data/bugs/BUG-20261220-020/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261220-020","commits":2,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"792e3d9","subject":"doc: 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传 BUG-20261220-020","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261220-020/README.md","status":"M","lines":{"added":["## 问题现象","看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。两天内出现两次（14:43 与 18:01），均为第 1 轮重跑转通过。","- 转通过用例：SC-03 缺失版本可发起原运行补传（方法 \u0060testMissingVersionOffersUpload\u0060）","- 转通过轮次：第 1 轮（两次记录一致）","- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements","- 当次运行：fulltest-2026-12-20T14-43-42-390Z.log、fulltest-2026-12-20T18-01-31-914Z.log","- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/","### 定位结论（分析阶段已查实，非猜测）","失败点在用例 SC-03 第 106 行：\u0060await f.page.reload()\u0060 之后用","\u0060getByRole('button', { name: '发布', exact: true })\u0060 点击「发布」，偶发命中两个元素。页面上可访问名称恰为「发布」的 role=button 有两个（已逐一核对前端源码 \u0060scripts/web/\u0060）：","","1. 顶栏模块页签「发布」（\u0060index.html\u0060 的 \u0060.view-tab[data-view=\"build\"]\u0060，恒在）；","2. 版本计划「发布」页签内的发布启动按钮（\u0060scripts/web/build.js\u0060 的 \u0060[data-rel-start]\u0060，选中版本并进入发布页签后渲染，与加载状态无关）。","","版本计划页签「发布」（\u0060[data-step=\"release\"]\u0060）带 \u0060role=\"tab\"\u0060，不参与 button 角色匹配，与本次冲突无关。","","用例先 \u0060page.reload()\u0060，看板按恢复逻辑（\u0060build.js\u0060 restoreView）把页面还原到「已选版本 + 发布页签」需要一点时间：点击先执行时页面上只有顶栏页签一个「发布」按钮（通过）；恢复渲染先完成时启动按钮已出现，同角色同名按钮变两个（strict mode violation，失败）。重跑时点击抢先于渲染，于是「转通过」。这是用例定位器歧义加时序竞争导致的偶发失败（flaky），产品行为本身没有错误，也不会影响线上用户。","","不必依赖偶发时序，按恢复渲染后的页面状态即可确定性复现：","1. 准备环境与数据：按用例 SC-03 的装配打开看板发布模块（\u0060f_openRelease\u0060：已发布版本 + 一条 Git 成功、npm 跳过的历史运行，npm 桩按 E404 回复）。","2. 从实际入口执行操作：发起一次缺失查询后执行 \u0060page.reload()\u0060，等看板把页面恢复到「已选版本 + 发布页签、发布数据已加载」（此时 \u0060[data-rel-start]\u0060「发布」启动按钮已在页面上）。","3. 记录出现问题的位置及结果：执行 \u0060getByRole('button', { name: '发布', exact: true }).click()\u0060，Playwright 严格模式报「resolved to 2 elements」。原用例失败与否取决于恢复渲染与点击的先后，因此只在全量测试中偶发。","","- EXPECT-01 用例对「发布」模块页签的定位无歧义且确定通过：SC-03 重载后点击模块页签应使用页签自身的稳定属性定位（\u0060.view-tab[data-view=\"build\"]\u0060），不再按可访问名称裸定位；修订后的 SC-03 连续多次运行全部通过，不再出现 strict mode violation，用例意图（回到发布模块继续操作版本与发布页签）不变。验收：修订后的用例文件连续运行（本分析实跑 4 轮）每轮 4 例全绿、ESLint 0 错误 0 警告。","- EXPECT-02 被测产品行为不变：本单只修用例定位方式，不修改任何产品源码——SC-01 ～ SC-04 验证的产品行为（跳过运行保留查询入口、精确查询、缺失补传、超时重试）保持原断言、原预期，全部继续通过。","### 界面展示","","不涉及界面改动：本单只消除测试用例的定位器歧义，产品界面、控件与文案均不调整。"],"removed":["## 现象","看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。","- 转通过用例：SC-03 缺失版本可发起原运行补传","- 转通过轮次：第 1 轮","- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:","- 当次运行：fulltest-2026-12-20T14-43-42-390Z.log","- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/fulltest-2026-12-20T14-43-42-390Z.log","重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。","1.","## 追加出现记录 2026-12-20T18:01:35.606Z","- 运行：fulltest-2026-12-20T18-01-31-914Z.log","- 转通过轮次：第 1 轮","- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-20T14:43:46.178Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"ctx","t":"- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）"},{"k":"del","t":"看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。"},{"k":"add","t":"看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。两天内出现两次（14:43 与 18:01），均为第 1 轮重跑转通过。"},{"k":"ctx","t":""},{"k":"del","t":"- 转通过用例：SC-03 缺失版本可发起原运行补传"},{"k":"add","t":"- 转通过用例：SC-03 缺失版本可发起原运行补传（方法 \u0060testMissingVersionOffersUpload\u0060）"},{"k":"ctx","t":"- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs"},{"k":"del","t":"- 转通过轮次：第 1 轮"},{"k":"del","t":"- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:"},{"k":"add","t":"- 转通过轮次：第 1 轮（两次记录一致）"},{"k":"add","t":"- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements"},{"k":"ctx","t":""},{"k":"del","t":"- 当次运行：fulltest-2026-12-20T14-43-42-390Z.log"},{"k":"del","t":"- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/fulltest-2026-12-20T14-43-42-390Z.log"},{"k":"add","t":"- 当次运行：fulltest-2026-12-20T14-43-42-390Z.log、fulltest-2026-12-20T18-01-31-914Z.log"},{"k":"add","t":"- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/"},{"k":"ctx","t":"- 被测提交：8222fc28af93ab76b6923a63f6fb65982120b5ed"},{"k":"ctx","t":""},{"k":"del","t":"重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。"},{"k":"add","t":"### 定位结论（分析阶段已查实，非猜测）"},{"k":"ctx","t":""},{"k":"add","t":"失败点在用例 SC-03 第 106 行：\u0060await f.page.reload()\u0060 之后用"},{"k":"add","t":"\u0060getByRole('button', { name: '发布', exact: true })\u0060 点击「发布」，偶发命中两个元素。页面上可访问名称恰为「发布」的 role=button 有两个（已逐一核对前端源码 \u0060scripts/web/\u0060）："},{"k":"add","t":""},{"k":"add","t":"1. 顶栏模块页签「发布」（\u0060index.html\u0060 的 \u0060.view-tab[data-view=\"build\"]\u0060，恒在）；"},{"k":"add","t":"2. 版本计划「发布」页签内的发布启动按钮（\u0060scripts/web/build.js\u0060 的 \u0060[data-rel-start]\u0060，选中版本并进入发布页签后渲染，与加载状态无关）。"},{"k":"add","t":""},{"k":"add","t":"版本计划页签「发布」（\u0060[data-step=\"release\"]\u0060）带 \u0060role=\"tab\"\u0060，不参与 button 角色匹配，与本次冲突无关。"},{"k":"add","t":""},{"k":"add","t":"用例先 \u0060page.reload()\u0060，看板按恢复逻辑（\u0060build.js\u0060 restoreView）把页面还原到「已选版本 + 发布页签」需要一点时间：点击先执行时页面上只有顶栏页签一个「发布」按钮（通过）；恢复渲染先完成时启动按钮已出现，同角色同名按钮变两个（strict mode violation，失败）。重跑时点击抢先于渲染，于是「转通过」。这是用例定位器歧义加时序竞争导致的偶发失败（flaky），产品行为本身没有错误，也不会影响线上用户。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"不必依赖偶发时序，按恢复渲染后的页面状态即可确定性复现："},{"k":"ctx","t":""},{"k":"add","t":"1. 准备环境与数据：按用例 SC-03 的装配打开看板发布模块（\u0060f_openRelease\u0060：已发布版本 + 一条 Git 成功、npm 跳过的历史运行，npm 桩按 E404 回复）。"},{"k":"add","t":"2. 从实际入口执行操作：发起一次缺失查询后执行 \u0060page.reload()\u0060，等看板把页面恢复到「已选版本 + 发布页签、发布数据已加载」（此时 \u0060[data-rel-start]\u0060「发布」启动按钮已在页面上）。"},{"k":"add","t":"3. 记录出现问题的位置及结果：执行 \u0060getByRole('button', { name: '发布', exact: true }).click()\u0060，Playwright 严格模式报「resolved to 2 elements」。原用例失败与否取决于恢复渲染与点击的先后，因此只在全量测试中偶发。"},{"k":"add","t":""},{"k":"ctx","t":"## 期望行为"},{"k":"ctx","t":""},{"k":"del","t":"## 追加出现记录 2026-12-20T18:01:35.606Z"},{"k":"add","t":"- EXPECT-01 用例对「发布」模块页签的定位无歧义且确定通过：SC-03 重载后点击模块页签应使用页签自身的稳定属性定位（\u0060.view-tab[data-view=\"build\"]\u0060），不再按可访问名称裸定位；修订后的 SC-03 连续多次运行全部通过，不再出现 strict mode violation，用例意图（回到发布模块继续操作版本与发布页签）不变。验收：修订后的用例文件连续运行（本分析实跑 4 轮）每轮 4 例全绿、ESLint 0 错误 0 警告。"},{"k":"add","t":"- EXPECT-02 被测产品行为不变：本单只修用例定位方式，不修改任何产品源码——SC-01 ～ SC-04 验证的产品行为（跳过运行保留查询入口、精确查询、缺失补传、超时重试）保持原断言、原预期，全部继续通过。"},{"k":"ctx","t":""},{"k":"del","t":"- 运行：fulltest-2026-12-20T18-01-31-914Z.log"},{"k":"del","t":"- 转通过轮次：第 1 轮"},{"k":"del","t":"- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:"},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"不涉及界面改动：本单只消除测试用例的定位器歧义，产品界面、控件与文案均不调整。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261220-020/design.md","status":"M","lines":{"added":["> 由 Agent 在分析阶段补充，人可随时批注。","- 引入来源：BUG-20261218-019（已核实存在）。该单修复「npm 跳过的历史运行保留查询 / 补传入口」时新增了本用例文件，SC-03 在补传路径里写入了对「发布」模块页签的角色裸定位（\u0060getByRole('button', { name: '发布', exact: true })\u0060，文件第 106 行）——偶发失败的定位器随该单进入仓库。","按「上下文调用链」把同一能力（点击「发布」）的所有使用点列全，逐一核查：","","| 使用点 | 位置 | 点击时的页面状态 | 是否受影响 |","| --- | --- | --- | --- |","| SC-03 补传路径 | \u0060scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs\u0060（原 106 行） | \u0060page.reload()\u0060 后页面恢复到「已选版本 + 发布页签」，启动按钮 \u0060[data-rel-start]\u0060（可访问名称同为「发布」）与顶栏页签并存，恢复渲染与点击存在时序竞争 | 受影响（本单根因，两次全量失败均在此） |","| 共享装配 \u0060i_openBuild\u0060 | \u0060scripts/tests/lib/lite-build-util.mjs\u0060 第 17 行 | 看板刚打开、尚未进入发布模块，页面只有顶栏「发布」页签一个同名按钮，时机确定 | 不受影响（写明核查依据，不改动） |","| \u0060release-items-detail-req-20261216-015.test.mjs\u0060 第 130 行 | 同文件 | 点击时停留在「需求和 Bug」页签且抽屉打开，发布启动按钮未渲染，同名按钮只有顶栏一个，时机确定 | 不受影响（写明核查依据，不改动） |","","根因：页面同时存在两个可访问名称恰为「发布」的 role=button（顶栏模块页签 \u0060.view-tab[data-view=\"build\"]\u0060、发布启动按钮 \u0060[data-rel-start]\u0060，后者见 \u0060scripts/web/build.js\u0060 renderReleasePane，与加载状态无关恒渲染）；SC-03 用角色裸定位点击模块页签，重载恢复渲染快于点击时即报 strict mode violation，重跑时点击抢先则转通过——偶发（flaky），产品行为无错。","","只修用例，不改产品：","1. SC-03 的模块页签点击改为按页签自身稳定属性定位 \u0060.view-tab[data-view=\"build\"]\u0060，意图不变（重载后回到发布模块），定位无歧义且与恢复渲染时序无关；在用例处留注释说明原因（BUG-20261220-020）。","2. 产品侧不调整（两处「发布」按钮语义不同、各自场景下名称合理；给启动按钮改可访问名称会牵动现有定位与无障碍文案，收益不抵风险）。若后续流程再出现重载后点同名按钮的需求，应直接沿用属性定位（本条作为约定留档）。","3. \u0060i_openBuild\u0060 与 release-items-detail 两处角色定位当前时机确定，本单不动，避免扩大改动面；其风险已在根因表中留档，将来出现同类偶发时按同一方式改为属性定位。","","**开源选型（REQ-20260909-015）**：本单不引入任何依赖，纯用例定位方式修订，不涉及开源库引入（无 licenses.md）。","","## 实施记录（开发阶段）","","- 现场核对：分析阶段已在条目工作区完成修订——\u0060scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs\u0060 的 SC-03 重载后模块页签点击由角色裸定位改为 \u0060.view-tab[data-view=\"build\"]\u0060 属性定位并留 BUG-20261220-020 注释；\u0060git diff dev...HEAD\u0060 确认本单改动只有该测试文件 1 处定位语句（+3 行注释）与条目文档，产品源码零改动（EXPECT-02 成立）。","- 验证（v2 口径，只跑 lint 与本单关联用例）：","  - \u0060npm run lint\u0060（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。","  - \u0060node --test scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs\u0060 连续 4 轮：每轮 4/4 通过，0 失败。","  - 稳定性复核：单跑 4 轮全绿后，与相邻同族文件（\u0060release-items-detail-req-20261216-015\u0060、\u0060release-npm-effective-target-bug-20261219-004\u0060、\u0060release-auto-refresh-bug-20261219-003\u0060）并行跑一次，4 文件 13/13 全部通过，无并行失败。","- 结论：修订满足 EXPECT-01（定位无歧义、多轮确定通过）与 EXPECT-02（既有断言、种子与桩逐字未动），无需新增用例，test-cases.md 维持分析阶段登记不变。","","","- 修订只改一行定位语句，四个用例的产品断言、种子与桩全部不变；已实跑 4 轮均 4/4 通过，ESLint 0 错误 0 警告。","- 全量测试中其余用例不引用本文件的定位语句，无连带影响；\u0060npm run lint\u0060 与全量由开发 / 发布流程照常把关。"],"removed":["> 由 Agent 在 /dev 开发前补充，人可随时批注。","本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# 设计 — BUG-20261220-020 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传"},{"k":"ctx","t":""},{"k":"del","t":"> 由 Agent 在 /dev 开发前补充，人可随时批注。"},{"k":"add","t":"> 由 Agent 在分析阶段补充，人可随时批注。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：BUG-20261218-019（已核实存在）。该单修复「npm 跳过的历史运行保留查询 / 补传入口」时新增了本用例文件，SC-03 在补传路径里写入了对「发布」模块页签的角色裸定位（\u0060getByRole('button', { name: '发布', exact: true })\u0060，文件第 106 行）——偶发失败的定位器随该单进入仓库。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"按「上下文调用链」把同一能力（点击「发布」）的所有使用点列全，逐一核查："},{"k":"add","t":""},{"k":"add","t":"| 使用点 | 位置 | 点击时的页面状态 | 是否受影响 |"},{"k":"add","t":"| --- | --- | --- | --- |"},{"k":"add","t":"| SC-03 补传路径 | \u0060scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs\u0060（原 106 行） | \u0060page.reload()\u0060 后页面恢复到「已选版本 + 发布页签」，启动按钮 \u0060[data-rel-start]\u0060（可访问名称同为「发布」）与顶栏页签并存，恢复渲染与点击存在时序竞争 | 受影响（本单根因，两次全量失败均在此） |"},{"k":"add","t":"| 共享装配 \u0060i_openBuild\u0060 | \u0060scripts/tests/lib/lite-build-util.mjs\u0060 第 17 行 | 看板刚打开、尚未进入发布模块，页面只有顶栏「发布」页签一个同名按钮，时机确定 | 不受影响（写明核查依据，不改动） |"},{"k":"add","t":"| \u0060release-items-detail-req-20261216-015.test.mjs\u0060 第 130 行 | 同文件 | 点击时停留在「需求和 Bug」页签且抽屉打开，发布启动按钮未渲染，同名按钮只有顶栏一个，时机确定 | 不受影响（写明核查依据，不改动） |"},{"k":"add","t":""},{"k":"add","t":"根因：页面同时存在两个可访问名称恰为「发布」的 role=button（顶栏模块页签 \u0060.view-tab[data-view=\"build\"]\u0060、发布启动按钮 \u0060[data-rel-start]\u0060，后者见 \u0060scripts/web/build.js\u0060 renderReleasePane，与加载状态无关恒渲染）；SC-03 用角色裸定位点击模块页签，重载恢复渲染快于点击时即报 strict mode violation，重跑时点击抢先则转通过——偶发（flaky），产品行为无错。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"只修用例，不改产品："},{"k":"ctx","t":""},{"k":"add","t":"1. SC-03 的模块页签点击改为按页签自身稳定属性定位 \u0060.view-tab[data-view=\"build\"]\u0060，意图不变（重载后回到发布模块），定位无歧义且与恢复渲染时序无关；在用例处留注释说明原因（BUG-20261220-020）。"},{"k":"add","t":"2. 产品侧不调整（两处「发布」按钮语义不同、各自场景下名称合理；给启动按钮改可访问名称会牵动现有定位与无障碍文案，收益不抵风险）。若后续流程再出现重载后点同名按钮的需求，应直接沿用属性定位（本条作为约定留档）。"},{"k":"add","t":"3. \u0060i_openBuild\u0060 与 release-items-detail 两处角色定位当前时机确定，本单不动，避免扩大改动面；其风险已在根因表中留档，将来出现同类偶发时按同一方式改为属性定位。"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：本单不引入任何依赖，纯用例定位方式修订，不涉及开源库引入（无 licenses.md）。"},{"k":"add","t":""},{"k":"add","t":"## 实施记录（开发阶段）"},{"k":"add","t":""},{"k":"add","t":"- 现场核对：分析阶段已在条目工作区完成修订——\u0060scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs\u0060 的 SC-03 重载后模块页签点击由角色裸定位改为 \u0060.view-tab[data-view=\"build\"]\u0060 属性定位并留 BUG-20261220-020 注释；\u0060git diff dev...HEAD\u0060 确认本单改动只有该测试文件 1 处定位语句（+3 行注释）与条目文档，产品源码零改动（EXPECT-02 成立）。"},{"k":"add","t":"- 验证（v2 口径，只跑 lint 与本单关联用例）："},{"k":"add","t":"  - \u0060npm run lint\u0060（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。"},{"k":"add","t":"  - \u0060node --test scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs\u0060 连续 4 轮：每轮 4/4 通过，0 失败。"},{"k":"add","t":"  - 稳定性复核：单跑 4 轮全绿后，与相邻同族文件（\u0060release-items-detail-req-20261216-015\u0060、\u0060release-npm-effective-target-bug-20261219-004\u0060、\u0060release-auto-refresh-bug-20261219-003\u0060）并行跑一次，4 文件 13/13 全部通过，无并行失败。"},{"k":"add","t":"- 结论：修订满足 EXPECT-01（定位无歧义、多轮确定通过）与 EXPECT-02（既有断言、种子与桩逐字未动），无需新增用例，test-cases.md 维持分析阶段登记不变。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 修订只改一行定位语句，四个用例的产品断言、种子与桩全部不变；已实跑 4 轮均 4/4 通过，ESLint 0 错误 0 警告。"},{"k":"add","t":"- 全量测试中其余用例不引用本文件的定位语句，无连带影响；\u0060npm run lint\u0060 与全量由开发 / 发布流程照常把关。"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"2e62dd5","subject":"test: 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传 BUG-20261220-020","config":[],"tests":[{"path":"scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs","status":"M","added":[],"removed":[],"modified":["SC-03 缺失版本可发起原运行补传"],"unchanged":["SC-01 跳过上传的完成运行保留查询入口","SC-02 旧运行精确查到版本且没有上传","SC-04 查询失败可以再次查询且不会上传"],"harness":false,"unknown":false,"lines":{"added":["  // BUG-20261220-020：重载后恢复现场可能同时渲染顶栏「发布」模块页签与发布启动按钮（data-rel-start，","  // 可访问名称同为「发布」），按角色裸定位会偶发 strict mode violation；改按页签自身的","  // data-view 属性定位，意图（回到发布模块）不变且无歧义。","  await f.page.locator('.view-tab[data-view=\"build\"]').click();"],"removed":["  await f.page.getByRole('button', { name: '发布', exact: true }).click();"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":103,"rows":[{"k":"ctx","t":"  assert.equal(result.status, 200, \u0060已补齐目标后的原运行应能查询缺失版本：${JSON.stringify(result.json)}\u0060);"},{"k":"ctx","t":"  assert.equal(f.calls.filter(([action]) => action === 'publish').length, 0, '确认缺失之前只查询，不上传');"},{"k":"ctx","t":"  await f.page.reload();"},{"k":"del","t":"  await f.page.getByRole('button', { name: '发布', exact: true }).click();"},{"k":"add","t":"  // BUG-20261220-020：重载后恢复现场可能同时渲染顶栏「发布」模块页签与发布启动按钮（data-rel-start，"},{"k":"add","t":"  // 可访问名称同为「发布」），按角色裸定位会偶发 strict mode violation；改按页签自身的"},{"k":"add","t":"  // data-view 属性定位，意图（回到发布模块）不变且无歧义。"},{"k":"add","t":"  await f.page.locator('.view-tab[data-view=\"build\"]').click();"},{"k":"ctx","t":"  await f.page.locator(\u0060[data-ver-id=\"${i_VERSION.id}\"]\u0060).click();"},{"k":"ctx","t":"  await f.page.locator('[data-step=\"release\"]').click();"},{"k":"ctx","t":"  const upload = f.page.getByRole('button', { name: '补传 npm 包' });"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs","status":"M","added":[],"removed":[],"lines":{"added":["  // BUG-20261220-020：重载后恢复现场可能同时渲染顶栏「发布」模块页签与发布启动按钮（data-rel-start，","  // 可访问名称同为「发布」），按角色裸定位会偶发 strict mode violation；改按页签自身的","  // data-view 属性定位，意图（回到发布模块）不变且无歧义。","  await f.page.locator('.view-tab[data-view=\"build\"]').click();"],"removed":["  await f.page.getByRole('button', { name: '发布', exact: true }).click();"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":103,"rows":[{"k":"ctx","t":"  assert.equal(result.status, 200, \u0060已补齐目标后的原运行应能查询缺失版本：${JSON.stringify(result.json)}\u0060);"},{"k":"ctx","t":"  assert.equal(f.calls.filter(([action]) => action === 'publish').length, 0, '确认缺失之前只查询，不上传');"},{"k":"ctx","t":"  await f.page.reload();"},{"k":"del","t":"  await f.page.getByRole('button', { name: '发布', exact: true }).click();"},{"k":"add","t":"  // BUG-20261220-020：重载后恢复现场可能同时渲染顶栏「发布」模块页签与发布启动按钮（data-rel-start，"},{"k":"add","t":"  // 可访问名称同为「发布」），按角色裸定位会偶发 strict mode violation；改按页签自身的"},{"k":"add","t":"  // data-view 属性定位，意图（回到发布模块）不变且无歧义。"},{"k":"add","t":"  await f.page.locator('.view-tab[data-view=\"build\"]').click();"},{"k":"ctx","t":"  await f.page.locator(\u0060[data-ver-id=\"${i_VERSION.id}\"]\u0060).click();"},{"k":"ctx","t":"  await f.page.locator('[data-step=\"release\"]').click();"},{"k":"ctx","t":"  const upload = f.page.getByRole('button', { name: '补传 npm 包' });"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261220-020/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261220-020/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
