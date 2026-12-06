# 测试用例 — REQ-20261201-004 发布模块的版本号要针对 nodejs 技术栈的，要回写到 package.json 中。并且支持在版本发布中发布本地版本包（npm pack）

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本轮新增 11 个浏览器行为用例，全部登记在 `scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs`，覆盖 14 条规格（SPEC-01 至 14）。用例从真实看板页面驱动：版本计划的「版本发布」步骤 → 点「发布」检查 → 二次确认 → 看结果。观察面是 npm 命令账本、落盘的 `package.json` / `package-lock.json`、发布运行目录里的包快照与运行记录、版本计划的发布落账。

**登记与当前状态**：这 11 例由首轮分析（run-20261201-104819-c12b）以红灯登记——当时业务未实现，11 例在对应行为断言处报红（`AssertionError`）；实现随后随提交 5d6b532c 进入条目分支。2026-12-01 再分析轮（run-20261201-202939-b93f，人工退回重排后复核）核对：19 处引用块全部可解析到具名用例、规格映射 14 条全对应，11 例在当前工作区 HEAD（1e312385）实测全部通过。红灯登记保留为分析轮历史记录，本轮未新增用例；上一轮上报被拦是无关条目用例的误判（见工作区受阻说明 run-20261201-642），与本单用例无关。

**2026-12-05 交回分析轮修订**（开发实测 run-20261205-764 报 17 绿 1 红，本轮 run-20261205-013621-89f8 裁决）：红灯 SC-17 与已合入的 REQ-20261201-010 人工确认口径冲突。010 的人工答复（2026-12-01 第 1 轮提问答复，见该单 README 决策记录）确认「main、dev 推送成功后先把版本计划置为已发布，再上传 npm；npm 上传失败时保留已发布，重试只重新上传 npm」，当前实现与同场景已确认用例 SC-NPM-03（REQ-20261127-003，已随 010 修订，实测绿）都断言 `release.confirmedAt` 存在；本单 SPEC-07 文字与 SC-17 预期仍是 REQ-20261127-003 最初口径（仓库确认成功后才置为已发布），两条已确认预期互斥、无法同绿，改实现满足任一方必然打红另一方。按「规格影响既有用例」口径修订本单 README SPEC-07、界面设计与 SC-17（对齐 010 已确认口径），本单之外的用例与文档（SC-NPM-03、REQ-20261127-003 README 等）一律不动：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-17 带仓库上传失败保留回写与已发布 | `scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` / `testRegistryUploadFailureKeepsWriteBack` | SPEC-07 随 REQ-20261201-010 人工确认口径更新：先置为已发布再上传 npm，npm 上传失败不回退已发布（原「仓库确认成功后版本计划才置为已发布」） | 断言 `release.confirmedAt` 由「不存在（保持未发布）」改为「存在（保持已发布）」；新增主按钮显示「已发布」与只重发 npm 重试入口两条断言；失败反馈、恰好一次打包、一次实际 publish、版本号保留等断言不变 | 修改（引用块 path/method 不变）；消除与已确认口径及 SC-NPM-03 的互斥，开发实测红灯的根因即此口径滞后 | `node --test scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs`（修订后 18 例全部通过，lint 0 错误 0 警告） |

本轮除上述修订外未新增用例；27 处引用块的 path 与 method 均未改动（SC-17 引用块原文与领取记录逐字一致），无本轮新登记的红灯用例。

**2026-12-06 AI 测试（QA）补充轮**（run-20261206-120558-caab，owner QA-dispatch-05）：对照 14 条规格补缺失分支，并对已有 18 例做路径分支头脑风暴，新增 13 个用例 SC-19 至 SC-31，与原用例同文件登记。实测 12 绿 1 红：红灯是 SC-24 的「v1.2.3 不合法」段——版本计划的发行号填 `v1.2.3` 时被当作 `1.2.3` 处理，检查通过并进入二次确认，而 SPEC-08 只写了发行号「不是主.次.修订形式」就不通过、没有说明带 `v` 前缀算不算，需人工裁决。另有 1 个无法写成自动化用例的问题（写进去会让整个测试进程卡死）与 1 条文档观察，见本轮测试回执。本轮补上的缺口：

