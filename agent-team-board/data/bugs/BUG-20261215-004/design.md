# 设计 — BUG-20261215-004 已安装依赖与清单版本不一致时没有任何提示，带着错版本跑测试与合回会大片失败且看不出原因

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261215-001。该单的最终结论是：看板目录滞留安装的 litenvi-node 1.1.0（其 lite-cmd-git 对 `git diff --name-only --no-renames <SHA> HEAD` 静默返回空）是触发缺陷，升级依赖（REQ-20261214-014）即修复；但那次事故同时暴露了一个环境缺口——ATB 从不核对「实际安装的依赖版本」与「清单/锁文件声明」是否一致，装错版本时静默带病运行。BUG-20261215-001 的 design.md「风险与边界」明确把「依赖一致性防御预检」列为可选新增能力、建议单独登记，本单即该建议的落实。
- 追溯链：litenvi-node 依赖本身由 REQ-20261106-003 引入本仓（当时安装 1.1.0），REQ-20261214-014 升级到 1.2.0 时因主工作区未重新安装而触发了本单要防的场景。两个单号均已核验存在。

## 根因分析

**直接原因**：ATB 的两个动手入口在执行前没有任何环境一致性检查，node_modules 与锁文件的漂移被静默放行。

**调用链核对（四道检查步骤四）**：

1. **发起项目根全量测试**：`scripts/lib/batch.mjs` 的 `f_runRoundFullTest`（合回后自动发起与 `atb loop fulltest --rerun` 复测都进这里）→ `f_fulltestCommandOf` 选命令（Node 项目为 `npm test`）→ `f_runFullTestCommand` 直接执行。从读取循环状态到拉起 npm 进程之间没有对项目根 node_modules 的任何检查。定时全量测试（`scripts/lib/cron-tasks.mjs`，REQ-20261209-001 起两段编排 `npm run lint` + `npm run test:coverage`）同样在项目根直接拉起 npm，也没有检查。
2. **收口合回**：`scripts/lib/worktree.mjs` 的 `f_mergeBack`（同步孪生：上报即合回、autocommit 重试、手动收口、串行合回 `f_mergebackOne` → `i_retryAutoCommit` 都汇入）与 `f_mergeBackAsync`（异步孪生：看板空闲补做、确认续做）从读取工作区记录开始就直接进入收编现场、合回前验证、快进合回的流程，全程不核对项目根依赖。
3. **同一能力的其他使用点**：发布前 main 全量测试（`scripts/lib/build-main-test.mjs`）在项目外的隔离目录检出后**自行 npm install**，node_modules 由本次安装生成、天然与锁文件一致，不属于漂移通道（核对对它是多余的；其安装失败已有明确报错）。合回前验证（`i_runCloseoutChecks`）在**条目工作区**跑 lint 与关联用例，用的是工作区自己的 node_modules；工作区依赖漂移是另一个通道，本单不扩过去（见「风险与边界」）。

**为什么报错指向业务逻辑**：旧版本的依赖照常被加载并参与收口盘点的 Git 命令（事故中 1.1.0 返回空差异），兜底闸如实拦下了「看似计划外的改动」——每一层都在按自己的合同工作，只有最底层的「装的不是声明的」没人检查。

## 方案

**在两个动手时点前各插入一次依赖一致性核对**，核对逻辑为同一个共享检查，两个入口各自调用：

1. **核对内容**：读项目根 `package-lock.json` 的 `packages` 映射，对每个顶层 `node_modules/<包名>` 条目，比对锁文件记录的 `version` 与项目根 `node_modules/<包名>/package.json` 实际写入的 `version`。锁文件条目带 `optional: true` 的跳过（可选依赖未安装是合法状态）。发现不一致（含实装目录缺失且非 optional）即视为不通过。
2. **调用时点**：ATB 在项目根发起全量测试命令的两个链路各调一次——`scripts/lib/batch.mjs` 的 `f_runRoundFullTest`（合回后自动发起与 `--rerun` 复测共用）与 `scripts/lib/cron-tasks.mjs` 的定时运行链路（`npm run lint` 段执行前）；收口合回两个孪生入口 `f_mergeBack` 与 `f_mergeBackAsync` 在进入合回流程之前各调一次。同一检查函数，五处调用，不各自造逻辑。
3. **不通过时**：不执行后续动作（不发测试命令、不合回），给出点名提示，四要素齐备——包名、实际安装版本、锁文件声明版本、修复命令（`npm install` / `npm ci`）。多个包不一致时逐个列出，不只在第一个就截断信息。CLI 通道以失败结束输出提示；经 loop 通道的留痕按既有字段记录原因（复用 fulltestRun 的 reason / worktree 记录 reason 的既有展示位，不新增字段）。
4. **通过或跳过时**：完全静默——一致性成立时照常执行，输出与步骤零增加；项目根没有 package.json 或没有 package-lock.json、或文件解析失败时跳过核对（不阻塞），保证非 Node 项目与异常清单不受影响。

