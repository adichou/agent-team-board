# 测试用例 — BUG-20261205-003 条目详情抽屉重建后滚动位置未恢复到原位

## 用例统计

- **文档状态**：2026-12-05，AI 分析轮（run-20261205-220115-1a9c）按 README 预期行为登记。登记的是本单新行为的红灯用例：修复前全红，修复后应全部转绿。
- **总用例数**：登记 2 例，全部是真实行为用例（真实页面 + 生产前后端），没有占位、没有跳过。
- **AI 测试轮补充（2026-12-06，QA-dispatch-31）**：新增 5 例（SC-03～SC-07），累计登记 7 例。新增 5 例实跑 4 绿 1 红：SC-05 红灯是找到的问题（摘要装载窗口内连续两次重建，阅读位置仍丢失，期望 1491 实际 153），其余绿灯。既有 2 例未改动、实跑全绿。
- **开发返工轮（2026-12-06，run-20261206-829）**：修复 SC-05 红灯（`scripts/web/app.js` 摘要区装载链新增「在途待恢复值」登记——装载窗口内同条目重建不再拿被短内容钳低的 scrollTop 覆盖原目标，见 design.md 方案节）。修复后本单 7 例重跑全绿（命令与结果见 test-report.md），受影响既有用例 SC-CASES-TAB-06 同轮实跑通过（该文件 10 例全绿）。本轮未新增、未修改、未删除任何用例。
- **分组**（按预期行为；跨组的用例只计一次）：
  - EXPECT-01 重建后摘要区装载完成恢复滚动位置 → SC-01，1 例。
  - EXPECT-02 装载晚于重建完成仍恢复滚动位置 → SC-02，1 例。
  - QA 补充分支：单份报告场景 → SC-03、SC-04；装载窗口内重复重建 → SC-05；装载窗口内切换条目 → SC-06；报告读取失败 → SC-07。
  - EXPECT-03 不变行为（无报告不闪现、换条目归零、摘要内容完整）→ 不变行为，不新登记红灯用例，由既有用例守护（见下方「用例影响」与该组说明）。
- **测试文件与方法**：
  - `scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs`：`testPollRebuildRestoresScrollAfterSummarySettles`（SC-01）、`testGatedSummaryLoadRestoresScrollAfterRebuild`（SC-02）。QA 补充：`testRebuildRestoresScrollWithCoverageOnly`（SC-03）、`testRebuildRestoresScrollWithChangesOnly`（SC-04）、`testDoubleRebuildInLoadWindowRestoresScroll`（SC-05）、`testSwitchItemInLoadWindowKeepsZeroTop`（SC-06）、`testRebuildWithProbeFailureKeepsSummaryHidden`（SC-07）。
- **测试入口归类**（项目启用了 `atb/no-undeclared-entry-in-test`）：
  - 文件分区：`ui/`。
  - 清单入口：`atb serve`（`package.json` 的 `bin.atb` → `scripts/atb.mjs`；`eslint.config.mjs` 登记 `uiTest: { startup: 'atb serve' }`）。首页 `http://127.0.0.1:{port}/?project=<项目根>`，端口由装配时预检到的空闲端口决定，不写死。
  - 调用的 helper 链：`i_openReqBoard` → `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ `f_ensureServer`（`liteChildProcess.spawn('atb', ['serve'])`）→ `page.goto(…)` 并等待 `#reqView` 出现、首轮轮询落定；页面操作用 `i_openItem`（`scripts/tests/lib/req-selectors.mjs`）。
