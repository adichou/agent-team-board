# 设计 — BUG-20261215-019 swift 项目条目代码检视按钮报错

> 由 Agent 在分析轮完善；开发阶段可在「方案」节补充实施记录，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261107-001（覆盖率报告生成能力建立时，运行范围解析即只认 `test-cases.md` 的 code-ref-js 引用块——当时看板只有 Node 项目形态，属当时的合理边界；单号经 `atb list` 核验真实存在，状态 done）。缺口经 REQ-20261215-002（ATB 支持 Swift 技术栈优化，merged）放大：该单为 Swift 项目接入了全量验证命令选择与合回验证的 swift test 装配，但未覆盖「代码检视」的覆盖率块；同批的 BUG-20261215-018（用例运行）与 BUG-20261215-020（检视分类）补齐了其余两块后，覆盖率块成为最后一个 Node-only 残留，在 Swift 项目条目上表现为「代码检视」按钮必报错。

## 根因分析

**直接原因**：覆盖率生成 `scripts/lib/case-coverage.mjs` 的 `f_coverageRefsFromCasesDoc` 只解析条目 `test-cases.md` 里的 `code-ref-js` 引用块来确定运行范围，解析不到就抛「test-cases.md 中没有 code-ref-js 引用，无法确定覆盖率运行范围」。Swift 项目条目的用例按登记规范用 `code-ref-swift` 引用块登记，解析结果必然为 0 → 覆盖率生成必然抛错 → `/api/testing/case-report` 把它转成 `coverage: { status: 'failed', error }` 返回，前端 `f_generateItemReport` 对 failed 态弹「覆盖率生成失败：…」红色提示（`/api/testing/case-coverage` 直连入口则按 400 报错返回）。开发代码变更块（`i_runDevChanges`）不受影响，所以现象是「变更报告正常 + 覆盖率报错」。

**上下文调用链核查**（分析四道检查·步骤四）：

- `i_runCoverage` 的调用方全仓仅两处：`scripts/lib/case-routes.mjs` 的 `/api/testing/case-coverage`（覆盖率直连生成）与 `/api/testing/case-report`（「代码检视」一键生成）路由——都是本单要修的入口，无其他隐藏调用点。
- 合回落账通道不受影响：`scripts/lib/worktree.mjs` 两处合回自动检视只调 `i_runDevChanges`（该函数设计为永不抛错），不经覆盖率路径，无需同类修复。
- 同批已合入的 Swift 支持不依赖覆盖率路径：`case-run.mjs`（BUG-20261215-018 单用例运行）与 `case-dev-changes.mjs`（BUG-20261215-020 检视分类）各自独立，本缺陷不波及。
- 结论：无其他使用点存在同类问题，不需要扩大修复范围。

## 方案

**开源选型（REQ-20260909-015）**：本单为既有模块的技术栈分支补齐，不引入新依赖，无 licenses.md。

修复口径：覆盖率生成入口按技术栈分支——SwiftPM 项目「如实跳过并说明」，非 SwiftPM 项目行为一字不动。技术栈判定与 REQ-20261215-002 全量验证命令选择、BUG-20261215-020 检视分类同一口径：`fs.existsSync(path.join(root, 'Package.swift'))`。

1. **`i_runCoverage` 前置分支**（scripts/lib/case-coverage.mjs）：函数入口判定 SwiftPM 项目时，不读引用、不解析、不 spawn 任何命令，直接走跳过分支：
   - 落盘说明报告到条目目录 `coverage-report.md`（内容为一段说明：覆盖率报告暂不支持 Swift 项目——覆盖率报告目前仅支持 Node.js 项目，运行范围为 test-cases.md 的 code-ref-js 登记引用经 node --test 内置覆盖率机制生成；Swift 项目的测试验证经全量验证与单用例运行入口执行）。说明报告是报告工件（中文，与 dev-changes.md 同口径），经既有 `i_commitCoverageReport` 留痕通道提交（内容无差异跳过）；`case-dev-changes.mjs` 的留痕文件过滤（`f_TRACE_REPORT_RE`）已把 coverage-report.md 排除在检视分类外，不会污染检视报告。
   - 返回 `{ status: 'skipped', reason: '覆盖率报告暂不支持 Swift 项目（覆盖率报告目前仅支持 Node.js 项目）', reportFile: 'coverage-report.md' }`——与 `i_runDevChanges` 非 git 场景的 skipped 返回同形态；文案措辞开发可微调，语义须含「Swift」与「暂不支持」。
