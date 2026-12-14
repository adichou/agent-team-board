# 测试用例 — REQ-20261214-003 定时任务创建时要检测package.json 中是否配置了 lint 和 test:coverage ，如果没有，需要提示用户，并在用户确认下帮用户设置。设置成功后方可创建定时任务

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本单新登记 9 条红灯用例（当前全部为有效断言红灯：界面用例统一先软等待保存请求回包落定——409/201 都算落定、两种实现下都通过——再断言「保存后任务不创建」，当前实现无检测直接创建成功，该断言以 ERR_ASSERTION 失败，实测 9 例失败诊断全部为 ERR_ASSERTION、无等待超时形态），另在本单测试文件内保留 2 条护栏用例（脚本齐全直建、缺脚本下编辑不检测，既有行为保持，当前为绿，护栏不登记红灯、不进本清单）：

| 规格维度 | 用例 | 文件与方法 | 说明 |
| ---- | ---- | ---- | ---- |
| SPEC-01 脚本齐全时保存直接创建 | SC-03 尾段（预期 5）挂靠 + 护栏 SC-G-01；豁免独立用例 | scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs `testConfirmWritesScriptsAndCreates` / `testCompleteScriptsCreateDirectly` | 既有行为保持：SC-03 尾段断言齐全后再次保存直建且无提示；护栏保持逐字节不变口径 |
| SPEC-02 保存时检测缺失并提示 | SC-01 / SC-02 | 同文件 `testMissingLintPromptsSetupOnly` / `testBothMissingListedTogether` | 缺哪行列哪行、带默认命令；任务不创建；文件不变 |
| SPEC-03 确认后自动写入并完成创建 | SC-03 / SC-09 | 同文件 `testConfirmWritesScriptsAndCreates` / `testRepeatedConfirmCreatesOnce` | 只补缺失键、既有字段保留；自动创建；重复确认防重 |
| SPEC-04 取消不写不建 | SC-04 | 同文件 `testCancelKeepsFormAndSkipsSetup` | 文件不变、任务不建、表单保留已填内容 |
| SPEC-05 编辑已有任务不做脚本检测 | SC-03 尾段（预期 6）挂靠 + 护栏 SC-G-02；豁免独立用例 | 同文件 `testConfirmWritesScriptsAndCreates` / `testEditSkipsScriptCheck` | 既有行为保持：SC-03 尾段把文件改坏后编辑保存成功且无提示；护栏补齐全/改坏两种装配 |
| SPEC-06 脚本写入失败时不创建 | SC-05 | 同文件 `testWriteFailureKeepsEverything` | lite-fs 注入 EACCES（只拦写不拦读）：反馈带错误码、文件原样、可重试 |
| SPEC-07 package.json 缺失或损坏不自动设置 | SC-06 / SC-07 | 同文件 `testMissingPackageFilePromptsUnavailable` / `testBrokenPackageFileStaysUntouched` | 提示不可读取、无确认按钮、不新建/不改写文件 |
| SPEC-08 检测在服务端，直调接口被拦 | SC-08 | 同文件 `testDirectApiRejectedWithDetails` | 直调 POST 返回 409 与 missingScripts 详情，任务不创建 |

全部用例集中在一个文件，执行命令（单文件）：

- `node --test scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs`

文件分区与入口（atb/no-undeclared-entry-in-test）：UI 分区，经 lite-board `i_openBoard` 真实启动 `atb serve` 并导航看板首页；环境边界为 litenvi-node（lite-fs 内存卷承载 package.json 与任务配置，故障注入用 `liteFs.t_inject`；创建流程不执行 npm 命令，无需 npm 替身）。断言观测面：页面提示区与任务行（用户可见结果）＋ 独立事实（`runtime/cron/tasks.json` 任务数、`package.json` 逐字节或语义比较），不靠同一接口返回互相印证。

### 既有用例影响（修订登记）