- **环境边界**：文件、Git、子进程、HTTP 都经 litenvi-node 的 lite 门面（装配与复位在 `lite-board.mjs`）。用例通过真实浏览器访问内存里的看板服务；页面周期轮询经 `timerMock: true` 挂起、用 `environment.timers.i_tickIntervals()` 手动推进以确定重建时机（同 `worktree-drawer-req-20261125-005.test.mjs` 的既有做法）；SC-02 用 `environment.http.injectFault` 的响应阶段闸门挂起摘要区探测响应，控制「装载晚于重建」的时序。条目数据变化通过直接写内存卷里的条目状态文件（`runtime/status/<ID>.json` 的 `updatedAt`）驱动——这是测试对环境数据的操作，不替换任何业务函数、不预置业务步骤结果。没有发现 litenvi 能力缺口。
- **重建入口说明**：README 复现步骤里的「提交状态轮询发现新提交」与本单用例的「条目数据签名变化」最终走同一条整抽屉重建入口——主轮询 `fetchBoard` 发现看板签名变化 → `refreshDrawer` → 详情载荷签名变化 → `renderDrawer()`（提交状态签名变化同样汇入这条 `renderDrawer` 调用，见 `scripts/web/actions/git.mjs` `f_refreshCommitStatusData`）。用例在 `renderDrawer` 之后的完整用户可见行为上断言，不依赖具体是哪条轮询分支触发的重建。
- **完成信号**（都不用固定等待）：
  - 「整抽屉重建完成」：重建前的 `.drawer-body` 元素脱离文档（`waitForFunction(!isConnected)`）。
  - 「摘要区装载落定」：关键代码变更块出现真实配置变更行（「配置变更」）、覆盖率块出现真实表格内容（「module-48.mjs」）。两块都是第二轮真实文档读取渲染出来的内容，出现即代表探测与装载两段异步都已完成。
  - SC-02 的「放行前摘要未装载」：`#reportSummary` 保持隐藏（探测响应被闸门挂起）。
- **断言分工**：等待与进度条件用 Playwright 的 `expect`（自带重试）；判定本单新行为的决定性断言用 `node:assert`，排在摘要区装载落定之后——修复前失败的是明确的滚动位置断言（`期望 1491，实际 153`），不是环境错误。
- **用例影响**（既有用例核查；本轮未修订任何既有用例）：

  | 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
  | --- | --- | --- | --- | --- | --- |
  | SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 | `scripts/tests/ui/requirements/req-detail-testcase.test.mjs` · `testCoverageReportGenerationAndCommit` | EXPECT-01（其预期 3.5「重建不得把滚动位置拽回顶部」与本单是同一条行为） | 输入与断言不变；该用例当前正因本 Bug 在预期 3.5 红灯（2026-12-05 实跑复现：`抽屉重建后应恢复重建前的滚动位置（不页面跳动）`） | **保留、不修订**。它的预期就是本单要修的正确行为，断言无需改动；修复完成后由红转绿，可作为修复的回归验证 | `node --test --test-name-pattern "SC-CASES-TAB-06" scripts/tests/ui/requirements/req-detail-testcase.test.mjs` |
  | 其余抽屉与摘要区既有用例（SC-CASES-TAB-01～05、07～09、SC-REQ-VISUAL-05、SC-REQ-TABSROW-07、BUG-20261202-005 摘要区用例组等） | `scripts/tests/ui/requirements/` 各文件 | 无（EXPECT-03 不变行为范围） | 输入、预期、副作用均不变 | **保留**。核查范围：摘要区显示/空态、报告内容渲染、页签交互、长文档滚动等用例断言均不涉及「重建后摘要装载完成的滚动位置」，本单修复不改变其输入输出 | 不逐条重跑；开发轮全量回归覆盖 |