**开源选型（REQ-20260909-015 口径核对）**：评估结论是无合适开源库——本核对只需读两个已知位置的 JSON 并比对版本字符串（npm 自身的 `npm ci --dry-run` 语义不符：它会重算整棵依赖树，耗时且语义超出「核对已装版本」；lockfile-lint 等库校验锁文件本身的内容规范，不做「锁文件 vs node_modules」比对）。自研理由：实现是少量文件读取与字符串比较，引入依赖反而增加被本单同类问题（依赖漂移）影响的面。不引入开源库，不创建 licenses.md。

## 风险与边界

- **核对范围是项目根（看板目录）**：事故与高发场景都发生在这里。条目工作区自身的 node_modules 漂移（工作区里跑的合回前验证用例）不在本单范围——工作区按锁文件独立装配，漂移概率低，且合回前验证的报错会落在工作区语境里较易归位；如需覆盖另行登记。
- **发布前 main 全量测试不加核对**：隔离目录由当次 npm install 生成 node_modules，天然一致（见根因分析第 3 点）。
- **定时全量测试通道**：README EXPECT-01 已列为适用通道（同样在项目根拉起 npm）。红灯用例经串行合回与 `--rerun` 两个入口驱动；定时任务链路调用同一检查函数，通道差异只在触发器与命令形态（两段编排），专用装配不另设用例（见 test-cases.md 未覆盖范围）。
- **性能**：核对只读锁文件与顶层包的 package.json（数量为项目顶层依赖数），每次动手前一次，无网络访问；对本仓（数百个顶层条目）毫秒级，不构成可感知延迟，不设性能断言。
- **包管理器边界**：只认 npm 的 package-lock.json。pnpm / yarn / bun 项目的锁文件不是 package-lock.json，按「无锁文件」跳过核对，不受影响。
- **锁文件解析失败**（JSON 损坏、结构不符合 packages 映射约定）按「无有效锁文件」跳过核对，不阻塞测试与合回——本单目标是提示「装错版本」，锁文件本身损坏属于另一类环境问题，不在这里扩大。
- **提示形态的既有通道复用**：核对不新增看板界面与字段；CLI 输出与既有留痕 reason 字段承载提示。若实现中发现既有字段放不下四要素，优先放 CLI 输出，留痕放短摘要，不为此改界面。

## 实施记录（开发，2026-12-15）

按上述方案实施完成，要点与实现时的补充决策如下。

### 新增共享检查模块

- 新增 `scripts/lib/deps-consistency.mjs`（叶子模块，不回引 core / batch / worktree，无依赖循环）：
  - `i_depsConsistencyOf(projectRoot)` 返回 `{ ok, problems }`；核对只读项目根 `package-lock.json` 的 `packages` 映射与 `node_modules/<包名>/package.json`，逐条比对版本字符串。
  - `i_depsConsistencyMessage(problems)` 拼四要素提示：包名、实际安装版本（缺失时写「未安装」+ 声明版本）、锁文件声明版本、修复命令（`npm install` 或 `npm ci`）；多个包逐个列出，不在第一个截断。
  - 跳过口径（design 风险边界的落地）：没有 package.json、没有 package-lock.json、锁文件解析失败或无 `packages` 映射即跳过；`optional: true`、`link: true` 条目跳过；实装目录是符号链接时跳过（`npm install --no-save ../<本地包>` 的本地链接是本仓登记过的合法开发状态，版本随链接目标走，不属漂移证据，避免把本地链接误报成不一致）；只看顶层条目，嵌套 `node_modules/a/node_modules/b` 不在核对范围。

### 五个调用点的落位

