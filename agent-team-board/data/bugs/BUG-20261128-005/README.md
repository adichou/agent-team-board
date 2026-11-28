# BUG-20261128-005 收口合回前验证失败时，原因显示无关的 Node 警告并被截断，看不到真正失败的用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-28T13:25:11.146Z

## 现象

## 问题现象

条目收口（atb report 或「待人工确认提交」面板的重新核验 / 确认并继续）在「合回前验证」阶段失败时，失败原因显示的是一条与失败无关的 Node 警告，并在 200 字处被硬截断：

合回前验证失败：(node:93196) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency (Use `node --trace-warnings ...` to show how th

真正失败的用例（哪条红了、期望什么、实际什么）在原因里完全看不到。看板「待人工确认提交」面板同时显示「原因未知（未匹配已知失败归类）」，人工无法据此判断是环境问题、提交问题还是功能没做完，只能去翻运行目录里的原始记录。

## 复现步骤

1. 准备一个走独立工作区流程的条目，关联用例里有未实现的红灯用例；
2. 执行 atb report，让收口走到「合回前验证」；
3. 查看失败回执和看板「待人工确认提交」面板上的原因。

实际结果：原因取的是测试进程 stderr 里的 Node 警告，且被截断到 200 字。
期望结果：原因直接说明哪条用例失败、期望与实际值各是什么；stderr 里的警告可以作为附加信息，但不占主要原因的位置。

## 根因（登记时排查，修复阶段再核实）

- scripts/lib/worktree-verification.mjs 第 77–81 行 i_closeoutFailure：按 error、stderr、stdout、退出码 的顺序取第一个非空值。测试命令的 error 为空，stderr 里有 Node 的 inspector 警告，于是取到警告；TAP 输出（含 not ok 行与期望/实际）在 stdout，排在后面没被取到。
- scripts/lib/worktree.mjs 第 848–850 行：把原因 f_clip 到 REASON_MAX_CHARS（200）后才写入失败回执，警告本身接近 200 字，截断后只剩警告的前半句。
- 同一函数只取第一条 exitCode 非 0 的记录；多条用例在同一进程里失败时属于同一条记录，影响不大，但多步骤分别失败时后面的会被忽略。
- 面板「原因未知（未匹配已知失败归类）」是同一根因的连带表现：拿警告文本去匹配失败归类，匹配不上。

完整输出没有丢失，逐条存档在 agent-team-board/runtime/commits/verification/<条目编号>/<时间戳-随机数>/000N.json，问题只在原因摘要的取材与截断。

## 期望行为

1. 测试类命令失败时，原因优先给出失败用例的名称，以及期望值与实际值（从 TAP 的 not ok 行和其后的 expected / actual 读取）；
2. 多条用例失败时列出全部失败用例名，或至少给出「失败 N 条」并附前几条；
3. stderr 里的内容（警告等）作为附加信息放在后面，不占主要原因的位置；
4. 200 字上限保留，但截断应作用在附加信息上，不截掉失败用例名；
5. 看板面板的失败归类能识别「关联用例未通过」这一类，不再显示「原因未知」；
6. 不改变验证本身的判定：失败仍然失败、不合回、不放宽任何用例。

## 实例

BUG-20261128-001，2026-11-28 13:04 与 13:06（UTC）两次「合回前验证」，记录在 agent-team-board/runtime/commits/verification/BUG-20261128-001/ 下。两次 lint 通过，测试 exit 1，SC-POST-REPORT-05 / 06 / 07 三条红灯；面板与回执只显示了被截断的警告。

## 复现步骤

1.

## 期望行为
