# 测试用例 — BUG-20261207-007 apidocs 命令组补进总帮助与命令注册表

本文件先给统计，再按「预期行为」分组列用例。用例都是黑盒：从人工终端、看板页面与看板服务接口走完整的生产逻辑，只在文件系统、子进程这些环境边界做控制。

## 用例统计

### 数量与分组

当前共 3 条可执行用例，全部是本单新行为的 TDD 红灯用例（分析阶段登记、实现前必红的有效断言失败），没有占位用例。

| 预期行为 | 用例 | 数量 | 测试文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 总帮助列出 apidocs 命令组 | SC-APR-01 | 1 | `scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs` → `test_SC_APR_01_总帮助列出apidocs命令组` |
| EXPECT-02 注册表登记 apidocs 组且看板按 agentOnly 隐藏 | SC-APR-03 | 1 | `scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs` → `test_SC_APR_03_注册表登记apidocs组且看板隐藏` |
| EXPECT-03 apidocs 用法说明列出全部子命令 | SC-APR-02 | 1 | `scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs` → `test_SC_APR_02_apidocs用法列出全部子命令` |

### 入口与环境装配

- `bin/` 分区（SC-APR-01、SC-APR-02）：实际运行 `package.json` 的 `bin.atb`（`atb --help`、`atb apidocs …`），经 `lite-child_process` 虚拟子进程执行真实 `scripts/atb.mjs`（安装自真实仓库脚本）。helper 链：`i_createHumanTerminal`（`scripts/tests/lib/mock-agent.mjs`）→ `i_installedAtbEnv`（`installed-atb.mjs`）。环境门面：`lite-fs` 内存卷 + `lite-child_process`，每文件 `after` 统一 `t_unmock` 交还；每例先 `i_resetHookWorld` 重建内存卷。两个入口都在读取数据目录之前打印文本退出，无需播种看板数据。
- `ui/` 分区（SC-APR-03）：启动命令 `atb serve`（`uiTest.startup`），lite-browser 导航到首页 `http://127.0.0.1:{port}/?project=/mock/project`，再点「命令」→「全部命令」。helper 链：`i_openCommands`（`commands-util.mjs`）→ `i_openBoard`（`lite-board.mjs`）。页面断言走真实页面与 `GET /api/cli/commands` 请求账本；白名单断言经 `fixture.environment.http.request` 直调 `POST /api/cli/run`（build-service-contract 同口径——页面控件只能表达目录里可见的命令，「下发未注册 / agentOnly 命令」这类非法输入页面无法表达，直调断言的是服务端返回给页面的契约）。

### 用例影响（既有用例核查）

核查范围：`scripts/tests/` 下所有触及总帮助、命令注册表与 apidocs 命令面的用例——`ui/commands/commands.test.mjs`、`ui/commands/command-pack-removed-bug-20261201-003.test.mjs`、`ui/requirements/requirements-holds.test.mjs`、`bin/tasks/api-docs-req-20261201-006.test.mjs`、`ui/build/build-api-docs-req-20261201-006.test.mjs`、`bin/tasks/refine-verification-req-20261124-002.test.mjs`、`bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs`、`ui/batch/receipt-usage.test.mjs`、`ui/requirements/analysis-test-result-req-20261124-007.test.mjs`。

结论：**没有既有用例需要修改**。原因：

- `commands.test.mjs` 的目录断言按接口真实返回动态遍历（不断言分组数量），agentOnly 排除清单里没有 apidocs；修复后 apidocs 组整组 agentOnly，可见目录不变，这些断言不受影响。`command-pack-removed` 断言 pack 不在、rebuild 在，与本单无关。
- `requirements-holds.test.mjs` 只统计页面主动下发命令的请求数（2 次），不触及 apidocs。
- `api-docs-req-20261201-006` 与 `build-api-docs-req-20261201-006` 验证 apidocs 各子命令自身行为（初稿、回执、门禁），本单只补帮助文本与注册表，不改命令行为，且其中的 `--help` 用法是给 mock 项目自己的 bin 命令（demo）用的，不是 atb 的总帮助。
- `refine-verification` 与 `spec-mapping-no-dedicated-case` 里的 `node atb.mjs --help` 是用例样本串，只取退出码做红灯样本，不断言帮助内容；`receipt-usage` 与 `analysis-test-result` 断言的是 refine / run receipt 子命令的用法文本，不是总帮助。

### 未覆盖范围

