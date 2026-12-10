## 用例统计

本单用例共 4 条，全部是真实页面用例（无占位、无跳过），都在修复前实测为**有效断言红灯**：SC-01、SC-02、SC-03 在本单测试文件，SC-CASES-TAB-06 是受本单影响而修订的既有用例。四条均已用引用块登记。另有 1 条现状护栏 SC-G1（修复前后都应为绿），按 refine 规则不登记、不计入本单用例数。

| 用例 | 实际文件 / 方法 | 对应预期行为 | 修复前实测（2026-11-28） |
| --- | --- | --- | --- |
| SC-01 复制内容包含条目信息、未覆盖行说明与清单 | `scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs` `testCopyCarriesItemInfoAndNote` | EXPECT-01 | 红灯：「复制内容应包含条目完整编号 BUG-20261001-009」，实际剪贴板只有清单两行 |
| SC-02 切换条目后复制带当前条目的信息与清单 | 同上文件 `testCopyCarriesCurrentItemAfterSwitch` | EXPECT-01 | 红灯：「复制内容应包含当前条目完整编号 BUG-20261001-009」，实际剪贴板只有条目 B 的清单 |
| SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过（既有用例，修订） | `scripts/tests/ui/requirements/req-detail-testcase.test.mjs` `testCoverageReportGenerationAndCommit` | EXPECT-01（复制部分） | 红灯：「复制内容应包含条目完整编号 REQ-20261001-001」，实际剪贴板为 `scripts/tests/demo.test.mjs: 37` |
| SC-03 复制失败保留原剪贴板且重试后复制完整内容 | 本单测试文件 `testCopyFailureKeepsClipboardAndRetryCopiesFullContent` | EXPECT-02 第 2 点 | 红灯：「重试复制内容应包含条目完整编号…」，实际剪贴板只有清单两行 |
| SC-G1 无未覆盖行不复制空壳内容（护栏，不登记） | 本单测试文件 `testEmptyReportKeepsClipboard` | EXPECT-02 第 1 点 | 绿灯 |

EXPECT-01 对应 SC-01、SC-02（SC-CASES-TAB-06 关联）；EXPECT-02 对应 SC-G1、SC-03。

**本轮修订说明（第三次分析，前两次开发均交回同一问题）。** 旧用例自相矛盾：SC-01 与旧 SC-G2 先等「剪贴板整串等于纯清单」再往下断言，而预期行为要求剪贴板多出条目信息和说明——修复正确后这个等待永远等不到。本轮把等待条件改成「剪贴板已不再是复制前内容」（SC-03）或「已带上某个清单行」（SC-02），修复前后都能等到；内容改按包含性断言，清单部分按「路径: 行号」整段原样断言。旧 SC-G2 的重试断言有同样的问题，且「重试成功后复制完整内容」本身就是本单新行为，改写为 SC-03 并登记。SC-01 的方法随断言修订改名为 `testCopyCarriesItemInfoAndNote`，作为本轮新登记重新核验。新增 SC-02 验证切换条目后不串、标题含特殊字符原样保留、说明不靠标题带出。

**修复后能转绿的验证。** 在 `/tmp` 的一次性副本里（没有改本工作区的业务代码）给复制逻辑加上「编号 + 标题 + 说明」前缀后实跑：本单 4 条全绿，SC-CASES-TAB-06 绿，`req-detail-testcase.test.mjs` 整文件 10 条全绿；同一副本里跑旧版用例，SC-01 与旧 SC-G2 各等满 5 秒超时（`Timeout 5000ms exceeded while waiting on the predicate`），印证上面的矛盾判断。

