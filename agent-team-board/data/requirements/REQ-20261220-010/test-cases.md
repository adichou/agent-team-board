# 测试用例 — REQ-20261220-010 发布模块的发布前检查需要检查当前目录是否有未提交的非条目文档

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- 总数：5 个（均为本单新行为的真实红灯用例，登记于下文 code-ref-js 引用块；无护栏用例、无未实现占位）。
- 规格维度分布：SPEC-01 → SC-01 / SC-04；SPEC-02 → SC-02；SPEC-03 → SC-03；SPEC-04 → SC-05；SPEC-05 与 AC-01～AC-04 分别豁免专用用例（与 SC-01～SC-04 是同一可观察行为，理由见各节）。
- 测试文件与方法：`scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs`，5 个具名用例（testUncommittedNonItemDocBlocksDevClean / testItemDocChangesDoNotBlockPublish / testMergeRecheckBlocksMidRunDirtyDoc / testOnlyNonItemPathsAreNamed / testGitStatusFailureSkipsDocCheck）；同一用例在多个规格条目下复用引用时统计只计一次。
- 用例影响：本单为新增检查行为，无既有用例被修改或删除。已按被改入口 `i_assertDevClean` 反查全部调用它的测试：`scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs` 与 `scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs`——两处夹具的未提交路径都在条目目录（豁免）或被 .gitignore 排除，不受影响，核查依据为夹具装配代码（种子文件仅条目文档与被 gitignore 的 runtime/，提交清单只含根文档与版本文件且全部实际提交）。
- 执行命令：`node --test scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs`；lint：`npm run lint`。
- 修订记录（续分析 run-20261221-022539-f397，只改测试夹具与文档，不改业务源码；用例编号、规格对应与引用块不变）：
  - SC-01 原夹具在种子阶段（夹具 `git add` + `commit` 之前）改写 README.md，改动被夹具自己提交掉，工作区实际干净，用例跑不红也验不了拦截。已新增 `dirtyAfterCommit` 钩子，在夹具实际提交、检出 dev 之后再修改 README.md，制造真正的未提交修改。
  - SC-05 原夹具另挂一个只管 `status` 的 git 命令桩；litenvi 的 `t_onRun` 是单处理器替换语义，新桩把测试远端处理器整个替换掉，推送步因内存 Git 无 origin 而失败。已让 `i_installPublishRemote` 把所挂处理器暴露在 `remote.i_handler`，SC-05 挂组合处理器：`status` 回失败，其余子命令原样委托测试远端。
  - 修订后 5 例全绿（实现已在停放工作区），受 `publish-remote.mjs` 改动影响的 14 个既有用例全部回归通过，`npm run lint` 0 错误 0 警告。

## 场景登记

- SCEN-01 用户点发布，工作区有未提交的非条目文档 → 第④步失败并点名、后续步骤不执行、无发布副作用（对应：SPEC-01 SPEC-05 SC-01）。
- SCEN-02 未提交改动全部在条目目录内 → 第④步通过、发布完整成功、通过说明带检查结论（对应：SPEC-02 SC-02）。
- SCEN-03 第④步通过后、合并前运行中途出现新的未提交非条目文档 → 第⑦步复核拦截并点名（对应：SPEC-03 SC-03）。
- SCEN-04 非条目与条目目录未提交路径并存 → 只点名非条目路径（对应：SPEC-01 SC-04）。
- SCEN-05 非 git 项目或 git 状态取不到 → 跳过本项检查不阻塞（对应：SPEC-04 SC-05；完整非 git 形态的残留部分见 UC-01）。

## 未覆盖范围

- UC-01（SCEN-05，SPEC-04）：已撤销——原判断「仅 git status 失败、其余 git 能力正常无法构造」不成立，经 lite 命令边界（mgr.command('git').t_onRun 按 argv 子命令选择性回包）即可构造，已登记为 SC-05 用例；「项目根完全不是 git 仓库」的完整形态仍无专用环境，由 SC-05 同一降级分支覆盖实现口径（结论：不处理——完整非 git 形态下发布在合并 / 推送步骤本就无法进行，跳过分支风险方向是「少拦截」而非「误停发布」，风险低）。

## 具体用例

### SPEC-01 第④步检查未提交的非条目文档

