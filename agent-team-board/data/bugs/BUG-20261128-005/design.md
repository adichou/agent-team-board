# 设计 — BUG-20261128-005 收口合回前验证失败时，原因显示无关的 Node 警告并被截断，看不到真正失败的用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源为 REQ-20261127-002。通过 `git blame` 确认收口失败原因的取材顺序来自该单提交 `622e9c841`，并用 `atb list` 核验条目存在。

## 根因分析

以下是**登记人登记时排查的线索**，分析阶段对照代码确认行号与逻辑属实，修复阶段仍需复核：

1. `scripts/lib/worktree-verification.mjs` 的 `i_closeoutFailure`：按 `error`、`stderr`、`stdout`、退出码的顺序取第一个非空值。测试命令的 `error` 为空，`stderr` 里有 Node 的 inspector 警告，于是取到警告；TAP 输出（含 `not ok` 行与期望/实际）在 `stdout`，排在后面没被取到。
2. `scripts/lib/worktree.mjs` 的 `f_mergeBack`：把原因 `f_clip` 到 `REASON_MAX_CHARS`（200）后才写入工作区状态记录，警告本身接近 200 字，截断后只剩警告的前半句；挂起原因再经「保头保尾」压到 200 字，所以命令回显里出现省略号。
3. 同一函数只取第一条 `exitCode` 非 0 的记录；多条用例在同一进程里失败时属于同一条记录，影响不大，但多步骤分别失败时后面的会被忽略（lint 失败会提前返回，所以实际只可能是多个关联用例文件分别失败）。
4. 同一文件 `f_stage`（写条目报告）也是「有 stderr 就贴 stderr」，所以报告的「合回前验证」段同样只有警告、没有 `not ok` 行。
5. 面板「原因未知（未匹配已知失败归类）」是连带表现：`scripts/web/actions/confirms.mjs` 的 `f_classifySuspendReason` 只认识权限、残留锁、索引锁三类，拿警告文本去匹配，匹配不上。

## 分析阶段给修复的输入（不是方案，方案由开发阶段补充）

- 预期行为与原因格式见 README「预期行为」；可执行用例与装配见 test-cases.md。
- 需要改动的取材点集中在 `i_closeoutFailure`（从 TAP 标准输出解析 `not ok` 用例名、`expected` / `actual`、错误首行，按「用例名 → 期望/实际 → 附加 stderr」的优先级组织 200 字预算）与 `f_stage`（报告贴失败用例行）。
- 界面：`f_classifySuspendReason` 增加「关联用例未通过」一类（样式类 `k-case-failed`），`scripts/web/style.css` 补对应配色；文案新增需同步 `scripts/web/i18n.js` 中英两份（BUG-20260912-001）。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

改动从失败的 Node 测试输出提取用例名、期望值和实际值。摘要先保留用例名和总数，完整原因附上标准错误输出。确认面板显示「关联用例未通过」并提示先修复用例。沿用 Node 测试输出的 TAP 格式与现有验证流程，未引入依赖。

## 风险与边界

超过摘要容量时显示前几条及剩余条数，完整命令输出保存在验证运行记录。
