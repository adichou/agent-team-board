# 设计 — BUG-20261203-010 全量测试失败：发布、条目详情、设置和任务共 19 条用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261125-005（经 `atb list` 核验存在）。排查过程（2026-12-03 开发轮，git 历史核对）：REQ-20261125-005（提交 882e8bd6）给任务页「运行记录」新增「工作区」格与 `f_WORKTREE_STATE_LABEL` 词表，但没有把 `worktree.state` 纳入 `f_refreshBatchData` / `f_refreshRefineData` 的记录行渲染签名（当时只有 runId+result+attempt）。缺口当时被掩盖——批次世界里批次状态变化会附带触发抽屉重绘；REQ-20261201-012 改实时 loop 后不再有批次状态变化，「确认并继续」只改 `worktree.state` 时签名不变，记录格就停在「合回失败」永不刷新（SC-42 红灯）。次要叠加因素：REQ-20261201-012 移除 `batch create/next` 导致本单用例 helper 的存量迁移缺口（分析轮已迁到 `loop next`）。

## 根因分析

2026-12-03 分析阶段实测（详见 README「问题现象」）：

1. **SC-08（已部分解除）**：原失败根因是 litenvi-node 0.1.0 未模拟 `npm install/ci --no-audit/--no-fund`，发布隔离目录安装即失败。人工已在 litenvi-node 本地实现该模拟（上游 313 测试全过、未发布，本项目经 `file:../litenvi-node` 链接使用），复跑 SC-08 已进入「全量测试失败禁止推送」分支。剩余根因：`scripts/lib/build-publish.mjs` `f_mainTestStep` 的失败消息有失败清单时只拼数量（`main 全量测试失败 N 个用例`），未列出失败用例名，测试断言 `/示例用例/` 不满足。
2. **SC-40 / SC-42**：`scripts/lib/batch.mjs` `i_listRuns` 把 `worktree.state === 'cleanup-pending'` 在工作区目录不存在时直接映射为 `merged`，展示「已合回并删除」。映射只看目录存在性，不核对清理是否真正成功。两场景清理是否确实被阻塞待开发修复时核实（待确认）。
3. **其余 16 条**（条目详情 5、设置 6、任务 5）：登记时未定位统一根因，错误现象逐条记录在 README；由开发按 README「复现步骤」第 3 步统一复验，独立问题另单追踪。
## 方案

方向（开发按此修复，验收标准见 README 预期行为）：

1. EXPECT-01：`f_mainTestStep` 失败消息在数量后附失败用例名（来自 `result.failures`，多个用「、」连接）；不改变「测试失败不推送、版本保持未发布」的既有顺序。（2026-12-05 开发轮补充落地，run-20261205-770：QA 补充用例 SC-17 揭示回退分支在失败清单为空时显示臆造的「0 个用例」；实现为清单为空时失败原因改写「main 全量测试失败：<npm 错误摘要>」——数量仅在有失败清单时显示，摘要回退不变。2026-12-03 开发轮已实现 f_failureNames：最多列 5 个、超出以「等 N 个」收尾、整体截 300 字，覆盖 SC-15/16。）
2. EXPECT-02：`i_listRuns` 的 cleanup-pending → merged 映射不得仅凭工作区目录不存在判定「已合回并删除」；清理未确认完成时保持 cleanup-pending 展示「已合回，清理待处理」，悬停路径不变。（2026-12-03 开发轮落地口径：复验证实 SC-40/42 场景账本 `worktree.state` 本就是 `merged`、上述映射不是成因；真正缺口是渲染签名不含工作区状态。实现为在 `f_refreshBatchData` 与 `f_refreshRefineData` 的记录行签名纳入 `worktree.state`，确认并继续后轮询即重绘记录格；`i_listRuns` 映射口径维持现状，其收紧与否另单评估。）
3. 其余 16 条：先复验归因，独立问题另单追踪后再修，不在本单顺手改。（2026-12-05 开发轮复核：已另单追踪——设置组 6 条归 BUG-20261204-010（release 域调用残留）、条目详情右键讨论 3 条归 BUG-20261204-009（docContextAvailable 被删）、其余任务组与 SC-BUG-005-06 / SC-CASES-TAB-06 等未定位失败归 BUG-20261204-001（全量用例报错修复，含 2026-12-04 dev 全量实测证据），本单不重复登记。）

不引入新的开源库，不改依赖清单。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
