# 设计 — BUG-20261217-024 配置文件范围统一：代码检视分类与发布清单对比采用 BUG-20261217-023 定下的配置文件扩展名清单

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261217-023（编号经 `atb list` 核验真实存在）。023 人工确认配置文件扩展名清单时，明确要求这份清单同时作为「代码检视」的配置文件范围与「发布模块」清单对比的配置文件范围，另立本单跟踪。

## 根因分析（分析阶段，2026-12-18）

两处消费方各持一份独立、口径更窄的识别规则，023 的清单只落在守卫一侧，没有共享：

1. **代码检视**（`scripts/lib/case-dev-changes.mjs:396-397、461-470`）：配置分支为「精确名单 + 扩展名」混合——`eslint.config.mjs`、`.gitignore`、`hooks/`、`*.config.(mjs|js|cjs)`、SwiftPM 清单与锁文件，加上 REQ-20261213-005 补的 `.json/.yaml/.yml/.toml`。023 清单中的 `.ini/.cfg/.conf`、`.xml/.plist`、`.properties`、`.editorconfig` 不在内，落到「其它代码变更」。
2. **发布清单对比**（`scripts/lib/release-inspect.mjs:120-159、207-212`）：`f_jsRules` / `f_swiftRulesFor` 各自维护精确配置名单，且整个技术栈默认规则以清单文件存在为前提；没有 package.json / Package.swift 时自动识别整体不生效（`f_stackRules:234` 提示「三类只列出你手动添加的文件」）。扩展名清单中其余配置文件不命中，留在 extra 候选。
3. **排除规则缺位**：两处都没有 `.env*`、`*.pem`、`*.key`、`*credential*` 排除；清单对比的 `f_classifyPath` 手动声明优先于一切（`:243-245`），含密钥文件可借手动声明进入对比。

上下文调用链核查（步骤四）：`f_classifyPath` 被 `f_releaseDiff` 单点调用；代码检视分组逻辑集中在 `i_devChanges` 的单遍循环，另有逐笔 timeline 的同型分支（`:532-560`）——实现时两处分支都要接同一清单，防止汇总与逐笔归类不一致。守卫侧（state-guard / worktree）由 023 实现，本单不改其行为。

## 方案

**开源选型（REQ-20260909-015）**：无需引入开源库——纯路径扩展名判定，Node 内置 `path` 足够；清单本身已在 023 由人工确认，属项目自有约定，无成熟库可复用。

**结论：把 023 清单作为「共享配置清单」收敛为单点模块，两处消费方在既有精确规则之后叠加引用**（人工作答 q1 / q2 已确认，2026-12-18）：

1. **叠加不替代**：既有精确规则保持在前（代码检视的依赖明细 / eslint.config.mjs / .gitignore / hooks/ / *.config.* / SwiftPM 清单；清单对比的 JS 锁文件 / tsconfig.json / .mcp.json / eslint.config.* / .prettierrc* / Package.swift / Package.resolved），共享扩展名清单按 `f_classifyPath` 既有顺序在其后匹配，原分组自然保留。Markdown 分组（代码检视产品文档、清单对比 docs）不变。
2. **排除强制生效**：文件名匹配 `.env*`、`*.pem`、`*.key`、`*credential*` 的文件，在共享扩展名匹配之前短路，并且优先于清单对比的手动声明——被排除路径不进三类分组、也不进 extra 候选，完全不列入对比。代码检视无手动通道，排除文件维持「其它代码变更」。
3. **无清单文件也生效**：共享扩展名规则按扩展名判定，不依赖清单文件存在；清单对比 `f_stackRules` 的未识别提示文案改为「未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。」（EXPECT-05）。
4. **实现位置**：新建或复用一个共享模块（如 `scripts/lib/config-scope.mjs`）导出「扩展名匹配 + 排除判定」两个判定函数；若 023 已落共享模块则直接复用，不复制第二份名单。接线点：`case-dev-changes.mjs` 的配置分支（聚合与逐笔两处）与 `release-inspect.mjs` 的规则数组 + `f_classifyPath` 排除短路。不改守卫行为、不动 lint 规则与配置。

**修改面**

| 改动 | 位置 |
|---|---|
| 共享清单单点模块（扩展名 + 排除） | 新建 `scripts/lib/config-scope.mjs`（或复用 023 落点） |
| 代码检视配置分支接共享清单 | `scripts/lib/case-dev-changes.mjs` 聚合分支与逐笔 timeline 分支 |
| 清单对比配置规则接共享清单 + 排除短路 | `scripts/lib/release-inspect.mjs`（`f_stackRules` / `f_classifyPath`） |
| 未识别提示文案 | `scripts/lib/release-inspect.mjs:234` |
| 受影响既有用例文案修订 | `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`（SC-09）、`release-diff-add-files-req-20261216-018.test.mjs`（SC-17） |

## 风险与边界（分析阶段）

- **合入顺序依赖**：BUG-20261217-023 尚未合回 dev（其共享清单落在 state-guard / worktree）。本单实现时若 023 已合入则直接复用其模块；若未合入，本单先落自己的共享模块，023 收口时对齐为同一份，避免两份名单漂移。
- **行为收紧**：`secret-credentials.json` 这类「扩展名命中但被排除」的文件，代码检视从「配置变更」变为「其它代码变更」，清单对比从「手动可进」变为「不可进」——是修复方向上的变化，已有用例未固定这些路径（已反查，见 test-cases.md 影响说明）。
- **既有用例文案依赖**：REQ-20261216-018 两条用例断言旧提示文案，随本单修订（影响说明留档）；其余清单对比与代码检视用例的夹具不含本单新增扩展名与排除模式，不受影响。
- **排除模式的匹配面**：按文件名（basename）匹配 `.env*`、`*.pem`、`*.key` 与包含 `credential` 的文件；目录名含 credential 不在排除范围（只防文件级密钥误入，不做目录级排除）。
