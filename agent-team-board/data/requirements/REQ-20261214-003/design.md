# 设计 — REQ-20261214-003 定时任务创建时要检测package.json 中是否配置了 lint 和 test:coverage ，如果没有，需要提示用户，并在用户确认下帮用户设置。设置成功后方可创建定时任务

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

创建定时任务（POST `/api/cron-tasks`）目前只校验名称、cron 表达式、时区，不检查项目 `package.json` 的脚本配置；缺脚本要到每轮运行时才失败并提 Bug（REQ-20261209-001 SPEC-04/05 的运行时兜底）。本单把检查前移到创建时：缺脚本不落任务，先提示，用户确认后由看板代写缺失脚本，设置成功才算创建完成。

## 方案

### 服务端（scripts/server.mjs + scripts/lib/cron-tasks.mjs）

**判定口径复用运行时函数。** `f_readPackageScripts(projectRoot)`（cron-tasks.mjs 内私有）读项目根 `package.json` 的 `scripts`：文件缺失或 JSON 解析失败返回 `null`；脚本「已配置」的判定与运行时一致——键存在且值为非空字符串。该函数当前未导出，需导出（或抽为共享内部函数）供 server.mjs 的路由使用；不复制判定逻辑。

**创建入口加检测（SPEC-02 / SPEC-08）。** `f_handleCronApi` 的 `POST /api/cron-tasks` 分支在名称/cron/时区校验通过后检测脚本：

- 齐全 → 照旧 `i_createCronTask`，201。
- 缺失 → 不创建，返回 `409 { error, missingScripts, pkgAvailable }`。`missingScripts` 每项 `{ key, command, purpose }`（key 为 `lint` / `test:coverage`，command 为默认命令，purpose 为「静态检查」/「覆盖率测试」）；`package.json` 缺失或损坏时 `pkgAvailable: false`、`missingScripts` 含两个脚本，error 文案为「无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本」。状态码用 409（需要用户决策，区别于 400 的参数校验失败）。

**新接口：POST `/api/cron-tasks/setup-scripts`（SPEC-03）。** body 与创建相同（`{ name, cron, enabled, timezone }`）。流程：先跑与创建完全相同的校验链（名称、cron、时区、脚本检测——不信任客户端上送的缺失列表，按服务端实时检测结果写入，直调伪造 missing 不生效），缺失集合非空时把缺失键写入 `package.json` 后创建；缺失为空（如用户手动补好了脚本再重试）则不写文件直接创建。响应 `201 { ok, task, addedScripts }`，`addedScripts` 为本次实际写入的键（可为空数组）。写入失败（SPEC-06）→ 返回 400 与可读原因（含系统错误码），不创建任务。

**写入保真（SPEC-03 / SPEC-06）。** 读原文 → `JSON.parse` → 只对缺失键赋默认命令 → `JSON.stringify(pkg, null, 2) + '\n'` 写回。语义上既有字段、键序、脚本值全部保留（断言按 parse 后深比较，不钉缩进）；格式按 npm 生态主流的 2 空格缩进 + 末尾换行标准化（与 `npm pkg set` 同思路）。写入前不做 Git 提交，`package.json` 是项目源码，由用户自行检查提交（界面提示）。

**默认命令（待确认）。** `lint: 'eslint .'`，`test:coverage: 'node --test --experimental-test-coverage'`——Node 生态通用形态，Node 内置 test runner 会自动发现 `test/` 目录与 `*.test.js`；对齐 agent-team-board 自身形态（eslint 带警告阈值、test:coverage 带本仓测试目录 glob）对外部项目不适用。确认框逐行展示将写入的命令，用户可见可拒。定义为本单常量（cron-tasks.mjs 内，两处接口共用同一来源），便于人工确认后一处调整。

### 前端（scripts/web/app.js + scripts/web/i18n.js）

**表单保存流程改三态。** `f_cronFormSave` 现在直接调创建接口；改为：

1. 保存 → 2xx：既有路径（关表单、刷新）。
2. 409 且带 `missingScripts`：`pkgAvailable` 为 false → 表单错误行显示不可设置提示（SPEC-07，只有取消按钮）；否则渲染「脚本设置」提示区（缺失行、按钮「添加脚本并创建任务」/「取消」）。提示区状态放模块级变量（与 `cronFormError` 同模式），渲染走 `f_renderBatchDrawer` 既有链路。
3. 其他 4xx：既有 `cronFormError` 行为不变。

**确认动作。** 新函数调 `POST /api/cron-tasks/setup-scripts`：pending 状态置按钮「提交中…」并禁用（防双击重复写/建，SPEC-03）；成功关表单刷新列表，`addedScripts` 非空时在任务列表上方显示一次性提示（渲染后即清标志）；失败保留提示区、错误行显示「脚本设置失败：<原因>」，按钮恢复。取消清提示区状态、保留表单已填值（SPEC-04）。

**文案。** 新增文案集中在 `scripts/web/i18n.js`，中文原文为键、静态精确 EN；注意既有用例按中文文案断言页面文字，i18n 键新增不影响既有断言。

### 影响面与既有用例

- 运行阶段检查（REQ-20261209-001）不动：`f_executeRun` 的启动前检查、摘要文案、自动提 Bug 逻辑保持；创建时已补齐脚本的项目运行时不会再触发该分支，但兜底仍在（用户绕过创建入口改坏脚本、或脚本事后被删）。
- 编辑入口（PUT）不检测（SPEC-05）：编辑不改变脚本依赖。
- 既有用例：REQ-20261209-001 已给全部触发运行/创建的用例统一种了带 `lint` + `test:coverage` 的 `package.json`（排查 26 个 cron 相关 ui/bin 测试文件，仅 `cron-skip-reason-bug-20261211-005` 缺种子，分析轮已补齐）；种子齐全的用例创建行为不变，无需改断言。本单新用例集中在缺失/取消/失败分支。
- 「任务」页签既有文案「还没有定时任务」空态引导、页脚说明不需要改（创建流程的提示在表单内）。

## 开源选型（REQ-20260909-015）

无新增依赖。JSON 读写用 Node 内置 `JSON.parse` / `JSON.stringify`，cron 校验沿用既有 `cron-parser`；自研理由：能力为运行时内置，引入第三方（如 @npmcli/package-json）仅为格式保真，收益低于直接实现。

## 风险与边界

- **写 package.json 是写用户源码文件。** 只补缺失键、不做 Git 提交、界面提示用户检查提交；JSON 损坏时绝不写（SPEC-07），避免把损坏文件写得更糟。
- **默认命令未必适配所有项目**（无 eslint 依赖的项目写入后 lint 段会失败）。缓解：确认框展示命令，用户可取消；失败在运行阶段有既有反馈。若人工确认希望支持自填命令或按项目探测工具链，另立条目。
- **并发创建**：沿用既有行为（创建接口不做任务名查重）；本单防重只覆盖同一表单的重复确认（按钮 pending 禁用 + 服务端按实时缺失集合写入的幂等性——脚本已存在时不再写入）。
- **多项目**：cron 任务与检测都按当前看板项目域（`?project=`）执行，无跨项目写入路径。