- SPEC-04：四空格缩进 / CRLF / 无末尾换行 / 其他字段含相同数字时只替换 version 字面量（SC-19）；package.json 已一致而 lock 落后（SC-20）。
- SPEC-11：lock 写失败时 package.json 恢复原文、不部分落盘（SC-21）；回写失败后排除故障重新发布（SC-22）；lock 不是合法 JSON（SC-23）。
- SPEC-08：带构建号合法，预发布段前导零不合法（SC-24）。
- SPEC-09：清单是 JSON 数组、缺 version（SC-25）。
- SPEC-13：pack 输出不是 JSON（SC-26）；回包正确但运行目录里没有产物文件（SC-27）。
- SPEC-12 / 07 / 10：带仓库项目打包失败不上传也不置为已发布（SC-28）；带仓库项目取消确认（SC-29）。
- SPEC-03 / 06：无 lock 时确认窗写明不涉及、发布计划顺序、已发布后按钮禁用（SC-30）。
- SPEC-05：连点两次确认只打包一次（SC-31）。

**2026-12-06 开发轮（run-20261206-816）**：修复 QA 轮报告的两处问题并新增 1 个用例。其一，SC-24 的红灯按登记口径修复——发布入口不再剥发行号的 `v` 前缀（`scripts/web/actions/build.mjs`），`v1.2.3`、`1.2.3-beta.01` 交由服务端 SemVer 校验判不通过并指出原写法，`1.2.3+build.1` 照常通过；README 与本文件的 SPEC-08 规格文字同步补「带 v 前缀的 v1.2.3」示例。其二，QA 回执里「锁文件被截断 / 缺右引号会让回写扫描死循环、服务进程卡死」的缺陷已修复（`scripts/lib/build-publish.mjs` 的 `f_jsonValueSpans` 在文本中途结束时抛错，回写按 SPEC-11 失败并显示原因），新增 SC-32 以同一形态回归覆盖。修复后本单 32 例全部通过（`node --test scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs`），lint 0 错误 0 警告。相邻用例同轮实测：`publish-npm-req-20261127-003`（5 例）、`build-publish`（10 例）、`publish-push-req-20261201-010`（21 例）全绿；`publish-failure-names-bug-20261203-010` 的 SC-22 为红，但经 HEAD（不含本轮改动）临时工作区复测同样失败——属 BUG-20261203-010 的既有问题，与本单改动无关，不登记到本单。

**用例编号说明**：本单用例原以「SC-VP-01 至 SC-VP-18」登记（2026-12-01 轮）；2026-12-05 轮按用例说明块「##### SC-数字」的登记规范统一改为「SC-01 至 SC-18」，可执行测试标题同步改名，引用块的 path 与 method 不变。开发交回证据（run-20261205-764）中的「SC-VP-17」即现在的「SC-17 带仓库上传失败保留回写与已发布」。

**运行命令**（在仓库根目录）：

- 用例：`node --test scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs`
- lint：`npx eslint scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs`（当前 0 错误 0 警告）

**测试入口与装配**（`atb/no-undeclared-entry-in-test`）：文件在 `ui/` 分区，经 helper 链 `i_openBuild` → `i_openBoard` 启动 `scripts/atb.mjs serve` 并导航到 `http://127.0.0.1:{port}/?project=…`；npm 命令由 litenvi-node 模拟（`t_installNodeCommands`，`mgr.command("npm").t_onRun` 注入故障）；文件读写故障经 `liteFs.t_inject`。依赖复用项目已有的 `litenvi-node`，无新增依赖。

**用例影响核查**：

| 既有用例 | 位置 | 核查结论 | 动作 |
| --- | --- | --- | --- |
| SC-NPM-01 至 05（REQ-20261127-003） | `scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` | 夹具 `package.json` 版本 1.2.3 等于发行号 1.2.3，回写不改动内容；SC-NPM-01 在确认前断言弹窗含 `release-demo-1.2.3.tgz`，本单要求确认窗显示将生成的产物名，断言仍成立；它们都不断言检查阶段有 `npm pack`。pack 从检查阶段移到确认后不改变这些断言 | 保留，不改 |
| SC-BUILD-PUBLISH-01 至 07 等（`build-publish.test.mjs`） | 同文件 | 夹具没有 `package.json`，按 SPEC-01 行为不变 | 保留，不改 |