**文件分区与入口。** 两个文件都在 ui 分区。装配链 `i_openReqBoard → i_openBoard`（`scripts/tests/lib/lite-board.mjs`）真实执行 `uiTest.startup` 约定的 `atb serve`（`scripts/atb.mjs serve`，入口映射 package.json bin）并经浏览器进入业务首页 `/`；`req-detail-testcase.test.mjs` 经它的文件内装配 `f_openReqBoard` 走同一条链。已调用 helper：`i_openReqBoard`、`i_boardData`、`i_item`、`i_itemDirectory`、`i_PROJECT_ROOT`、`i_readState`、`i_clipboard`（lite-board.mjs）；`i_openItem`、`i_lane`、`i_drawerTab`、`i_SEL`（req-selectors.mjs）。环境边界：报告与源码播种 litenvi 内存卷；剪贴板经真实浏览器接口读写；复制失败用例在页面内对 `navigator.clipboard.writeText` / `document.execCommand` 打一次性桩并在 finally 恢复。不 Mock 任何自研业务函数，不预置复制产物（清单全文 `f_listText` 是清单部分的输入期望，条目信息与说明仍由生产逻辑拼入）。`litenvi-node` 0.1.0 是项目既有依赖，本单未新增依赖，没有能力缺口。

**既有用例影响。**

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 | `scripts/tests/ui/requirements/req-detail-testcase.test.mjs` `testCoverageReportGenerationAndCommit` | EXPECT-01：复制内容由「纯清单」变为「条目信息 + 未覆盖说明 + 清单」 | 输入不变。预期由「剪贴板整串等于 `scripts/tests/demo.test.mjs: <scopeLine>`」改为「含条目编号、标题、未覆盖说明，且清单行只有这一行」 | 修改。原断言把整串钉死为纯清单，与 EXPECT-01 互斥，修复后必失败；改为内容包含性加清单行精确匹配，保留原有验证点（只列本单新增行中的未覆盖行、不含 neverBase 行、文件恰好一个）。读取剪贴板前先等「已复制」提示出现，只是等待、不改断言语义。前两轮影响核查漏掉了这条 | `node --test --test-name-pattern '^SC-CASES-TAB-06' scripts/tests/ui/requirements/req-detail-testcase.test.mjs` → 红（修复前） |

核查后不受影响的既有用例（检索了全部引用 `[data-copy-uncovered]`、`未覆盖行`、剪贴板读取的用例，并在模拟修复的副本里实跑）：

- `uncovered-source-req-20261124-006.test.mjs`（查看未覆盖源码，7 条）、`detail-copy-icon-req-20261124-003.test.mjs`（详情单号复制，1 条）、`coverage-report-date-req-20261110-001.test.mjs`（报告日期，4 条）：不点这个复制按钮，输入与预期不变，副本实测全绿。
- `item-report.test.mjs`（2 条）：只断言按钮文案是「复制」，不断言剪贴板，副本实测全绿。
- `req-detail-testcase.test.mjs` 其余 9 条：不涉及复制内容，本工作区实测全绿。

**运行命令与实际结果**（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-009`，修复前）：

- `node --test scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs` → 4 条：SC-01、SC-02、SC-03 红（`ERR_ASSERTION`，都停在「复制内容应包含条目…完整编号」，等复制完成的轮询已通过，不是超时），SC-G1 绿。
- `node --test --test-name-pattern '^SC-CASES-TAB-06' scripts/tests/ui/requirements/req-detail-testcase.test.mjs` → 红（断言同上表）。
- `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs` → 10 条：9 绿，SC-CASES-TAB-06 红。
- `npx eslint scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs scripts/tests/ui/requirements/req-detail-testcase.test.mjs --max-warnings 0` → 0 错误 0 警告；全项目 `npm run lint` 同样通过。
- 登记的 4 条按回执核验的同一命令形态（`node --test --test-name-pattern '<用例名>' <文件>`）单独执行：都是 `not ok` + `ERR_ASSERTION`、标准错误为空、退出码 1。

**未覆盖范围。**

- 报告加载完成前点「复制」：现状按无未覆盖行处理，本单不改变，未写自动化用例（需要卡住报告加载的闸门，且不属于本单修复内容）。
- 剪贴板主接口被拒但 `execCommand` 回退成功：未单独覆盖。回退与主路径写入同一份文本；无头浏览器下该回退能否真实写入剪贴板未实测。
- 悬浮说明与成功提示的措辞：可选调整，不写断言；调整时须同步 `scripts/web/i18n.js` 中英文词条。

## 具体用例

### EXPECT-01 复制内容包含条目信息、未覆盖行说明与清单

#### 正常流程

##### SC-01 复制内容包含条目信息、未覆盖行说明与清单

对应 EXPECT-01。前置：Bug 条目 `BUG-20261001-009`「复制按钮缺少条目信息」带一份报告，列出 `scripts/demo.mjs` 2、4-5 与 `scripts/other.mjs` 2（标题和路径都不含「未覆盖」）；剪贴板先写入「复制前的内容」并确认读到。操作：打开该条目详情 →「代码检视」页签 → 点块头「复制」。预期：提示含「已复制」；剪贴板已不是原内容，且含条目完整编号、标题原文、「未覆盖」；「路径: 行号」清单整段连续出现，每个文件行恰好出现一次；复制前后报告文件内容、条目状态、写请求次数一致。独立观测：剪贴板经真实浏览器接口读回，报告与状态读内存卷，写请求读请求账本。现有实现剪贴板只有清单，在编号断言处红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs","method":"testCopyCarriesItemInfoAndNote"}
```