排查范围：全部 cron 相关 UI/bin 测试文件（26 个）中所有经 `POST /api/cron-tasks` 创建任务的用例，以及页面点「新建定时任务/保存」按钮的用例。本单在服务端创建入口加脚本检测（SPEC-08）后，创建时项目缺脚本的既有用例会被 409 拦截。逐文件核对结果：REQ-20261209-001 落地时已给 24 个文件统一种了带 `lint` 与 `test:coverage` 的 `package.json`（创建检测通过，行为不变）；`cron-two-step-scripts` 系列的缺脚本用例走「种子任务 + 立即运行」，不经创建接口，不受影响。仅 1 个文件缺种子，修订如下：

| 文件 | 修订内容 | 依据 |
| ---- | ---- | ---- |
| scripts/tests/ui/tasks/cron-skip-reason-bug-20261211-005.test.mjs | 种子补 `package.json`（齐全的 lint 与 test:coverage，同族文件同款内容），断言一字未动，当前实现下保持绿 | SPEC-08：创建检测落地后，无种子文件的直调创建会被 409 拦截，`created.status` 断言会失败 |

## 场景登记

| 编号 | 场景 | 去向 |
| ---- | ---- | ---- |
| SCEN-01 | 脚本齐全保存创建（正常直建） | （对应：SPEC-01）既有行为保持：由 SC-03 尾段预期 5 挂靠与护栏 SC-G-01 覆盖，无独立红灯用例 |
| SCEN-02 | 仅缺 lint 保存（提示单行、不创建） | （对应：SPEC-02 SC-01） |
| SCEN-03 | 两脚本全缺保存（提示两行、不创建） | （对应：SPEC-02 SC-02） |
| SCEN-04 | 确认后写入并创建（完整链路、字段保真） | （对应：SPEC-03 SC-03） |
| SCEN-05 | 同一表单重复确认（防重） | （对应：SPEC-03 SC-09） |
| SCEN-06 | 取消（不写不建、表单保留） | （对应：SPEC-04 SC-04） |
| SCEN-07 | 写入失败（注入 EACCES：反馈、不建、原样、可重试） | （对应：SPEC-06 SC-05） |
| SCEN-08 | package.json 缺失（提示、不建、不新建文件） | （对应：SPEC-07 SC-06） |
| SCEN-09 | package.json 损坏（提示、不建、不改写坏文件） | （对应：SPEC-07 SC-07） |
| SCEN-10 | 直调创建接口（服务端检测、409 详情） | （对应：SPEC-08 SC-08） |
| SCEN-11 | 编辑既有任务（不做脚本检测） | （对应：SPEC-05）既有行为保持：由 SC-03 尾段预期 6 挂靠与护栏 SC-G-02 覆盖，无独立红灯用例 |

## 具体用例

### SPEC-01 脚本齐全时保存直接创建

**SPEC-01 脚本齐全时保存直接创建**：前置条件：当前看板项目根 `package.json` 的 `scripts` 里 `lint` 和 `test:coverage` 都已配置（值非空字符串）。操作：在「新建定时任务」表单填名称与 cron 表达式，点「保存」。预期结果：不出现任何脚本设置提示，任务直接创建成功，表单关闭、任务列表出现新任务行；`package.json` 文件内容保持不变（一个字节都不改）。本单不改变这条既有行为。

