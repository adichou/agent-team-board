# 测试用例 — REQ-20261125-001 AI 开发上报时拦截已确认测试用例的修改和删除

## 用例统计

本单共登记 6 个用例，位于 `scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs`。6 个引用块与领取时登记原文逐字一致，按要求不再重复执行红灯核验。

| 规格 | 用例 | 方法 |
| --- | --- | --- |
| SPEC-02 重新分析后使用修订版 | SC-01 | `testReanalysisReplacesProtectedBaseline` |
| SPEC-03 首次上报、批量成功回执阻拦旧用例改动 | SC-02 至 SC-04 | `testManualReportRejectsModifiedAndDeletedCases`、`testBatchReportRejectsModifiedCase`、`testBatchReceiptRejectsLateCaseChange` |
| SPEC-04 重排与基准不可用 | SC-05、SC-06 | `testRequeueRetainsFirstBaseline`、`testUnavailableBaselineBlocksReport` |

继续使用已安装的 litenvi-node 0.1.0（仓库内软链到本地 litenvi-node 源码，`atb.mjs` 经 `i_createMockAgent` 的 lite 子进程真实执行，lite 文件卷加 `i_seedGitRepository` 装配真实内存 Git）。工作区路径通过 `atb show --json` 或批量领取返回值获取，命令、状态和收口业务均真实执行，模拟开发者对测试文件的编辑是命令的输入。

### 本轮装配修订（2026-11-28 开发交回分析后复核）

开发交接结论：生产实现已完成（`case-protection.mjs` 上报与批量回执拦截），SC-03/05/06 绿、受影响既有用例全绿；SC-01/02/04 的收口断言不可达。原因是上报或成功回执通过拦截检查后，合回验证（worktree-verification）要用 `spawnSync('node', ['--test', …])` 同步运行已登记用例，而 litenvi-node 0.1.0 的 lite-cmd-node 同步面只支持 `--version`（ESM 动态导入无法同步），验证恒失败，收口提交被挂起，提交内容类断言到不了。

本轮只修订测试装配（`f_world` 新增 `f_installSyncNodeStub`），不改业务源码，也不改 6 个引用块。做法沿项目既有模式（`confirm-scoped-tests-req-20261110-002` 等用例用 `t_defineUserCommand` 注入外部命令替身）：用户级 node 命令的同步面只仿真 `node --test --test-name-pattern …`——读取目标文件、按模式提取具名用例并回 TAP ok 行，文件不可读按模块未找到失败，不执行断言；其余同步面保持系统行为，整个异步面转发系统 node 实现，atb 本体经 bin 链 shebang 的启动与完善回执的异步用例运行不受影响。该替身控制的边界是外部命令 `node --test`，不 Mock 自研业务函数、不预置业务步骤结果；SC-01/02/04 里「上报被拦」的断言原样保留，仍真实检验拦截逻辑。当前命令流程没有用户取消入口或异步校验时限。

### 既有用例影响

| 编号与名称 | 文件和方法 | 影响与修订理由 |
| --- | --- | --- |
| BUG-20261124-001 SC-01 分析阶段测试文件开发后修改归修改 | `scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · `testAnalysisFileModified` | SPEC-03 会挡住旧装配中已经改过验收用例的上报。改为先上报未改的用例，再用测试环境模拟人工维护及带当前单号的 Git 留痕。检视页关于文件归类、既有用例不计新增的断言不变。 |
| BUG-20261124-001 SC-02 分析阶段文件开发未改不计开发净变化 | 同文件 · `testAnalysisFileUnchanged` | 共享装配改由正常上报自动收口生产改动，最终仍核对空变更清单和原始测试内容。 |
| BUG-20261124-001 SC-03 关联范围总用例包含开发未改用例 | 同文件 · `testTotalCasesShown` | 使用同一人工维护装配，保留 UI 对总数为 2 和修改为 1 的断言。 |
| BUG-20261124-001 SC-05 开发增删用例计入净变化且删除不计总数 | 同文件 · `testAddedRemovedCases` | 使用同一人工维护装配，保留新增丙、删除乙、总数 2 的断言。 |
| BUG-20261124-001 SC-06 开发改后还原不计净变化 | 同文件 · `testRestoredCases` | 保留开发工作区临时修改并恢复的输入，随后走正常上报，检查代码检视仍报告无净变化。 |

以上既有用例修订在上一轮分析完成并随开发收口入库，本轮复跑全部通过。该 UI 文件经 `i_openReqBoard` → `i_openBoard` 启动 `scripts/atb.mjs serve`，浏览器首个业务页为 `http://127.0.0.1:{port}/`。SPEC-01 的成功路径由 SC-02 的恢复后提交和既有手工上报新增测试用例路径共同验证。