**SPEC-01 第④步检查未提交的非条目文档**：「检查 dev 是干净的」在既有判定（条目状态、在途 AI 任务）之外，增加对项目根 git 工作区的检查：执行 `git status --porcelain -uall`，把路径在条目目录内（`agent-team-board/data/requirements/<条目编号>/` 或 `agent-team-board/data/bugs/<条目编号>/` 下，含未跟踪文件）的条目排除；剩余任何未提交路径（已跟踪文件的修改 / 暂存 / 删除，或未跟踪的新文件）都算检查不通过。检查不通过时该步置为失败（failed），错误信息点名未提交路径（按 porcelain 输出顺序，最多点名前 10 个，超出的以「等 N 个」收尾说明总数），发布停在失败步、后续步骤保持 pending，不产生任何发布副作用（不合并不打标签不推送）；确认后重新点发布按既有口径从失败步重试，人提交或清理文档后该步可通过。

#### 正常流程（检查不通过时的拦截行为）

##### SC-01 未提交的非条目文档拦住第④步并点名文件

- 对应规格：SPEC-01 / SPEC-05 / AC-01。
- 前置数据：版本 2.0.2 检查就绪、唯一条目已合入；工作区 README.md（已跟踪、非条目路径）在夹具提交后被修改且未提交（经 `dirtyAfterCommit` 钩子在提交后改写，保证改动确实未提交）。
- 操作：经 `POST /api/build-publish/from-build` + `/start` 从真实发布接口启动运行，等运行收尾。
- 预期：run.json 落盘 `status=failed`；dev-clean 步 `failed` 且错误信息含 `README.md`；其后九步全部 `pending`；远端推送账本为空、无 v2.0.2 标签（独立观测 publish-remote 账本与内存 git）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testUncommittedNonItemDocBlocksDevClean"
}
```

#### 异常流程（条目路径豁免边界）

##### SC-04 并存脏路径只点名非条目文档

- 对应规格：SPEC-01 / AC-04。
- 前置数据：工作区同时有未跟踪根部文档 NOTES.md 与条目目录内的新文档 extra.md。
- 操作：同 SC-01 从发布接口启动运行。
- 预期：dev-clean 步 `failed`；错误信息含 `NOTES.md` 且不含 `agent-team-board/data`；推送账本为空。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testOnlyNonItemPathsAreNamed"
}
```

### SPEC-02 条目目录内的未提交改动不阻塞

**SPEC-02 条目目录内的未提交改动不阻塞**：未提交改动全部落在条目目录内（含未跟踪的新条目文档）时不参与判定，第④步按既有口径通过；通过时的说明（detail）带上「无非条目的未提交文档」这一结论，让人能在运行记录里看到这项检查确实执行过。

#### 正常流程

##### SC-02 条目目录内的未提交改动不阻塞发布

- 对应规格：SPEC-02 / AC-02。
- 前置数据：条目目录内新增未跟踪设计文档（豁免范围）；其余检查就绪。
- 操作：从发布接口启动运行并等收尾。
- 预期：dev-clean 步 `done` 且 detail 含「无非条目的未提交文档」；运行 `succeeded`；dev、main、v2.0.2 都推到远端（独立观测 publish-remote 账本）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testItemDocChangesDoNotBlockPublish"
}
```

### SPEC-03 合并前复核同口径

**SPEC-03 合并前复核同口径**：第⑦步合并 dev 到 main 之前的复核与第④步共用同一判定（既有代码结构，`i_assertDevClean` 单一入口）。第④步通过之后、合并之前工作区又出现新的未提交非条目文档时，第⑦步复核失败并按 SPEC-01 同样的文案点名，不执行合并。

#### 正常流程（复核拦截）

##### SC-03 合并前复核拦住运行中途出现的未提交文档

- 对应规格：SPEC-03 / AC-03。
- 前置数据：启动时工作区无未提交非条目文档；npm test 执行期间（第④步已通过）在根部新写未跟踪 NOTES.md（经 npm 命令边界钩子注入，非预置最终结果）。
- 操作：从发布接口启动运行并等收尾。
- 预期：dev-clean 步 `done`；merge 步 `failed` 且错误信息含 `NOTES.md`；tag / push / released / publish 四步 `pending`；推送账本为空。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testMergeRecheckBlocksMidRunDirtyDoc"
}
```