豁免专用用例：本条为既有行为保持，无独立红灯用例——由 SC-03 尾段（预期 5：写入齐全后重开表单再次保存直接创建且无提示区）挂靠验证，测试文件内护栏 SC-G-01 另以「逐字节不变」口径保持该行为（护栏不登记红灯）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testConfirmWritesScriptsAndCreates"
}
```

### SPEC-02 保存时检测缺失并提示

**SPEC-02 保存时检测缺失并提示**：前置条件：`scripts` 里缺 `lint` 或 `test:coverage`（键不存在、值为空、或 `package.json` 不可读时按缺失计；判定口径与运行阶段 REQ-20261209-001 的 `f_readPackageScripts` 一致）。操作：填表单点「保存」。预期结果：创建请求被拒绝，**任务不创建**（任务列表与任务配置文件都不新增）；表单内出现「脚本设置」提示区，缺哪个脚本就列哪一行，每行写明脚本名、用途和将写入的命令——`lint`（静态检查）一行、`test:coverage`（覆盖率测试）一行，两个都缺时两行同时列出。提示区同时写明将修改的文件（项目根 `package.json`）。

#### 正常流程

##### SC-01 缺 lint 脚本时保存被拒且只提示 lint 一行

- 对应规格：SPEC-02。前置数据：`package.json` 有 `test` 与 `test:coverage`、缺 `lint`（真实形状：含 name/version/type/dependencies 字段）。
- 真实入口操作：看板「任务 → 定时任务 → 新建定时任务」，填名称「夜间全量测试」与 cron `30 2 * * *`，点「保存」。
- 明确预期与独立观测：任务配置文件 `runtime/cron/tasks.json` 不出现任务（独立事实，非接口返回）；提示区（`.cron-script-setup`）含标题与 `lint（静态检查）：将写入 eslint .` 行，且不含 `test:coverage（覆盖率测试）` 缺失行；`package.json` 逐字节不变。
- 实际文件/方法：scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs `testMissingLintPromptsSetupOnly`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testMissingLintPromptsSetupOnly"
}
```

##### SC-02 两脚本都缺失时提示区同时列出两行

- 对应规格：SPEC-02（多缺失并列）。前置数据：`package.json` 只有 `test` 脚本。
- 真实入口操作：同 SC-01 保存。
- 明确预期与独立观测：任务配置无任务；提示区同时含 lint 行（`将写入 eslint .`）与 test:coverage 行（`将写入 node --test --experimental-test-coverage`）。
- 实际文件/方法：同文件 `testBothMissingListedTogether`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testBothMissingListedTogether"
}
```

仅缺 test:coverage（lint 在、coverage 缺）与 SC-01 同构（同一检测函数的两个键各自报告），行文案形态已由 SC-02 的两行断言覆盖，不单列用例。

### SPEC-03 确认后自动写入并完成创建

**SPEC-03 确认后自动写入并完成创建**：操作：在提示区点「添加脚本并创建任务」。预期结果：服务端只把**确实缺失**的脚本键写入项目根 `package.json` 的 `scripts`（默认命令见下），既有脚本和其他配置字段（name、version、dependencies 等）内容原样保留、键序不变，不删除、不覆盖任何已有内容；写入成功后自动完成创建，任务出现在列表，表单关闭。写入发生后界面提示「已在 package.json 中添加 lint、test:coverage 脚本，请检查并提交该文件」——看板不代做 Git 提交。确认进行中按钮显示提交中并禁用，重复点击不重复写脚本、不重复创建任务。默认命令：`lint` → `eslint .`，`test:coverage` → `node --test --experimental-test-coverage`（取 Node 生态通用形态；**待确认**：若希望默认命令对齐 agent-team-board 自身的脚本形态或支持用户自填，需人工确认后调整——确认框会逐行展示将写入的命令，用户点确认即视为接受所见内容）。

#### 正常流程

##### SC-03 确认后写入缺失脚本并自动创建任务

- 对应规格：SPEC-03（写入保真 + 自动创建 + 提交提醒）；尾段预期 5/6 同时挂靠验证 SPEC-01、SPEC-05 的既有行为保持。前置数据：`package.json` 只有 `test` 脚本与 dependencies 字段。
- 真实入口操作：保存出现提示区后点「添加脚本并创建任务」；随后重开表单再保存一次；再把文件改坏后点既有任务「编辑」改 cron 保存。
- 明确预期与独立观测：确认前 `tasks.json` 无任务（红灯断言）；`package.json` parse 后 `scripts.lint === 'eslint .'`、`scripts['test:coverage'] === 'node --test --experimental-test-coverage'`、`scripts.test === 'node --test'`、`dependencies === { express: '^4.19.0' }`、name/version 不变（语义比较，不钉缩进）；任务恰一条「夜间全量测试」且任务行可见；表单关闭、面板出现「已在 package.json 中添加 lint、test:coverage 脚本，请检查并提交」；齐全后再次保存直接创建第二条任务且无提示区（预期 5，SPEC-01）；文件改坏后编辑保存生效（cron 更新为 `45 3 * * *`）、无提示区、文件保持改坏后原样（预期 6，SPEC-05）。
- 实际文件/方法：同文件 `testConfirmWritesScriptsAndCreates`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testConfirmWritesScriptsAndCreates"
}
```

