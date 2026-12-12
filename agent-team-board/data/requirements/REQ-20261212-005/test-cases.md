# 测试用例 — REQ-20261212-005 发布流程改为 main 全量测试通过后再写回并提交版本号

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

**本单登记 12 处用例引用：新增 9 例（一个新文件）+ 修订既有 3 例，对应 10 项规格。** 这 12 例在上一轮分析（run-20261212-162234-0981）登记时全部红灯；实现已写进条目工作区后，本轮（第二次分析，run-20261212-180548-0082）修订了其中 8 例，修订后 12 例全部通过。另有 11 个既有用例只因动作清单多了两行而修订预期，不单独登记，列在下方「受影响的既有用例」表里。

### 各规格对应的用例

| 规格编号 | 规格 | 登记用例（方法） | 数量 |
| --- | --- | --- | --- |
| SC-01 | 发布动作顺序：main 全量测试通过后才写回并提交 | `testNewOrderAfterMainTestPasses` | 1 |
| SC-02 | main 全量测试没通过时什么都不改 | `testMainTestFailureChangesNothing`、`testMainTestFailureStopsPublish`（修订） | 2 |
| SC-03 | 写回版本号并提交（看板目录，dev） | `testWriteBackCommitsOnlyVersionFiles`、`testLocalConfirmWritesAndPacks`（修订） | 2 |
| SC-04 | 版本号提交进入 main（方案 A） | `testVersionCommitReachesMain` | 1 |
| SC-05 | 版本号已经与发行号一致时不改动、不产生空提交 | `testVersionAlreadyCurrentMakesNoCommit` | 1 |
| SC-06 | 打包在写回并提交之后进行 | `testPackRunsAfterVersionCommit` | 1 |
| SC-07 | 写回并提交失败时停在这一步，排除故障后可重试 | `testWriteBackFailureStopsAtStepThenRetry` | 1 |
| SC-08 | 重试时不重复提交、不重复打包 | `testRetrySkipsSucceededWriteBack` | 1 |
| SC-09 | 没有 package.json 的项目三步跳过、其余顺序不变 | `testPushOrderThenReleased`（修订） | 1 |
| SC-10 | 确认窗的发布计划按新顺序说明 | `testConfirmDialogPlansNewOrder` | 1 |

### 涉及的测试文件

| 文件 | 状态 | 本单登记的用例 |
| --- | --- | --- |
| `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs` | 新增 | SC-01、SC-02、SC-03、SC-04、SC-05、SC-06、SC-07、SC-08、SC-10 |
| `scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` | 修订既有 | SC-02（`testMainTestFailureStopsPublish`）、SC-09（`testPushOrderThenReleased`） |
| `scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` | 修订既有 | SC-03（`testLocalConfirmWritesAndPacks`） |

### 受影响的既有用例（已直接修订）

动作清单从五步变成七步（main 全量测试之后多出「写回版本号并提交」「打包」两行），凡是断言「清单有几行、每行什么状态」的既有用例都要跟着改；输入与操作不变，只是预期里多两行。