### SPEC-04 非 git 项目或 git 状态取不到时跳过本项

**SPEC-04 非 git 项目或 git 状态取不到时跳过本项**：项目根不是 git 仓库、或 `git status` 命令失败 / 超时 / 结果不明时，本项检查按「无法判定」跳过，不因此判失败；该步 detail 说明无法检查未提交文档及原因。发布流程后续的合并、打标签、推送步骤在非 git 项目按既有行为自然失败，本规格不改变这些既有降级口径。

说明：原 UC-01（非 git 世界构造超出公共夹具能力）已收敛为「仅 status 子命令失败、其余 git 子命令走内存 Git」的命令边界打桩场景，可测，撤销未覆盖登记；「项目根完全不是 git 仓库」的完整形态仍无专用环境，由本用例同一降级分支（git 状态取不到即跳过）覆盖实现口径。

#### 正常流程（降级跳过）

##### SC-05 git 状态取不到时跳过未提交文档检查不阻塞

- 对应规格：SPEC-04。
- 前置数据：版本检查就绪、工作区干净；git 命令边界对 `status` 子命令回失败（其余子命令经组合处理器照常委托测试远端，`t_onRun` 为单处理器替换语义，不能另挂独立桩）。
- 操作：从发布接口启动运行并等收尾。
- 预期：dev-clean 步 `done` 且 detail 含「未能检查未提交文档」；运行 `succeeded`（降级不阻塞发布）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testGitStatusFailureSkipsDocCheck"
}
```

### SPEC-05 错误信息可读

**SPEC-05 错误信息可读**：检查不通过的错误文案与既有「dev 不干净」文案同一形态：说明 dev 不干净暂不能发布、列出全部阻塞项（条目、在途任务、未提交文档三类合在一起计数与点名），让人按点名逐项处理后重试。

豁免专用用例：错误文案断言与 SPEC-01 的 SC-01 是同一可观察行为（同用例内断言错误信息点名未提交文件、与「dev 不干净」同一形态），不另立用例。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testUncommittedNonItemDocBlocksDevClean"
}
```

### AC-01 第④步失败点名且无发布副作用

**AC-01（对应 SPEC-01 / SPEC-05）**：工作区有一个已跟踪非条目文档未提交修改时，点发布后运行在第④步失败，错误信息含该文件路径；dev-test 及之后的步骤保持 pending；版本计划未置为已发布、无标签、无推送。

豁免专用用例：与 SPEC-01 的 SC-01 是同一可观察行为（同用例逐项断言错误信息、后续步骤 pending、无标签、无推送），不另立用例。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testUncommittedNonItemDocBlocksDevClean"
}
```

### AC-02 条目改动豁免时发布完整成功

**AC-02（对应 SPEC-02）**：未提交改动全部在条目目录内时，第④步通过（detail 含「无非条目的未提交文档」），发布完整成功。

豁免专用用例：与 SPEC-02 的 SC-02 是同一可观察行为（同用例断言 detail 结论与发布完整成功含推送），不另立用例。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testItemDocChangesDoNotBlockPublish"
}
```

### AC-03 运行中途出现的未提交文档被合并前复核拦截

**AC-03（对应 SPEC-01 / SPEC-03）**：第④步通过后在 npm test 阶段（运行中途）新出现一个未跟踪非条目文档，第⑦步合并前复核失败并点名该文件，tag / push 等后续步骤保持 pending。

豁免专用用例：与 SPEC-03 的 SC-03 是同一可观察行为（同用例构造运行中途脏文件并断言复核拦截与后续步骤 pending），不另立用例。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testMergeRecheckBlocksMidRunDirtyDoc"
}
```

### AC-04 并存脏路径只点名非条目文档

**AC-04（对应 SPEC-01）**：未跟踪的非条目文档与条目目录内的未提交改动并存时，错误信息只点名非条目文档，条目路径不出现。

豁免专用用例：与 SPEC-01 的 SC-04 是同一可观察行为（同用例断言点名与条目路径不出现），不另立用例。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-uncommitted-docs-req-20261220-010.test.mjs",
  "method": "testOnlyNonItemPathsAreNamed"
}
```