- **「写法与 docscheck、skillscheck 一致」的排版细节**：一致性是文风要求，用例断言可判定的关键要素（组段落存在、`apidocs.lock` 独立锁说明、7 条 `atb apidocs <子命令>` 用法行、对照组段落保留），不逐字比对折行与措辞。
- **EXPECT-01/03 的「输出对人有帮助」**：说明文字是否易读属于人工评审，不进黑盒断言。
- **注册表登记内容的白盒核对**（组名、desc 文案、参数标签是否与 CLI 原文一致）：注册表模块无独立公开入口（`package.json` 未声明 exports/main，服务端 `server.mjs` 持有它），黑盒只能经服务端行为间接验证——SC-APR-03 以「7 个子命令都不再以『未注册命令』拒绝」证明登记完整；desc 等展示文案质量由开发评审核对。
- **接口文档初稿自动带上 apidocs 组**：依赖 BUG-20261207-006 修复后初稿才能完整生成 bin 一节，该联动归 REQ-20261201-006 / BUG-20261207-006 的用例，本单不重复登记。

### 实际运行命令与结果

在分析工作区（`/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-007`）执行：

```bash
node --test scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs
node --test scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs
npx eslint scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs --max-warnings 0
npm run lint
```

2026-12-07 分析阶段（修复前，预期红灯）：3 条全部真实红灯，均为断言失败（`ERR_ASSERTION`，非环境报错）——

- SC-APR-01：`总帮助应包含 apidocs 组段落（实际输出 132 行无 apidocs）`；
- SC-APR-02：`apidocs 用法文本应列出 atb apidocs draft-prompt`；
- SC-APR-03：`apidocs start 的拒绝文案应点名 AI Agent 会话工作流命令（实际：未注册命令：apidocs start（白名单仅接受命令清单内命令））`。

统计：bin 文件 `tests 2 / pass 0 / fail 2`；ui 文件 `tests 1 / pass 0 / fail 1`。lint：两文件与全仓 `npm run lint` 均 0 错误 0 警告。

### 开发轮实测（2026-12-08，全部通过）

- 实现落点（只补登记，不改任何 apidocs 命令行为）：`scripts/atb.mjs` 总帮助 USAGE 在 skillscheck
  段后插入 apidocs 组段（组说明含独立锁 apidocs.lock + 7 条 `atb apidocs <子命令>` 用法行，写法与
  docscheck / skillscheck 一致）；同文件 `API_DOCS_USAGE` 补 `draft-prompt` 用法行（7 个子命令齐）；
  `scripts/lib/cli-registry.mjs` 在 skillscheck 组后登记 `apidocs` 组（组级 `agentOnly: true`，
  7 个子命令命令名 / 参数与 CLI 原文一致，desc 与选项标签按 CLI 用法文本）。
- 本单 3 例：`node --test scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs
  scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs` → **3 通过，0 失败**
  （SC-APR-01 总帮助含 apidocs 组 + apidocs.lock + 7 条用法行 + 对照组保留；SC-APR-02 用法文本
  含 draft-prompt 且未知子命令仍以退出码 1 附完整用法；SC-APR-03 看板目录 / 搜索不出现该组、
  空结果清除入口照常、7 个子命令网页下发均 400 且拒绝文案点名 AI Agent 会话工作流命令）。
- 回归：`node --test` commands.test + command-pack-removed + api-docs-req-20261201-006（bin/ui）
  + api-docs-bin-shell-bug-20261207-006 + receipt-usage → **33 通过，0 失败**（既有目录断言、
  apidocs 命令行为、006 修复均不受影响）。
- lint：`npx eslint scripts/atb.mjs scripts/lib/cli-registry.mjs <两用例文件> --max-warnings 0` → 0 错 0 警。

说明：这批红灯来自「登记缺失」这一本单要修的行为本身，实现修复后应转绿；转绿不代表本单已验收。

## 具体用例

### EXPECT-01 总帮助 `atb --help` 列出 apidocs 命令组（正常流程）

规格原文（README「预期行为」）：`atb --help` 的输出里有 `apidocs` 一组，写法与 `docscheck`、`skillscheck` 两组一致（一段组说明加各子命令用法行，注明独立锁）；组内用法行覆盖全部 7 个子命令一个不缺；既有段落不受影响；判定为退出码 0 且可按子命令名逐条检索到用法行。

#### 正常流程

##### SC-APR-01 人工终端执行 atb --help 能检索到 apidocs 组

- 对应预期：EXPECT-01 全部三项（组段落与独立锁说明、7 条子命令用法行、对照组段落保留）。
- 前置数据：无（帮助文本在读取数据目录前打印；内存卷经 `i_resetHookWorld` 重建）。
- 入口与操作：人工终端执行 `atb --help`。
- 预期：
  - 退出码 0；
  - 输出含 `apidocs` 组段落与独立锁说明 `apidocs.lock`；
  - 输出能逐条检索到 `atb apidocs start / issue / done / fail / show / draft-prompt / finalize` 七条用法行；
  - 对照组 `docscheck.lock`、`skillscheck.lock` 段落照常保留（既有文本不因插入新段丢失）。