| 用例（文件 · 方法） | 对应规格 | 原预期 | 修订后的预期 | 修订原因 |
| --- | --- | --- | --- | --- |
| publish-push-req-20261201-010 · `testPushOrderThenReleased` | SC-09 | 五行，main 全量测试与 npm 跳过 | 七行；没有 package.json，写回并提交、打包也跳过 | SC-09 |
| 同上 · `testRemoteMainDivergedRejectsThenRetry` | SC-01 | 推送 main 失败，其余未开始 | 插入两行「跳过」 | 清单多两行 |
| 同上 · `testMainTestFailureStopsPublish` | SC-02 | 测试失败，其后未开始 | 其后多两行「未开始」 | 清单多两行 |
| 同上 · `testMultipleFailureNamesListed` | SC-02 | 同上 | 同上 | 清单多两行 |
| 同上 · `testNpmUploadHappensAfterReleased`、`testNpmRejectKeepsReleasedAndRetryOnlyNpm` | SC-01 | 五行 | 七行，写回并提交、打包为通过（版本已一致，不改动） | 清单多两行 |
| 同上 · `testMainTestPassContinuesPublish` | SC-01 | 五行 | 七行，写回并提交、打包为通过 | 清单多两行 |
| publish-failure-names-bug-20261203-010 · `testExactlyFiveFailureNamesAllListed`、`testFailureNameWithMarkupIsShownAsText`、`testOverlongFailureNamesAreTruncated`、`testFailureNamesFromStdoutAreListed`、`testBlankFailureNamesFallBackToNpmReason`、`testRetryAfterFailureSucceeds` | SC-02 | 五行 | 七行（失败后两行未开始；重试通过后两行通过） | 清单多两行 |
| publish-version-req-20261201-004 · `testLocalConfirmWritesAndPacks` | SC-03 | 「回写版本号不得自动提交 Git」 | 恰好一个提交、只含两个版本文件、仍在 dev | 规格变化：写回改由看板提交 |

REQ-20261201-004 其余用例（写回失败、打包失败、重试、取消、格式保留等）不断言提交与清单行数，输入和预期不受影响，保留原样；REQ-20261201-009（main 全量测试）的用例里版本号已与发行号一致，按 SC-05 不产生提交，预期不变。

### 测试入口与装配

- 分区 `scripts/tests/ui/build/`：真实页面 + 生产前后端，经 `atb serve` 启动后从浏览器进入发布页签，点「发布」→「确认发布」驱动完整发布流程；helper 链 `i_openBoard` → `i_openBuild`（`scripts/tests/lib/lite-board.mjs`、`lite-build-util.mjs`）。
- 环境边界：npm 命令在命令边界打桩（安装依赖成功、test 返回给定 TAP 输出与退出码；pack 交给环境内建实现）；远端 Git 用 `scripts/tests/lib/publish-remote.mjs` 在「git 命令」边界模拟；内存 Git 里真实建仓、提交、推送。
- 新用例的数据形状：`package.json` 与 `package-lock.json` 真实提交进 main，dev 指向同一提交并检出，工作区干净——与真实现场一致（看板目录在 dev、版本号落后于发行号）。
- 独立观测面：npm 命令账本（`liteChildProcess.t_calls`）、落盘的版本文件、本地 main / dev 的提交数与提交内容（`environment.git`）、测试远端的推送记录与分支指向、发布运行记录 `run.json` 里的动作清单、运行目录里的包快照。

### 实际运行命令（在条目工作区根目录执行）

```bash
node --test scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs
npx eslint scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs --max-warnings 0
npm run lint
```

规格 SC-10 要求界面文案中英文同步并跑 i18n 相关测试，开发阶段补跑（2026-12-12，17 例全部通过）：

```bash
node --test scripts/tests/ui/i18n/*.test.mjs scripts/tests/ui/build/build-i18n-bug-20261208-001.test.mjs scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs
```

### 用例修订记录（第二次分析，2026-12-12）

开发完成实现后把 8 个已确认用例交回分析（run-20261212-975），原因是用例本身有问题，不是实现未到位。本轮修订如下，规格预期不变：

