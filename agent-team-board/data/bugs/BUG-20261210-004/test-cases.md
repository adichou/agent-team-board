# BUG-20261210-004 用例清单

本单验证发布失败提示的提取口径：npm publish 失败的真实报错排在 stderr 末尾（前面是 Tarball Contents 文件清单），失败原因必须以末尾报错为准、不得取开头清单（EXPECT-01）；发布运行记录保留原始输出（EXPECT-02）；「明确拒绝 / 结果不明」判定不因提取方式变化失效（EXPECT-03）；git 推送失败提示一并取末尾报错（EXPECT-04，分析决策一并修）。七条用例全部是本单新行为的红灯用例——在当前代码上运行，失败原因正是「提示显示文件清单片段 / 判定被长噪声改变」，与本单报告的 2.0.0 发布现场一致；修复后应全部转绿。观察对象是发布页签的失败提示（用户可见文字）、npm 命令账本与落盘的发布运行记录 / 版本计划，不是内部实现。本文先给用例统计与执行事实，再按 EXPECT-01 ~ EXPECT-04 分节列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：7 条真实行为用例（黑盒：从发布页真实入口「发布 → 检查 → 二次确认」驱动完整生产流程，核对页面失败提示、npm 命令账本、发布运行记录 run.json 与版本计划落账四处独立事实），全部为本轮新登记的红灯用例；无占位、无未实现跳过。
- **用例分组**（组内先正常后异常）：
  - EXPECT-01 npm 发布失败的提示以末尾报错为准 → SC-01（正常）、SC-02 / SC-03（异常：超长截断标注、无错误行退回末尾），3 条；
  - EXPECT-02 失败原始输出可在发布运行记录查证 → SC-04（正常），1 条；
  - EXPECT-03 「明确拒绝 / 结果不明」判定不因提取方式变化失效 → SC-05（正常：明确拒绝保持）、SC-06（异常：结果不明转对账），2 条；
  - EXPECT-04 git 推送失败的提示同样取末尾报错 → SC-07（正常），1 条。
- **测试文件与方法**：`scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs`：`testEotpShownInsteadOfTarballList`、`testOverlongErrorLineTruncatedWithEllipsis`、`testTailFallbackWithoutErrorLines`、`testRunRecordKeepsOriginalStderr`、`testExplicitRejectWithLongNoiseKeepsBranch`、`testUnknownResultWithLongNoiseReconciles`、`testPushFailureShowsTailError`。
- **环境与边界**：litenvi-node lite 链（项目已声明 litenvi-node 1.1.0 依赖）：内存 fs、内存 Git、共享浏览器；npm / git 失败在命令环境边界注入（`mgr.command('npm').t_onRun` / `mgr.command('git').t_onRun`，回包 `{status:1, stderr}`，用例结束 `t.after` 卸载），不 Mock 业务函数、不预置业务结果；推送远端用 `scripts/tests/lib/publish-remote.mjs` 在「git 命令」边界模拟（内存 Git 无传输能力，同既有发布用例）。长 stderr 夹具按 2.0.0 现场构造：约 1800 字符的 `npm notice` 文件清单在前、真实报错行在末尾（超出现 `f_npmExec` 1000 字符头部窗口）。
- **文件分区与入口**：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/`（端口动态分配）；helper 链：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ 页面点「发布」进 `#buildView` → 版本页签 → 发布步骤；观测读取经 `f.environment.fs`（lite-fs 内存卷）与 `liteChildProcess.t_calls()` 命令账本。
- **用例影响**：本轮全部为**新增**用例，无既有用例被修改或删除。已核对既有 npm / 推送用例不受本单影响：SC-NPM-01～08（publish-npm-req-20261127-003.test.mjs）与 SC-01～SC-16（publish-push-req-20261201-010.test.mjs）注入的失败 stderr 均为短文本，不触发头部截断，其输入、断言与副作用在本单修复前后都成立，本轮不改动、不登记（护栏）。SC-05 / SC-06 同时守住 README 点名的判定不变量（`f_NPM_UNKNOWN_RE` 依据 stderr 的「明确拒绝 / 结果不明」判定）：SC-06 在当前代码上即红——长清单把末尾网络错误码截掉、误判为明确拒绝、不转对账，正是「判定因提取方式失效」的现场。
- **护栏范围（不登记、不写用例块）**：①npm stderr 为空时的兜底文案「未提供错误信息」——既有行为不变，无法构成红灯断言；②npm 查询版本（view）与重试的既有口径、推送顺序与结果不明先查远端——由上述既有用例覆盖；③npm pack / 本地版本包路径——本单不涉及。