执行命令：

- `npm run lint`
- `node --test scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs`
- `node --test scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs scripts/tests/bin/agent/report-closeout.test.mjs scripts/tests/bin/batch/batch-receipt.test.mjs`

实测结果（本轮，run-20261128-160232-6a41）：

- 装配修订前复核了开发交接的失败形态：SC-01/02/04 分别在「收口后 dev 应保留对应版本」「HEAD 应保留恢复后的用例与新增」「原运行重试只提交一次业务实现」处失败，实际 HEAD 为认领时旧内容或提交数为 0，与「合回验证失败、收口提交挂起」一致；SC-03/05/06 通过。
- 装配修订后 `node --test scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs`：6 例全部通过，其中被拦路径断言（非零退出、回执指名、状态与提交不变）保持有效。
- 关联既有用例 12 例全部通过：代码检视 UI 6 例、手工收口 1 例、批量回执 5 例。上一轮交接提到手工收口 `SC-AGENT-05` 第二次上报复验失败，本轮单独与合并复跑均未复现（该测试本轮无改动）。
- `npm run lint`（`eslint . --max-warnings 0`）通过，0 错误 0 警告。
- 独立 HTML（ui-demo.html）用浏览器直接打开，五个场景、加载提示及手工和批量的恢复重试均可操作（上一轮已验证，本轮无界面改动）。

## 具体用例

### SPEC-02 重新分析后使用修订版

#### 正常流程

##### SC-01 经分析修订并重新认领后保护修订版

原用例“核对库存”的断言使用 3。首次认领后走真实的交回分析、完善领取和回执，在该工作区改成 4，再由下一会话重新认领。此后把同一用例改成 5 并尝试上报，预期以非零退出并指出“核对库存”，保留开发中状态，目标分支无新提交。恢复到分析的版本 4，再上报成功，Git 提交内容为版本 4。

```code-ref-js
{"path":"scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs","method":"testReanalysisReplacesProtectedBaseline"}
```

### SPEC-03 首次上报、批量成功回执阻拦旧用例改动

#### 异常流程

##### SC-02 手工上报同时发现修改和整文件删除

认领前两个文件各有一个用例。开发改“核对库存”断言、删除含“核对退货”的文件，同时新增“核对新订单”并改用例外装配。通过 `atb report` 上报。回执列出被改和被删两项的位置及处理指引，工作区仍保留编辑现场。条目仍在开发中且尚未上报，认领锁、原分支和报告文件基线不变。恢复两个原用例后再次上报，新增用例和装配成功进入 Git。

```code-ref-js
{"path":"scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs","method":"testManualReportRejectsModifiedAndDeletedCases"}
```

##### SC-03 批量上报发现用例改动

使用批量入口领取，修改“核对库存”再执行 `report --run`。预期上报失败，指出文件和用例，工作区无新报告，条目未被标记待人工确认，原分支没有提交。此时直接交成功回执也失败。

```code-ref-js
{"path":"scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs","method":"testBatchReportRejectsModifiedCase"}
```

##### SC-04 批量回执发现上报后才产生的改动，原运行能重试

使用批量入口正常上报。上报和成功回执之间修改“核对库存”，预期回执失败，运行尚未结算且没有自动提交。恢复后原运行可交回执，开发代码只提交一次，测试文件与认领时相同。

```code-ref-js
{"path":"scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs","method":"testBatchReceiptRejectsLateCaseChange"}
```

### SPEC-04 重排和对照版本不可用

#### 正常流程

##### SC-05 重排后继续保护第一次认领的版本

```code-ref-js
{"path":"scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs","method":"testRequeueRetainsFirstBaseline"}
```

#### 异常流程

##### SC-06 基准读取失败时拒绝上报

```code-ref-js
{"path":"scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs","method":"testUnavailableBaselineBlocksReport"}
```