| 用例（文件 · 方法） | 原写法的问题 | 修订 |
| --- | --- | --- |
| publish-writeback-order-req-20261212-005 · `testNewOrderAfterMainTestPasses`、`testWriteBackCommitsOnlyVersionFiles`、`testVersionCommitReachesMain`、`testVersionAlreadyCurrentMakesNoCommit`、`testPackRunsAfterVersionCommit`、`testWriteBackFailureStopsAtStepThenRetry`、`testRetrySkipsSucceededWriteBack` | 在弹窗关闭后立即断言按钮是「已发布」。配置了 test 脚本的项目点「确认发布」后弹窗立即关闭（既有设计，进度改在发布页签显示），弹窗关闭不代表发布结束，按钮约 200 毫秒后才变「已发布」，立即断言读到「发布中…」 | 先等按钮变为「已发布」（与同目录既有用例相同的自动重试等待），再用断言核对按钮文字；只改等待方式 |
| 同上 · `testMainTestFailureChangesNothing` | 断言 dev 提交数不变，但 main 全量测试失败后会自动提 Bug（REQ-20261201-009 既有行为），在 dev 上多出一个建单提交，与本用例「自动提 Bug 等既有行为不变」的预期自相矛盾 | 改为断言 dev 上新增的提交里没有改动两个版本文件的提交；规格 SC-02 的文字同步收窄（见下）。文件头注释同步说明 expect 的等待用途 |

**规格文字修订**：SC-02 原文「本地 main、dev 都不新增提交」改为「本地 main 不新增提交，dev 不新增任何改动版本文件的提交（测试失败后自动提 Bug 的建单提交属于既有行为，允许存在）」。README 与本文已同步，验收条件第二条不受影响。

### 当前红绿结果（2026-12-12 第二次分析）

- 12 处登记用例全部通过（实现已在条目工作区；本轮没有新增用例，没有新的红灯）。
- 四个关联文件（新文件 + publish-push-req-20261201-010 + publish-failure-names-bug-20261203-010 + publish-version-req-20261201-004）合计全部通过；`npx eslint` 对四个文件 0 错误 0 警告。
- 历史记录：第一次分析时 12 例全部红灯，均为断言不成立（动作清单仍是旧的五步、版本号先于 main 全量测试写回、没有版本号提交）。

### 未覆盖范围

- **条目合回 dev 的端到端过程**（验收条件第二条）：本单用 SC-02 保证它的前置条件——测试失败后两个版本文件没有未提交改动；合回流程本身由既有合回用例覆盖，本单不重复驱动。
- **版本号提交进 main 时与 main 上同两个文件冲突**：处理方式待确认（见 README「待确认」），确认后再补用例。
- **git 提交命令本身失败**（例如仓库钩子拒绝提交）：SC-07 只注入了文件读写失败；提交失败的用例需要组合「测试远端」与「提交故障」两个 git 命令钩子，现有夹具一次只能挂一个，留待开发或下轮分析补。
- **真实 npm 上传**：npm 自身的发布行为不在常规入口覆盖范围内（沿用既有口径）。
- **英文界面**：新增文案的英文翻译由 i18n 相关测试守护，本单不另写页面用例。

## 具体用例

### 正常流程
#### SC-01 发布动作顺序：main 全量测试通过后才写回并提交
- 前置环境：Node 项目（项目根有 package.json），main 上配置了 test 脚本；版本计划已合并，发布检查已通过，停在二次确认窗。
- 触发：用户点「确认发布」。
- 预期结果：七个动作依次执行，前一步成功才做下一步——① main 全量测试 → ② 写回版本号并提交 → ③ 打包 → ④ 推送 main → ⑤ 推送 dev → ⑥ 版本计划置为已发布 → ⑦ 发布到 npm。发布页动作清单按这个顺序显示七行，每行状态（待开始 / 进行中 / 通过 / 失败 / 跳过）与实际执行一致；全程不切换看板目录所在的分支。

##### SC-01 用例说明

- **testNewOrderAfterMainTestPasses**（新增）：main 全量测试通过后走完全部七步；断言七行的键序与逐行状态、看板目录仍在 dev。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testNewOrderAfterMainTestPasses"
}
```

#### SC-03 写回版本号并提交（看板目录，dev）
- 前置环境：main 全量测试已通过；项目根的 package.json（和存在时的 package-lock.json）版本号与发行号不同，或有文件尚未提交。
- 触发：动作清单②「写回版本号并提交」开始。
- 预期结果：在看板目录（dev）把 package.json 和 package-lock.json 的版本号改为发行号（只替换 version，其余字节不变，没有 lock 文件不新建，既有回写规则不变）；随后由看板提交这一个改动——恰好一个提交，只包含这两个文件，不卷入其他未提交改动，提交主题带发行号与版本计划编号；提交后这两个文件没有未提交改动。

##### SC-03 用例说明

- **testWriteBackCommitsOnlyVersionFiles**（新增）：断言 dev 恰好新增一个提交、只含两个版本文件、主题带编号与发行号、提交后无未提交改动。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testWriteBackCommitsOnlyVersionFiles"
}
```

