# 设计 — REQ-20261110-002 「待人工确认」的地方运行测试不要运行全量测试，只运行所涉及的用例即可

> 由 Agent 在 /dev 开发前补充，人可随时批注。本文件是分析轮给出的方案骨架与影响面，开发阶段在此落实并记录实施要点。

## 背景

确认闭环（待人工确认提交的「重新核验」「确认并继续」）目前在补交/候选清零后运行 `npm test --silent` 全量测试（`scripts/lib/confirm-store.mjs` 的 `i_runProjectTestsAsync`；`scripts/server.mjs` 的 `f_startConfirmTask` 注入包装它的 testRunner）。需求：这两处只运行本单涉及的用例。完整背景、痛点与规格见同目录 README.md。

## 方案

核心思路：把「跑什么测试」从固定的项目 test script（全量）换成按 SPEC-01 口径实时计算的涉及用例文件列表，执行器从 `npm test` 换成直连 `node --test <文件…>`。判定与执行都发生在确认闭环内部（`confirm-store`），页面与 API 协议不动。

### 1. 涉及用例集合的计算（新增只读 helper，confirm-store 内部）

- **git 历史路**：`git log --format=%H --grep=<itemId>` 取本单全部提交（自动收口 `test:` 组、终端人工补交、授权补交 `fix: 人工确认补交` 的消息均含单号，天然命中；提交规范核验保证单号在主题行）→ 逐提交 `git diff-tree --no-commit-id --name-only -r <hash>` 取文件清单。git 查询建议收在 git-flow 层实现并沿用 `--no-optional-locks` 只读前缀口径（SC-CONFIRM-30 断言核验流只读扫描均带该前缀，新增查询不带会撞红该既有用例）。
- **工作区路**：确认候选 `i_confirmScopeForRun` 的 `attributed + 人工计入的 uncertain`，加上挂起记录账面 `pendingManual`、`heldGroups.test`。
- 过滤条件：仓库根相对路径以 `i_TEST_PATH_PREFIX`（`scripts/tests/`）开头；两路并集去重排序。
- 只读：全部为查询命令，无任何写入；git 命令失败按空集容错（不阻断确认，最多退化为 SPEC-04 跳过）。
- 计算时点：`i_verifyCommitConfirm` / `i_confirmCommitContinue` 各自在进入测试复验分支时计算一次（continue 在授权补交之后计算，补交提交的测试文件经 git 历史路自然并入）。

### 2. 执行器改造（i_runProjectTestsAsync）

- 签名扩展：`i_runProjectTestsAsync(projectRoot, { timeoutMs, onSpawn, testFiles })`——`testFiles` 为涉及用例相对路径数组。
- `testFiles` 非空：`spawn('node', ['--test', ...files], { cwd: projectRoot, …现有 detached/进程组/超时/日志口径不变 })`，结果 `cmd` 为实际命令串（如 `node --test scripts/tests/a.test.mjs scripts/tests/b.test.mjs`；文件过多时 cmd 记录完整命令，展示层已有折叠）。
- `testFiles` 为空：`{ skipped: true, reason: '本单无涉及测试用例，按声明的文件范围核验' }`。
- 不再读取/执行 package.json 的 test script（npm 与 pretest 均不再参与）；`项目无 package.json` 与 `未配置测试脚本` 的旧 skipped 分支由「涉及用例为空」口径取代。
- 超时、进程组整组终止、`exit`（非 `close`）结算、tail 截取等既有工程口径保持。

### 3. 调用方接线

- `i_verifyCommitConfirm` / `i_confirmCommitContinue`：测试复验分支先算涉及用例集合，把文件列表传给 testRunner。`testRunner` 注入签名从 `(projectRoot)` 扩展为 `(projectRoot, testFiles)`（server.mjs 的包装同步适配）；CLI/直连调用方缺省走改造后的 `i_runProjectTestsAsync`。
- 失败文案模板不变：`测试未通过（${test.cmd} 退出码 ${test.exitCode}）`——`cmd` 值自然变为实际命令。
- `runTests` 开关（verify 的 `params.runTests !== false`、continue 的缺省 true）语义不变：关时不跑测试。

### 4. 影响面

| 位置 | 变化 |
| --- | --- |
| `scripts/lib/confirm-store.mjs` | 新增涉及用例计算 helper；`i_runProjectTestsAsync` 支持文件列表；verify/continue 传列表 |
| `scripts/server.mjs`（f_startConfirmTask） | testRunner 包装适配新签名（透传文件列表、沿用超时与 onSpawn） |
| `scripts/web/app.js` | 不改（cmd 数据驱动展示） |
| i18n | 不涉及（确认面板文案为既有中文直写，模板串不变） |
| 既有用例装配 | mock 命令从 `npm` 扩展到 `node --test` 拦截，并播种涉及用例与 git 历史（见 test-cases.md 影响清单；含第二实例的用例必须用 `t_onRun` 钩子时序模式，不能整名遮蔽 node——命令只拦截 `--test`，服务启动继续走内置命令；需在 teardown 撤销钩子） |

**开源选型（REQ-20260909-015）**：本单不引入新的第三方库（执行器用 Node 内置 `node --test` 子进程，无 npm 依赖变化），无新增 licenses.md 事项。自研理由：所需能力（按文件列表运行内置 test runner、git 只读查询）均为 Node/git 原生能力，无合适库可替代且引入成本高于数十行自研。

## 风险与边界

- **测试覆盖语义收窄是本单的有意行为**：确认闭环不再验证「全仓全量绿」，只验证本单涉及用例。全量回归仍由开发纪律（未开 litenvi 项目）与 CI/人工保证。README「实施边界与后续建议」记录了确认时不再附带 lint 的变化，开发阶段仍须实际运行 lint。
- **git 历史查询成本**：`log --grep` + 逐提交 diff-tree 只在人工点确认/核验时执行；本轮未测量大仓库耗时。查询失败容错为空集（退化为跳过测试），不阻断确认。
- **cmd 展示长度**：涉及文件很多时命令串较长，页面已有 `<details>` 折叠与 tail 截断，无需专门处理。
- **非 node --test 项目**：沿用产品既有 `scripts/tests/` 布局假设（与收口 test 组同源），通用适配见 README「实施边界与后续建议」，不在本单范围。
- **不改变的行为边界**：指纹绑定、归属选择、授权补交、幂等/过期写回守卫、队列暂停恢复、60 分钟超时口径、stage 阶段上报全部保持；本单只改「测试复验跑哪些用例、用什么命令」。

## 本轮分析交接

复用 litenvi-node 0.1.0 与现有内存文件、Git、命令和真实页面装配，不新增依赖或框架能力。4 个登记用例分别验证重新核验、补交后并集、空集跳过和失败拦截；全部通过页面按钮驱动完整生产逻辑。命令替身仅控制外部测试进程的退出，不替代确认、补交或选例业务。真实 lint、关联测试与未覆盖范围见 test-cases.md 用例统计。
