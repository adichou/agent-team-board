# BUG-20261218-012 合回后全量测试在 pretest lint 阶段失败时被记为通过

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T02:29:02.490Z

## 问题现象

合回后的全量测试由 ATB 自动发起 npm test。项目的 test 脚本带 pretest（如 npm run lint）时，pretest 失败会让 npm test 以非 0 退出，且输出里没有任何 TAP 用例结果——测试进程根本没启动。**先说结论**：这种轮次曾被账本记为 passed、notice 写「真实通过」，实际一条测试都没有执行。

**分析轮核查后的定位（2026-12-18）**：这个误判有两层原因，要分开看——

1. **判定代码本身已经修好**：「npm test 非 0 退出且解析不出任何 TAP 失败用例时不得记为通过」已由 BUG-20261217-013 在 2026-12-17 07:58 修入 fix-timer（`scripts/lib/batch.mjs` `f_runRoundFullTest` 判定行为 `Boolean(rerun && !failures.length)`），并带有已转绿的登记用例。拿仓库当前代码复跑同场景，留痕是 failed、notice 写「真实失败」，行为正确。
2. **两次现场误判是「旧发布版构建在执行判定」造成的**：调度提示词让合回子代理「在项目根执行 `atb loop mergeback`」，`atb` 命令经 PATH 解析到本机全局安装的 npm 发布版（`/usr/local/bin/atb` → `/usr/local/lib/node_modules/agent-team-board`，2.0.1，2026-12-15 08:21 安装）。该构建的判定还是修复前的旧逻辑（`const passed = !failures.length`——清单为空就当通过），于是 pretest 失败被记成 passed。执行构建与仓库代码不一致、且没有任何校验拦截，这正是 BUG-20261218-013 登记的问题。

**实测记录（idiom-defense，2026-12-18，两次）**：

1. 日志 agent-team-board/runtime/dispatch/fulltest-2026-12-17T23-40-31-601Z.log（被测提交 42fbb36）：内容为 pretest 的 eslint 输出，16 个 error，结尾「Command failed: npm test」。loop check 当时给出的状态是通过，调度员已归档为 pass。
2. 日志 agent-team-board/runtime/dispatch/fulltest-2026-12-18T02-27-18-047Z.log（被测提交 183c77e）：全文 20 行，pretest 的 eslint 报 1 个 error，结尾「Command failed: npm test」。loop check --json 的 fulltest.status 为 passed，notice 同样写「真实通过」。调度员读日志后发现并改为复测。

两次发生时间（本地 12-18 07:40 与 10:27）都在修复落库之后，且日志原件已被清理；结合上面第 2 点的构建核查，判定为旧构建执行所致（证据链见 design.md 根因分析）。

两次的 eslint 失败本身是环境原因（合回后依赖安装把本地调试链接换回 npm 版插件，见 BUG-20261218-005），与本条要修的留痕问题无关；这里的问题是失败没有被如实记录、而且账本上看不出「这轮根本没跑测试」。

**除判定与构建两层外，还剩一个真实的留痕缺口**：即便账本正确记了 failed，留痕里也只有「npm test 退出码 1」和 notice 的「真实失败」，与「测试跑过、有用例失败」的轮次无法区分——调度方不看日志原文就不知道这轮测试没执行。这是本单要在代码里补的部分（EXPECT-02，红灯用例已登记）。

对照：同一项目测试真正执行并有红灯时（如 fulltest-2026-12-18T00-41-16-067Z.log，24 例失败，有完整 TAP 汇总），状态正确记为 failed。

## 复现步骤

前置：一个看板项目的 `package.json` 里 `test` 脚本带 `pretest`（pretest 里跑一个会失败的命令，如 lint）；有已计划条目完成上报、待合回。

按执行构建分两种结果，对照复现：

1. 让一次合回成功并触发自动全量测试（`atb loop mergeback` 处理完待合回条目后自动发起 npm test）。
2. **用修复前的发布版构建执行**（如本机 2026-12-15 安装的 2.0.1 全局包，`/usr/local/lib/node_modules/agent-team-board/scripts/lib/batch.mjs` 里判定仍是 `const passed = !failures.length`）：`atb loop check` 的 fulltest.status 为 **passed**，notice 写「真实通过」，日志结尾为 `Command failed: npm test`、没有任何 TAP 汇总；此时 `atb loop fulltest --result pass` 归档能成功——两次现场误判即此形态。
3. **用含 BUG-20261217-013 修复的仓库代码执行同场景**：fulltest.status 为 **failed**，reason 写「npm test 退出码 1」，notice 写「真实失败」——判定正确，但留痕与 notice 都不说明「测试未执行」，与「有用例失败」的轮次无法区分（本单 EXPECT-02 要补的缺口，红灯用例 SC-01 / SC-02 当前在此断言上为红）。

