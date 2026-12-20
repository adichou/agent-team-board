# BUG-20261215-019 用例 — swift 项目条目代码检视按钮报错

## 用例统计

- 总用例数：2，全部为本单新行为的红灯用例（当前实现下均已验证红灯：SC-01 首个失败断言为「说明报告缺失」、SC-02 首个失败断言为「400 ≠ 200」，均为 node:assert 断言红灯，非装配错误）。
- 预期行为 → 用例映射：
  - EXPECT-01（Swift 项目点「代码检视」整体不报错，开发代码变更照常生成）：SC-01，1 例。
  - EXPECT-02（覆盖率块如实说明暂不支持，不再以 JS 引用口径报错）：SC-01（按钮通道全流程）、SC-02（直连接口通道），2 例。
  - EXPECT-03（非 SwiftPM 项目覆盖率口径保持不变）：豁免专用用例：Node 无引用既有报错属本单必须保持的既有口径（护栏），护栏用例不登记、不写进条目用例；保持依据是修复只新增 SwiftPM 判定分支、Node 路径零改动，由既有 Node 形态覆盖率用例（coverage-report-date-req-20261110-001 等）回归兜底。
- 测试文件与方法：`scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs`——SC-01 = `testSwiftReviewSkipsCoverageWithoutError`，SC-02 = `testSwiftCoverageApiSkipsWithNotice`。入口为真实页面与生产前后端（lite 链：lite-board 装配 + `/api/testing/case-report`、`/api/testing/case-coverage` 真实路由）；外部命令边界只装 node 命令账本（观测面），swift 命令无需装配（预期不发起任何测试命令）。
- 用例影响（受影响入口反查留档）：本单改动的入口是覆盖率运行范围解析（`scripts/lib/case-coverage.mjs` 的 `f_coverageRefsFromCasesDoc` / `i_runCoverage`，调用方仅 case-routes 两路由）。反查全部调用它的测试文件：`coverage-report-date-req-20261110-001.test.mjs`（唯一既有覆盖率测试；夹具无 Package.swift、走 Node 项目断言，不在本单改动分支上，不受影响）；BUG-20261215-018 / BUG-20261215-020 的 Swift 用例（`case-run-swift-*` / `swift-review-changes-*`）不调覆盖率路径，不受影响。无既有用例需要修订，本单全部为新增。
- 本轮执行结果（分析轮，2026-12-16）：两例均为红灯——`node --test scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs` 连续 3 轮退出码 1，SC-01 失败于 `assert.match(coverage, /Swift/)`（说明报告未生成）、SC-02 失败于 `assert.equal(r.status, 200)`（实际 400）；lint（`eslint --max-warnings 0`）对该文件 0 错误 0 警告。开发完成后两例应转绿。

## 具体用例

### EXPECT-01 Swift 项目条目点「代码检视」整体不报错，开发代码变更照常生成

前置：SwiftPM 项目（项目根有 `Package.swift`）的条目，`test-cases.md` 只有 `code-ref-swift` 登记引用；存在含条目单号的关联提交。操作：点基本信息「代码检视」。预期：生成完成后按钮恢复可用，全程不出现任何错误提示（含「覆盖率生成失败：…」「生成失败：…」形态的红色提示）；开发代码变更报告照常生成——`dev-changes.md` 落盘、关联提交照常入报告、摘要区「关键代码变更」块正常显示。验收：上述全流程无错误提示，`dev-changes.md` 含本单关联提交内容。

#### 正常流程

##### SC-01 Swift 项目点「代码检视」不报错且覆盖率块给出暂不支持说明