**未登记引用的规格**：无。14 条规格均有本轮新增的红灯用例。

**未覆盖范围**：

- 带仓库项目上传失败后的重试路径（只重发 npm、不重推 main / dev）未在本文件验证，由 REQ-20261201-010 的用例覆盖（`scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` 的 SC-10「npm 上传失败保留已发布且重试只发 npm」）。
- 界面英文文案（i18n）未在本文件验证。

（2026-12-06 开发轮注：此前此处列出的 SPEC-08 预发布号边界、SPEC-09 读不到 / 缺包名、SPEC-12 重试、scoped 包名等缺口已分别由 SC-12、SC-13 / SC-14 / SC-25、SC-15、SC-16 覆盖，本段按现状收敛；QA 回执的文档观察同此。）

## 具体用例

每条规格单独成节，规格文字与 README 逐字一致；一个用例可同时验证多条规格时在各节重复登记同一引用。

### SPEC-01 适用范围：项目根有 package.json 的项目，在版本发布步骤启用「版本号回写」——带仓库的继续走 npm 上传，不带的走「本地版本包」；没有 package.json 的项目发布行为不变。前置：版本计划已合并，项目根存在 package.json。操作：点击「发布」。结果：带仓库的项目检查项为「npm 发布」，不带的为「本地版本包」；没有 package.json 的项目没有这两项，其余检查项与现在一致。

#### 正常流程

##### SC-01 本地项目检查显示版本且不改文件

- 前置：release-demo，package.json 版本 1.2.2，无 publishConfig.registry；发行号 1.2.3
- 操作：点「发布」
- 预期：检查项「本地版本包」通过并显示 1.2.2 与 1.2.3；package.json、package-lock.json 内容不变；无 npm pack；进入二次确认
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testLocalCheckShowsVersions"}
```

##### SC-11 已配置仓库回写后打包并上传

- 前置：release-demo，package.json 版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3
- 操作：点「发布」，检查通过后点「确认发布」
- 预期：检查通过；确认窗含「npm 发布」、1.2.2 → 1.2.3、仓库地址；检查阶段不改文件、不打包；确认后 package.json 为 1.2.3；npm 账本依次为 pack、publish 各一次，上传参数以 release-demo-1.2.3.tgz 结尾；运行成功、包版本 1.2.3；版本计划已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryWriteBackThenPublish"}
```

### SPEC-02 检查只看不动：版本检查项显示包名、package.json 当前版本和发行号（如「release-demo 1.2.2 → 1.2.3」），带仓库的还显示仓库地址；检查阶段不执行 npm pack、不修改任何文件。前置：项目根 package.json 可读且有包名。操作：点击「发布」。结果：版本检查项通过；package.json 与 package-lock.json 内容和检查前完全一样；命令账本里没有 npm pack；全部检查通过后进入二次确认。

#### 正常流程

##### SC-01 本地项目检查显示版本且不改文件

- 前置：release-demo，package.json 版本 1.2.2，无 publishConfig.registry；发行号 1.2.3
- 操作：点「发布」
- 预期：检查项「本地版本包」通过并显示 1.2.2 与 1.2.3；package.json、package-lock.json 内容不变；无 npm pack；进入二次确认
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testLocalCheckShowsVersions"}
```

##### SC-11 已配置仓库回写后打包并上传

- 前置：release-demo，package.json 版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3
- 操作：点「发布」，检查通过后点「确认发布」
- 预期：检查通过；确认窗含「npm 发布」、1.2.2 → 1.2.3、仓库地址；检查阶段不改文件、不打包；确认后 package.json 为 1.2.3；npm 账本依次为 pack、publish 各一次，上传参数以 release-demo-1.2.3.tgz 结尾；运行成功、包版本 1.2.3；版本计划已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryWriteBackThenPublish"}
```