1. **全量测试（batch.mjs `f_runRoundFullTest`）**：在既有「已有运行中/已完成记录则不重复发起」闸门之后、写 running 记录之前核对。不通过时按既有 `start-failed` 口径把四要素提示写进 `loop.fulltestRun.reason`（复用既有展示位，不新增字段），不拉起 npm 进程；合回后自动发起与 `--rerun` 复测共用此闸。
2. **显式复测 CLI（batch.mjs `i_loopFulltest` --rerun 分支）**：识别返回记录是依赖核对拦截（reason 以固定前缀「依赖一致性核对未通过」开头，前缀常量由共享模块导出）时抛 `i_AtbError`——CLI 以失败结束、stderr 给出四要素提示；留痕已在 loop 状态（loop check 可见）。启动失败（npm 进程拉不起来）的既有行为不变，仍返回记录不抛错。
3. **定时全量测试（cron-tasks.mjs `f_executeRun`）**：插在 `npm run lint` 段 spawn 之前。不通过时按环境级失败落账（run.lint.error 与 summary 记四要素提示、四阶段标记、不自动提 Bug），与 lint 进程启动失败既有口径同形。
4. **同步合回（worktree.mjs `f_mergeBack`）与异步孪生（`f_mergeBackAsync`）**：核对放在「工作区有效、将真正执行合回」的位置——即 `rec.cleanup` 清理续做分支与「工作区不存在」失败分支之后。**实施中发现的边界修正**：核对最初放在入口第一行，worktree-lifecycle SC-09（依赖安装失败后重试）被拦红——该场景第一次合回已把锁文件改动快进进 dev、随后主工作区 npm install 失败，重试进入 `f_mergeBack` 时走 `rec.cleanup` 续做分支去补装依赖；若入口先核对，会形成「要等安装修好才放行、放行才安装」的死锁。因此核对只拦新合回动作，放行安装/复验续做——安装本身就是对齐实装与锁文件的手段。不通过时按合回失败口径：`rec.state='merge-failed'`、reason（≤200 字）与 errorFull（全文）留痕，工作区不动、dev 不变。

### 与方案的差异说明

- 方案写「进入合回流程之前各调一次」，实现落位为「将真正执行合回动作之前」（续做分支之后），原因是上述 SC-09 死锁；对 EXPECT-02 的全部通道（串行合回、上报即合回、异步补做、autocommit 重试首次合回）核对仍然在合回动作之前生效，行为符合 README 预期。
- 复测入口 `--rerun` 的 CLI 失败形态按「CLI 通道以失败结束」落地为抛错（退出码非 0）；串行合回通道沿用既有「逐条合回、失败不阻塞后续」的输出形态（每条失败原因即四要素提示），不改变该命令的退出码约定。

### 验证记录

- `npm run lint`：通过（退出码 0，0 错 0 警）。
- 本单关联用例 `node --test scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs`：3 例全部通过（SC-01 / SC-02 / SC-03，实现前为红灯）。
- 用例影响说明反查的关联既有用例复核（实现后全部通过）：dev-loop-fulltest-bug-20261212-010 + dev-loop-fulltest-rerun-req-20261214-007 + dev-loop-concurrency-req-20261212-001（16 例）、worktree-lifecycle-req-20261125-005（69 例）、swift-stack / swift-filter / swift-manifest + autocommit-manual + root-doc-closeout（24 例）、cron-real-two-step + cron-abort-group-kill + cron-shutdown-cleanup + cron-shutdown-paths（7 例）、closeout-timeout + confirm-continue-async + deferred-mergeback-async + merge-state-cli + deferred-mergeback-server-timer（8 例）、status-accepted-return-worktree + refine-autocommit + case-registration + report-mapping-feedback（29 例）。

## 复工复验记录（2026-12-16，dev-e1）

上一轮（dev-7，run-20261215-1050）上报后被人工退回已计划（撤单重排），本次复工复用原工作区、同步来源分支 dev 后复验，实现与文档未改动：

- `npm run lint`：通过（退出码 0，0 错 0 警）。
- 本单关联用例：3 例全部通过（SC-01 / SC-02 / SC-03）。
- 关联既有用例复核：上表所列 22 个文件共 155 例全部通过；自上轮验证以来 dev 同步只带入 doc 类提交（未触及 scripts/），代码基线与上轮一致。