2. **路由层**（case-routes.mjs）：两个接口原样透传跳过结果（HTTP 200），无需改动。
3. **前端**（web/app.js）：`f_generateItemReport` 只对 `coverage.status === 'failed'` 弹错误提示，skipped 天然不弹——前端无必须改动。摘要区覆盖率块读 `coverage-report.md` 渲染，说明报告落盘后自然显示说明内容（替代「尚未生成覆盖率报告」空态）。
4. **Node 路径零改动**：非 SwiftPM 项目走原逻辑——无 code-ref-js 引用仍抛既有错误，有引用照常 `node --test --experimental-test-coverage` 运行并生成报告。

测试要点（对应登记用例，红灯先行）：

- SC-01（UI 黑盒）：SwiftPM 项目条目点「代码检视」——无错误提示、`dev-changes.md` 照常生成、`coverage-report.md` 落盘含「Swift」「暂不支持」说明、摘要区覆盖率块显示说明且不再停留「尚未生成」空态、`node --test` 账本零条。修复前红灯点：说明报告缺失断言。
- SC-02（接口黑盒）：`POST /api/testing/case-coverage` 对 Swift 项目条目返回 200 + skipped 状态 + 含「Swift」「暂不支持」语义的原因（修复前 400 + JS 引用口径错误文案）+ 说明报告落盘 + Node 命令账本零条。修复前红灯点：状态码断言。

### 实施记录（开发轮，2026-12-16）

按方案落地，改动只在 `scripts/lib/case-coverage.mjs`，路由层与前端零改动（与方案 2 / 3 一致）：

1. **`i_runCoverage` 前置分支**：函数入口以 `fs.existsSync(path.join(root, 'Package.swift'))` 判定 SwiftPM 项目（与检视分类 `case-dev-changes.mjs` 同一口径），命中即不读引用、不解析、不发起任何命令——落盘说明报告到条目目录 `coverage-report.md`（经既有 `i_commitCoverageReport` 留痕提交，内容无差异自动跳过），返回 `{ status: 'skipped', reason: '覆盖率报告暂不支持 Swift 项目（覆盖率报告目前仅支持 Node.js 项目）', reportFile, commit }`。前端只在 `coverage.status === 'failed'` 时弹错（`web/app.js` 的 `f_generateItemReport`），skipped 天然无错误提示；摘要区覆盖率块经既有文档端点读 `coverage-report.md` 渲染，说明落盘即显示。
2. **说明报告正文**（新增文件私有函数 `f_swiftSkipNotice`）：三段说明——「暂不支持」结论、Node 口径解释（code-ref-js 引用经 node --test 内置覆盖率机制）、Swift 项目验证途径指引（全量验证与单用例运行入口）；内容确定、无时间戳（重复生成走提交跳过路径），不设一级标题（块头已有「测试用例覆盖率」，与数据报告的无标题口径一致），不伪造覆盖率数字或 OK 标记（UC-02 边界）。
3. **Node 路径零改动**：分支只前置，非 SwiftPM 项目仍走原解析与运行逻辑——无 code-ref-js 引用照旧抛既有错误，文案未动。
4. **验证记录**（真实命令与退出码）：
   - `npm run lint`（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。
   - 本单关联用例 `node --test scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs`：退出码 0，2/2 通过（SC-01、SC-02 均转绿）。
   - 界面用例稳定性复核：单跑连续 5 轮全部通过（退出码均 0）；与相邻同族及护栏文件 4 路并行（019 + 020 + 018 + coverage-report-date-req-20261110-001）一次通过，14/14 通过——Node 覆盖率护栏（EXPECT-03）与 Swift 同族用例（018 / 020）均未受影响。

## 风险与边界

- **判定实时性**：Package.swift 存在性每次生成时实时判定（与 dev-changes 的 isSwiftPM 一致），无缓存一致性风险；开发期间项目增删 Package.swift 的窗口行为与检视分类同口径。
- **防过度实现**：本单不做 Swift 真覆盖率——不接 swift test --enable-code-coverage、不解析 SwiftPM codecov 产物；说明报告不是数据报告，不得伪造覆盖率数字或「OK」标记。Swift 真覆盖率属新能力建设，如需要另行登记需求（见条目 test-cases.md 未覆盖范围 UC-02）。
- **既有口径护栏**：Node 项目无引用的既有报错、有引用的正常生成两条路径零改动；既有覆盖率用例（coverage-report-date-req-20261110-001 等）与 BUG-20261215-018 / BUG-20261215-020 的 Swift 用例作为回归护栏继续通过。
- **留痕提交幂等**：说明报告内容确定（无时间戳），重复生成内容一致走提交跳过路径，与既有覆盖率报告同一行为。