### SPEC-03 二次确认说明将要做的事：确认窗列出检查项，以及版本号回写计划——package.json 从当前版本改为发行号；存在 package-lock.json 时写明同步更新，没有时写明不涉及。同时显示将生成的产物文件名「<包名>-<发行号>.tgz」（scoped 包名去掉 @ 并把 / 换成 -）；带仓库的还显示目标仓库。确认前所有版本文件保持原样。

##### SC-16 scoped 包名产物文件名转换

- 前置：@scope/release-demo，package.json 版本 1.2.2（无 lock）；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：确认窗与运行目录的产物名都是 scope-release-demo-1.2.3.tgz；包内包名保持 @scope/release-demo、版本 1.2.3；一次 npm pack、无 npm publish；版本计划已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testScopedArtifactName"}
```

#### 正常流程

##### SC-02 取消确认不改文件不打包

- 前置：release-demo，package.json 与 package-lock.json 版本 1.2.2；发行号 1.2.3
- 操作：检查通过后查看确认窗，点「取消」
- 预期：确认窗含 package.json、package-lock.json、1.2.2 → 1.2.3、release-demo-1.2.3.tgz；取消后文件不变、无 npm pack、未发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testCancelKeepsVersionFiles"}
```


##### SC-30 无锁文件确认窗写明不涉及且发布计划顺序正确

- 前置：release-demo，只有 package.json（1.2.2）；发行号 1.2.3
- 操作：查看确认窗后点「确认发布」
- 预期：确认窗写明 package-lock.json 不涉及、产物「确认后生成」；发布计划依次为 回写版本号 → npm pack → 置为已发布 → 生成本地版本包（不上传）；发布后主按钮「已发布」且禁用，不新建 lock，只打包一次
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testNoLockPlanOrderAndDisabledAfterPublish"}
```

### SPEC-04 确认后回写版本号：点击「确认发布」后、打包或上传前，把 package.json 的 version 改为发行号；存在 package-lock.json 时同步修改其顶层 version 和 packages[""] 的 version（存在时），没有 lock 文件不新建。除 version 字段外，两个文件的其他字段、顺序、缩进和末尾换行保持不变。不自动 git 提交、不切分支、不推送。

#### 正常流程

##### SC-03 本地项目确认后回写并打包

- 前置：release-demo，package.json 与 package-lock.json（含 packages[""]）版本 1.2.2；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：package.json 版本 1.2.3，其他字段、两空格缩进、末尾换行不变；lock 顶层与 packages[""] 为 1.2.3，其他条目不变；恰好一次 npm pack，cwd 为项目根、目标为发布运行目录；运行目录的 release-demo-1.2.3.tgz 快照与包内 package.json 版本为 1.2.3；无 npm publish；版本计划已发布；结果区显示产物路径；无新 Git 提交、仍在 dev
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testLocalConfirmWritesAndPacks"}
```

##### SC-04 没有 lock 文件时只改 package.json

- 前置：release-demo，只有 package.json（1.2.2）；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：package.json 改为 1.2.3；不新建 package-lock.json；一次 npm pack；运行成功且包版本 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testNoLockFile"}
```

##### SC-11 已配置仓库回写后打包并上传

- 前置：release-demo，package.json 版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3
- 操作：点「发布」，检查通过后点「确认发布」
- 预期：检查通过；确认窗含「npm 发布」、1.2.2 → 1.2.3、仓库地址；检查阶段不改文件、不打包；确认后 package.json 为 1.2.3；npm 账本依次为 pack、publish 各一次，上传参数以 release-demo-1.2.3.tgz 结尾；运行成功、包版本 1.2.3；版本计划已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryWriteBackThenPublish"}
```


##### SC-19 回写只替换 version 字面量并保留其余字节