- **实际运行命令**（在分析工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-003` 执行）：
  - 本单用例：`node --test --test-name-pattern "SC-REBUILD-SCROLL" scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs`；单跑一例把模式换成对应用例名（如 `"SC-REBUILD-SCROLL-01"`）。
  - 受影响既有用例：上表第一行命令。
  - lint：`node_modules/.bin/eslint scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs`（与 `npm run lint` 同一配置）。
- **预期红灯与实际结果**（2026-12-05 实跑，修复前）：登记的 2 例全部红灯，都是有效的断言红灯（`node:assert` 的 `ERR_ASSERTION`，失败点都在滚动位置断言上，不是环境错误、取消或超时）：
  - SC-01：`抽屉重建且摘要区装载完成后应恢复重建前滚动位置（不页面跳动）：期望 1491，实际 153`。排在它前面的进度断言（摘要区装载落定）已通过——证明失败原因是「装载完成后没有回填」，不是内容没装载。
  - SC-02：`摘要装载晚于重建完成时仍应恢复重建前滚动位置：期望 1491，实际 153`。放行前摘要区保持隐藏、放行后装载落定的进度断言均通过，时序窗口按预期拉开，失败同样落在位置断言上。
- **lint**：本单测试文件 0 错误 0 警告。
- **未覆盖范围**：
  - QA 轮未立例：「重建完成 → 摘要装载完成」窗口内用户主动上滚后装载落定是否覆盖用户新位置（README EXPECT-02 待确认建议，不在验收范围）；无报告条目重建后点「代码检视」时待恢复值不泄漏到就地重读（需真实生成报告的重型链路，SC-CASES-TAB-06 场景）。  - 摘要探测失败（如 503）时摘要区保持隐藏、位置不受影响：内容没有变高就没有钳位与跳动，现状已满足，属 EXPECT-03 不变行为护栏，不登记红灯用例。
  - 「重建完成 → 摘要装载完成」窗口内用户主动滚动后装载落定的行为：README EXPECT-02 列为待确认建议，不在本轮验收范围，未立例。
  - 提交状态轮询真实触发的重建（SC-CASES-TAB-06 场景）：与本单用例共用同一 `renderDrawer` 重建入口（见上文「重建入口说明」），本单不再复制一条经真实 Git 提交驱动的重型链路；修复后 SC-CASES-TAB-06 转绿即覆盖该路径。
  - 英文界面：本单没有新增或修改文案，未立例。

## 具体用例

### EXPECT-01 重建后摘要区装载完成恢复滚动位置

#### 正常流程

##### SC-01 轮询重建后摘要区装载完成恢复滚动位置（复现回归）

- **对应预期行为**：EXPECT-01；输入与操作来自 README 复现步骤。
- **前置数据**：条目 REQ-20261001-001 目录里预置两份检视报告文档（`dev-changes.md` 带真实变更围栏载荷、`coverage-report.md` 带长覆盖率表格），打开详情时摘要区会显示；看板服务经真实 `atb serve` 启动，页面周期轮询挂起、手动推进。
- **真实入口操作**：打开看板首页 → 点列表行打开该条目详情（基本信息页签）→ 等摘要区装载落定 → 视口收窄到 900×400 → 把抽屉正文滚到底部并读取位置 → 改条目状态文件的更新时间并推进一轮轮询（整抽屉重建）→ 等摘要区重新装载落定。
- **预期**：重建后摘要区重新装载、两块内容完整显示；抽屉正文滚动位置等于重建前记录的位置（同值断言，不跳回顶部、不停在钳制中间值）。
- **独立观测**：滚动位置经页面读取 `.drawer-body` 的 `scrollTop`（重建前后各读一次，独立于业务代码）；摘要内容经页面文本断言；重建完成经旧正文节点脱离文档确认。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs", "method": "testPollRebuildRestoresScrollAfterSummarySettles"}
```

### EXPECT-02 装载晚于重建完成仍恢复滚动位置

#### 异常流程

##### SC-02 摘要装载晚于重建完成仍恢复滚动位置（竞态窗口）

- **对应预期行为**：EXPECT-02（探测/装载响应被挂起，装载落定点晚于重建与同步回写）。
- **前置数据**：同 SC-01；另在重建前给 `GET /api/item/<ID>/doc/dev-changes.md` 与 `…/coverage-report.md` 注入响应阶段闸门，把摘要装载推迟到放行之后。
- **真实入口操作**：同 SC-01 滚到底部 → 推进一轮轮询完成整抽屉重建 → 确认放行前摘要区保持隐藏（重建完成时内容仍短，同步回写正处在被钳制的窗口）→ 放行闸门 → 等摘要区装载落定。
- **预期**：放行前摘要区不闪现；装载落定后抽屉正文滚动位置恢复为重建前记录的位置，不被装载前的钳位值定格。
- **独立观测**：同 SC-01；装载时机由闸门显式控制，不靠真实睡眠猜时序。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs", "method": "testGatedSummaryLoadRestoresScrollAfterRebuild"}
```

#### 分支补充（AI测试轮）

##### SC-03 只有覆盖率报告时重建后恢复滚动位置

- **对应预期行为**：EXPECT-01（摘要区显示的单份报告分支：只有覆盖率报告，关键代码变更块显示空态说明）。
- **前置数据**：条目目录只有 `coverage-report.md`（长表格）。
- **真实入口操作**：打开详情 → 等摘要区装载 → 小视口滚到底部 → 改条目更新时间并推进一轮轮询（整抽屉重建）→ 等摘要区重新装载。
- **预期**：摘要区显示覆盖率内容与空态说明；滚动位置等于重建前记录的位置。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs", "method": "testRebuildRestoresScrollWithCoverageOnly"}
```