- 独立观测：虚拟子进程的 stdout 与退出码（不经宿主工具与钩子，等价人工在终端执行）。
- 实际位置：`scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs` → `test_SC_APR_01_总帮助列出apidocs命令组`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs","method":"test_SC_APR_01_总帮助列出apidocs命令组"}
```

#### 异常流程

无：`--help` 是纯文本输出，没有需要单独验证的失败分支；`atb apidocs` 的报错形态见 EXPECT-03。

### EXPECT-02 注册表登记 apidocs 全部子命令，看板按 agentOnly 隐藏（正常流程 + 网页下发被拒的异常流程）

规格原文（README「预期行为」）：`scripts/lib/cli-registry.mjs` 登记 `apidocs` 组全部 7 个子命令；整组标 `agentOnly`（与 `docscheck`、`skillscheck` 等组同构），注册表里有、看板「命令」页不出现；经服务端 `/api/cli/run` 下发 `apidocs` 任一子命令被拒绝（400、不执行），拒绝文案点名「AI Agent 会话工作流命令」而不是「未注册命令」。

#### 正常流程

##### SC-APR-03 看板目录与搜索不出现 apidocs 且白名单按 Agent 工作流口径拒绝下发

- 对应预期：EXPECT-02 全部三项。其中「注册表登记 7 个子命令」（验收 1）经白名单行为间接验证——每个子命令的拒绝文案都不再是「未注册命令」；「看板隐藏」（验收 2）经页面目录与搜索验证。
- 前置数据：`i_openCommands` 默认空看板；真实页面 + 生产前后端（lite 链）。
- 入口与操作：
  1. 页面进入「命令」→「全部命令」，读 `GET /api/cli/commands` 真实响应与页面列表；
  2. 在搜索框输入 `apidocs`，观察结果，点「清除」；
  3. 经 `fixture.environment.http.request` 向 `POST /api/cli/run` 逐个下发 7 个子命令（`apidocs start`、`issue`、`done`、`fail`、`show`、`draft-prompt`、`finalize`）。
- 预期：
  - 基线：相邻命令 `show` 照常展示，接口目录仍含既有命令（页面与接口一致）；
  - apidocs 各子命令不出现在目录与搜索结果里（agentOnly 隐藏），搜索空结果给出「清除」入口，清除后目录恢复全量；
  - 7 次下发均返回 400 且不执行命令；拒绝文案逐条匹配「AI Agent 会话工作流命令」且不含「未注册命令」。
- 独立观测：`GET /api/cli/commands` 请求账本（接口事实）+ 页面 locator（渲染事实）+ 服务端回包状态码与 JSON（白名单契约）。
- 说明：验收 2 的页面断言在修复前后表现相同（隐藏的原因不同），单独不构成红灯；本用例的红灯判据是验收 1/3 的白名单拒绝文案变化（2026-12-07 实测红灯见统计部分）。
- 实际位置：`scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs` → `test_SC_APR_03_注册表登记apidocs组且看板隐藏`

```code-ref-js
{"path":"scripts/tests/ui/commands/apidocs-registry-bug-20261207-007.test.mjs","method":"test_SC_APR_03_注册表登记apidocs组且看板隐藏"}
```

#### 异常流程

网页下发被拒即本组的异常流程，已并入 SC-APR-03（400 + 拒绝文案 + 不执行命令）。

### EXPECT-03 apidocs 自己的用法说明列出全部子命令（正常流程 + 未知子命令报错的异常流程）

规格原文（README「预期行为」）：`atb apidocs`（无子命令）与 `atb apidocs --help` 打印的用法文本覆盖全部 7 个子命令，包含现在漏掉的 `draft-prompt`（`--id` 必填、`--run` 可选）；传入不存在的子命令时仍打印完整用法文本并以退出码 1 结束。

#### 正常流程

##### SC-APR-02 atb apidocs 的用法文本列出全部 7 个子命令

- 对应预期：EXPECT-03 验收 1（7 个子命令齐全，含 `draft-prompt`）与验收 2（未知子命令仍打印完整用法、退出码 1）。
- 前置数据：无（用法文本在读取数据目录前打印）。
- 入口与操作：人工终端执行 `atb apidocs`（无子命令），再执行 `atb apidocs nope`（不存在的子命令）。
- 预期：
  - 无子命令时退出码 1，输出以「✗ 用法：」开头；
  - 用法文本能逐条检索到 `atb apidocs start / issue / done / fail / show / draft-prompt / finalize` 七条（红灯判据是 `draft-prompt` 这条）；
  - 未知子命令同样退出码 1，报错附完整用法文本（含 start 与 draft-prompt）。
- 独立观测：虚拟子进程的 stdout / stderr 与退出码。
- 实际位置：`scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs` → `test_SC_APR_02_apidocs用法列出全部子命令`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-help-bug-20261207-007.test.mjs","method":"test_SC_APR_02_apidocs用法列出全部子命令"}
```

#### 异常流程

未知子命令的报错已并入 SC-APR-02（预期 3）；「用法文本漏 draft-prompt」本身就是本单登记的缺陷形态，由预期 2 的红灯覆盖。