- 前置：package.json 四空格缩进、CRLF 换行、无末尾换行、version 在末尾、说明文字里含 1.2.2；lock 顶层 1.2.1、依赖条目多处 version、无 packages[""]；发行号 1.2.3
- 操作：点「确认发布」
- 预期：package.json 只有 version 字面量变为 1.2.3，其余逐字节不变；lock 只有顶层 version 变化、依赖条目与格式不变、不新增 packages[""]；打包一次并置为已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testWriteBackPreservesOtherBytes"}
```

### SPEC-05 确认后生成安装包：回写后在项目根执行 npm pack，产物保存到该次发布的运行目录（agent-team-board/runtime/builds/publish-runs/<运行编号>/），文件名为「<包名>-<发行号>.tgz」，包内 package.json 的 version 是发行号。

##### SC-16 scoped 包名产物文件名转换

- 前置：@scope/release-demo，package.json 版本 1.2.2（无 lock）；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：确认窗与运行目录的产物名都是 scope-release-demo-1.2.3.tgz；包内包名保持 @scope/release-demo、版本 1.2.3；一次 npm pack、无 npm publish；版本计划已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testScopedArtifactName"}
```

#### 正常流程

##### SC-03 本地项目确认后回写并打包

- 前置：release-demo，package.json 与 package-lock.json（含 packages[""]）版本 1.2.2；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：package.json 版本 1.2.3，其他字段、两空格缩进、末尾换行不变；lock 顶层与 packages[""] 为 1.2.3，其他条目不变；恰好一次 npm pack，cwd 为项目根、目标为发布运行目录；运行目录的 release-demo-1.2.3.tgz 快照与包内 package.json 版本为 1.2.3；无 npm publish；版本计划已发布；结果区显示产物路径；无新 Git 提交、仍在 dev
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testLocalConfirmWritesAndPacks"}
```

##### SC-11 已配置仓库回写后打包并上传

- 前置：release-demo，package.json 版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3
- 操作：点「发布」，检查通过后点「确认发布」
- 预期：检查通过；确认窗含「npm 发布」、1.2.2 → 1.2.3、仓库地址；检查阶段不改文件、不打包；确认后 package.json 为 1.2.3；npm 账本依次为 pack、publish 各一次，上传参数以 release-demo-1.2.3.tgz 结尾；运行成功、包版本 1.2.3；版本计划已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryWriteBackThenPublish"}
```


##### SC-31 连点两次确认只打包一次

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3
- 操作：检查通过后双击「确认发布」
- 预期：只回写一次、只打包一次、只有一条成功的发布运行
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testDoubleConfirmPacksOnce"}
```

### SPEC-06 本地版本包的结果（未配置 registry）：打包成功且产物校验通过后，版本计划置为「已发布」，不执行 npm publish；发布结果区显示产物文件路径。发布按钮变为「已发布」，不能再次发布。

#### 正常流程

##### SC-03 本地项目确认后回写并打包

- 前置：release-demo，package.json 与 package-lock.json（含 packages[""]）版本 1.2.2；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：package.json 版本 1.2.3，其他字段、两空格缩进、末尾换行不变；lock 顶层与 packages[""] 为 1.2.3，其他条目不变；恰好一次 npm pack，cwd 为项目根、目标为发布运行目录；运行目录的 release-demo-1.2.3.tgz 快照与包内 package.json 版本为 1.2.3；无 npm publish；版本计划已发布；结果区显示产物路径；无新 Git 提交、仍在 dev
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testLocalConfirmWritesAndPacks"}
```


##### SC-30 无锁文件确认窗写明不涉及且发布计划顺序正确