##### SC-02 切换条目后复制带当前条目的信息与清单

对应 EXPECT-01。前置：同一泳道两个条目各带一份报告——需求 `REQ-20261001-001`「告警阈值支持按项目配置」（`scripts/alpha.mjs` 7、9）和 Bug `BUG-20261001-009`「未覆盖行高亮错位 | 含 3 个区间」（标题自带「未覆盖」「|」和数字；`scripts/beta.mjs` 3、8 与 `scripts/gamma.mjs` 12）。操作：在需求的「代码检视」页签点「复制」→ 切到 Bug 的详情与「代码检视」页签，等它自己的报告渲染出来 → 再点「复制」。预期：剪贴板先带上需求的清单行；第二次复制后含 Bug 的完整编号、标题原文（特殊字符原样保留）、Bug 的清单整段，不含需求的编号、标题和清单行；把 Bug 的标题和清单从文本里去掉后仍能找到「未覆盖」，说明这句说明不是靠标题带出来的。独立观测同 SC-01。现有实现在 Bug 编号断言处红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs","method":"testCopyCarriesCurrentItemAfterSwitch"}
```

##### SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过（受影响修订的既有用例）

关联 EXPECT-01（复制部分），其余断言仍归属 REQ-20261107-001、REQ-20261031-001。前置：需求 `REQ-20261001-001` 的测试用例文档引用一个测试文件；条目提交新增 `scopeProbe`、基线提交含 `neverBase`；外部覆盖率命令经环境边界返回两行都未覆盖的原始表。操作：基本信息页签点「代码检视」→ 等报告生成并切到「代码检视」页签 → 点块头「复制」。预期（本单修订的部分）：剪贴板含条目完整编号 `REQ-20261001-001`、标题原文与「未覆盖」说明；清单行只有 `scripts/tests/demo.test.mjs: <scopeLine>` 一行（只列本单新增行中的未覆盖行，不含 `neverBase` 行）。独立观测：剪贴板经真实浏览器接口读回（读取前先等「已复制」提示）。现有实现在编号断言处红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/req-detail-testcase.test.mjs","method":"testCoverageReportGenerationAndCommit"}
```

### EXPECT-02 无未覆盖行与复制失败维持现有保护

#### 异常流程

##### SC-03 复制失败保留原剪贴板且重试后复制完整内容

对应 EXPECT-02 第 2 点。前置：与 SC-01 相同的 Bug 条目与报告；剪贴板先写入「复制前的内容」并确认读到。操作：让浏览器的 `writeText` 抛权限异常、`execCommand('copy')` 返回 false（一次性故障，finally 恢复）→ 点「复制」→ 恢复剪贴板能力 → 再点一次「复制」。预期：第一次提示含「复制失败」且剪贴板仍是原内容；第二次提示含「已复制」，剪贴板已重新写入，含条目完整编号、标题原文、「未覆盖」与整段清单（本单新行为）。独立观测同 SC-01。现有实现重试后剪贴板只有清单，在编号断言处红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs","method":"testCopyFailureKeepsClipboardAndRetryCopiesFullContent"}
```