## 预期行为

- **EXPECT-01 npm test 非 0 退出时，无论有没有 TAP 输出，都不能记为通过**：这一轮留痕为 failed，reason 点名命令与退出码。已由 BUG-20261217-013 落地并有登记用例（`dev-loop-fulltest-pretest-fail-bug-20261217-013` SC-01），本单作为基线复跑，不重复登记。
- **EXPECT-02 「测试未执行」的轮次要能一眼区分**（本单新行为）：npm test 非 0 退出且输出中没有任何 TAP 用例结果（测试进程未启动，如 pretest lint 失败）时，留痕 reason、`loop mergeback` 返回与 `atb loop check` 的 notice、以及全量测试日志都要如实写明「测试未执行」；留痕状态仍为 failed、reason 仍保留「命令 退出码 N」的既有前缀。验收：`fulltest.reason` 同时含「退出码 1」与「测试未执行」；notice 含「真实失败」与「测试未执行」、不含「真实通过」；日志原文保留 pretest 失败输出且有 ATB 写入的「测试未执行」说明。
- **EXPECT-03 notice 文案与真实结果一致，不出现「真实通过」**：已由 BUG-20261217-013 落地（同上护栏 SC-02 前半），本单作为基线复跑。
- **EXPECT-04 「申报须与真实结果一致」的归档校验对这一支同样生效**：这类轮次 `--result pass` 被拒（与真实结果不一致）、`--result fail` 可归档，归档后 loop 回空闲。校验逻辑按账本状态通用生效（已落地），本单用例 SC-02 的基线断言一并覆盖。

### 界面展示

不涉及界面改动：本单只改全量测试留痕的 reason 内容、notice 文案与日志注记，Status Board 任务页对 fulltestRun 的展示沿用既有渲染（读取同一留痕记录的文本字段），不新增或调整界面控件。

## 影响面（本单核查过的通道）

**代码改动面**（开发轮实施）：`scripts/lib/batch.mjs` 的 `f_runRoundFullTest`（npm 分支「非 0 退出且无任何 TAP 用例结果」时给留痕记录加「测试未执行」标记并扩写 reason）、`f_fulltestNotice`（该标记下 notice 附「测试未执行」）、`f_writeFullTestLog`（日志头加注记）。

**只读通道核查**（判定修复与标记新增后各处行为随之归正，均不需另行改动）：

- `loop mergeback` / `atb loop fulltest --rerun` 返回的 notice 与 `atb loop check` 的 fulltest 字段、notice——同一留痕记录的人话视图（`f_fulltestView`，reason 截 120 字符内仍含「退出码」与「测试未执行」）。
- `atb loop fulltest --result` 的申报一致性校验——按账本 status 比对，本单不改 status 取值（仍 failed），校验行为不变。
- Status Board 任务页对全量测试状态的展示——读同一留痕视图，纯文本字段，无界面改动。
- 全量测试日志（`runtime/dispatch/fulltest-*.log`）——新增 ATB 头注记，原样输出保留。

**核查过、无此问题、不在本单改动面**：

- 发版侧 main 全量测试 `scripts/lib/build-main-test.mjs`（原影响面一节点名的地方）：退出码非 0 且解析不出失败清单时直接记 failed，`f_tapSummary` 为空只影响展示计数（tests 为空），判定正确；BUG-20261217-013 的设计文档已核查过同一结论。
- 定时任务通路 `scripts/lib/cron-tasks.mjs`：非 0 且无 TAP 汇总走「lint 失败，测试未运行」专门路径，早已正确。
- 发布流程 dev 全量测试步骤 `scripts/lib/build-publish.mjs`：无失败清单时按失败抛错，正确。

**执行构建通道**（本单不修代码，交接人工与关联单）：`atb` 命令经 PATH 解析到全局安装的 npm 发布版，构建落后于仓库代码且无一致性校验——由 BUG-20261218-013 承接校验能力；让修复真正生效还需重新发布 npm 包并升级本机全局安装（人工操作，见 design.md 方案）。

## 关联

- BUG-20261217-013：同一误判形态的判定修复（已落库），本单基线与护栏来源。
- BUG-20261218-005：本次两次误判的直接诱因（pretest lint 失败的环境原因）。
- BUG-20261218-013：执行构建与仓库代码无一致性校验（现场误判得以发生的通道，已单独登记，本单不修）。