#### 异常流程

##### SC-09 重复确认不重复写脚本不重复建任务

- 对应规格：SPEC-03（防重口径）。前置数据：`package.json` 缺 `lint`。
- 真实入口操作：保存出现提示区后连续两次点击确认按钮（第二次 force 跳过 enabled 检查：按钮处于提交中禁用态时事件不派发，若实现未禁用则会产生第二个请求）。
- 明确预期与独立观测：确认前 `tasks.json` 无任务（红灯断言）；确认后恰一条任务；`scripts.lint` 值正确、已有 `test:coverage` 不被改动；列表最终只一条本名称任务行。
- 实际文件/方法：同文件 `testRepeatedConfirmCreatesOnce`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testRepeatedConfirmCreatesOnce"
}
```

### SPEC-04 取消不写不建

**SPEC-04 取消不写不建**：操作：在提示区点「暂不设置」。预期结果：不修改 `package.json`、不创建任务，表单保持打开且已填的名称与 cron 表达式原样保留，可改后重新保存。

#### 正常流程

##### SC-04 取消后不写不建且表单保留已填内容

- 对应规格：SPEC-04。前置数据：`package.json` 缺 `lint`。
- 真实入口操作：保存出现提示区后点「暂不设置」。
- 明确预期与独立观测：确认前 `tasks.json` 无任务（红灯断言）；提示区收起（确认按钮消失）、表单仍在（保存按钮可见）；名称与 cron 输入框值保留（`inputValue` 直读控件）；`package.json` 逐字节不变；`tasks.json` 无任务。
- 实际文件/方法：同文件 `testCancelKeepsFormAndSkipsSetup`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testCancelKeepsFormAndSkipsSetup"
}
```

### SPEC-05 编辑已有任务不做脚本检测

**SPEC-05 编辑已有任务不做脚本检测**：操作：在既有任务行点「编辑」改名称或 cron 表达式后保存（PUT `/api/cron-tasks/:id`）。预期结果：沿用既有校验与保存行为，不触发脚本检测、不出现脚本设置提示。理由：编辑不改变项目的脚本依赖，缺脚本场景由运行阶段检查兜底（REQ-20261209-001）。

