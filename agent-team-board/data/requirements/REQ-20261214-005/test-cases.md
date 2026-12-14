# 测试用例 — REQ-20261214-005 版本计划中需要执行 npm test，也要提前检测项目中是否有相关的命令

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本单新登记 4 条红灯用例（当前全部为有效断言红灯：界面用例统一软等待发布检查落定——「检查已全部通过 / 检查未通过」两种落定形态都可解析，随后以 `assert.ok` 断言检查清单出现「main 全量测试」行——当前实现无该检查项，行清单只有既有五项，断言以 ERR_ASSERTION 失败并点名实际行清单；实测 4 例失败诊断全部为 ERR_ASSERTION，单例 0.4～1.2 秒快速失败，无等待悬挂、无环境错误形态）：

| 规格维度 | 用例 | 文件与方法 | 说明 |
| ---- | ---- | ---- | ---- |
| SPEC-01 已配置 test 脚本时检查项通过 | SC-01 | scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs `testConfiguredTestScriptShowsPassingCheck` | ✓ 行 + 已配置明细；不阻塞进二次确认；零 npm 命令、不建工作树、main 引用不动 |
| SPEC-02 未配置 test 脚本时检查项以提醒列明 | SC-02 | 同文件 `testMissingTestScriptShowsAdvisoryCheck` | △ 提醒行 + 跳过明细 + 补配指引；不阻塞；只读 |
| SPEC-03 无 package.json 时检查项按不适用通过 | SC-03 | 同文件 `testNoManifestShowsNotApplicableCheck` | ✓ 行 + 非 Node 项目明细；不阻塞；只读 |
| SPEC-04 main 清单损坏时检查项不通过并拦住发布 | SC-04 | 同文件 `testBrokenManifestFailsMainTestCheck` | ✕ 行 + 解析失败明细；不进二次确认、零 start 请求；损坏清单原样 |
| SPEC-05 检测只读，确认发布前不触发命令 | SC-01／SC-02／SC-03 尾段（预期 3）挂靠 | 同文件 `testConfiguredTestScriptShowsPassingCheck`（主映射） | 只读断言（零 npm 命令增量、无 worktree add、main 引用不变）随三例通过态用例逐例断言，SC-01 为主映射 |
| SPEC-06 既有发布执行行为不变 | 豁免专用用例；边界挂靠 SC-01 | 同文件 `testConfiguredTestScriptShowsPassingCheck`（挂靠引用） | 既有行为保持，护栏不登记：执行行为由 REQ-20261201-009 既有用例族覆盖；引用仅为检测与执行链的边界证据（见该条目豁免说明） |

全部用例集中在一个文件，执行命令（单文件）：

- `node --test scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs`

文件分区与入口（atb/no-undeclared-entry-in-test）：UI 分区（`scripts/tests/ui/build/`），经 lite-build-util `i_openBuild` 真实启动 `atb serve` 并导航到版本发布步，从页面「发布」按钮触发真实发布前检查。环境边界为 litenvi-node（内存 Git 提交九份发布文档与 main 清单、内存卷承载版本记录；检测只读、确认前不执行 npm 命令，无需 npm 打桩）。断言观测面：弹窗检查行文本（用户可见结果）＋ 命令账本与 main 引用（独立事实），不用同一接口返回互相印证。

### 既有用例影响（修订登记）

排查范围：全部引用发布预检的测试——直接断言预检结果的 `ui/build/build-merge-included-bug-20261208-003.test.mjs`（`run.precheck?.ok === true`）、传输层故障用例 `ui/build/build-publish.test.mjs`（precheck 503 重试），以及在二次确认 / 检查未通过弹窗上做行级断言的弹窗用例族（`build-local-deps-req-20261116-003`、`dep-versions-req-20261213-004`、`publish-version-req-20261201-004`、`main-full-test-req-20261201-009`、`publish-writeback-order-req-20261212-005`、`publish-failure-names-bug-20261203-010`、`main-test-bug-return-req-20261207-001`、`cron-auto-bug-return-req-20261207-001`）。逐项核对结论：**零修订**。依据：

- 新增检查项在 main 清单非损坏时恒为通过（已配置 ✓ / 未配置 △ 提醒 / 无清单 ✓，三者 `ok` 均为 true，提醒带 `advisory` 不改变整体通过判定），因此断言 `precheck.ok === true` 的用例在三种清单形态下都保持绿；无任何既有夹具在 main 放损坏清单（损坏场景由 `build-local-deps-req-20261116-003` 专例覆盖，该例本就断言「检查未通过」，多一行 ✕ 不影响）。
- 弹窗用例族全部按行文本检索自身检查项（`rows.find(candidate => candidate.includes('…'))`）或对弹窗全文做 `assert.match`，没有任何用例断言检查行的数量、顺序或全清单 deepEqual；新增一行不命中这些断言。
- 检查清单之外的数据（发布计划 steps、动作清单 `data-relStep` 顺序、执行结果行）本单不改，相关顺序断言（`publish-writeback-order-req-20261212-005`）不受影响。
- bin / export 分区无任何直接调用 `i_precheck` 或预检接口的用例（已全量检索 `scripts/tests/` 确认）。