- 前置：release-demo，只有 package.json（1.2.2）；发行号 1.2.3
- 操作：查看确认窗后点「确认发布」
- 预期：确认窗写明 package-lock.json 不涉及、产物「确认后生成」；发布计划依次为 回写版本号 → npm pack → 置为已发布 → 生成本地版本包（不上传）；发布后主按钮「已发布」且禁用，不新建 lock，只打包一次
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testNoLockPlanOrderAndDisabledAfterPublish"}
```

### SPEC-07 已配置 registry 的项目：回写并打包后，沿用现有上传流程——把这次生成的产物上传到配置的仓库恰好一次。版本计划置为「已发布」的时点与 npm 失败处理按 REQ-20261201-010 人工确认口径：main、dev 推送成功后先把版本计划置为「已发布」，再上传 npm；npm 上传失败（如被仓库拒绝）时发布失败并显示仓库原因，已发布状态不回退、已回写的版本号保留，重试只重新上传 npm（先重新检查、再次确认）；超时或中断后的查询、待核对口径沿用 REQ-20261127-003 与 REQ-20261201-010，本单不改。

##### SC-17 带仓库上传失败保留回写与已发布

- 前置：release-demo，版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3；确认时 npm publish 返回非零与 E403
- 操作：点「确认发布」
- 预期：发布失败并显示 npm 错误信息；打包恰好一次、上传未成功；版本计划保持已发布（npm 失败不回退，REQ-20261201-010 口径），主按钮显示「已发布」并提供只重发 npm 的重试入口；已回写的 1.2.3 保留
- 实际：2026-12-05 修订后实测通过（confirmedAt 存在、主按钮「已发布」、重试入口存在、版本号 1.2.3 保留）

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryUploadFailureKeepsWriteBack"}
```

#### 正常流程

##### SC-11 已配置仓库回写后打包并上传

- 前置：release-demo，package.json 版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3
- 操作：点「发布」，检查通过后点「确认发布」
- 预期：检查通过；确认窗含「npm 发布」、1.2.2 → 1.2.3、仓库地址；检查阶段不改文件、不打包；确认后 package.json 为 1.2.3；npm 账本依次为 pack、publish 各一次，上传参数以 release-demo-1.2.3.tgz 结尾；运行成功、包版本 1.2.3；版本计划已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryWriteBackThenPublish"}
```


##### SC-28 带仓库项目打包失败时不上传也不置为已发布

- 前置：release-demo，版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3；确认时 npm pack 非零退出
- 操作：点「确认发布」
- 预期：显示 npm 错误信息；pack 一次、无 publish；保持未发布；package.json 保留 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryPackFailureSkipsUpload"}
```

### SPEC-08 发行号不合法：发行号不是「主版本.次版本.修订号」形式（如 1.3、next 或带 v 前缀的 v1.2.3，允许带预发布号如 1.2.0-beta.1）时，版本检查项不通过并指出该发行号，不进入二次确认，不改文件、不打包。修正版本计划的发行号后重新点击「发布」。

##### SC-12 预发布号合法而一节两段不合法

- 前置：release-demo，package.json 版本 1.2.2；发行号分别为 1.2.0-beta.1 与 1.3（两组独立夹具）
- 操作：各点一次「发布」
- 预期：1.2.0-beta.1 通过检查进入二次确认并显示发行号；1.3 检查不通过并指出 1.3，不改文件、不打包
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testPrereleaseLegalShortIllegal"}
```

#### 异常流程

##### SC-06 发行号不合法检查不通过

- 前置：release-demo，package.json 版本 1.2.2；发行号 next
- 操作：点「发布」
- 预期：只有「返回」按钮、无「确认发布」；检查项不通过并指出 next；package.json 不变；无 npm pack
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testInvalidReleaseVersion"}
```


##### SC-24 构建号合法而 v 前缀与预发布前导零不合法

- 前置：release-demo，package.json 版本 1.2.2；发行号分别为 1.2.3+build.1、v1.2.3、1.2.3-beta.01（三组独立夹具）
- 操作：各点一次「发布」
- 预期：1.2.3+build.1 通过并进入二次确认；v1.2.3 与 1.2.3-beta.01 不通过并指出该发行号、无「确认发布」；不改文件、不打包
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testSemVerBoundaryForms"}
```

### SPEC-09 清单不可用：package.json 读不到、不是合法 JSON 或没有包名时，版本检查项不通过并说明原因，不进入二次确认，文件内容不变。

##### SC-13 清单读不到时检查不通过

- 前置：release-demo 夹具就绪后，对 package.json 的读取注入 ENOENT；发行号 1.2.3
- 操作：点「发布」
- 预期：检查项不通过并指向 package.json，不进入二次确认，不打包
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testMissingManifestBlocksPublish"}
```

##### SC-14 清单缺包名时检查不通过