### 红灯与执行事实

- **7 条全部真实红灯（因本单行为未实现而失败，非环境或 lint 失败）**。逐例运行（`node --test --test-name-pattern "<用例名>" scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs`）与整文件运行结果一致：pass 0 / fail 7。红灯原因即缺陷现场：
  - SC-01 / SC-02 / SC-03：失败提示为 `npm 发布失败：npm notice 22.9kB scripts/lib/module-22.mjs；npm notice 23.9kB scri`——文件清单片段、末尾在半行中间断掉（与 2.0.0 现场同形态），无 EOTP / EAUTH / 末尾内容；
  - SC-04：运行记录里查不到开头清单片段与末尾完整报错行（只存被截断的提示文案）；
  - SC-05：提示无 E403（明确拒绝码被头部窗口截掉）；
  - SC-06：`结果不明应自动向仓库查询对账一次：0 !== 1`——ECONNRESET 被头部窗口截掉、误判为明确拒绝、未转对账；
  - SC-07：推送失败提示为 `git push 失败：Enumerating objects: 156, done. …`（开头进度噪声），无末尾拒绝原因。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0。

### 运行命令

```bash
# 本单 7 条用例（分析阶段预期全红；开发完成后应全绿）
node --test scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs
# 关联回归（既有 npm / 推送用例，本单不得使其回退）
node --test scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### EXPECT-01 npm 发布失败的提示以末尾报错为准

前置环境：已合并版本（release-demo@1.2.3）配置 `publishConfig.registry`，发布检查、推送 main / dev、置为已发布各步通过；npm publish 注入非零失败回包，stderr 约 2000+ 字符——40 行 `npm notice` 文件清单在前、真实报错行在末尾。入口操作：发布页 → 发布步骤 → 「发布」→ 二次确认发布。

- 失败提示（发布页签 `role="alert"`）必须包含末尾错误码与错误说明（如 EOTP 与 401 说明），不包含开头文件清单内容；提取以报错行为准，不从开头截断。
- 报错说明行超长（超过 300 字符摘要上限）时在末尾截断并以「…」标注，截断后仍保留报错行开头内容。
- 取不到错误行时退回 stderr 末尾内容：末尾内容可见、开头内容不进提示。

#### 正常流程

##### SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单

- 准备数据：夹具同上；npm publish 注入 `{status:1, stderr}`——`npm notice Tarball Contents` + 40 行清单 + 末尾 `npm error code EOTP`、`npm error 401 This operation requires a one-time password…` 与日志行。
- 入口操作：检查 → 二次确认发布。
- 预期：失败提示匹配 /EOTP/ 与 /one-time password/（末尾真实报错可见）；不匹配 /Tarball Contents/ 与 /scripts\/lib\/module-/（开头清单不进提示）；版本计划保持发布落账（release.confirmedAt 存在，npm 失败不回退已发布）。
- 独立观测：发布页签 `role="alert"` 文字（textContent 全文）+ 版本计划落盘记录。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs","method":"testEotpShownInsteadOfTarballList"}
```

#### 异常流程

##### SC-02 超长报错行末尾截断并以省略号标注

- 准备数据：npm publish 注入失败回包，末尾为 `npm error code EAUTH` 与超长 401 说明行（约 330 字符，无后续日志行）。
- 入口操作：同 SC-01。
- 预期：提示包含错误码 EAUTH 与说明行开头 80 字符；提示以「…」结尾（末尾截断标注）；说明行结尾 80 字符不进提示；开头清单条目不进提示。
- 独立观测：发布页签 `role="alert"` 文字（trimEnd 后判定结尾）。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs","method":"testOverlongErrorLineTruncatedWithEllipsis"}
```

##### SC-03 取不到错误行时退回 stderr 末尾内容

- 准备数据：npm publish 注入失败回包，stderr 全为清单类 notice 行（末尾为 `npm notice filename: …` 与 `npm notice package size: 65.2 kB`），无任何 `npm error` 行。
- 入口操作：同 SC-01。
- 预期：提示匹配 /package size: 65\.2 kB/（stderr 末尾内容可见）；不匹配 /Tarball Contents/（开头不进提示）；版本计划保持发布落账。
- 独立观测：发布页签 `role="alert"` 文字 + 版本计划落盘记录。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs","method":"testTailFallbackWithoutErrorLines"}
```