## 场景登记

| 编号 | 场景 | 去向 |
| ---- | ---- | ---- |
| SCEN-01 | main 清单已配置 test 脚本，发布检查（✓ 通过、可确认、只读） | （对应：SPEC-01 SC-01；SPEC-05 挂靠） |
| SCEN-02 | main 清单缺 test 脚本，发布检查（△ 提醒、不阻塞、只读） | （对应：SPEC-02 SC-02；SPEC-05 挂靠） |
| SCEN-03 | main 无 package.json，发布检查（✓ 不适用、不阻塞、只读） | （对应：SPEC-03 SC-03；SPEC-05 挂靠） |
| SCEN-04 | main 清单损坏，发布检查（✕ 解析失败、拦住发布） | （对应：SPEC-04 SC-04） |
| SCEN-05 | 整个 `scripts` 段缺失（与缺 `test` 键同一判定口径） | （处置：与 SC-02 同构不单列——判定同为 `scripts.test` 非空字符串缺失，同一检测分支，行文案形态已由 SC-02 断言覆盖） |
| SCEN-06 | 确认发布后的全量测试执行 / 跳过 / 失败提 Bug | （对应：SPEC-06）既有行为保持：REQ-20261201-009 既有用例族覆盖（含未配置跳过 SC-06 / SC-07、失败提 Bug SC-02、超时 SC-08），本单护栏不登记、不重复覆盖 |

## 具体用例

### SPEC-01 已配置 test 脚本时检查项通过

**SPEC-01 已配置 test 脚本时检查项通过**：前置条件：发布前检查执行时，main 引用上的 `package.json` 的 `scripts.test` 已配置（键存在且值为非空字符串，与执行阶段 REQ-20261201-009 的跳过判定同一口径）。操作：在发布步点「发布」执行发布前检查。预期结果：检查清单出现「main 全量测试」检查项，以通过（✓）标记，明细写明「已配置 test 脚本，发布时将先执行 main 全量测试」；该项不阻塞，检查整体通过、照常进入二次确认弹窗。

#### 正常流程

##### SC-01 已配置 test 脚本时检查项通过且不阻塞发布

- 对应规格：SPEC-01（主断言）＋ SPEC-05（尾段预期 3 挂靠只读断言）。前置数据：main 提交真实形状清单（name / version / private / `scripts.test`）与九份发布文档，dev 指向同一提交。
- 真实入口操作：版本发布步点「发布」，等待检查落定进入二次确认弹窗。
- 明确预期与独立观测：检查行清单含「main 全量测试」行（红灯断言：当前实现只有既有五项）；行文本带 ✓、无 △，明细为「已配置 test 脚本，发布时将先执行 main 全量测试」；弹窗含「检查已全部通过」且确认按钮为「确认发布」（不阻塞）；独立事实——npm 命令账本零增量、无 git worktree add、main 引用 sha 不变（SPEC-05 只读）。
- 实际文件/方法：scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs `testConfiguredTestScriptShowsPassingCheck`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs",
  "method": "testConfiguredTestScriptShowsPassingCheck"
}
```

### SPEC-02 未配置 test 脚本时检查项以提醒列明

**SPEC-02 未配置 test 脚本时检查项以提醒列明**：前置条件：main 引用上有 `package.json`，但 `scripts.test` 缺失、不是字符串或为空白（有 `scripts` 段但缺 `test` 键与整个 `scripts` 段缺失同按此口径）。操作：同 SPEC-01 执行发布前检查。预期结果：检查清单出现「main 全量测试」检查项，以**提醒（△）**标记（区别于普通通过的 ✓），明细写明「未配置 test 脚本，发布时将跳过 main 全量测试；如需发布前跑全量测试，请在 package.json 的 scripts 里配置 test 并合入 main 后重新检查」；提醒**不阻塞发布**——检查整体仍通过、可进入二次确认（跳过语义由执行阶段既有行为决定，本单不在检查环节加拦截）。

#### 正常流程

##### SC-02 未配置 test 脚本时检查项以提醒列明且不阻塞发布

- 对应规格：SPEC-02 ＋ SPEC-05（尾段预期 3 挂靠只读断言）。前置数据：main 提交只有 `scripts.lint`、缺 `test` 键的清单（有 `scripts` 段但缺键，验证按键判定而非按段判定）。
- 真实入口操作：同 SC-01 点「发布」执行检查。
- 明确预期与独立观测：检查行清单含「main 全量测试」行（红灯断言）；行文本带 △ 提醒标记，明细含「未配置 test 脚本，发布时将跳过 main 全量测试」与补配指引「scripts 里配置 test 并合入 main」；检查整体通过、确认按钮可用（提醒不阻塞）；npm 命令账本零增量、main 引用不变。
- 实际文件/方法：同文件 `testMissingTestScriptShowsAdvisoryCheck`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs",
  "method": "testMissingTestScriptShowsAdvisoryCheck"
}
```

### SPEC-03 无 package.json 时检查项按不适用通过