- 前置：项目根 package.json 内容为 {"version":"1.2.2"}（无 name）；发行号 1.2.3
- 操作：点「发布」
- 预期：检查项不通过并说明缺少包名，不进入二次确认，文件内容不变，不打包
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testManifestNoNameBlocksPublish"}
```

#### 异常流程

##### SC-07 清单不可用检查不通过

- 前置：项目根 package.json 内容为「{ 坏掉的清单」；发行号 1.2.3
- 操作：点「发布」
- 预期：只有「返回」按钮；检查项不通过并指向 package.json；文件内容不变；无 npm pack
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testBrokenManifest"}
```


##### SC-25 清单不是对象或缺版本号时检查不通过

- 前置：package.json 内容分别为 [] 与 {"name":"release-demo"}；发行号 1.2.3（两组独立夹具）
- 操作：点「发布」
- 预期：版本检查项不通过并指向 package.json（缺版本号时说明版本），无「确认发布」；文件内容不变、不打包
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testManifestNotObjectOrNoVersion"}
```

### SPEC-10 取消确认：在二次确认窗点击「取消」或点遮罩关闭，不改版本文件、不执行 npm pack、不上传，版本计划保持未发布，命令账本里没有 npm pack。

##### SC-18 遮罩关闭取消不改文件

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3
- 操作：检查通过后在确认窗点遮罩空白处关闭
- 预期：弹窗关闭，版本文件不变、无 npm pack、无 npm publish，版本计划保持未发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testMaskCloseCancels"}
```

#### 异常流程

##### SC-02 取消确认不改文件不打包

- 前置：release-demo，package.json 与 package-lock.json 版本 1.2.2；发行号 1.2.3
- 操作：检查通过后查看确认窗，点「取消」
- 预期：确认窗含 package.json、package-lock.json、1.2.2 → 1.2.3、release-demo-1.2.3.tgz；取消后文件不变、无 npm pack、未发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testCancelKeepsVersionFiles"}
```


##### SC-29 带仓库项目取消确认不回写不上传

- 前置：release-demo，版本文件 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3
- 操作：检查通过后点「取消」
- 预期：确认窗显示仓库与产物名；取消后文件不变、无 npm pack、无 npm publish、保持未发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryCancelKeepsEverything"}
```

### SPEC-11 回写失败：确认后版本文件无法读写时发布失败，界面显示失败原因；不执行 npm pack、不上传，版本计划保持未发布，版本文件保持原样；排除故障后重新点击「发布」可再次发布。

#### 异常流程

##### SC-08 回写失败发布失败

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；检查通过后对 package.json 的文件操作注入 EACCES
- 操作：点「确认发布」
- 预期：界面出现失败反馈；无 npm pack、无 npm publish；两个版本文件内容不变；未发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testWriteBackFailure"}
```


##### SC-21 锁文件写失败时 package.json 不部分落盘

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；检查通过后只对 package-lock.json 的写入注入 ENOSPC
- 操作：点「确认发布」
- 预期：发布失败并显示原因；package.json 恢复原文、lock 原样；不打包、不上传、保持未发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testLockWriteFailureKeepsBothFiles"}
```

##### SC-22 回写失败排除故障后可再次发布

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；第一次确认时 package.json 读写被拒（EACCES），随后解除
- 操作：失败后返回，重新点「发布」并确认
- 预期：第一次失败且文件原样、不打包；解除后重检通过、确认窗仍显示 1.2.2 → 1.2.3；回写并打包成功、置为已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testWriteBackFailureThenRetry"}
```

##### SC-23 锁文件不是合法 JSON 时回写失败不落盘

- 前置：package.json 版本 1.2.2，package-lock.json 内容为「{version: "1.2.2"}」（键没加引号）；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：检查阶段照常通过；确认后发布失败并说明原因，两个文件原样，不打包、保持未发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testBrokenLockFailsWriteBack"}
```

##### SC-32 锁文件被截断或末尾多逗号时回写快速失败不卡死

