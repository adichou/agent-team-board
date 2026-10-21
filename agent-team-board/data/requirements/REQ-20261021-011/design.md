# 设计 — REQ-20261021-011 条目过程证据改为套件内断言并清理既有归档

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

历史交付把执行留痕 txt、coverage/execution/case-catalog 等过程证据归档进条目目录（如 REQ-20261021-007/008 的 10 个文件），证据口径依赖「报告列明报告位置」。过程证据体积大、时效短、与套件结论重复，判断应固化在测试套件内（断言 + 退出码），过程输出只留本地临时目录。

## 方案

（技术选型、接口设计、影响面）

- **规约层**：`AGENTS.md`/`AGENTS_en.md`「测试先行与覆盖率门槛」条款改为**套件内自证**口径（插桩执行变更范围 + 断言分支 100% + 源码 SHA-256 一致性校验，不满足即 `npm test` 红；过程 txt/json 不写条目目录）；`.trae` 与 `.codex` 两份 atb-test-writing skill 同步加「证据口径」铁律（两副本保持逐字节一致）；`scripts/lib/core.mjs` 的 `report()` test-report 模板「明细」段改为同口径提示文案（模板字符串内不使用反引号）。
- **自证基建**：新增模块 load 钩子 `scripts/tests/lib/selfverify-hook.mjs`——经 `node:module` `register()` 注册，仅对 `ATB_SELFVERIFY_TARGET` 指定的源码做 istanbul 插桩（计数写自定义全局变量），并在插桩产物末尾登记源码 SHA-256（执行侧一致性凭据）；不修改磁盘源码、不复制模块。
- **自证用例**：`scripts/tests/coverage-selfverify-req-20261021-011.test.mjs` 先设插桩环境变量、注册钩子、动态导入插桩版 `core.mjs`（本变更唯一生产源码改动），在临时项目内跑 `report()` 全分支场景矩阵（缺省参数/无 runId 的 run/空串覆盖率/非法覆盖率/非 in-progress 拒绝/全参数成功），最后以 `analyzeChangedCoverage`（基线 = `git show HEAD:scripts/lib/core.mjs`，认领时工作区该文件干净）断言变更函数分支覆盖 100% 且探针 SHA-256 与当前源码一致；清理合同（EV-03）与保留边界（EV-04）以数据树文件清单静态断言。提交后基线与当前一致时变更范围为空，自证自然转为 N/A 通过，不产生维护负担。
- **一次性清理**：删除 REQ-20261021-007 目录 4 个（coverage-probes/coverage/execution/full-execution-output）与 REQ-20261021-008 目录 6 个（reverify-*.txt）过程证据文件；此前人工已在 commit 12a6986 删除已提交 14 个 json 并清理未跟踪 112 个 txt/json。历史 test-report 中对已删文件的引用按验收标准保留为历史记载，不追溯改写。删除差异归属 REQ-20261021-007/008 目录（autoCommitForRun 按 `owningItemIdOf` 归因会排除在本单自动提交外），保留在工作区由人工提交（与 12a6986 同通道）。

**开源选型（REQ-20260909-015）**：自研（复用仓库既有依赖与工具链）：插桩/合并/分析全部复用既有 devDependency `istanbul-lib-instrument`（4.0.3，BSD-3-Clause）与 `scripts/lib/testing-coverage.mjs`（`analyzeChangedCoverage`/`mergeInstrumentedCoverage`，REQ-20260907-001），无新增依赖、无新引入开源库，故不创建 licenses.md。

## 风险与边界

- 自证用例进程内不得有其他 `core.mjs` 静态导入（否则模块缓存绕过插桩、探针为空 → EV-05 红，失败可见而非静默）；钩子只改写目标 URL，其余模块走默认加载。
- istanbul 对 `||` 链按「操作数求值次数」计数（binary-expr），NaN/负数/超百三态中部分场景在计数上冗余，但作为行为语义用例保留；敏感性已实证（缺省参数分支未跑时 34/35 红，补 no-arg 调用后 35/35 绿）。
- EV-03 以「*.txt 全禁、*.json 仅 attachments/ 允许」为清理合同；后续条目目录如需结构化数据应走四件套 md 或 attachments，不再落过程 json。
- `AGENTS.md`/`AGENTS_en.md` 为根第一层发布文档，不随本单收口提交（REQ-20260923-002），差异留工作区走发布文档流程。