豁免专用用例：本条为既有行为边界，无独立红灯用例——由 SC-03 尾段（预期 6：把 `package.json` 改回缺 lint 后编辑既有任务保存成功、无提示区、文件不变）挂靠验证，测试文件内护栏 SC-G-02 另覆盖「齐全创建后改坏再编辑」装配（护栏不登记红灯）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testConfirmWritesScriptsAndCreates"
}
```

### SPEC-06 脚本写入失败时不创建

**SPEC-06 脚本写入失败时不创建**：前置条件：确认后服务端写 `package.json` 失败（文件只读、磁盘错误等）。预期结果：表单内显示可读失败原因（带系统错误码），**任务不创建**，`package.json` 内容保持写入前原样（不写半截）；用户可直接再次点「添加脚本并创建任务」重试。

#### 异常流程

##### SC-05 写入失败时不创建且可重试

- 对应规格：SPEC-06。前置数据：`package.json` 缺 `lint`；环境：lite-fs 故障注入——对 `package.json` 的 `writeFileSync` 与异步 `writeFile` 都注入 `EACCES`（读不受影响，检测阶段照常读到缺失）。
- 真实入口操作：保存出现提示区后点「添加脚本并创建任务」。
- 明确预期与独立观测：确认前 `tasks.json` 无任务（红灯断言）；面板出现「脚本设置失败：…EACCES」（可读原因带错误码）；`tasks.json` 无任务；`package.json` 逐字节保持注入前原样；确认按钮恢复可用。
- 实际文件/方法：同文件 `testWriteFailureKeepsEverything`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testWriteFailureKeepsEverything"
}
```

### SPEC-07 package.json 缺失或损坏时不自动设置

**SPEC-07 package.json 缺失或损坏时不自动设置**：前置条件：项目根没有 `package.json`，或文件存在但不是合法 JSON（解析失败）。预期结果：保存被拒绝、任务不创建；表单内提示「无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本」，**不提供**「添加脚本并创建任务」按钮（新建整个 package.json 或修复损坏文件都超出自动设置的合理范围，请用户先在项目里准备好 package.json 再试）；同样不修改文件系统。

#### 异常流程

##### SC-06 package.json 缺失时提示不可设置且不新建文件

- 对应规格：SPEC-07（缺失形态）。前置数据：项目根无 `package.json`。
- 真实入口操作：打开创建表单填合法名称与 cron 后保存。
- 明确预期与独立观测：确认前 `tasks.json` 无任务（红灯断言）；提示区含「无法读取项目 package.json」；确认按钮不存在；文件系统仍无 `package.json`。
- 实际文件/方法：同文件 `testMissingPackageFilePromptsUnavailable`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testMissingPackageFilePromptsUnavailable"
}
```

##### SC-07 package.json 损坏时提示不可设置且不改文件

- 对应规格：SPEC-07（损坏形态，与缺失同一检测口径）。前置数据：`package.json` 内容为非法 JSON（截断半截）。
- 真实入口操作：同 SC-06 保存。
- 明确预期与独立观测：确认前 `tasks.json` 无任务（红灯断言）；提示「无法读取项目 package.json」；确认按钮不存在；损坏文件逐字节保持原样（不尝试改写）。
- 实际文件/方法：同文件 `testBrokenPackageFileStaysUntouched`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testBrokenPackageFileStaysUntouched"
}
```

### SPEC-08 检测在服务端执行，直调接口同样被拦

**SPEC-08 检测在服务端执行，直调接口同样被拦**：操作：绕过界面直接向 `POST /api/cron-tasks` 发创建请求（项目缺脚本）。预期结果：返回 409 与结构化缺失详情（`missingScripts` 列出缺失脚本与建议命令；`package.json` 不可读时带 `pkgUnavailable` 标记），任务不创建——界面提示不是唯一的关卡，检测逻辑放在服务端创建入口。

#### 异常流程

##### SC-08 直调创建接口缺脚本时被拒并返回缺失详情

- 对应规格：SPEC-08。前置数据：`package.json` 只有 `test` 脚本。
- 真实入口操作：经环境请求面直调 `POST /api/cron-tasks?project=…`（与界面同一服务端入口，绕过前端）。
- 明确预期与独立观测：状态码 409（红灯断言，当前实现直调创建成功返回 201）；响应 `error` 非空、`missingScripts` 的 key 集合恰为 `['lint','test:coverage']` 且每项带非空建议命令、`pkgAvailable` 不为 false；`tasks.json` 无任务；`package.json` 逐字节不变。
- 实际文件/方法：同文件 `testDirectApiRejectedWithDetails`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs",
  "method": "testDirectApiRejectedWithDetails"
}
```