- 前置：release-demo，package.json 版本 1.2.2；lock 内容分别为「{ "name": "release-demo", "version": "1.2.2"」（字符串缺右引号）与「{ "name": "release-demo", "version": "1.2.2", }」（末尾多逗号，两组独立夹具）；发行号 1.2.3
- 操作：检查通过后点「确认发布」
- 预期：检查照常通过；确认后发布失败并说明原因，两个文件原样，不打包、保持未发布，用例在有限时间内收尾（QA run-20261206-120558-caab 报告的死循环缺陷已修复，本例为该形态的回归覆盖）
- 实际：2026-12-06 开发轮实测通过（失败反馈可见、两文件原样、无 npm pack、未发布）

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testTruncatedLockFailsFast"}
```

### SPEC-12 打包失败：npm pack 以非零退出时发布失败，界面显示 npm 的错误信息；不上传、版本计划保持未发布；已回写的版本号保留（不回滚）；排除故障后重新点击「发布」可再次发布，重检时版本检查项显示当前版本等于发行号。

##### SC-15 打包失败后重试成功

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；第一次确认时 npm pack 返回非零退出与「打包脚本失败」，随后解除注入
- 操作：确认发布失败后，从失败弹窗返回，重新点「发布」并确认
- 预期：失败后版本号保留 1.2.3；重检通过且确认窗标明「已是 1.2.3，不改动」；重试打包成功并置为已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testPackFailureThenRetry"}
```

#### 异常流程

##### SC-09 打包失败保留回写

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；确认时 npm pack 返回非零退出与「打包脚本失败」
- 操作：点「确认发布」
- 预期：界面显示「打包脚本失败」；一次 npm pack、无 npm publish；未发布；package.json 与 package-lock.json 版本为 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testPackFailureKeepsWriteBack"}
```


##### SC-28 带仓库项目打包失败时不上传也不置为已发布

- 前置：release-demo，版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3；确认时 npm pack 非零退出
- 操作：点「确认发布」
- 预期：显示 npm 错误信息；pack 一次、无 publish；保持未发布；package.json 保留 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testRegistryPackFailureSkipsUpload"}
```

### SPEC-13 产物校验失败：npm pack 正常退出但返回的包名或版本与 package.json 不一致，或运行目录里找不到产物文件时，发布失败并说明原因；不上传、保持未发布；已回写的版本号保留。

#### 异常流程

##### SC-10 产物校验失败

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；确认时 npm pack 返回版本 9.9.9 的产物信息
- 操作：点「确认发布」
- 预期：无 npm publish；未发布；没有成功的发布运行；package.json 版本 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testPackOutputMismatch"}
```


##### SC-26 pack 输出不是 JSON 时产物校验失败

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；确认时 npm pack 以 0 退出、stdout 非 JSON
- 操作：点「确认发布」
- 预期：发布失败；不上传、保持未发布、无成功运行；package.json 保留 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testPackOutputNotJson"}
```

##### SC-27 运行目录里找不到产物时校验失败

- 前置：release-demo，版本文件 1.2.2；发行号 1.2.3；确认时 npm pack 真实打包后产物文件被移走（文件系统注入）
- 操作：点「确认发布」
- 预期：发布失败并说明运行目录里找不到产物；不上传、保持未发布、无成功运行；package.json 保留 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testPackArtifactMissing"}
```

### SPEC-14 版本已一致：package.json 当前版本已经等于发行号时，回写不改变文件内容，检查、确认、打包、置为已发布的流程照常进行。

#### 异常流程

##### SC-05 版本已一致时照常发布

- 前置：release-demo，只有 package.json（版本 1.2.3）；发行号 1.2.3
- 操作：点「发布」，检查通过后点「确认发布」
- 预期：检查通过且检查阶段无 npm pack；确认后 package.json 内容不变；一次 npm pack；运行成功、包版本 1.2.3
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testVersionAlreadyCurrent"}
```


##### SC-20 清单已一致而锁文件落后时只同步锁文件

- 前置：package.json 版本 1.2.3，package-lock.json 版本 1.2.2；发行号 1.2.3
- 操作：点「确认发布」
- 预期：确认窗标明已是 1.2.3 不改动；package.json 逐字节不变，lock 顶层与 packages[""] 同步为 1.2.3；打包一次并置为已发布
- 实际：

```code-ref-js
{"path":"scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs","method":"testLockBehindIsSynced"}
```