##### SC-04 只有开发代码变更报告时重建后恢复滚动位置

- **对应预期行为**：EXPECT-01（单份报告分支：只有开发代码变更报告，覆盖率块显示空态指引）。
- **前置数据**：条目目录只有 `dev-changes.md`（配置变更条目足够多，保证小视口下可滚动）。
- **真实入口操作**：同 SC-03。
- **预期**：关键代码变更块重新装载；滚动位置等于重建前记录的位置。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs", "method": "testRebuildRestoresScrollWithChangesOnly"}
```

##### SC-05 摘要装载窗口内连续两次重建仍恢复原滚动位置

- **对应预期行为**：EXPECT-02「恢复的目标位置只取重建前用户所在位置」；重复操作分支。
- **前置数据**：同 SC-01；重建前给两份报告文档的读取挂响应闸门。
- **真实入口操作**：滚到底部 → 条目连续两次更新、各推进一轮轮询（放行前发生两次整抽屉重建）→ 放行 → 等摘要区装载落定。
- **预期**：用户全程没有滚动，装载落定后滚动位置等于第一次重建前记录的位置。
- **实际结果（2026-12-06 实跑）**：QA 轮红灯，`期望 1491，实际 153`。第二次重建把「重建前位置」记成了第一次重建后被短内容钳低的值，原阅读位置丢失。开发返工轮修复后转绿（2026-12-06 实跑，恢复 1491，同值断言通过）。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs", "method": "testDoubleRebuildInLoadWindowRestoresScroll"}
```

##### SC-06 摘要装载窗口内切换条目不受待恢复位置影响

- **对应预期行为**：EXPECT-02「不可改变的行为」——换条目打开仍从顶部开始；状态流转与隔离分支。
- **前置数据**：条目 A 有两份报告，条目 B 没有报告；A 重建前给报告读取挂响应闸门。
- **真实入口操作**：A 滚到底部 → 重建（摘要装载被挂起）→ 宽视口下点列表行打开 B → 放行 → 再打开 A。
- **预期**：B 的摘要区保持隐藏、滚动位置为 0；重新打开 A 后摘要区装载完成，滚动位置仍为 0。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs", "method": "testSwitchItemInLoadWindowKeepsZeroTop"}
```

##### SC-07 重建后报告读取失败时摘要区隐藏且位置无异常

- **对应预期行为**：EXPECT-03 不变行为——装载失败（探测不到报告）时摘要区保持隐藏，滚动位置维持同步回写值；外部环境异常分支（服务端 503）。
- **前置数据**：同 SC-01；重建前给两份报告文档的读取注入 503 错误回包（用例内清理）。
- **真实入口操作**：滚到底部 → 推进一轮轮询（整抽屉重建）→ 等两次失败读取都返回。
- **预期**：摘要区保持隐藏；滚动位置在 0 到重建前位置之间（内容变短只可能被钳低，不出现负值或越界）。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs", "method": "testRebuildWithProbeFailureKeepsSummaryHidden"}
```

### EXPECT-03 不变行为

本项是不变行为，不新登记红灯用例。守护它的既有用例（保留、未改动）：

- 没有报告时摘要区整块不显示、不闪现：BUG-20261202-005 摘要区用例组与 SC-CASES-TAB-06 预期 1（`req-detail-testcase.test.mjs`）。
- 重建后摘要区内容完整不丢失：SC-CASES-TAB-06 预期 3「重建后报告预览不丢失」。
- 首次打开 / 换条目滚动从顶部开始：REQ-20261107-001 既有抽屉用例组（`requirements-detail.test.mjs` 等）。
- 探测失败（503）时摘要区保持隐藏、位置不受影响：内容未变高即无钳位与跳动，现状满足，随上述空态用例守护。
