## 概览

- 关联提交：1 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个
- 变更行数：无变更

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- c7456df doc: dev 基线全量 lint 失败：14 处页面全局入口未登记（atb/no-unregistered-browser-global-export） BUG-20261219-010
  - `agent-team-board/data/bugs/BUG-20261219-010/README.md`（修改文件）：行 +29 −2
    - + 2026-12-19 13:01（条目创建时）在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，其中涉及报错的 10 个文件与 dev 零差异）执行 `npm run lint`，实得 14 个既有 error（该单自身改动文件 lint 通过），报错规则为 atb/no-unregistered-browser-global-export（页面全局入口未登记），涉及文件与页面全局入口：
    - + - 页面源码 8 个：scripts/web/actions/bridge.mjs（ATBActions）、actions/http.mjs（boardPerf）、build.js（pkg_ATBBuild）、case-ref.js（ATBCaseRef）、commands.js（pkg_ATBCommands）、diff-view.js（ATBDiffView）、i18n.js（ATBI18N）、md-rich.js（ATBMdRich）
    - + - 测试文件 2 个：scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs
    - + 
    - + 当时 dev 基线全量 lint 为红灯，后续条目无法按 v2 口径报告 lint 全量通过。
    - + 
    - + **现状核验（2026-12-20 分析时）**：该问题已被 REQ-20261217-001（提交 2b6531fea / 3cef2d250，2026-12-19 13:49 合回 dev）修复——eslint.config.mjs 登记了 9 条 browserGlobalEntries，两个测试文件同步整改。当前在 dev 主仓与本单独立工作区分别执行 `npm run lint` 均 0 error 0 warning 通过（eslint . --max-warnings 0，退出码 0）。
    - + 
    - + 问题存在时（2026-12-19 13:01 前的 dev 或其工作区）：
    - + 1. 检出 dev（或从 dev 建工作区，保持 eslint.config.mjs 无 browserGlobalEntries 登记的版本）。
    - + 2. 执行 `npm run lint`（= `eslint . --max-warnings 0`）。
    - + 3. 实得：14 个 atb/no-unregistered-browser-global-export error，分布在上述 8 个页面源码文件与 2 个测试文件，退出码非 0。
    - + 
    - + 现状（2026-12-20）：同样步骤执行 `npm run lint`，0 error 0 warning，退出码 0——问题已不存在，无法复现。
    - + 
    - + 
    - + 1. dev 基线（干净检出或零差异工作区）执行 `npm run lint` 必须 0 error 0 warning 通过，退出码 0。
    - + 2. scripts/web 受管源码对 window/globalThis 写自定义页面全局入口，必须在 eslint.config.mjs 的 browserGlobalEntries 清单登记（写明文件、属性名与含消费方的用途说明）；未登记的新增写入应被 lint 拦截，不允许静默进入 dev。
    - + 3. 登记清单的完整性有既有守护用例覆盖（scripts/tests/config/eslint.config.test.mjs）：生效配置以 error 接线该规则，并对 scripts/web 实际 lint 断言该规则消息数为 0。
    - + 
    - + ## 界面展示
    - + 
    - + 不涉及界面改动：本单仅为 lint 基线与规则登记问题，修复不改变任何看板界面布局、控件与交互，无需 ui-demo.html 演示。
    - + 
    - + ## 验收说明
    - + 
    - + - 验收方式：在 dev 主仓与独立工作区各执行一次 `npm run lint`，退出码 0、无任何 error/warning 输出，即视为基线恢复（2026-12-20 已按此核验通过）。
    - + - 引入归因与根因见 design.md；修复由 REQ-20261217-001 的登记与整改完成，本单不涉及界面改动，无需 ui-demo.html。
    - + - 本单分析未登记红灯用例：问题已被 REQ-20261217-001 修复且核验通过，当前不存在「本单新行为」的可红灯断言；清单完整性由既有守护用例（scripts/tests/config/eslint.config.test.mjs 中 atb/no-unregistered-browser-global-export 相关用例）持续保障，属护栏用例，不在本单登记。
    - − 在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，与 dev 零差异的这 10 个文件）跑 npm run lint 实得 14 个既有 error（本单自身改动文件 lint 通过）：scripts/web/actions/bridge.mjs、actions/http.mjs、build.js、case-ref.js、commands.js、diff-view.js、i18n.js、md-rich.js 及 tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs——ATBActions / ATBCaseRef / ATBCommands / ATBDiffView / ATBI18N / ATBMdRich / ATBBuild / boardPerf 等页面全局入口未在规则 entries 登记。疑似 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化）引入或收紧规则后未同步登记清单，dev 基线全量 lint 现为红灯，后续条目无法按 v2 口径报告 lint 全量通过。复现：在 dev 或任意新建工作区执行 npm run lint。
    - − 1.
  - `agent-team-board/data/bugs/BUG-20261219-010/design.md`（修改文件）：行 +22 −3
    - + - 引入来源：REQ-20261217-001（经 `atb show` 与 git log 核验真实存在：提交 2b6531fea / 3cef2d250）
    - + 说明：条目创建时（2026-12-19 13:01）曾怀疑 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化），经核查不成立——该提交只改 scripts/lib/eslint-policy.mjs 与 litenvi-policy.mjs（栈识别与规则指引），不涉及页面全局入口登记。真实引入链见根因分析。
    - + 
    - + atb/no-unregistered-browser-global-export 规则由公共工厂在声明 browserDir（scripts/web）时自动以 error 接线（scripts/tests/config/eslint.config.test.mjs 第 1154 行起有对应守护）。页面全局入口的登记清单 browserGlobalEntries 在该规则生效后、2026-12-19 13:49（提交 2b6531fea）之前一直缺失，规则把 scripts/web 各经典脚本/模块对 window 与 globalThis 写自定义接口一律判为「未登记入口」，8 个页面源码文件报错；另 2 个测试文件（worktree-cleanup-cli-bug-20261218-018、worktree-reverify-async-bug-20261202-007）因测试代码对浏览器全局的写入方式不符合规则口径同期报错。
    - + 
    - + 也就是说：报错是「规则已生效、登记清单未跟上」的窗口期基线红灯，而不是页面全局写入本身有问题。调用链核查：全仓对 window/globalThis 的自定义写入点即上述 10 个文件（REQ-20261217-001 盘点表），无其他遗漏使用点。
    - + 
    - + ## 修复情况（已由 REQ-20261217-001 完成）
    - + 
    - + - 提交 2b6531fea：eslint.config.mjs 登记 9 条 browserGlobalEntries（i18n.js/ATBI18N、md-rich.js/ATBMdRich、case-ref.js/ATBCaseRef、diff-view.js/ATBDiffView、doc-view.js/ATBDocView、build.js/pkg_ATBBuild、commands.js/pkg_ATBCommands、actions/bridge.mjs/ATBActions、actions/http.mjs/boardPerf），并整改 actions/*.mjs 的模块间调用改具名导入。
    - + - 提交 3cef2d250：整改上述 2 个测试文件的浏览器全局写入方式。
    - + - 核验（2026-12-20）：dev 主仓与本单工作区 `npm run lint` 均 0 error 0 warning；清单完整性由 scripts/tests/config/eslint.config.test.mjs 既有守护用例保障（生效配置 error 接线 + scripts/web 实际 lint 该规则消息数为 0）。
    - + 
    - + 本单无需再改源码：基线红灯已消除，登记与守护均已就位。若后续再出现同类基线红灯（新增页面全局写入未登记），由 lint 报错与守护用例直接拦截，按报错文件补登记即可，不需要新机制。
    - + 
    - + **开源选型（REQ-20260909-015）**：本单不引入新依赖，无 licenses.md。
    - + 
    - + 
    - + - 登记清单靠人工维护：新增页面全局写入若漏登记，lint 会报 atb/no-unregistered-browser-global-export（fail-closed），不会静默漏出；风险是反向的——误删登记会让既有页面报错，属预期拦截行为。
    - + - 本单现象复现依赖当时的 dev 版本（browserGlobalEntries 登记前的 2b6531fea^），当前 dev 已无法复现；复现步骤按历史版本描述，现状核验结论以 2026-12-20 的 lint 结果为准。
    - + - 本单不涉及界面改动，无需 ui-demo.html。
    - + 
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
## 产品文档变更

- 本轮无

## 本次合回的文件

- `agent-team-board/data/bugs/BUG-20261219-010/README.md`
- `agent-team-board/data/bugs/BUG-20261219-010/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261219-010","commits":1,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"c7456df","subject":"doc: dev 基线全量 lint 失败：14 处页面全局入口未登记（atb/no-unregistered-browser-global-export） BUG-20261219-010","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-010/README.md","status":"M","lines":{"added":["2026-12-19 13:01（条目创建时）在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，其中涉及报错的 10 个文件与 dev 零差异）执行 \u0060npm run lint\u0060，实得 14 个既有 error（该单自身改动文件 lint 通过），报错规则为 atb/no-unregistered-browser-global-export（页面全局入口未登记），涉及文件与页面全局入口：","- 页面源码 8 个：scripts/web/actions/bridge.mjs（ATBActions）、actions/http.mjs（boardPerf）、build.js（pkg_ATBBuild）、case-ref.js（ATBCaseRef）、commands.js（pkg_ATBCommands）、diff-view.js（ATBDiffView）、i18n.js（ATBI18N）、md-rich.js（ATBMdRich）","- 测试文件 2 个：scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","","当时 dev 基线全量 lint 为红灯，后续条目无法按 v2 口径报告 lint 全量通过。","","**现状核验（2026-12-20 分析时）**：该问题已被 REQ-20261217-001（提交 2b6531fea / 3cef2d250，2026-12-19 13:49 合回 dev）修复——eslint.config.mjs 登记了 9 条 browserGlobalEntries，两个测试文件同步整改。当前在 dev 主仓与本单独立工作区分别执行 \u0060npm run lint\u0060 均 0 error 0 warning 通过（eslint . --max-warnings 0，退出码 0）。","","问题存在时（2026-12-19 13:01 前的 dev 或其工作区）：","1. 检出 dev（或从 dev 建工作区，保持 eslint.config.mjs 无 browserGlobalEntries 登记的版本）。","2. 执行 \u0060npm run lint\u0060（= \u0060eslint . --max-warnings 0\u0060）。","3. 实得：14 个 atb/no-unregistered-browser-global-export error，分布在上述 8 个页面源码文件与 2 个测试文件，退出码非 0。","","现状（2026-12-20）：同样步骤执行 \u0060npm run lint\u0060，0 error 0 warning，退出码 0——问题已不存在，无法复现。","","","1. dev 基线（干净检出或零差异工作区）执行 \u0060npm run lint\u0060 必须 0 error 0 warning 通过，退出码 0。","2. scripts/web 受管源码对 window/globalThis 写自定义页面全局入口，必须在 eslint.config.mjs 的 browserGlobalEntries 清单登记（写明文件、属性名与含消费方的用途说明）；未登记的新增写入应被 lint 拦截，不允许静默进入 dev。","3. 登记清单的完整性有既有守护用例覆盖（scripts/tests/config/eslint.config.test.mjs）：生效配置以 error 接线该规则，并对 scripts/web 实际 lint 断言该规则消息数为 0。","","## 界面展示","","不涉及界面改动：本单仅为 lint 基线与规则登记问题，修复不改变任何看板界面布局、控件与交互，无需 ui-demo.html 演示。","","## 验收说明","","- 验收方式：在 dev 主仓与独立工作区各执行一次 \u0060npm run lint\u0060，退出码 0、无任何 error/warning 输出，即视为基线恢复（2026-12-20 已按此核验通过）。","- 引入归因与根因见 design.md；修复由 REQ-20261217-001 的登记与整改完成，本单不涉及界面改动，无需 ui-demo.html。","- 本单分析未登记红灯用例：问题已被 REQ-20261217-001 修复且核验通过，当前不存在「本单新行为」的可红灯断言；清单完整性由既有守护用例（scripts/tests/config/eslint.config.test.mjs 中 atb/no-unregistered-browser-global-export 相关用例）持续保障，属护栏用例，不在本单登记。"],"removed":["在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，与 dev 零差异的这 10 个文件）跑 npm run lint 实得 14 个既有 error（本单自身改动文件 lint 通过）：scripts/web/actions/bridge.mjs、actions/http.mjs、build.js、case-ref.js、commands.js、diff-view.js、i18n.js、md-rich.js 及 tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs——ATBActions / ATBCaseRef / ATBCommands / ATBDiffView / ATBI18N / ATBMdRich / ATBBuild / boardPerf 等页面全局入口未在规则 entries 登记。疑似 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化）引入或收紧规则后未同步登记清单，dev 基线全量 lint 现为红灯，后续条目无法按 v2 口径报告 lint 全量通过。复现：在 dev 或任意新建工作区执行 npm run lint。","1."],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 现象"},{"k":"ctx","t":""},{"k":"del","t":"在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，与 dev 零差异的这 10 个文件）跑 npm run lint 实得 14 个既有 error（本单自身改动文件 lint 通过）：scripts/web/actions/bridge.mjs、actions/http.mjs、build.js、case-ref.js、commands.js、diff-view.js、i18n.js、md-rich.js 及 tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs——ATBActions / ATBCaseRef / ATBCommands / ATBDiffView / ATBI18N / ATBMdRich / ATBBuild / boardPerf 等页面全局入口未在规则 entries 登记。疑似 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化）引入或收紧规则后未同步登记清单，dev 基线全量 lint 现为红灯，后续条目无法按 v2 口径报告 lint 全量通过。复现：在 dev 或任意新建工作区执行 npm run lint。"},{"k":"add","t":"2026-12-19 13:01（条目创建时）在 BUG-20261219-009 工作区（分支 atb/BUG-20261219-009，其中涉及报错的 10 个文件与 dev 零差异）执行 \u0060npm run lint\u0060，实得 14 个既有 error（该单自身改动文件 lint 通过），报错规则为 atb/no-unregistered-browser-global-export（页面全局入口未登记），涉及文件与页面全局入口："},{"k":"ctx","t":""},{"k":"add","t":"- 页面源码 8 个：scripts/web/actions/bridge.mjs（ATBActions）、actions/http.mjs（boardPerf）、build.js（pkg_ATBBuild）、case-ref.js（ATBCaseRef）、commands.js（pkg_ATBCommands）、diff-view.js（ATBDiffView）、i18n.js（ATBI18N）、md-rich.js（ATBMdRich）"},{"k":"add","t":"- 测试文件 2 个：scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs、scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs"},{"k":"add","t":""},{"k":"add","t":"当时 dev 基线全量 lint 为红灯，后续条目无法按 v2 口径报告 lint 全量通过。"},{"k":"add","t":""},{"k":"add","t":"**现状核验（2026-12-20 分析时）**：该问题已被 REQ-20261217-001（提交 2b6531fea / 3cef2d250，2026-12-19 13:49 合回 dev）修复——eslint.config.mjs 登记了 9 条 browserGlobalEntries，两个测试文件同步整改。当前在 dev 主仓与本单独立工作区分别执行 \u0060npm run lint\u0060 均 0 error 0 warning 通过（eslint . --max-warnings 0，退出码 0）。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"问题存在时（2026-12-19 13:01 前的 dev 或其工作区）："},{"k":"ctx","t":""},{"k":"add","t":"1. 检出 dev（或从 dev 建工作区，保持 eslint.config.mjs 无 browserGlobalEntries 登记的版本）。"},{"k":"add","t":"2. 执行 \u0060npm run lint\u0060（= \u0060eslint . --max-warnings 0\u0060）。"},{"k":"add","t":"3. 实得：14 个 atb/no-unregistered-browser-global-export error，分布在上述 8 个页面源码文件与 2 个测试文件，退出码非 0。"},{"k":"add","t":""},{"k":"add","t":"现状（2026-12-20）：同样步骤执行 \u0060npm run lint\u0060，0 error 0 warning，退出码 0——问题已不存在，无法复现。"},{"k":"add","t":""},{"k":"ctx","t":"## 期望行为"},{"k":"add","t":""},{"k":"add","t":"1. dev 基线（干净检出或零差异工作区）执行 \u0060npm run lint\u0060 必须 0 error 0 warning 通过，退出码 0。"},{"k":"add","t":"2. scripts/web 受管源码对 window/globalThis 写自定义页面全局入口，必须在 eslint.config.mjs 的 browserGlobalEntries 清单登记（写明文件、属性名与含消费方的用途说明）；未登记的新增写入应被 lint 拦截，不允许静默进入 dev。"},{"k":"add","t":"3. 登记清单的完整性有既有守护用例覆盖（scripts/tests/config/eslint.config.test.mjs）：生效配置以 error 接线该规则，并对 scripts/web 实际 lint 断言该规则消息数为 0。"},{"k":"add","t":""},{"k":"add","t":"## 界面展示"},{"k":"add","t":""},{"k":"add","t":"不涉及界面改动：本单仅为 lint 基线与规则登记问题，修复不改变任何看板界面布局、控件与交互，无需 ui-demo.html 演示。"},{"k":"add","t":""},{"k":"add","t":"## 验收说明"},{"k":"add","t":""},{"k":"add","t":"- 验收方式：在 dev 主仓与独立工作区各执行一次 \u0060npm run lint\u0060，退出码 0、无任何 error/warning 输出，即视为基线恢复（2026-12-20 已按此核验通过）。"},{"k":"add","t":"- 引入归因与根因见 design.md；修复由 REQ-20261217-001 的登记与整改完成，本单不涉及界面改动，无需 ui-demo.html。"},{"k":"add","t":"- 本单分析未登记红灯用例：问题已被 REQ-20261217-001 修复且核验通过，当前不存在「本单新行为」的可红灯断言；清单完整性由既有守护用例（scripts/tests/config/eslint.config.test.mjs 中 atb/no-unregistered-browser-global-export 相关用例）持续保障，属护栏用例，不在本单登记。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261219-010/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261217-001（经 \u0060atb show\u0060 与 git log 核验真实存在：提交 2b6531fea / 3cef2d250）","说明：条目创建时（2026-12-19 13:01）曾怀疑 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化），经核查不成立——该提交只改 scripts/lib/eslint-policy.mjs 与 litenvi-policy.mjs（栈识别与规则指引），不涉及页面全局入口登记。真实引入链见根因分析。","","atb/no-unregistered-browser-global-export 规则由公共工厂在声明 browserDir（scripts/web）时自动以 error 接线（scripts/tests/config/eslint.config.test.mjs 第 1154 行起有对应守护）。页面全局入口的登记清单 browserGlobalEntries 在该规则生效后、2026-12-19 13:49（提交 2b6531fea）之前一直缺失，规则把 scripts/web 各经典脚本/模块对 window 与 globalThis 写自定义接口一律判为「未登记入口」，8 个页面源码文件报错；另 2 个测试文件（worktree-cleanup-cli-bug-20261218-018、worktree-reverify-async-bug-20261202-007）因测试代码对浏览器全局的写入方式不符合规则口径同期报错。","","也就是说：报错是「规则已生效、登记清单未跟上」的窗口期基线红灯，而不是页面全局写入本身有问题。调用链核查：全仓对 window/globalThis 的自定义写入点即上述 10 个文件（REQ-20261217-001 盘点表），无其他遗漏使用点。","","## 修复情况（已由 REQ-20261217-001 完成）","","- 提交 2b6531fea：eslint.config.mjs 登记 9 条 browserGlobalEntries（i18n.js/ATBI18N、md-rich.js/ATBMdRich、case-ref.js/ATBCaseRef、diff-view.js/ATBDiffView、doc-view.js/ATBDocView、build.js/pkg_ATBBuild、commands.js/pkg_ATBCommands、actions/bridge.mjs/ATBActions、actions/http.mjs/boardPerf），并整改 actions/*.mjs 的模块间调用改具名导入。","- 提交 3cef2d250：整改上述 2 个测试文件的浏览器全局写入方式。","- 核验（2026-12-20）：dev 主仓与本单工作区 \u0060npm run lint\u0060 均 0 error 0 warning；清单完整性由 scripts/tests/config/eslint.config.test.mjs 既有守护用例保障（生效配置 error 接线 + scripts/web 实际 lint 该规则消息数为 0）。","","本单无需再改源码：基线红灯已消除，登记与守护均已就位。若后续再出现同类基线红灯（新增页面全局写入未登记），由 lint 报错与守护用例直接拦截，按报错文件补登记即可，不需要新机制。","","**开源选型（REQ-20260909-015）**：本单不引入新依赖，无 licenses.md。","","","- 登记清单靠人工维护：新增页面全局写入若漏登记，lint 会报 atb/no-unregistered-browser-global-export（fail-closed），不会静默漏出；风险是反向的——误删登记会让既有页面报错，属预期拦截行为。","- 本单现象复现依赖当时的 dev 版本（browserGlobalEntries 登记前的 2b6531fea^），当前 dev 已无法复现；复现步骤按历史版本描述，现状核验结论以 2026-12-20 的 lint 结果为准。","- 本单不涉及界面改动，无需 ui-demo.html。",""],"removed":["- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"- 引入来源：REQ-20261217-001（经 \u0060atb show\u0060 与 git log 核验真实存在：提交 2b6531fea / 3cef2d250）"},{"k":"ctx","t":""},{"k":"add","t":"说明：条目创建时（2026-12-19 13:01）曾怀疑 REQ-20261218-008（b2b22da16，lint 规则指引按技术栈通用化），经核查不成立——该提交只改 scripts/lib/eslint-policy.mjs 与 litenvi-policy.mjs（栈识别与规则指引），不涉及页面全局入口登记。真实引入链见根因分析。"},{"k":"add","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"atb/no-unregistered-browser-global-export 规则由公共工厂在声明 browserDir（scripts/web）时自动以 error 接线（scripts/tests/config/eslint.config.test.mjs 第 1154 行起有对应守护）。页面全局入口的登记清单 browserGlobalEntries 在该规则生效后、2026-12-19 13:49（提交 2b6531fea）之前一直缺失，规则把 scripts/web 各经典脚本/模块对 window 与 globalThis 写自定义接口一律判为「未登记入口」，8 个页面源码文件报错；另 2 个测试文件（worktree-cleanup-cli-bug-20261218-018、worktree-reverify-async-bug-20261202-007）因测试代码对浏览器全局的写入方式不符合规则口径同期报错。"},{"k":"add","t":""},{"k":"add","t":"也就是说：报错是「规则已生效、登记清单未跟上」的窗口期基线红灯，而不是页面全局写入本身有问题。调用链核查：全仓对 window/globalThis 的自定义写入点即上述 10 个文件（REQ-20261217-001 盘点表），无其他遗漏使用点。"},{"k":"add","t":""},{"k":"add","t":"## 修复情况（已由 REQ-20261217-001 完成）"},{"k":"add","t":""},{"k":"add","t":"- 提交 2b6531fea：eslint.config.mjs 登记 9 条 browserGlobalEntries（i18n.js/ATBI18N、md-rich.js/ATBMdRich、case-ref.js/ATBCaseRef、diff-view.js/ATBDiffView、doc-view.js/ATBDocView、build.js/pkg_ATBBuild、commands.js/pkg_ATBCommands、actions/bridge.mjs/ATBActions、actions/http.mjs/boardPerf），并整改 actions/*.mjs 的模块间调用改具名导入。"},{"k":"add","t":"- 提交 3cef2d250：整改上述 2 个测试文件的浏览器全局写入方式。"},{"k":"add","t":"- 核验（2026-12-20）：dev 主仓与本单工作区 \u0060npm run lint\u0060 均 0 error 0 warning；清单完整性由 scripts/tests/config/eslint.config.test.mjs 既有守护用例保障（生效配置 error 接线 + scripts/web 实际 lint 该规则消息数为 0）。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"add","t":"本单无需再改源码：基线红灯已消除，登记与守护均已就位。若后续再出现同类基线红灯（新增页面全局写入未登记），由 lint 报错与守护用例直接拦截，按报错文件补登记即可，不需要新机制。"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：本单不引入新依赖，无 licenses.md。"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："}]},{"start":23,"rows":[{"k":"ctx","t":"未使用开源库的条目不创建该文件。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 登记清单靠人工维护：新增页面全局写入若漏登记，lint 会报 atb/no-unregistered-browser-global-export（fail-closed），不会静默漏出；风险是反向的——误删登记会让既有页面报错，属预期拦截行为。"},{"k":"add","t":"- 本单现象复现依赖当时的 dev 版本（browserGlobalEntries 登记前的 2b6531fea^），当前 dev 已无法复现；复现步骤按历史版本描述，现状核验结论以 2026-12-20 的 lint 结果为准。"},{"k":"add","t":"- 本单不涉及界面改动，无需 ui-demo.html。"},{"k":"add","t":""}]}]}}],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261219-010/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261219-010/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