- **testLocalConfirmWritesAndPacks**（修订）：既有用例：原「不产生 Git 提交」改为「恰好一个提交且只含两个版本文件」。文件 `scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs",
  "method": "testLocalConfirmWritesAndPacks"
}
```

#### SC-04 版本号提交进入 main（方案 A）
- 前置环境：动作清单②已在 dev 提交版本号；main 上的版本号仍是旧的。
- 触发：动作清单②提交成功后、④ 推送 main 之前，由看板自动完成。
- 预期结果：main 新增恰好一个提交，只改 package.json 与 package-lock.json 的版本号，主题带版本计划编号；不把 dev 上与版本号无关的提交带进 main。④⑤ 推送成功后，远端 main、dev 与本地指向一致，两个分支上的版本号都是发行号，与安装包一致。main 上这一步在 main 全量测试之后进入，不重复跑测试（已知并接受的代价）。

##### SC-04 用例说明

- **testVersionCommitReachesMain**（新增）：断言 main 恰好新增一个提交、只含两个版本文件、两分支版本一致、远端指向与本地一致。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testVersionCommitReachesMain"
}
```

#### SC-05 版本号已经与发行号一致时不改动、不产生空提交
- 前置环境：main 全量测试已通过；dev 与 main 上的 package.json、package-lock.json 版本号都已经等于发行号（例如提前由条目改好并合入）。
- 触发：动作清单②「写回版本号并提交」开始。
- 预期结果：不改动任何文件；dev 与 main 都不新增提交（不产生空提交）；② 显示为通过并注明版本已一致，后续步骤照常进行。

##### SC-05 用例说明

- **testVersionAlreadyCurrentMakesNoCommit**（新增）：断言 ② 通过、版本文件逐字节不变、dev 与 main 提交数不变、照常打包一次。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testVersionAlreadyCurrentMakesNoCommit"
}
```

#### SC-06 打包在写回并提交之后进行
- 前置环境：main 全量测试已通过，版本号已写回并提交。
- 触发：动作清单③「打包」开始。
- 预期结果：用提交后的文件打包；执行 npm pack 时 dev 上已有版本号提交；安装包文件名与包内 package.json 的版本号都是发行号。打包与产物核对规则不变（失败不推送、不置为已发布）。

##### SC-06 用例说明

- **testPackRunsAfterVersionCommit**（新增）：在 npm pack 执行前读取 dev 提交事实；断言已有版本号提交、包名与包内版本是发行号。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testPackRunsAfterVersionCommit"
}
```

#### SC-09 没有 package.json 的项目三步跳过、其余顺序不变
- 前置环境：项目根没有 package.json（非 Node 项目）；main 上没有 test 脚本。
- 触发：用户点「确认发布」。
- 预期结果：动作清单仍显示七行，顺序同 SC-01；② 写回版本号并提交、③ 打包、⑦ 发布到 npm 三行显示为跳过，其余步骤按原规则执行；不新增任何动作，也不产生提交。等价合并依据：未配置 npm 仓库的本地版本包项目只有 ⑦ 一行的跳过文案不同，其余相同。

##### SC-09 用例说明

- **testPushOrderThenReleased**（修订）：既有用例：步骤键清单由五步改为七步，②③ 与 ⑦ 一样为跳过。文件 `scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs",
  "method": "testPushOrderThenReleased"
}
```

#### SC-10 确认窗的发布计划按新顺序说明
- 前置环境：Node 项目，用户在发布页点「发布」，检查通过，停在二次确认窗。
- 触发：查看确认窗的发布计划。
- 预期结果：发布计划按 ① main 全量测试 → ② 回写版本号并提交 → ③ npm pack → ④ 推送 main → ⑤ 推送 dev → ⑥ 置为已发布 → ⑦ 生成本地版本包（或发布到 npm）排列；回写一行写明将回写的文件与版本变化，并说明由看板提交。界面文案改动涉及 scripts/web/i18n.js（动作标签「写回版本号并提交」「打包」、发布计划说明、发布说明文字）时中英文同步，并跑 i18n 相关测试。

##### SC-10 用例说明

- **testConfirmDialogPlansNewOrder**（新增）：断言确认窗里七条计划的先后顺序。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testConfirmDialogPlansNewOrder"
}
```