前置数据：内存卷播种 SwiftPM 项目（`Package.swift` + `Tests/CheckTests/CheckTests.swift`），一笔含单号提交入库；条目 `test-cases.md` 只有 `code-ref-swift` 登记卡（修复前的必然报错形态）。真实入口操作：切「开发中」档打开条目详情，点基本信息「代码检视」，等按钮恢复与摘要区渲染落定。独立观测：落盘 `dev-changes.md` / `coverage-report.md`、错误 toast DOM 状态（`#toast.err`）、`node --test` 命令账本、摘要区覆盖率块可见文本。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs",
  "method": "testSwiftReviewSkipsCoverageWithoutError"
}
```

### EXPECT-02 Swift 项目的覆盖率块如实说明暂不支持，不再以 JS 引用口径报错

前置：同 EXPECT-01。操作：点「代码检视」（SC-01 按钮通道）或调覆盖率生成接口 `POST /api/testing/case-coverage`（SC-02 直连接口通道）。预期：覆盖率生成对 SwiftPM 项目不再解析 code-ref-js 引用、不执行 Node 覆盖率运行（不发起 `node --test`）、不抛「没有 code-ref-js 引用」错误；改为返回明确的跳过状态与用户可懂的原因（含「Swift」「暂不支持」语义，不含 JS 引用口径文案），并落盘说明报告到条目目录 `coverage-report.md`；界面「测试用例覆盖率」块据此显示说明内容（不再停留「尚未生成覆盖率报告 / 点击生成」空态）。验收：接口返回跳过状态与合规原因；`coverage-report.md` 落盘含说明；界面覆盖率块显示说明、无错误提示；Node 覆盖率命令账本为零条。

#### 正常流程

##### SC-02 覆盖率生成接口对 Swift 项目返回跳过说明且不发起 Node 运行

前置数据：同 SC-01 夹具。真实入口操作：`POST /api/testing/case-coverage`（页面覆盖率块同一服务端入口）。独立观测：HTTP 状态与响应体（status / reason）、落盘 `coverage-report.md`、`node --test` 命令账本。修复前红灯点：状态码 400 ≠ 200 断言。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs",
  "method": "testSwiftCoverageApiSkipsWithNotice"
}
```

### EXPECT-03 非 SwiftPM 项目（Node 等）覆盖率口径保持不变

前置：项目根没有 `Package.swift` 的项目。预期：覆盖率生成行为完全不变——`test-cases.md` 没有 code-ref-js 引用时仍返回既有错误「test-cases.md 中没有 code-ref-js 引用，无法确定覆盖率运行范围」；有引用时照常按 Node 内置覆盖率机制运行并生成报告。本单改动只允许新增 SwiftPM 判定分支，不得触碰 Node 路径的既有逻辑与文案。验收：既有 Node 形态覆盖率用例（coverage-report-date-req-20261110-001 等）作为护栏继续全部通过。

豁免专用用例：Node 无引用既有报错是本单必须保持的既有口径（护栏），护栏用例不登记、不写进条目用例；保持依据是修复只新增 SwiftPM 前置分支、Node 路径零改动，由既有覆盖率用例（coverage-report-date-req-20261110-001.test.mjs，唯一既有覆盖率测试）回归兜底，不为既有绿灯口径另立新护栏用例。

## 场景登记

- SCEN-01 按钮通道：基本信息「代码检视」（`/api/testing/case-report`）对 Swift 项目条目全程无错误提示，变更报告照常生成，覆盖率块落说明报告。（对应：EXPECT-01 SC-01）
- SCEN-02 直连接口通道：`POST /api/testing/case-coverage` 对 Swift 项目条目返回跳过状态与说明原因，说明报告落盘，不发起 Node 运行。（对应：EXPECT-02 SC-02）
- SCEN-03 合回落账通道：合回自动检视只调开发代码变更生成（`i_runDevChanges`，设计为永不抛错），不经覆盖率路径，本缺陷不影响该通道，本单不断言其行为。（处置：UC-01）
- SCEN-04 非 SwiftPM 项目通道：Node 项目覆盖率口径保持不变，含无引用既有报错与有引用正常生成两分支。（对应：EXPECT-03）

## 未覆盖范围

- UC-01 合回落账自动检视通道：不在本单改动面，本轮不断言。核查依据：`scripts/lib/worktree.mjs` 两处合回自动检视仅调 `i_runDevChanges`（永不抛错），`i_runCoverage` 全仓调用方仅 case-routes 的两个路由；本单修复不触碰 `i_runDevChanges`，该通道行为无变化。（结论：不处理——该通道不经覆盖率路径、行为无可观察变化，不属本单缺陷面，无需补用例；如后续该通道接入覆盖率生成再随单覆盖。）
- UC-02 Swift 项目真正的覆盖率报告能力（如 `swift test --enable-code-coverage` 与 SwiftPM 覆盖率产物解析、报告行级映射）：属新能力建设而非缺陷修复；确认前覆盖率块对 Swift 项目按本单口径如实说明暂不支持。本单说明报告不是数据报告，开发不得伪造覆盖率数字或「OK」标记冒充能力已具备。（结论：不处理——本单只修「按钮报错」缺陷，以如实说明收口；真覆盖率报告依赖 Swift 工具链装配与产物解析，成本与口径都需先立项确认，如需要请另行登记需求，不在 Bug 修复里夹带。）