**SPEC-03 无 package.json（非 Node 项目）时检查项按不适用通过**：前置条件：main 引用上没有 `package.json`。操作：同 SPEC-01 执行发布前检查。预期结果：检查清单出现「main 全量测试」检查项，以通过（✓）标记（不是提醒——非 Node 项目本来就没有 npm test），明细写明「无 package.json（非 Node 项目），发布不执行全量测试」；不阻塞，照常进入二次确认。

#### 正常流程

##### SC-03 无 package.json 时检查项按不适用通过且不阻塞发布

- 对应规格：SPEC-03 ＋ SPEC-05（尾段预期 3 挂靠只读断言）。前置数据：main 只提交九份发布文档、无 `package.json`。
- 真实入口操作：同 SC-01 点「发布」执行检查。
- 明确预期与独立观测：检查行清单含「main 全量测试」行（红灯断言）；行文本带 ✓（非 △），明细为「无 package.json（非 Node 项目），发布不执行全量测试」；检查整体通过、确认按钮可用；npm 命令账本零增量、main 引用不变。
- 实际文件/方法：同文件 `testNoManifestShowsNotApplicableCheck`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs",
  "method": "testNoManifestShowsNotApplicableCheck"
}
```

### SPEC-04 main 清单损坏时检查项不通过并拦住发布

**SPEC-04 main 清单损坏时检查项不通过并拦住发布**：前置条件：main 引用上的 `package.json` 存在但不是合法 JSON（解析失败）。预期结果：「main 全量测试」检查项以不通过（✕）标记，明细如实写明解析失败原因（沿用既有读取报错文案「main 分支 package.json 解析失败：<原因>」）；发布前检查整体不通过，停留在「检查未通过」弹窗，不进入二次确认、不发发布启动请求——提前暴露「这个清单状态下发布第一步就会失败」的问题，安全侧不静默放行（既有「main 本地依赖」「依赖版本是否存在」两项在清单损坏时也会各自报不通过，本项是全量测试角度的自含报告，多一行提示、不替代任何既有项）。

#### 异常流程

##### SC-04 main 清单损坏时检查项不通过并拦截发布

- 对应规格：SPEC-04。前置数据：main 提交截断损坏的 `package.json` 原文（非法 JSON）。
- 真实入口操作：点「发布」执行检查，等待「检查未通过」落定。
- 明确预期与独立观测：检查行清单含「main 全量测试」行（红灯断言）；行文本带 ✕，明细含「解析失败」；弹窗为「检查未通过」，确认按钮不存在（不进入二次确认）、发布启动请求账本为零；独立事实——main 上的损坏清单原文原样（`git show` 复读）。
- 实际文件/方法：同文件 `testBrokenManifestFailsMainTestCheck`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs",
  "method": "testBrokenManifestFailsMainTestCheck"
}
```

### SPEC-05 检测只读，确认发布前不触发命令

**SPEC-05 检测只读，确认发布前不触发命令**：检测只读 main 引用上的清单（git show，与执行阶段同一读取形态），发布前检查阶段不执行任何 npm 命令、不建 main 隔离工作树、不改动 main 引用与任何文件；进入二次确认弹窗前不跑全量测试（既有行为，REQ-20261201-009 已有同口径约束）。本项是纯检测提示，**不写 `package.json`、不自动配置脚本**——需要用户确认后自动补写脚本的是定时任务创建场景（REQ-20261214-003），发布场景只做提前告知。

#### 正常流程

##### SC-05 检查阶段的只读断言（挂靠三例通过态用例）

- 对应规格：SPEC-05。只读断言（npm 命令账本零增量、无 `git worktree add`、main 引用 sha 不变）随 SC-01／SC-02／SC-03 逐例断言，SC-01 为主映射（另断言无 worktree add）；本条不设独立用例，避免同一操作序列重复跑三遍。
- 实际文件/方法：同文件 `testConfiguredTestScriptShowsPassingCheck`（SC-02 / SC-03 内含同款只读断言）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs",
  "method": "testConfiguredTestScriptShowsPassingCheck"
}
```

### SPEC-06 既有发布执行行为不变

**SPEC-06 既有发布执行行为不变**：确认发布之后的「main 全量测试」执行步保持 REQ-20261201-009 既有语义——已配置则装依赖跑 `npm test`（通过才继续、失败停止并提 Bug、超时按失败）；未配置或无清单则跳过并在结果行注明「项目未配置 test 脚本，未做全量测试」。本单不改变这些行为，也不改变发布计划步骤文案与执行顺序。

豁免专用用例：本条为既有行为保持，无本单新行为可红灯——执行行为本身由 REQ-20261201-009 的既有用例族（scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs，含配置后执行 SC-01、未配置跳过 SC-06 / SC-07、失败提 Bug SC-02、超时 SC-08 等）护栏覆盖，护栏不登记红灯、不写进本清单，本单实现也不得改动该文件使其语义漂移。下方引用是本单新增检测与既有执行链的边界挂靠证据（SC-01 的只读断言：检测阶段零 npm 命令、不建隔离工作树、main 引用不动，确认按钮到达「确认发布」即交接给原执行链）——不是对执行行为的替代验证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs",
  "method": "testConfiguredTestScriptShowsPassingCheck"
}
```