### 异常流程
#### SC-02 main 全量测试没通过时什么都不改
- 前置环境：同 SC-01；main 全量测试失败（超时、测试期间 main 有新提交而作废、测试未能执行，与失败走同一条停止路径，故合并）。
- 触发：用户点「确认发布」。
- 预期结果：发布以失败收尾并停在①。package.json 与 package-lock.json 内容不变，看板目录里这两个文件没有未提交改动（改到 package.json 的条目随后合回 dev 不再报「有会冲突的未提交改动」）；不打包、不产生安装包；本地 main 不新增提交，dev 不新增任何改动版本文件的提交（测试失败后自动提 Bug 的建单提交属于既有行为，允许存在）；不推送任何分支；版本计划保持未发布；② 至 ⑥ 未开始，⑦ 按既有规则显示跳过。测试失败后自动提 Bug 等既有行为不变。

##### SC-02 用例说明

- **testMainTestFailureChangesNothing**（新增，第二次分析修订）：npm test 1 个用例失败；断言版本文件逐字节不变且无未提交改动、无打包、main 无新提交、dev 新增的提交里没有改动版本文件的（允许自动提 Bug 的建单提交）、无推送、步骤状态。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testMainTestFailureChangesNothing"
}
```

- **testMainTestFailureStopsPublish**（修订）：既有用例，补两步的状态预期。文件 `scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs",
  "method": "testMainTestFailureStopsPublish"
}
```

#### SC-07 写回并提交失败时停在这一步，排除故障后可重试
- 前置环境：main 全量测试已通过；写回或提交环节出错（例如 package.json 不可读写、git 提交失败）。
- 触发：动作清单②执行中出错。
- 预期结果：发布以失败收尾，② 显示失败并写明原因；不打包、不推送；版本文件保持原样（写一半时恢复原文），本地 main、dev 不新增提交；版本计划保持未发布。用户排除故障后重新点「发布」并确认，重试从②继续并发布成功，dev 与 main 各只有一个版本号提交。

##### SC-07 用例说明

- **testWriteBackFailureStopsAtStepThenRetry**（新增）：main 全量测试回包前对 package.json 注入 EACCES；断言停在②、无打包无推送无新提交、解除后重试成功。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testWriteBackFailureStopsAtStepThenRetry"
}
```

#### SC-08 重试时不重复提交、不重复打包
- 前置环境：② 写回版本号并提交、③ 打包、④ 推送 main 已成功，⑤ 推送 dev 失败（远端拒绝）。
- 触发：用户解决远端问题后重新点「发布」并确认。
- 预期结果：已成功的步骤直接越过，不重做——dev 与 main 的提交数不变（没有重复提交），不再打包，不再推送 main；只重做失败的推送 dev 及之后的步骤，直到发布成功。

##### SC-08 用例说明

- **testRetrySkipsSucceededWriteBack**（新增）：测试远端拒绝 dev；断言第一次停在⑤，重试只重推 dev，提交数与打包次数不变。文件 `scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs`。本轮结果：通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs",
  "method": "testRetrySkipsSucceededWriteBack"
}
```