### EXPECT-02 失败原始输出可在发布运行记录查证

前置环境与入口操作同 EXPECT-01（EOTP 失败回包）。

- 发布运行记录恰一轮且为失败终态；run.json 同时可查到 stderr 开头的清单片段（Tarball Contents）与末尾完整报错行（`npm error 401 This operation requires a one-time password from your authenticator.`），凭运行记录即可定位真实报错。

#### 正常流程

##### SC-04 运行记录保留开头片段与末尾完整报错行

- 准备数据：同 SC-01 的 EOTP 失败回包。
- 入口操作：检查 → 二次确认发布 → 等发布动作结束。
- 预期：`runtime/builds/publish-runs/` 下恰一轮运行记录，`status === 'failed'`；运行记录 JSON 序列化后同时包含 'Tarball Contents'（开头片段）与完整 EOTP 报错行（末尾原文）。
- 独立观测：内存卷里落盘的 run.json 文件内容（`f.environment.fs` 读取）。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs","method":"testRunRecordKeepsOriginalStderr"}
```

### EXPECT-03 「明确拒绝 / 结果不明」判定不因提取方式变化失效

前置环境与入口操作同 EXPECT-01，stderr 均为长清单在前、判定关键错误码在末尾。

- 明确拒绝（末尾 E403）：提示包含 E403 与拒绝说明，不转仓库对账（无 view 查询）、恰好一次上传，版本保持已发布。
- 结果不明（末尾 ECONNRESET，`f_NPM_UNKNOWN_RE` 命中）：自动向仓库查询对账一次、页面提示待核对；不重复上传，运行记录落 npmPending。

#### 正常流程

##### SC-05 长清单加末尾 E403 仍按明确拒绝且提示含 E403

- 准备数据：npm publish 注入失败回包，末尾为 `npm error code E403` 与 `npm error 403 Forbidden - PUT … - Package upload blocked by registry policy`。
- 入口操作：同 SC-01。
- 预期：提示匹配 /E403/ 与 /Forbidden/；npm view 调用数为 0（明确拒绝不得触发对账）；npm publish 恰一次；版本计划保持发布落账。
- 独立观测：发布页签 `role="alert"` 文字 + npm 命令账本 + 版本计划落盘记录。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs","method":"testExplicitRejectWithLongNoiseKeepsBranch"}
```

#### 异常流程

##### SC-06 长清单加末尾网络错误码按结果不明转对账

- 准备数据：npm publish 注入失败回包（末尾 `npm error code ECONNRESET` + 网络说明行）；npm view 注入查询失败（EAI_AGAIN）。
- 入口操作：同 SC-01。
- 预期：npm view 恰一次（自动对账）；失败提示匹配 /待核对/；npm publish 恰一次（不重复上传）；运行记录 `npmPending === true`。
- 独立观测：npm 命令账本 + 发布页签 `role="alert"` 文字 + run.json 落盘内容。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs","method":"testUnknownResultWithLongNoiseReconciles"}
```

### EXPECT-04 git 推送失败的提示同样取末尾报错（分析决定一并修）

前置环境：已合并版本，git 命令边界注入：`remote` 返回 origin，`push` 注入非零失败回包——约 2500 字符传输进度行（Enumerating / Counting / Writing objects）在前、末尾为远端拒绝块（`! [rejected] main -> main (fetch first)`、`error: failed to push some refs`、hint 行）。入口操作同上。

- 推送失败提示包含末尾拒绝原因（fetch first、failed to push some refs），不包含开头进度噪声；推送失败即停止，版本保持未发布。

#### 正常流程

##### SC-07 推送被拒时提示含末尾拒绝原因、不含开头进度噪声

- 准备数据：夹具同上；git push 注入长进度噪声 + 末尾拒绝块的失败回包。
- 入口操作：检查 → 二次确认发布（main 全量测试无脚本跳过，推送 main 即失败）。
- 预期：失败提示匹配 /fetch first/ 与 /failed to push some refs/（末尾拒绝原因可见）；不匹配 /Enumerating objects: 156/（开头进度噪声不进提示）；版本计划无发布落账（release.confirmedAt 不存在）。
- 独立观测：发布页签 `role="alert"` 文字 + 版本计划落盘记录。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs","method":"testPushFailureShowsTailError"}
```
