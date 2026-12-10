# BUG-20261204-005 定时测试失败：SC-01 留存时就不存在的文件条目不拦下上报 等 269 条用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-04T02:15:30.840Z

## 现象

- 来源：定时任务自动登记（REQ-20261030-001）
看板定时任务「每天自动化测试」在 2026-12-04T01:30:00.000Z 触发的全量测试有未被排除的失败用例，由看板自动登记。

- 失败用例：SC-01 留存时就不存在的文件条目不拦下上报
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-04 留存时就不存在的文件后来出现时按新增用例对待
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-08 同步清理不移除只在本单工作分支上的用例文件条目
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-09 干净周期里留存时就不存在的条目不影响登记检查
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：Codex command hook 按配置执行守卫并拦截状态直写
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/codex.test.mjs
- 错误信息：apply_patch：找不到补丁上下文
- 失败用例：SC-01 关联工作区干净且没有独有提交时，删除条目一并清理工作区
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-02 工作区有未提交改动时阻止删除，人工丢弃改动后可重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-03 工作区有未合入目标分支的独有提交时阻止删除
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-04 Git 拒绝清理工作区时阻止删除，故障排除后可重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-05 工作区目录无效时阻止删除，人工清走目录后可重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-07 Bug 条目删除时一并清理关联工作区
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：护栏 需求还有下属 Bug 时删除被拒且不动工作区
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：S1 Agent Write 直写条目状态文件被拦截且文件未变
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/hooks.test.mjs
- 错误信息：File has not been read yet. Read it first before writing to it.
- 失败用例：S2 Agent Edit 直写条目状态文件等价拦截
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/hooks.test.mjs
- 错误信息：File has not been read yet. Read it first before writing to it.
- 失败用例：S3 Agent 无锁 Write 插件源码被拦截且内容未变
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/hooks.test.mjs
- 错误信息：File has not been read yet. Read it first before writing to it.
- 失败用例：S6 Agent Bash 流程外裸 git commit 被拦截
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/hooks.test.mjs
- 错误信息：|-
- 失败用例：S7 Agent exec_command 流程外裸 git commit 等价拦截
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/hooks.test.mjs
- 错误信息：|-
- 失败用例：S8 Agent exec_command atb status accepted（人工专属）被拦截
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/hooks.test.mjs
- 错误信息：|-
- 失败用例：S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/hooks.test.mjs
- 错误信息：|-
- 失败用例：SC-18 工作区有未合回的分析产出时阻止删除，只报工作区这一类且测试文件原样
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs
- 错误信息：|-
- 失败用例：SC-19 工作区干净时删除一并清理工作区并同步删除测试文件，结果同时说明两样
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs
- 错误信息：|-
- 失败用例：SC-20 工作区已清理后测试文件删除失败则恢复测试文件且工作区不恢复，重试按没有工作区的条目删除
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs
- 错误信息：|-
- 失败用例：SC-21 工作区清理被 Git 拒绝时整体未删除且测试文件原样，排除故障后重试成功
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs
- 错误信息：|-
- 失败用例：护栏 工作区核对通过而测试文件有未提交改动时只报测试文件且工作区原样
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs
- 错误信息：|-
- 失败用例：ZCode 宿主经 lite-ai-agent 调起守卫并拦截状态直写
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs
- 错误信息：File has not been read yet. Read it first before writing to it.
- 失败用例：Codex 宿主按 command 型配置拦截状态补丁
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs
- 错误信息：|-
- 失败用例：Codex 宿主的命令型工具按守卫结论拦截或放行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs
- 错误信息：|-
- 失败用例：SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs
- 错误信息：|-
- 失败用例：SC-06 Agent Write 直写条目状态文件被拦截且文件未变
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs
- 错误信息：File has not been read yet. Read it first before writing to it.
- 失败用例：SC-07 Agent Edit 直写条目状态文件等价拦截
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs
- 错误信息：|-
- 失败用例：SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs
- 错误信息：|-
- 失败用例：SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs
- 错误信息：|-
- 失败用例：SC-13 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs
- 错误信息：File has not been read yet. Read it first before writing to it.
- 失败用例：SC-01 dev 删除的测试文件不算本单删除，回执正常通过
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs
- 错误信息：|-
- 失败用例：SC-02 dev 删除与本单改动并存时只拦本单改动
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs
- 错误信息：|-
- 失败用例：SC-03 本单自己删除受保护用例时回执仍被拦下
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs
- 错误信息：|-
- 失败用例：SC-01 经分析修订并重新认领后保护修订版
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs
- 错误信息：|-
- 失败用例：SC-03 批量上报发现用例改动
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs
- 错误信息：|-
- 失败用例：SC-04 批量回执发现上报后才产生的改动，原运行能重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs
- 错误信息：|-
- 失败用例：SC-06 开发派发提示词开头写明以条目工作区为工作目录
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-07 开发领取回执给出工作区绝对路径与进入工作目录的要求
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs
- 错误信息：|-
- 失败用例：SC-08 分析派发提示词开头与领取回执写明工作目录规则
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-07 批量收口同口径，运行记录留痕
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-14 Git 写入失败后合回失败，用原运行重试成功
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-15 受阻回执后停放，改动提交到书签分支
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-16 下一单从 dev 最新创建，不带停放条目的改动
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-18 书签提交失败时工作区和改动都保留
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-19 批量开发交回分析：退回已接受并保留工作区
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-21 重新分析在工作区里进行，看板目录的文档保持原样
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-22 续开发复用工作区，合回后看板目录才出现分析修订
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-23 交回分析被拒绝、重新分析中途退出时，现场不被破坏
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-46 交回分析不能用看板目录代替失效工作区
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-47 首次测试分析与后续开发共用条目工作区
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-49 重试合回会同步已前进的来源分支
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：本单收口 SC-08 复验重试不重复合回或检视
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：本单收口 SC-09 依赖安装失败后重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：本单收口 SC-10 单独重试失败的检视
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：BUG-20261203-006 整理后仍有未提交业务文件时停止合回
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-01 领取分析先把登记稿提交到 dev 再创建工作区
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
- 错误信息：|-
- 失败用例：SC-02 登记稿已入库时领取不重复提交
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
- 错误信息：|-
- 失败用例：SC-03 自动转入计划前先把条目目录的新改动提交入库
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
- 错误信息：|-
- 失败用例：SC-04 自动转入计划提交失败保持已接受并可用原运行重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
- 错误信息：|-
- 失败用例：SC-05 登记稿未提交时完善后开发收口合回不再冲突
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
- 错误信息：|-
- 失败用例：SC-06 领取后人工在 dev 上改了与分析稿相同的段落时合回挂起交人工核对
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
- 错误信息：|-
- 失败用例：SC-06 批量开发的上报与回执都检查用例登记
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-07 再次分析时领取前已登记的用例不再要求红灯
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-08 再次分析只修订文档时没有新增用例也能完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-09 完善指引说明领取前已有登记不再要求红灯
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-10 开发指引要求新增用例登记到用例文档
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-16 上报之后新增未登记用例时回执被拦下
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-17 释放后重领仍执行上一轮尚未核验的登记
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-18 批次终止时尚未被领取的条目再次领取以领取时的文档为准
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-19 在途运行被终止后条目又出局时再次领取仍核验上一轮未核验的登记
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs
- 错误信息：|-
- 失败用例：SC-02 退回已计划后本条挂起作废且队列照常派发与认领
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs
- 错误信息：|-
- 失败用例：SC-03 作废只作用于被退回条目其他挂起不阻塞队列
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs
- 错误信息：|-
- 失败用例：SC-06 批量开发的上报与回执都核对规格映射
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs
- 错误信息：|-
- 失败用例：SC-09 开发指引说明上报会核对规格映射
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs
- 错误信息：|-
- 失败用例：SC-01 分析新增用例和文档随系统提交入库
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-02 分析修订既有用例同样入库
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-03 归属不明的分析测试阻止静默完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-04 分析系统提交失败不得静默完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-05 提交失败后原运行可重���且不重复入库
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-06 取消分析提交后迟到回包不得复活完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-07 分组提交部分成功后原运行重试不重复入库
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-08 登记用例引用的夹具随测试组入库
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-09 并行完善回执各自入库且互不混入
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-10 系统提交超时不得记完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-11 仅有分析提交的条目重建后不得被判为已完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-12 分析产出入库后开发收口不重复提交
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs
- 错误信息：|-
- 失败用例：SC-02 从未记过清单时旧格式记录不作为续接基准
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs
- 错误信息：|-
- 失败用例：SC-03 旧格式记录不盖过更早那轮带清单的未完成运行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs
- 错误信息：|-
- 失败用例：SC-04 回退之后本轮新登记的绿用例仍被拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs
- 错误信息：|-
- 失败用例：SC-02 不一致退回后使用新提交复核
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs
- 错误信息：|-
- 失败用例：SC-01 无引用块拒绝并给写法示例
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-02 引用 JSON 无效逐条报错
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-03 引用文件缺失拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-04 引用方法不存在拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-05 引用越出项目拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-06 普通函数不能冒充测试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-07 歧义方法引用拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-08 lint 错误拒绝并带诊断
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-09 lint 警告同样拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-10 绿灯用例拒绝并定位名称
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-11 被跳过测试在 lint 阶段拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-12 模块加载失败不算红灯
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-13 无红灯声明缺原因拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-14 无红灯声明与引用冲突拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-15 有效红灯实际执行后完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-16 无红灯声明保留人工计划决策
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-30 无红灯文本回执提示待人工核对
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-31 无红灯文本核对显示原因且只读
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-17 主调度提示词同步机器核验合同
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-18 红绿混合必须拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-19 待办测试在 lint 阶段拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-20 空悬异步被取消不算红灯
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-21 声明原因空白拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-22 工具启动失败不当通过
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-23 核验拒绝后原运行可重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-24 分发技能同步核验合同
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-25 运行超时与迟到回包不会完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-26 引用错误逐条汇总
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-27 lint 无法启动拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-28 语法错误不算红灯
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：SC-29 目标名称未执行拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
- 错误信息：Unexpected end of JSON input
- 失败用例：发布清单保留 ATB 命令入口与测试前置检查
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/config/package.test.mjs
- 错误信息：递归模式必须带引号交给 Node，不能被 shell 提前展开为少量浅层文件
- 失败用例：待确认提交不阻塞 Agent 领取，确认完成后继续派发
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-autocommit.test.mjs
- 错误信息：|-
- 失败用例：待确认提交与在途执行并存时优先提示核对在途
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-autocommit.test.mjs
- 错误信息：|-
- 失败用例：待确认提交存在时人工终止优先于挂起
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-autocommit.test.mjs
- 错误信息：|-
- 失败用例：队列已结束但确认未闭环时不提示可启动新一轮
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-autocommit.test.mjs
- 错误信息：|-
- 失败用例：待确认提交与失败记录并存时优先提示人工核对
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-autocommit.test.mjs
- 错误信息：|-
- 失败用例：SC-BATCH-36 收尾挂起卡片与队列暂停通知
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-autocommit.test.mjs
- 错误信息：|-
- 失败用例：SC-D01 待确认提交不阻塞后续派发
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-D02 存量依赖记录不再阻止领取后续条目
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-D04 待确认提交期间可认领其他条目，本条目不能再次认领
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-D05 收尾提交不完整挂起后批次不暂停且可领取下一条
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-D06 只剩待确认提交时核对与领取同报待确认
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-D07 旧版挂起的暂停标志与占用随确认解除
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-D09 存量依赖条目按队列顺序照常可领
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-D10 两条待确认提交并存时逐项确认后队列可派发
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：页面启动后 Agent 可按回执提示修正缺失参数
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/receipt-usage.test.mjs
- 错误信息：|-
- 失败用例：SC-09 AI 开发面板不再提受依赖阻塞
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs
- 错误信息：|-
- 失败用例：SC-10 批次命令输出不再提依赖受阻
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs
- 错误信息：|-
- 失败用例：SC-WS-01 存量旧规范副本在创建批次时刷新为插件当前版本
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs
- 错误信息：|-
- 失败用例：SC-WS-02 首次初始化的副本来自插件当前规范
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs
- 错误信息：|-
- 失败用例：SC-WS-03 已启动批次的账本与历史快照不被刷新覆盖
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/batch/worker-spec-refresh-bug-20261202-034.test.mjs
- 错误信息：|-
- 失败用例：SC-01 最近一次成功上报覆盖旧摘要且重读不重跑
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
- 错误信息：|-
- 失败用例：SC-02 未完成核验保留上轮结果
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
- 错误信息：|-
- 失败用例：SC-03 无红灯声明显示未执行及原因
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
- 错误信息：|-
- 失败用例：SC-04 无历史执行证据时展示空态
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
- 错误信息：|-
- 失败用例：SC-10 待接受卡片删除后条目与关联工作区一并删除
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-11 工作区有未提交改动时删除被阻止，处理后可从原入口重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-12 英文界面显示对应的英文文案
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-13 删除进行中不重复提交
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-14 确认框只在带工作区时提示会一并清理并给出路径
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/delete-worktree-req-20261126-005.test.mjs
- 错误信息：|-
- 失败用例：SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs
- 错误信息：|-
- 失败用例：SC-22 看板删除带干净工作区的条目时一并清理工作区和测试文件并同时说明两样
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/item-delete-tests-bug-20261124-002.test.mjs
- 错误信息：|-
- 失败用例：SC-23 英文界面下清理工作区与同步删除测试文件的说明同步译出
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/item-delete-tests-bug-20261124-002.test.mjs
- 错误信息：|-
- 失败用例：SC-01 长原因停放标注不遮盖单号、不挤占按钮（1280px）
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs
- 错误信息：|-
- 失败用例：SC-02 最窄档窗口下长原因停放标注同样不破坏布局（1024px）
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs
- 错误信息：|-
- 失败用例：SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/req-detail-testcase.test.mjs
- 错误信息：|-
- 失败用例：SC-REQ-DETAIL-09 文档右键复制讨论引用
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/requirements-detail.test.mjs
- 错误信息：|-
- 失败用例：SC-REQ-DETAIL-15 Bug 文档右键菜单与页签失配放行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/requirements-detail.test.mjs
- 错误信息：|-
- 失败用例：SC-REQ-TASK-07 快捷创建复制失败仍保留任务
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/requirements-tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-03 派发目录初始化不再新建策略文件
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs
- 错误信息：|-
- 失败用例：SC-04 旧策略文件在初始化时被删除
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs
- 错误信息：|-
- 失败用例：SC-37 卡片按工作区状态标注「已停放」「合回失败」，没有工作区的条目不标注
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-48 讨论提示词包含工作区和用例文档路径
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-BUGDOC-01 Bug三段正文保留信息与界面演示门槛
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-01 清单依赖推导引入状态
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-02 Node 分析与开发提示词贯通
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-03 Swift 清单声明与无清单项目
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-04 未引入时保持原提示词并指向项目配置
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-05 任务策略快照不受后续清单变化影响
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-06 混合技术栈分别引入对应依赖
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-SCOPE-01 引入后明确无需运行全量用例
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-SCOPE-02 分析说明规格影响并直接修改用例
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-SCOPE-03 开发不得删改用例或修改lint规则换取通过
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-SCOPE-04 按阶段接入可读取的技能入口
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-SCOPE-05 分析三段式及规格到用例的顺序
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-LITENVI-SCOPE-06 三段式正文与界面演示检查兼容
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-SETTINGS-LAYOUT-02 面板内保存落盘且不离开面板
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs
- 错误信息：|-
- 失败用例：SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/settings-target-project-isolation.test.mjs
- 错误信息：|-
- 失败用例：SC-SETTING-04 上架目标保存与项目隔离
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/settings.test.mjs
- 错误信息：|-
- 失败用例：SC-SETTING-05 上架目标读取失败恢复
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/settings.test.mjs
- 错误信息：|-
- 失败用例：SC-SETTING-17 配置加载资格与目标单飞
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/settings.test.mjs
- 错误信息：|-
- 失败用例：SC-SETTING-18 配置读取保存迟到成功与错误矩阵
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/settings.test.mjs
- 错误信息：|-
- 失败用例：SC-SITE-08 终态启动新一轮按钮禁用态视觉
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/site/disabled-controls.test.mjs
- 错误信息：|-
- 失败用例：看板移入已计划后已确认续跑的分析记录随计划闭环
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：终端置为已计划后分析记录闭环且确认清单不再列出
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：开发中退回已计划后已确认续跑的分析记录随计划闭环
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：看板详情页移入计划后任务页不再显示该待人工确认卡片
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：移入已计划只闭环本条目的分析记录
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：重复移入已计划不重复闭环
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：记录随计划闭环后分析运行失败收尾不改写该记录
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：未作答的分析记录阻止终端置为已计划且不留附带变化
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：未作答的分析记录阻止看板移入计划并显示同样的提示
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：仅有作答草稿未确认继续时仍阻止置为已计划
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：未作答的分析记录阻止开发中退回已计划
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：未作答的分析记录阻止待人工决策复工且补答后可复工
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs
- 错误信息：|-
- 失败用例：SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-project-isolation.test.mjs
- 错误信息：|-
- 失败用例：分析挂起到续跑完成的留痕保存在 runtime
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs
- 错误信息：|-
- 失败用例：Agent 声明决策与页面复工生成多轮 runtime 留痕
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs
- 错误信息：|-
- 失败用例：其他条目历史留痕出库随 Agent 自动收口提交
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs
- 错误信息：|-
- 失败用例：SC-CONFIRM-05 分析确认与续跑提示词复用
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirms.test.mjs
- 错误信息：|-
- 失败用例：SC-CONFIRM-16 续跑卡归属与复制失败保留
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirms.test.mjs
- 错误信息：|-
- 失败用例：SC-DISPATCH-20 超时强杀：SIGINT 回收、failed(timeout) 落账、不重派不阻塞
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/dispatch-timeout.test.mjs
- 错误信息：|-
- 失败用例：SC-DISPATCH-17 轮询签名保留草稿与惰性加载
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/dispatch.test.mjs
- 错误信息：|-
- 失败用例：领取后未修改拒绝完成，Agent 补全后收口
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：页面暂停与恢复约束 Agent 领取和释放
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：在途期间页面接受的新需求进入后续候选
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：界面缺陷必须补演示才可完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：页面驳回再接受后 Agent 重新领取并再次完善
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：需求和 Bug 并行领取并分别完成和失败
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：界面需求缺演示时拒绝完成，补齐后通过
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：页面终止后 Agent 不能暂停或恢复完善任务
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：页面接受需求后才能启动分析并由 Agent 领取
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：指定候选目录损坏及状态变化后只领取有效需求
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：分析失败后继续领取其他候选并正常收尾
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：页面移出计划后需求再次进入分析候选
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：非界面缺陷及不涉及界面改动的声明不要求演示
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：缺陷标题和现象中的界面关键词触发展示要求
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：旧版分析提示词在页面展示时补齐 Bug 演示要求
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：|-
- 失败用例：挂起不阻止领取后续条目
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs
- 错误信息：|-
- 失败用例：挂起后核对放行且不改批次账本
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs
- 错误信息：|-
- 失败用例：挂起后取空时核对与领取同报待确认
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs
- 错误信息：|-
- 失败用例：取空后遗留挂起不误报处理完毕
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs
- 错误信息：|-
- 失败用例：确认闭环后核对恢复且续跑携带答案
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs
- 错误信息：|-
- 失败用例：纯人工暂停单一文案恢复后可领
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs
- 错误信息：|-
- 失败用例：人工终止优先于挂起提示
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs
- 错误信息：|-
- 失败用例：SC-01 挂起当前条目后继续领取下一条
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-02 挂起条目让出并行槽位
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-03 人工暂停优先于挂起续领
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-04 确认后续跑原条目并带回答案
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-05 仅剩挂起项时如实提示待确认
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-06 完善任务页按「单条挂起、其余继续」展示
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-07 人工暂停期间确认挂起条目不解除人工暂停
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-08 完善任务页待确认横幅中英文同步
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs
- 错误信息：|-
- 失败用例：SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-hold-lock-bug-20261127-005.test.mjs
- 错误信息：|-
- 失败用例：SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs
- 错误信息：|-
- 失败用例：SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs
- 错误信息：|-
- 失败用例：SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs
- 错误信息：|-
- 失败用例：护栏：分析挂起不拦队列且声明输出列出确认入口
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-REFINE-01 在途卡片与统计联动
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-panel.test.mjs
- 错误信息：|-
- 失败用例：SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs
- 错误信息：|-
- 失败用例：SC-08 受阻续接提示词不再要求填写覆盖率
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-02 创建分析任务与提示词复用
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-03 分析暂停恢复与终止确认
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-04 开发任务生命周期与提示词
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-05 分析任务启动失败重试
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-06 全局搜索筛选与读取失败恢复
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-07 开发终止取消与确认
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-11 会话入口点击取材复制与失败反馈
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-12 任务二级页签分组与独立记忆
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-14 已结束分析批次显示本轮已结束
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-15 执行次数与取消记录重试资格
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-16 终态受阻续接与在途拒绝
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-17 活跃开发重试与结束分析重建载荷
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-18 会话导航等待复制并处理取材失败
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-19 队列记录搜索保留总数与顺序
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：仅分析批次的队列和记录随搜索及清空刷新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-20 已处理与随完成取消记录词表
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-21 调度提示词无暂扣指令残留
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-22 完善提示词自动转计划关闭态
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-23 完善提示词自动转计划开启态
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-24 存量旧模型行归一展示且账本不回写
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-25 开发主调度提示词静态前缀契约
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 失败用例：SC-TASK-26 分析主调度前缀与 autoPlan 分态展示归一
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/tasks.test.mjs
- 错误信息：|-
- 当次运行：cr-mx8b3peu-c03n · 触发 2026-12-04T01:30:00.000Z · 退出码 1 · 耗时 758297ms
- 结果摘要：npm test 失败（保留 269 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符），通过/失败总数未知；第 1 轮重跑未取得结果：相关用例按仍失败处理；第 2 轮重跑未取得结果：相关用例按仍失败处理；分支覆盖率 52.42%（暂无比较基准）；用例耗时告警：315 条用例超过 2 秒：SC-NPM-01 单包收录用户文件并排除开发文件 · 3150.489541ms、SC-NPM-02 包入口存在且各清单版本一致 · 2714.161792ms、SC-NPM-03 发行包依赖不引用本机路径 · 2915.407416ms、S1 强信号完整保留 · 5008.573333ms、S2 泛化触发词已移除 · 4964.424041ms、S3 仍说明用途（一句话定位 + 长度合理） · 5018.763792ms、S4 正文与命令入口未受影响 · 4447.662458ms、SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint · 5001.29025ms、SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令 · 5043.023459ms、SC-CLAUDE-01 发行包移除 Claude 专用写入守卫 · 5822.920417ms、SC-01 分发包内的 ATB 测试规范只有一份且位于主技能目录 · 2819.590292ms、SC-02 主技能 SKILL.md 有指向测试规范的可用入口 · 2731.770666ms、SC-03 通用 Node 分析指引链接到测试规范的新位置 · 3048.503458ms、SC-04 测试规范与主技能的站内相对链接在包内全部有效 · 4975.962791ms、SC-05 仓库旧路径不再保留测试规范正文 · 4805.39275ms、原实例退出后第二实例提示确认任务已中断 · 2829.119208ms、健康检查持续失败时 serve 应明确提示端口已有监听 · 2562.011291ms、SC-1.1 人为未定义名字让 lint 失败并指出文件与行号 · 2153.622792ms、SC-1.2 全仓 lint 无错误无警告 · 419404.593375ms、SC-D03 开发面板显示待确认提交数量而非队列暂停 · 3499.31325ms、SC-D08 开发面板待确认提交横幅中英文同步 · 3925.30175ms、SC-BATCH-COMMIT-01 任务模块无批量Commit面板与入口 · 2585.596875ms、SC-BATCH-COMMIT-03 已完成条目未提交徽标 · 3392.573917ms、SC-3.3 清理死链后看板首页与面板视图切换无未定义名字报错 · 2205.186875ms、SC-BUILD-ANSWER-01 提示词复制与解析预览 · 2508.744375ms、SC-API-05 页面检测清单与空态 · 3612.647583ms、SC-API-07 差异回执与清单展示 · 3646.146667ms、SC-API-08 人工确认与决断持久化 · 2583.600583ms、SC-API-09 定稿加入发布文档与语言变体 · 2006.862959ms、SC-API-10 定稿后随文档合并入库 · 3627.586333ms、SC-BUILD-BETA-03 内测处理中禁止修复能力 · 2251.684ms、内测查询兼容不同 ASC 凭据格式 · 3558.447917ms、SC-BUILD-BETA-05 凭据缺失前置报错且不裸调 altool · 3291.076291ms、SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退 · 16148.247875ms、SC-BUILD-BETA-09 缺团队与无工程前置报错不静默生成 · 2849.139708ms、SC-BUILD-BP-01 能力预检失败指引首屏 · 2723.819875ms、SC-WN-01 Markdown 小节转换为纯文本写入 ASC · 2290.206ms、SC-BUILD-BETA-01 内测页签布局与 What 移除 · 2485.4815ms、SC-BUILD-BRH-01 分支浏览注册 master 行 · 2088.179958ms、页面提交发布文档时只包含引用的本地图片 · 3191.808708ms、页面提交区分仅图片变化与全部无变化 · 4697.054583ms、SC-BUILD-DE-01 提示词预览默认折叠无旧文案 · 2283.767667ms、SC-BUILD-DE-03 校对入口与建议栏保留 · 2475.141833ms、SC-BUILD-DOC-PROMPT-01 总结提示词关联范围精简 · 2345.555333ms、总结提示词在大型计划下保持精简且空范围不编造条目 · 2323.713125ms、Agent 文档任务按任务类型携带关联范围 · 2233.244792ms、SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退 · 4128.92225ms、Agent 领取三类文档任务时提示词使用发行版本号 · 3853.099833ms、SC-BUILD-DOC-PROMPT-03 翻译提示词不带单号 · 3626.982167ms、SC-BUILD-DOC-PROMPT-04 翻译链接文本保持基准 · 2775.861875ms、多语言自定义文档翻译提示词按文件派发 · 5845.7105ms、SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对 · 3183.975625ms、SC-BUILD-DOC-PROMPT-06 图片改写措辞消歧 · 2666.852667ms、SC-BUILD-DOC-PROMPT-07 多语言切换行进三提示词 · 2448.946125ms、SC-BUILD-DOC-PROMPT-08 单语言免切换行 · 2333.495792ms、不同语言顺序的总结和校对提示覆盖页面与 Agent · 30559.065375ms、SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约 · 2003.833708ms、实际中英文发布文档在审查页展示正确图片和链接 · 5399.410125ms、SC-BUILD-DOC-04 文档二次编辑保存持久化 · 2187.071042ms、SC-BUILD-DOC-07 Markdown预览与PlantUML降级 · 2039.528708ms、SC-BUILD-DOC-08 语言集校验与持久化 · 2974.630333ms、SC-BUILD-DOC-11 五步操作条与审核门禁 · 3365.571667ms、SC-BUILD-DOC-12 自定义文档边界与展开冲突 · 2377.675292ms、SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵 · 7426.467834ms、SC-BUILD-DOC-15 缺失自定义文档与翻译进度 · 2047.173958ms、SC-BUILD-DOC-16 校对决断运行隔离与非终态 · 2891.281458ms、SC-BUILD-DOC-19 语言集单行操作条布局 · 2095.007458ms、SC-BUILD-EDIT-01 版本编辑回显与取消 · 3055.4685ms、SC-BUILD-EDIT-03 版本信息保存与刷新持久化 · 2554.0825ms、SC-BUILD-EDIT-10 概况布局精简与编辑让位 · 2022.621708ms、SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开 · 4395.73925ms、SC-GUIDE-02 总结提示词纳入教程写法与 README 互链 · 3043.014208ms、SC-GUIDE-03 审核门禁计入 GUIDE · 4452.260709ms、SC-GUIDE-04 翻译与校对提示词纳入 GUIDE · 7339.495125ms、SC-GUIDE-05 文档提交包含 GUIDE.md · 3512.03925ms、SC-GUIDE-06 GUIDE 保留名拒绝自定义文档 · 3469.376417ms、dependencies 引入 file: 依赖时合并被拒 · 3708.676792ms、替换正式版本后重试合并成功 · 2494.299459ms、SC-BUILD-LOG-01 分页失败保留与目标页重试 · 4779.210959ms、SC-BUILD-LOG-02 搜索模式与清除 · 2637.393458ms、SC-BUILD-LOG-03 切分支重置关键词与分页 · 2000.609708ms、页面合并版本后保存主分支提交快照 · 4975.556125ms、页面合并已在主分支的共享提交 · 2107.023042ms、合并页分析 Git 调用数不随未选祖先数量增加 · 2324.962917ms、SC-BUILD-PUBLISH-01 检查与明确确认分离 · 3496.782584ms、SC-BUILD-RESTORE-01 首次读取失败后重试仍恢复分支页签 · 4112.382625ms、SC-BUILD-RICH-01 相对图片与失败占位 · 3130.666416ms、SC-BUILD-API-01 分支日志 ref 注入与参数归一 · 2101.36ms、SC-SKILL-01 检测并列出技能及配套文档 · 4321.648541ms、SC-SKILL-02 技能核对提示词与启动门禁 · 7100.147ms、SC-SKILL-03 核对回执与清单展示 · 6475.844459ms、SC-SKILL-04 人工确认与决断持久化 · 5076.845458ms、SC-SKILL-05 文档合并前的技能核对门禁 · 9488.621791ms、SC-SKILL-06 文档合并时应用已接受的技能文档修改 · 4304.52975ms、SC-SKILL-07 原文已变化时暂停应用 · 3198.173ms、构建状态事件保存选中版本，刷新两次恢复 · 4813.051708ms、SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵 · 5879.047542ms、SC-BUILD-VC-01 五步页签名称顺序与外层导航 · 3250.351625ms、SC-BUILD-FLOW-01 候选资格与全选全不选 · 4710.187916ms、SC-BUILD-FLOW-03 创建版本与刷新 · 2002.260542ms、SC-BUILD-FLOW-10 合并确认与失败后重试 · 2219.4525ms、SC-BUILD-FLOW-13 轮询随进出收敛 · 8937.197916ms、SC-BUILD-FLOW-14 删除资格与失效旧快照 · 2316.926917ms、SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布 · 4091.677125ms、SC-03 同版本重跑仍失败不重复提 Bug 只追加记录 · 2035.741958ms、SC-07 没有 package.json 的项目跳过全量测试并注明 · 2386.312916ms、SC-NPM-01 二次确认才提交到仓库 · 3974.930375ms、SC-01 发布按顺序推送 main 和 dev 后才置为已发布 · 4383.910416ms、SC-06 结果不明且远端没有时重新推送 · 2337.809834ms、SC-07 结果不明且远端查不到时失败待核对 · 2367.677958ms、SC-VP-01 本地项目检查显示版本且不改文件 · 3754.152084ms、SC-VP-02 取消确认不改文件不打包 · 2529.700375ms、SC-PK-01 命令目录不再列出已删除的pack · 4953.246667ms、SC-CMD-01 命令目录搜索与清除 · 5934.110083ms、SC-CMD-03 执行输出与最近记录刷新恢复 · 3673.412916ms、SC-CMD-07 最近去重与失败不入最近 · 2663.459791ms、SC-CMD-08 损坏最近记录容错 · 2479.983292ms、SC-CMD-11 存储不可用会话可用刷新不恢复 · 4157.997667ms、SC-CMD-12 默认空态参数归属与历史回看 · 4268.133208ms、SC-CMD-13 初始化必填与运行资格矩阵 · 2349.431292ms、W1a index.html 引入顺序 i18n.js 在 app.js 之前 · 2488.807708ms、SC-PROJECT-15 初始化落盘分支与首单 · 4202.271208ms、SC-PROJECT-16 Git工作流幂等与真实提交索引 · 2727.003083ms、SC-PROJECT-24 提交索引轮询联动与签名剪枝 · 2927.803208ms、SC-PROJECT-01 路径校验与初始化预检 · 2978.981084ms、SC-PROJECT-05 隐藏模块旧深链回落需求 · 2371.398458ms、SC-PROJECT-22 启动优先级与失效快照恢复矩阵 · 2680.771958ms、页面可创建携带大截图的需求 · 4221.729167ms、页面截图总量超限后可修改草稿重试 · 9694.499583ms、页面描述超限后可修改草稿重试 · 6165.198791ms、SC-01 待测试档需求卡片不再出现提交号（多条关联提交） · 5653.190416ms、SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交） · 3907.116834ms、SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号 · 7672.089291ms、SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」 · 3656.223833ms、SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号 · 6623.694917ms、SC-01 覆盖率统计只计登记用例 · 3053.185667ms、SC-BUG-32-01 弹层只列本分类有变更文件的提交 · 5510.584958ms、SC-BUG-32-02 超过一笔提交时标明排序方向 · 4222.985708ms、SC-01 复制内容包含条目信息、未覆盖行说明与清单 · 3251.471584ms、SC-01 有未覆盖行时块头按钮成组靠右 · 3029.962208ms、SC-01 覆盖率报告不再带执行日期 · 3332.952958ms、SC-03 跨日重复生成内容不变且不再重新留痕 · 2341.1325ms、SC-REQ-TRACE-01 创建留痕提交范围与徽标 · 3684.438875ms、SC-01 打开详情无查询，展开关联提交 · 5225.533834ms、SC-REQ-COPY-02 详情复制失败后保留图标并重试 · 2679.673083ms、SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示 · 2412.7145ms、SC-01 测试详情的复制是标题行图标并与关闭同行 · 4891.742583ms、SC-02 切换文件后标题行复制随当前文件变化 · 4890.038792ms、SC-03 配置与文档详情的复制同样在标题行 · 3426.208792ms、SC-04 空分类的标题行不显示复制 · 3093.011333ms、SC-05 标题行复制失败保留原剪贴板且可重试 · 3397.702041ms、SC-06 标题行复制提示随界面语言切换 · 3824.546584ms、SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口 · 5012.45125ms、SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示 · 3901.951875ms、SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口 · 2997.83875ms、SC-BUG-005-04 弹层只列当前分类下有文件的提交 · 3540.88975ms、SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层 · 3657.638125ms、SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成 · 3528.886833ms、SC-REQ-TABSROW-01 页签行收进单号行 · 2149.550625ms、SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵 · 2829.363291ms、SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态 · 2459.470625ms、SC-08 看板删除的确认说明与结果提示列出同步删除的文件 · 2138.851458ms、SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息 · 5918.254708ms、SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表 · 3612.768667ms、SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖 · 4494.727791ms、SC-01 需求说明只高亮待确认小节 · 2065.286916ms、SC-PER-COMMIT-01 保留临时测试及分析与混合提交 · 2660.188875ms、SC-01 基线可用时测试行显示文件数与登记用例总数 · 4249.97375ms、SC-03 无登记用例总数时测试行省略用例段 · 3622.14325ms、SC-01 摘要区不再重复提供代码检视按钮 · 3081.042959ms、SC-02 测试行描述与其他三行同模板 · 2863.083ms、SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染 · 2015.7065ms、SC-CASES-TAB-07 覆盖率报告按源码文件归属真实规则模块 · 3010.795208ms、SC-CASES-TAB-08 本单范围不限提交条数并按净新增代码行计算 · 2820.533083ms、SC-CASES-TAB-09 大文件净新增行精确计算 · 3040.372084ms、SC-REQ-ROW-01 行内按钮顺序与信息区无复制 · 2303.615583ms、SC-REQ-ROW-04 在需求和 Bug 详情顶部使用列表同款图标 · 2428.877333ms、SC-REQ-AIBLK-01 概况五态独立反馈 · 3419.478333ms、SC-REQ-AIBLK-03 blocker 侧栏五态与重试 · 6828.212792ms、SC-REQ-AIBLK-04 逐项作答、草稿与取消保留 · 2108.124458ms、SC-REQ-AIBLK-06 分阶段失败重试与忙态防重复 · 10634.955959ms、SC-REQ-AIBLK-07 确认成功态与计数口径 · 4152.575375ms、SC-DEMO-TAB-01/02 页签按演示文件显隐且紧邻说明 · 2282.921459ms、SC-DEMO-TAB-07 条目切换内容隔离与往返 · 2046.454ms、COV-DEMO-TAB-01 页签函数矩阵、迟到回调隔离与失败形态 · 4047.594875ms、SC-REQ-DEMO-01 浏览只读与编辑拖拽 · 2224.68225ms、SC-REQ-DEMO-02 钳制与保存刷新恢复 · 2575.168209ms、SC-REQ-DEMO-03 模拟保存失败不谎报 · 3820.626ms、SC-REQ-DEMO-04 场景切换与未保存保持 · 3742.735125ms、SC-REQ-ASSOC-01 待测试报告元信息与无提交标记 · 2161.838084ms、SC-REQ-BATCH-01 全选全不选和选择不打开详情 · 2395.628042ms、SC-REQ-CREATE-01 新建面板打开取消与重开 · 2774.498083ms、SC-REQ-CREATE-05 切换类型创建独立 Bug · 2082.224625ms、SC-REQ-CREATE-15 创建迟到隔离新项目草稿 · 2364.127791ms、SC-REQ-DETAIL-01 详情打开高亮与关闭 · 2050.733833ms、SC-REQ-DETAIL-07 刷新恢复筛选搜索详情与文档 · 3232.252458ms、SC-REQ-DOC-04 演示链接完整形态矩阵 · 2480.288208ms、SC-REQ-EDIT-01 编辑初始值与取消 · 2940.001459ms、SC-REQ-HOLD-01 人工决策聚合卡与时间线 · 2599.345834ms、SC-REQ-HOLD-11 旧项目清单迟到隔离 · 3525.826958ms、SC-REQ-LIFE-01 创建需求完整持久化与留痕 · 4786.390209ms、SC-REQ-LIFE-02 创建并接受及计划刷新 · 2707.98275ms、SC-REQ-LIFE-03 驳回再接受与计划重入完整历史 · 3620.42125ms、SC-REQ-LIST-01 已初始化的空列表 · 2467.706209ms、SC-REQ-SEARCH-01 新搜索胜过迟到旧响应 · 2144.729875ms、SC-REQ-ROBUST-01 首次看板读取失败与重载恢复 · 2084.442667ms、SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更 · 2485.48675ms、SC-REQ-RICH-02 Mermaid真实渲染与缓存重开 · 3489.299584ms、SC-REQ-TAB-01 旧测试用例页签快照恢复 · 3210.014042ms、SC-REQ-TASK-01 AI 快捷入口资格和完善徽标跳转 · 2700.546625ms、SC-REQ-FLOW-01 卡片接受与撤销 · 3207.022625ms、SC-01 详情页不再出现批量执行设置 · 3027.70475ms、SC-SEARCH-01 单号片段跨类型命中大小写不敏感 · 2487.089583ms、SC-01 现有报告在详情直接可读 · 2249.91775ms、用例外代码判定护栏保留文件归类和计数 · 5128.632042ms、SC-01 右栏直接显示代码差异 · 3372.45ms、SC-02 测试差异把同处旧行和新行放在一起 · 2921.946958ms、SC-03 配置差异沿用同一种文件内顺序 · 2763.660875ms、SC-04 复制结果保留区域标题提示和差异顺序 · 3035.431583ms、SC-05 新增删除和长差异在独立代码区展示 · 2931.790291ms、SC-01 分析阶段测试文件开发后修改归修改 · 4992.846625ms、SC-02 分析阶段文件开发未改不计开发净变化 · 2651.069583ms、SC-03 关联范围总用例包含开发未改用例 · 2701.536542ms、SC-05 开发增删用例计入净变化且删除不计总数 · 2947.993917ms、SC-06 开发改后还原不计净变化 · 2855.427209ms、SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 · 4669.576458ms、SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数 · 3584.676583ms、SC-BUG-05-03 左栏按提交时间线列出有文件的提交 · 2697.33075ms、SC-30 有工作区时才出现切换按钮，可以切换并切回 · 2183.917917ms、SC-01 复验进行期间 /api/health 立即返回且任务显示 lint 阶段 · 4020.292625ms、SC-04 进行中提示条显示阶段并在刷新后保持、阶段推进随之更新 · 5277.740625ms、SC-06 进行中重复请求返回已在进行中且不启动第二次复验 · 2580.457416ms、SC-08 失败结论与步骤记录文件口径与同步版一致 · 2749.197167ms、SC-09 全部通过时收口待处理关闭且结论与同步版一致 · 4811.747416ms、SC-11 复验进行中 dev 前进时结果作废 · 2704.055542ms、SC-12 复验进行中服务重启不记通过且条目仍可复验 · 3758.715125ms、SC-13 中断后再次复验可完整走完 · 4345.903375ms、SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口 · 5877.697625ms、SC-SETTING-19 操作 toast 轮询重翻幂等不叠字 · 5085.256208ms、SC-SETTING-20 toast 中英往返与 en 重翻幂等 · 2384.842375ms、SC-15 排序菜单展开时自动刷新不重建入口 · 2776.812166ms、SC-SITE-01 窄窗口顶栏降级 · 2478.240209ms、SC-SITE-11 模块导航结构与 CI 无残留 · 2344.515959ms、SC-SITE-POLL-03 离线降级与自动恢复 · 5210.560875ms、testBoardPollSkipsWhileListRequestInFlight · 22405.492875ms、testBoardPollResumesNormalRhythmAfterSlowPeriod · 18937.931542ms、SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者 · 2296.284625ms、SC-04 关联用例未通过时面板归类不再显示原因未知 · 2531.683ms、SC-CONFIRM-COPY-01 分析面板复制背景与问题全文 · 2878.911459ms、SC-CONFIRM-DIFF-01 Git差异完整页面矩阵 · 4397.04125ms、SC-LK-01 权限形态归类与如实失败 · 5230.930042ms、SC-LK-03 确认并继续自动清理残留锁后补交成功 · 2561.885042ms、SC-LK-04 活动git进程持锁时不清理不误删 · 2398.987416ms、SC-LK-05 进程探测不可用时保守按瞬时且不清理 · 2296.65075ms、SC-LK-06 清理后重试权限失败仍留痕 · 2442.480166ms、SC-LK-08 查看后出现活动git进程时不清理 · 2417.068ms、SC-LK-09 重新核验不清理残留锁 · 2408.894542ms、SC-CF-01 重新核验只运行本单涉及用例 · 3405.002583ms、SC-CF-03 无涉及用例时跳过测试复验 · 2304.303875ms、SC-CF-04 涉及用例失败仍拦截确认 · 2446.241042ms、SC-B4-01 一次确认闭环且补交真实入库 · 2899.076417ms、SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文 · 3754.501166ms、SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文 · 8468.407416ms、SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文 · 4567.386458ms、SC-CONFIRM-14 关闭后迟到成功不发布 · 2399.5865ms、SC-CONFIRM-20 分析答复归一完整矩阵 · 2386.842041ms、SC-CONFIRM-21 关闭停止观察与默认终态返回 · 4643.728333ms、SC-B8-10 新版TAP字段归属排除预期红灯 · 2668.697917ms、SC-CRONFOOT-01 空列表时底部说明写清全量测试与覆盖率耗时统计 · 4180.02025ms、SC-CRONFOOT-02 切换英文后底部说明同步更新 · 2447.883625ms、SC-CRONFOOT-03 空状态提示写清覆盖率与耗时统计 · 2696.734333ms、SC-CRONFOOT-04 切换英文后空状态提示整段显示英文 · 2747.418875ms、SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件 · 4037.164916ms、SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新 · 2450.254917ms、SC-MD-01 手工认领在途时到点延后并留痕 · 5188.509834ms、SC-MD-05 定时测试运行中收口不合回结束后自动补做 · 3926.1ms、SC-MD-02 上报收尾后定时任务可启动 · 6424.687875ms、SC-MD-03 交回分析后定时任务可启动 · 6325.301375ms、SC-MD-04 会话中断认领锁过期后定时任务可启动 · 9529.099916ms、SC-CR-15 重跑期间终止后丢弃迟到结果 · 2383.981375ms、SC-MR-01 空闲时立即运行直接提交并落账 · 3241.024917ms、SC-MR-03 停用任务立即运行后保持停用 · 2839.440334ms、SC-MR-04 手动运行失败后复用重跑流程 · 2782.864625ms、SC-MR-05 手动运行可人工终止 · 3129.02475ms、SC-MR-06 已有定时测试运行时拒绝并提示原因 · 2879.768375ms、SC-MR-07 AI任务在途时拒绝并写在途来源 · 2361.146792ms、SC-CR-02 在途时按小时延后留痕解除后触发 · 16806.727375ms、SC-CR-07 运行中人工终止后等待任务可开始 · 2611.27125ms、SC-CR-11 账本超出保留上限时裁最旧并留痕 · 17313.899334ms、SC-CT-05 到点被延后时的任务行 · 9812.930375ms、SC-TP-01 定时测试运行期间AI面板的提示 · 4427.095458ms、SC-CT-01 定时任务页签创建任务并持久化重启恢复 · 4100.403708ms、SC-CT-03 启停切换即时生效删除需二次确认 · 2817.313708ms、testServiceBlockageLoggedWhenEventLoopStalls · 3310.963959ms、SC-DISPATCH-16 当前执行停止取消与开关持久化 · 3048.973042ms、SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目 · 2695.895666ms、SC-DISPATCH-01 存量快照恢复与配置默认值 · 2119.295667ms、SC-DISPATCH-02 配置保存与零次重试持久化 · 2195.758125ms、testSyncCommandLoggedWithCommandDurationAndRequestId · 4539.158334ms、testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold · 3279.746916ms、C01 终止后点「开始」开出新一轮并清除终止标记 · 4501.446708ms、C02 清除标记后 refine next 能正常领取 · 3094.3615ms、C06 终止与再开都不影响在途运行交回执 · 3050.860792ms、SC-TASK-13 启动预览排除已认领与离开面板零确认读 · 5097.207042ms、SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度 · 2978.979541ms、SC-TR-02 未知类型文件跳过并说明且不判失败 · 2154.248083ms、SC-TASK-VERIFY-01 核验异步任务闭环 · 3195.698041ms、SC-TASK-VERIFY-02 运行中互斥与完成解除 · 3488.873833ms、SC-PROG-01 测试运行中卡片实时显示具体用例与计数 · 3537.636584ms、SC-PROG-02 测试失败后不重跑即可见失败用例与计数 · 2213.871625ms、SC-PROG-03 非用例输出不显示假用例且结论照常 · 4439.262875ms、SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变 · 2313.013ms、SC-40 运行记录显示工作区路径与状态 · 3404.969834ms、SC-41 「交回分析」的回执显示原因 · 2660.046041ms、SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回 · 4221.296542ms

### 失败形态归类（2026-12-04 分析在工作区逐类实跑核实）

269 条失败不是同一个原因，可归为三个家族（另有一项附带发现）。归类依据：账本 269 条明细的错误信息分布 + 各家族代表用例在本单工作区（dev 最新）实跑复现，抽样清单见复现步骤第 3 步。

- **家族一：批次机制移除后的存量用例与界面测试未同步（约 251 条）**。REQ-20261201-012 已把 AI 分析与 AI 开发改成实时 loop（`atb refine next` / `atb loop next` 直接领取，`refine create` / `batch create` / 暂停恢复入口全部移除并返回「批次机制已移除」错误），但大量旧用例仍按批次流程编写：直接调用 `refine create` / `batch create` 的（退出码 1 断言失败）、解析其 JSON 出参的（45 条「Unexpected end of JSON input」）、断言批次界面元素存在的（如点「开始」后期望 `#refinePause` 可见，而实时 loop 界面已无暂停按钮，Playwright 断言超时）。错误信息里的多行块在登记时被记为空消息「|-」，所以 215 条「空消息」失败大多也属本家族。
- **家族二：守卫钩子夹具依赖闭包过期（17 条）**。scripts/tests/lib/mock-agent.mjs 给钩子夹具只拷贝 `state-guard.mjs`、`lib/commit-store.mjs`、`lib/publish-flow.mjs` 三个模块，而 REQ-20261203-001 的提交 e0ba8f16 给 `commit-store.mjs` 新增了 `./task-settings.mjs`、`./core-base.mjs` 两个相对导入；守卫副本在临时插件根里加载失败（找不到模块），钩子以非 2 退出码收场，被宿主按「放行」处理。表现为两类：Write/Edit 未先读文件时工具自身抛「File has not been read yet…」（6 条）、补丁工具抛「apply_patch：找不到补丁上下文」（1 条）、以及拦截断言直接失败如「裸提交应被拦截 false !== true」（其余约 10 条）。受影响文件：hooks.test.mjs、codex.test.mjs、lite-ai-agent-req-20261126-004、mock-agent-init-adapter-req-20261130-002。
- **家族三：npm test 脚本与质量基线冲突（1 条）**。REQ-20261203-003 的提交 f4de343d 把 `--experimental-test-coverage` 同时加进了 `test` 与 `test:coverage` 两个脚本，而仓库质量基线（AGENTS.md）与既有护栏用例（scripts/tests/config/package.test.mjs）要求 `npm test` 不含覆盖率参数、覆盖率只经 `npm run test:coverage` 按需采集。
- **附带发现（待确认，不在 269 条之内）**：失败重跑机制在定时运行现场从未取得过结果。本次与 2026-12-01、12-02 两次定时运行一致：两轮重跑全部「未取得结果」、无一条转绿（runtime/cron/runs.json 可核）；而以同一条命令（`node --test --test-name-pattern '^<用例名>$' <失败文件>`）在主仓手工执行可正常取得 TAP 结论（分析已实测）。该机制属 REQ-20261203-003 引入的 SPEC-10 重跑，现场失效原因需在定时运行环境里定位。

引入来源：REQ-20261201-012（家族一，提交 26c602fe 移除批次机制时未同步存量用例与界面测试）、REQ-20261203-001（家族二，提交 e0ba8f16 扩大守卫依赖闭包时未同步测试夹具拷贝清单）、REQ-20261203-003（家族三，提交 f4de343d 改 test 脚本时与既有护栏冲突；附带发现的重跑问题同出此单，现场失效原因待定位）——三个单号均经 `atb list` 核验存在，提交号经 dev 分支 `git log -S` 定位。

**归类修订（2026-12-05 交回分析轮）**：开发轮实跑发现原归入家族一的 9 条另有成因，已重新归因（证据链与裁定见 design.md「残码与范围裁定」、用例处理见 test-cases.md）：

- **讨论引用 3 条**（SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48）：断言 REQ-20261201-005 已确认删除的讨论引用能力（右键「💬 讨论」菜单/讨论提示词）——app.js 菜单残骸调用已删动作函数，菜单永不出现。用例删除，残码清理。
- **上架目标 6 条**（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02）：REQ-20261201-005 整文件删除 `actions/release.mjs` 时带走了设置页上架目标分区共用的 `fetchPublishConfig` / `savePublishConfig` 两个桥接函数，而该能力本身仍在用（服务端 `/api/build-publish/config` 与构建模块六步页签/内测门禁完整保留）。用例与断言保留，恢复桥接后转绿。
- 家族一迁移主体相应由约 251 条修正为约 242 条。另 269 条之外、dev 基线即红的 SC-BATCH-COMMIT-01（AI 测试页签 REQ-20260908-024 晚于定时运行合入所致）经裁定纳入本单一并同步（页签集合断言加入「AI 测试」，守护意图不变）。

## 复现步骤

以下命令均在主仓（dev 分支，含 26c602fe / e0ba8f16 / f4de343d）可复现；本单工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 已逐条实跑确认。

1. 准备环境与数据：主仓 /Users/adichou/Documents/src/agent-team-board，dev 分支；无需业务前置数据。定时路径：任务模块「定时任务」页签的「每天自动化测试」任务到点触发（本次为 2026-12-04T01:30:00.000Z）；手工路径：在主仓直接执行 `npm test`。两者执行的都是 `node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"`，约 12 分钟跑完，退出码 1。
2. 从真实入口观察失败：定时路径查看运行记录（agent-team-board/runtime/cron/runs.json 中 runId cr-mx8b3peu-c03n，269 条失败明细、退出码 1、耗时 758297ms；自动登记本 Bug）；手工路径看 `npm test` 输出里的 `not ok` 用例与末尾 `# fail` 计数。
3. 逐家族快速复现（单文件秒级）：
   - 家族一（批次命令移除）：`node --test scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` → SC-01/SC-04/SC-08/SC-09 失败，错误信息含「批次机制已移除（REQ-20261201-012）」；`node --test --test-name-pattern "SC-06 批量开发的上报与回执都检查用例登记" scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` → 「创建开发批次应成功：✗ 批次机制已移除」；JSON 出参形态：refine-autocommit-bug-20261125-001 等 45 条报「Unexpected end of JSON input」（测试夹具对 `refine create --json` 的非 JSON 错误输出做 `JSON.parse`）；界面形态：`node --test --test-name-pattern "领取后未修改拒绝完成" scripts/tests/ui/tasks/refine-agent.test.mjs` → 点 `#refineCreate` 后 `#refinePause` 5 秒内不可见（实时 loop 界面已无暂停按钮）。
   - 家族二（守卫夹具失效）：`node --test --test-name-pattern "S1 Agent Write 直写条目状态文件被拦截" scripts/tests/bin/agent/hooks.test.mjs` → 失败于「File has not been read yet…」而非拦截断言；`node --test --test-name-pattern "S6 Agent Bash 流程外裸 git commit 被拦截" scripts/tests/bin/agent/hooks.test.mjs` → 「裸提交应被拦截 false !== true」；`node --test --test-name-pattern "Codex command hook 按配置执行守卫并拦截状态直写" scripts/tests/bin/agent/codex.test.mjs` → 「apply_patch：找不到补丁上下文」。共同机制：守卫副本缺 `task-settings.mjs` / `core-base.mjs` 模块，钩子加载失败按放行处理。
   - 家族三（覆盖率参数）：`node --test scripts/tests/config/package.test.mjs` → 「发布清单保留 ATB 命令入口与测试前置检查」失败，断言「递归模式必须带引号交给 Node…」，实际值 `node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"` 在 `--test` 与引号 glob 之间多了覆盖率参数。
4. 记录出现问题的位置及结果：三类失败全部可在 dev 最新代码稳定复现（非偶发）；重跑机制问题只能经 runs.json 的 rerun 字段观察（手工同命令可取得结果，现场失效原因待定位）。

## 期望行为

修复按「先恢复全量测试绿，再补防线」推进。先正常流程，后异常流程；每项预期含可观察的验收条件。EXPECTED 行为不变式：REQ-20261201-012 的实时 loop 语义、REQ-20260901-003 起的守卫拦截语义、AGENTS.md 的测试质量基线都不得因修复而削弱。

### EXPECT-01 批次机制移除后，存量用例与界面测试全部回到实时 loop 口径（约 242 条转绿）

范围：scripts/tests/bin/agent、scripts/tests/bin/tasks、scripts/tests/ui 下所有仍按批次流程编写或断言的用例（家族一清单见现象归类）。

- 正常流程：用例经 mock 终端调用现行命令（`refine next` / `loop next` / `loop check` / `run receipt` 等）或现行界面元素（「开始」→ 实时 loop 面板：在途子代理卡片、「终止本轮」、「启动新一轮」、提示词区），断言语义保持原单的验收意图不变——只迁移机制，不放宽断言；界面用例按现行面板元素改写后照常验证「点开始 → 提示词复制 → loop 运行态」链路。
- 异常流程：对已移除命令（`refine create` / `batch create` / `refine pause` 等）的负向用例改为断言现行错误反馈（「批次机制已移除」指引改用新命令），不得删除覆盖；无候选、终止后开新一轮等场景按现行口径保留。
- 验收条件：家族一所列文件在 `npm test` 中全部通过；`grep -rn "refine', 'create'\|'batch', 'create'" scripts/tests` 不再出现对已移除命令的成功断言（负向断言除外）；本 Bug 的 269 条失败明细中属家族一的条目在下次定时运行中不再出现。
- 待确认：部分 UI 用例（如 worktree-drawer、settings 系列）失败形态经抽样归入家族一，但尚未逐条实跑；开发迁移时按各文件实际失败逐条核对，如发现不属于本家族的失败在原单另立处理。

### EXPECT-02 守卫钩子夹具在副本内可完整加载并恢复拦截（17 条转绿）

范围：scripts/tests/lib/mock-agent.mjs 的钩子夹具模块拷贝清单与受影响守卫用例（hooks / codex / lite-ai-agent-req-20261126-004 / mock-agent-init-adapter-req-20261130-002）。

- 正常流程：夹具按拷贝清单把守卫及其全部传递相对依赖带入临时插件根，守卫副本加载成功；Agent 对 `runtime/status/**.json` 的 Write/Edit 直写、无认领锁的插件源码写入、流程外裸 git commit、人工专属状态命令按既有语义返回拦截（退出码 2 + 「已拦截」原因），放行类用例（有锁放行、只读放行、豁免发布文档）行为不变。
- 异常流程：守卫依赖后续再扩大时，夹具拷贝清单必须同步——本单新增一条防线用例：按夹具拷贝清单装配守卫副本并真实执行，断言副本可加载且对状态直写返回拦截退出码（登记见 test-cases.md SC-02）；依赖闭包不完整时该用例红灯，并给出缺失模块清单。
- 验收条件：家族二所列 17 条用例在 `npm test` 中全部通过（拦截与放行断言保持原样，不得为转绿放宽）；新增防线用例转绿。

### EXPECT-03 测试命令与质量基线一致（1 条转绿）

`npm test` 恢复为不含覆盖率参数的引号递归全量（`node --test "scripts/tests/**/*.test.mjs"`），对齐 AGENTS.md 质量基线；scripts/tests/config/package.test.mjs 的既有护栏断言一字不改。

与 REQ-20261203-003 已确认用例的衔接（2026-12-04 续跑定口径）：定时任务侧维持其已确认机制——全量命令保持 `npm test` 且只执行一次，覆盖率与耗时统计取自这一次输出，不另起第二遍采集。覆盖率参数从 `test` 脚本移除后，全量输出不再带覆盖率报告，运行按该单 SPEC-05 已确认行为如实记「本次未采集到分支覆盖率」且不告警；用例耗时统计解析 TAP `duration_ms`，不依赖覆盖率参数，照常采集与告警。该单已登记用例以 npm 替身驱动、不断言 `package.json` 脚本内容，参数移除不与其任何可执行用例冲突（复验：cron-coverage-duration-req-20261203-003 全 9 例在本工作区通过）。

与 BUG-20261204-001 的衔接（2026-12-05 接续轮补记）：该单合入 dev 时为兼容覆盖率参数，把 package.test.mjs 的护栏断言放宽为「允许 `--test` 后出现 Node 标志位」。本单已确认口径改为移除参数，护栏断言随之恢复原文——对齐 AGENTS.md「`npm test` 不含覆盖率参数」的质量基线，本工作区已按此落地并复验通过（7/7 绿）。两单守护意图一致（递归通配必须带引号交给 Node），兄弟单的放宽版随参数移除失去作用，这是按本单已确认口径收窄，不是断言弱化。

- 验收条件：`package.test.mjs` 全部通过；`npm test` 退出码只由用例成败决定，不以覆盖率失败；定时任务全量命令仍为唯一一次 `npm test`（REQ-20261203-003 SC-CV-01 口径），输出无覆盖率报告时摘要记「本次未采集到分支覆盖率」（其 SPEC-05 既有行为），耗时告警照常。
- 待确认（范围外建议，另立新单）：若人工希望定时运行仍带分支覆盖率，可在不违反基线护栏下另行安排——例如定时任务以 `npm test -- --experimental-test-coverage` 单次透传（`package.json` 的 `test` 脚本保持无参数，全量仍只跑一次、覆盖率仍取自该次输出）；属 REQ-20261203-003 采集装配的后续演进，本单不登记新规格。反向取舍（放宽基线让 `test` 脚本自带参数）如被选择，须同步修订 AGENTS.md 与 package.test.mjs 护栏并在发布文档说明——默认不采用。

### EXPECT-04 失败重跑「未取得结果」可诊断（附带发现，留痕口径）

SPEC-10 约定：对保留失败执行至多两轮重跑，复跑仍失败的更新错误信息、转绿的计入 passedOnRerun。现状是三次定时运行两轮全空，登记质量受损（269 条里可能混入复跑即绿的偶发失败）。

- 本单口径（诊断注记留痕，已随开发轮实现）：每轮重跑各组的启动失败、退出码、输出长度与首组输出摘要收敛成一行诊断，拼进「未取得结果」注记（scripts/lib/cron-tasks.mjs 的 f_runNodeTest / f_rerunDiagnose），让「未取得结果」从一句无从下手的状态变成可定位的差异线索（启动失败 / 非 0 退出 / 空输出）；「未取得结果时相关用例按仍失败处理」的既有保守口径不变。
- 正常流程：定时运行内重跑每条保留失败能取得 TAP 结论；仍失败者错误信息更新为复跑现场，转绿者移出保留清单并在运行记录留痕。
- 异常流程：重跑子进程失败时留带诊断的「未取得结果」注记；连续全量未取得结果应被视为机制故障而非数据正常——根因（为何定时现场两轮全空，而分析已实测同一命令手工执行可取得 TAP 结论）需下次定时运行据注记实证，仓库内测试无法稳定复现现场差异，记为未覆盖。
- 验收条件：仓库内验收=注记留痕随本单落地（重跑「未取得结果」注记含诊断段）；现场验收（待下次定时运行实证）=下次运行 rerun 注记给出可定位的诊断信息，供人工据此判断根因与后续修复安排。
- 待确认：本单只承诺注记留痕；「两轮全部未取得结果」的根因是否消除需下次定时运行实证——若注记指向代码缺陷，由人工决定是否另立新单修复，不在本单追加规格。

### EXPECT-05 REQ-20261201-005 删除作业残码：讨论引用菜单清理、上架目标桥接恢复（2026-12-05 交回分析轮新增）

范围：app.js 讨论引用右键菜单残骸链路、settings.mjs 对已删 release 域的两处悬空调用、style.css 菜单样式、3 条断言已删能力的用例删除、SC-BATCH-COMMIT-01 页签集合同步。成因与证据链见 design.md「残码与范围裁定」。

- 正常流程（上架目标桥接恢复）：设置页「上架目标」分区读取显示当前项目目标、缺 ASC 凭据时提示；选择目标保存后真实写入 `/api/build-publish/config`（恰好一次请求）、刷新维持、版本计划页签随目标即时切换——SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02 六条既有用例断言一字不改、修复后全部转绿。
- 正常流程（讨论引用残码清理）：条目/文档抽屉正常浏览、页内复制等既有功能不受影响；文档区右键恢复浏览器原生菜单；块标注机制（待计划装饰 doc-pending）照常工作。
- 异常流程：上架目标读取失败时分区显示错误并提供「重新读取」，恢复后可用（SC-SETTING-05 既有断言）；保存失败保留原值与错误反馈（SC-SETTING-17/18 既有断言）。
- 验收条件：`grep -rn "docSelLines\|docContextAvailable\|copyDocumentReference\|ATBActions\.release" scripts/web/` 无悬空引用（`ATBActions.release` 应为 0 处命中）；页面上不存在 `doc-ctx-menu` 元素与「💬 讨论」菜单项；SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48 三条用例从测试文件删除；6 条上架目标用例与 SC-BATCH-COMMIT-01 在 `npm test` 中通过；`parseDocBlocks` / `docBlockMatches` / doc-pending 相关断言（既有用例）不减弱。

### 界面设计（涉及界面时）

家族一涉及完善/开发任务面板的界面回归：实时 loop 形态已经是现行实现（REQ-20261201-012），修复不做界面改版，只要求界面测试与面板实际形态一致。为便于评审对照，本条目提供可交互演示，展示修复后用例应当断言的面板形态与各状态。

- 布局与信息层级：任务抽屉「AI 分析 loop」页签，自上而下为：状态行（状态 chip + 子代理模式 + 创建时间）→ 提示横幅区（人工终止警示 / 暂停已移除后不再出现暂停类横幅）→ 候选队列（待完善条目列表，终态显示收尾说明）→ 在途子代理卡片（单号、会话、开始时间、已用时，并行上限 3）→ 摘要网格（最近回执、最后活动）→ 操作行（运行中「终止本轮」红色按钮；终态「启动新一轮」主按钮）→ 主调度提示词区（「重新复制」按钮 + 只读 pre）。
- 控件与交互：开始/启动新一轮复制主调度提示词并开启本轮（复制成功不等于执行中，登记运行后才算执行中）；终止本轮需二次确认，终止后在途子代理需在对应会话人工停止；暂停/恢复入口不再存在（服务器对 pause 类请求返回「批次机制已移除」说明）。
- 状态覆盖：候选空态（「暂无可完善候选：已接受条目均已完善」）、运行中（在途卡片 + 统计行）、已终止（警示横幅 + 启动新一轮）、复制失败（保留按钮可重试）。异常反馈与恢复见演示内四个场景切换。
- 样式沿用项目现有风格：按钮 btn/btn primary/btn danger、notice ok/warn/info、chip 状态色、muted small 辅助文字。

## 验收说明

结论先行：本单登记的 269 条失败已全部修复，并经 2026-12-05 与 2026-12-06 两次定时全量测试现场证实——269 清单零复现。12-06 运行剩下的 5 条失败全部不在 269 清单内，本轮分析逐条实跑并用 git bisect 定位后确认由 12-06/12-07 合入 dev 的其他需求引入，不属本单范围（裁定见下）。

### 验收口径与现场实证

- EXPECT-01（批次机制迁移约 242 条）、EXPECT-02（守卫夹具 17 条）、EXPECT-03（测试命令基线 1 条）、EXPECT-05（残码清理与桥接恢复 9 条 + 269 条之外的 SC-BATCH-COMMIT-01）：2026-12-05T14:30Z 定时运行（cr-mxaieyw7-dc9i，本单修复合回 dev 之后触发）保留失败从 269 条降到 1 条；唯一失败 SC-SITE-I18N-01 不在 269 清单（REQ-20261204-001 引入的词典同值撞车，已由 BUG-20261205-005 修复合入 dev）——269 清单现场零复现，验收通过。
- EXPECT-04（失败重跑「未取得结果」可诊断）：诊断注记随本单落地后，12-05 与 12-06 两次运行的两轮重跑都真实取得了结论，且各有一条偶发失败复跑转绿并留痕（runs.json 的 rerun.passedOnRerun 字段可核，两轮均为「8.8 AI 测试分区文案中英文同步」）——此前连续三次运行「两轮全空、零转绿」的现象消失，仓库内留痕验收与现场验收均通过。
- 开发侧验证（明细见 test-report.md 与 design.md 实施记录）：bin/agent 203/203、bin/tasks 132/132、package 护栏 7/7、lint 0 错 0 警；本单新增防线用例及 AI 测试补充 7 例全绿。

### EXPECT-06 SC-03 用例不再继承启动环境里的端口变量（2026-12-09 并入本单）

**先更正一处旧结论。** 上文「12-06 运行剩余 5 条失败的归属裁定」把 SC-03 beta 模式缺省端口 7777 记为「单跑通过、现场失败未复现、怀疑全量并发竞态」，并裁定不并入本单。2026-12-09 查明：和并发无关，是这条用例自身有缺陷；经用户决定，改为并入本单修复。

**原因。** 这条用例在 `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`，它要验的是“不带端口参数时两种启动方式各自的缺省端口”。但它构造子进程环境时，把测试进程自己的环境变量原样带了进去，包括 `ATB_PORT`。而 `serve` 选端口的顺序是：显式参数 → 环境变量 `ATB_PORT` → 按模式取缺省值。于是只要测试是被一个带 `ATB_PORT` 的进程拉起来的，用例观测到的就不是缺省端口，而是继承来的那个值。

定时任务正好是这种情况：它由看板服务拉起，继承了服务进程的环境。beta 看板在 7777，定时任务和它里面的测试就都带着 `ATB_PORT=7777`。

**证据（2026-12-09 实跑，同一条用例）。**

| 启动测试时的环境 | 结果 | 报错 |
| ---- | ---- | ---- |
| 不带 `ATB_PORT` | 通过 | — |
| `ATB_PORT=7777`（当前 beta 看板拉起定时任务的环境） | 失败 | 命令启动（默认模式）缺省端口应保持 8888，实际 7777 |
| `ATB_PORT=8888` | 失败 | 源码启动（beta 模式）缺省端口应为 7777，实际 8888 |

第二行与 12-09 这轮定时运行（cr-mxfe61sy-se4r）的报错逐字一致；第三行与 12-06 那轮（cr-mxch5gpp-of65）的报错逐字一致。两轮失败方向相反，是同一个原因：继承到的值不同。

正在运行的看板进程环境核实为 `ATB_PORT=7777`、`ATB_MODE=beta`。

**预期行为。**

- EXPECT-06a：这条用例在带任意 `ATB_PORT` 的环境里执行，结果和不带时一致——通过。
- EXPECT-06b：用例显式传入端口参数时（`f_betaServe` / `f_defaultServe` 的第三个参数不为空），该端口照常生效；只有“不传端口”的场景才忽略环境里的 `ATB_PORT`。
- EXPECT-06c：由 beta 看板拉起的定时任务里，这条用例不再失败。
- EXPECT-06d：业务代码不改。`serve` “环境变量 `ATB_PORT` 优先于缺省值”是既有行为（REQ-20260908-004），保持不动。

**修法（待开发轮落实）。** 在用例的两个辅助函数里，不传端口时从子进程环境中剔除 `ATB_PORT`（以及 `ATB_MODE`，避免模式也被环境带偏）。只改测试代码。

**用例登记（2026-12-09 分析轮）。** 上述预期已登记为防线用例 SC-BUG-20261204-005-01（`scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` → `testDefaultPortIgnoresInheritedAtbPortEnv`，引用块见 test-cases.md）：在测试进程环境先后注入 `ATB_PORT=7777` / `8888`，断言两种启动方式不带端口时缺省端口不受影响（beta 7777 / default 8888），收尾恢复环境原值；登记时真实红灯（断言「注入 ATB_PORT=7777 时命令启动（默认模式）缺省端口应保持 8888，实际 7777」，与定时现场同型）。开发轮落实修法后该用例与 SC-03 一并转绿（该文件 8/8 绿）。单条复现命令：`ATB_PORT=7777 ATB_MODE=beta node --test --test-name-pattern "SC-03 beta" scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`。

### 12-06 运行剩余 5 条失败的归属裁定（不并入本单）

2026-12-06T23:30Z 运行（cr-mxch5gpp-of65）保留 5 条失败，全部不在 269 清单、全部不在本单改动文件内。本轮分析在条目工作区与主仓 dev 实测复跑，并对两处稳定失败逐条 git bisect 定位引入提交：

| 失败用例 | 引入提交（git bisect 实测定位） | 归属 | 2026-12-07 复验 |
| --- | --- | --- | --- |
| analysis-test-result-req-20261124-007 SC-01/SC-02/SC-03（3 条，点「已接受」筛选档 30 秒超时） | c593c764（REQ-20261206-002「ATB 支持 beta 模式」feat 提交） | REQ-20261206-002 引入的回归 | 最新 dev（33185eb8）仍稳定红 |
| SC-BUG-004-08 语言按钮连点两下停在中文（site-i18n-bug-20261205-004） | 8e7677f1（REQ-20261126-002「默认模式下给用户提供需求/bug 反馈渠道」feat 提交） | REQ-20261126-002 引入的回归 | 最新 dev（33185eb8）仍稳定红 |
| SC-03 beta 模式缺省端口 7777（serve-beta-mode-req-20261206-002） | 未复现——该用例是 REQ-20261206-002 自己的验收用例，当前 dev 单跑通过（约 10 秒） | REQ-20261206-002 自身（全量并发环境下的竞态嫌疑，属推断） | 单跑绿 |

裁定：这 5 条不并入本单。理由：① 都不在 269 清单（本单登记范围）；② 引入提交都晚于本单修复合回（773f78ea，12-05），与本单改动文件零交集；③ design.md「风险与边界」既有口径——「若仍出失败按新增明细归因，不并入本单」。回归的修复安排（原单回修或另立 Bug）由人工决定；如另立新单，定时任务会自动登记。

### 未覆盖与待人工核验

- SC-03 beta 端口：~~单跑未复现 12-06 运行现场的失败，「全量并发竞态」是推断不是实证，待该单收口核验或下次定时运行确认。~~ **2026-12-09 更正：已查明并复现，与并发无关，是用例继承环境里的 `ATB_PORT`，改为并入本单，见 EXPECT-06。**
- 12-06 运行时点之后 dev 仍在前进（REQ-20261126-002 于 12-07 20:05 又合入一轮开发）：两处回归是否被其后续提交顺带修复，需下次定时运行或人工复验后更新本节。

## 界面展示

可交互演示：[./ui-demo.html](./ui-demo.html)（单文件、内联 CSS/JS、无外网依赖；打开后可切换「候选空态 / 运行中 / 已终止 / 复制失败」四个场景，演示 AI 分析实时 loop 面板应有的元素与交互——候选空态提示、「开始 / 启动新一轮」、在途子代理卡片与并行上限、终止本轮二次确认、复制失败保留按钮可重试、主调度提示词区，供界面用例迁移时对照）。界面以仓库 scripts/web/app.js 现行实现为准，演示不替代实现；暂停 / 恢复批次入口在实时 loop 口径下不存在，界面用例不得再断言这些元素。

## 追加失败记录 2026-12-06T23:43:45.766Z

- 运行：cr-mxch5gpp-of65 · 触发 2026-12-06T23:30:00.000Z · 结果摘要：npm test 失败（保留 5 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符），通过/失败总数未知；本次未采集到分支覆盖率；用例耗时告警：422 条用例超过 2 秒：SC-NPM-01 单包收录用户文件并排除开发文件 · 2288.603792ms、SC-NPM-03 发行包依赖不引用本机路径 · 2141.191333ms、S3 仍说明用途（一句话定位 + 长度合理） · 2100.852458ms、S4 正文与命令入口未受影响 · 2116.588917ms、SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令 · 2139.116042ms、SC-CLAUDE-01 发行包移除 Claude 专用写入守卫 · 3205.106042ms、SC-01 分发包内的 ATB 测试规范只有一份且位于主技能目录 · 2281.495417ms、SC-03 通用 Node 分析指引链接到测试规范的新位置 · 2021.974375ms、SC-03 beta 模式缺省端口 7777 · 10183.043959ms、健康检查持续失败时 serve 应明确提示端口已有监听 · 2586.047416ms、SC-1.2 全仓 lint 无错误无警告 · 456196.108834ms、SC-BATCH-COMMIT-03 已完成条目未提交徽标 · 2346.76325ms、页面启动后 Agent 可按回执提示修正缺失参数 · 3258.3845ms、SC-09 AI 开发面板不再提受依赖阻塞 · 2500.561958ms、SC-WS-01 存量旧规范副本在开出新轮时刷新为插件当前版本 · 2055.860583ms、SC-API-05 页面检测清单与空态 · 3148.695917ms、SC-API-07 差异回执与清单展示 · 3028.453583ms、SC-API-08 人工确认与决断持久化 · 2796.485292ms、SC-API-09 定稿加入发布文档与语言变体 · 2354.630583ms、SC-API-10 定稿后随文档合并入库 · 3432.807042ms、SC-API-14 中断后重试开新一轮且旧决断不带入 · 2587.625625ms、SC-API-15 全部拒绝时直接定稿 · 3212.744292ms、SC-BUILD-BETA-03 内测处理中禁止修复能力 · 2368.667166ms、内测查询兼容不同 ASC 凭据格式 · 3914.734167ms、SC-BUILD-BETA-05 凭据缺失前置报错且不裸调 altool · 3963.370459ms、SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退 · 16195.265375ms、SC-BUILD-BETA-09 缺团队与无工程前置报错不静默生成 · 2206.206458ms、SC-BUILD-BETA-11 构建临时目录卫生 · 6517.174541ms、SC-BUILD-BETA-01 内测页签布局与 What 移除 · 2159.923667ms、页面提交发布文档时只包含引用的本地图片 · 3690.843292ms、页面提交区分仅图片变化与全部无变化 · 4082.804916ms、SC-BUILD-DE-01 提示词预览默认折叠无旧文案 · 2076.398042ms、SC-BUILD-DE-03 校对入口与建议栏保留 · 2111.761ms、SC-BUILD-DOC-PROMPT-01 总结提示词关联范围精简 · 2985.507958ms、SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退 · 3449.068375ms、Agent 领取三类文档任务时提示词使用发行版本号 · 3735.935625ms、SC-BUILD-DOC-PROMPT-03 翻译提示词不带单号 · 2767.617459ms、SC-BUILD-DOC-PROMPT-04 翻译链接文本保持基准 · 2860.609666ms、多语言自定义文档翻译提示词按文件派发 · 5438.501042ms、SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对 · 2277.556875ms、SC-BUILD-DOC-PROMPT-06 图片改写措辞消歧 · 2459.424625ms、SC-BUILD-DOC-PROMPT-07 多语言切换行进三提示词 · 3050.012959ms、SC-BUILD-DOC-PROMPT-08 单语言免切换行 · 2892.46825ms、不同语言顺序的总结和校对提示覆盖页面与 Agent · 29889.518208ms、SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约 · 2397.285334ms、实际中英文发布文档在审查页展示正确图片和链接 · 4687.29975ms、SC-BUILD-DOC-04 文档二次编辑保存持久化 · 2095.421625ms、SC-BUILD-DOC-08 语言集校验与持久化 · 2936.048042ms、SC-BUILD-DOC-11 五步操作条与审核门禁 · 3022.78125ms、SC-BUILD-DOC-12 自定义文档边界与展开冲突 · 2536.962458ms、SC-BUILD-DOC-14 校对定位删除过期与已���用矩阵 · 7992.544667ms、SC-BUILD-DOC-16 校对决断运行隔离与非终态 · 3416.63825ms、SC-BUILD-EDIT-03 版本信息保存与刷新持久化 · 2091.13875ms、SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开 · 3432.055208ms、SC-GUIDE-02 总结提示词纳入教程写法与 README 互链 · 3510.437375ms、SC-GUIDE-03 审核门禁计入 GUIDE · 3756.023458ms、SC-GUIDE-04 翻译与校对提示词纳入 GUIDE · 6998.852292ms、SC-GUIDE-05 文档提交包含 GUIDE.md · 3109.075292ms、SC-GUIDE-06 GUIDE 保留名拒绝自定义文档 · 2861.60275ms、SC-GUIDE-09 审核缺口与计数刷新后保持 · 4027.410958ms、dependencies 引入 file: 依赖时合并被拒 · 2548.260542ms、替换正式版本后重试合并成功 · 2696.646833ms、SC-BUILD-LOG-01 分页失败保留与目标页重试 · 3609.643583ms、SC-BUILD-LOG-02 搜索模式与清除 · 2047.664375ms、SC-BUILD-LOG-03 切分支重置关键词与分页 · 2086.466208ms、页面合并版本后保存主分支提交快照 · 4398.495709ms、SC-BUILD-PUBLISH-01 检查与明确确认分离 · 2640.414834ms、SC-BUILD-RESTORE-01 首次读取失败后重试仍恢复分支页签 · 4818.133209ms、SC-BUILD-RICH-01 相对图片与失败占位 · 3338.527875ms、SC-BUILD-RICH-02 相对路径矩阵与占位双语 · 2250.7295ms、SC-BUILD-API-01 分支日志 ref 注入与参数归一 · 2579.094833ms、SC-SKILL-01 检测并列出技能及配套文档 · 4344.008458ms、SC-SKILL-02 技能核对提示词与启动门禁 · 7599.567417ms、SC-SKILL-03 核对回执与清单展示 · 5614.117541ms、SC-SKILL-04 人工确认与决断持久化 · 5035.85725ms、SC-SKILL-05 文档合并前的技能核对门禁 · 9556.38225ms、SC-SKILL-06 文档合并时应用已接受的技能文档修改 · 5031.448959ms、SC-SKILL-07 原文已变化时暂停应用 · 3579.295792ms、SC-SKILL-08 缺失原文或替换文字的回执被拒 · 3369.916375ms、SC-SKILL-09 中断门禁与重试新一轮不带入旧决断 · 5951.774875ms、SC-SKILL-10 原文片段出现多次时暂停应用 · 3604.758917ms、SC-SKILL-11 缺失类建议合并时按位置插入或追加 · 3508.8185ms、SC-SKILL-12 不在 dev 分支时合并被拦 · 3840.242375ms、构建状态事件保存选中版本，刷新两次恢复 · 4650.147666ms、SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵 · 5316.655708ms、SC-BUILD-VC-01 五步页签名称顺序与外层导航 · 3505.551334ms、SC-BUILD-FLOW-01 候选资格与全选全不选 · 4538.644958ms、SC-BUILD-FLOW-03 创建版本与刷新 · 2449.221583ms、SC-BUILD-FLOW-10 合并确认与失败后重试 · 2126.5275ms、SC-BUILD-FLOW-13 轮询随进出收敛 · 8426.983625ms、SC-BUILD-FLOW-14 删除资格与失效旧快照 · 2561.544ms、SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布 · 3285.7965ms、SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug · 2068.777541ms、SC-03 同版本重跑仍失败不重复提 Bug 只追加记录 · 2731.365292ms、SC-04 测试进行中显示进度、禁止重复触发且离开再返回可见 · 2444.196125ms、SC-18 失败用例恰好 5 个时逐个列全不加收尾 · 4247.10775ms、SC-21 失败用例名在标准输出时也能列出 · 2146.599667ms、SC-23 测试失败后重试通过则发布完成 · 2296.891583ms、SC-NPM-01 二次确认才提交到仓库 · 4595.697458ms、SC-NPM-03 仓库拒绝后保留已发布 · 2390.9955ms、SC-NPM-07 查询确认不存在后重试上传成功 · 2093.886833ms、SC-01 发布按顺序推送 main 和 dev 后才置为已发布 · 4485.558875ms、SC-02 远端 main 有新提交时拒绝推送并可重试 · 2457.21475ms、SC-03 推送 dev 失败后重试不重复推送 main · 2553.477583ms、SC-01 本地项目检查显示版本且不改文件 · 4748.755875ms、SC-32 锁文件被截断或末尾多逗号时回写快速失败不卡死 · 2540.145083ms、SC-24 构建号合法而 v 前缀与预发布前导零不合法 · 2362.397375ms、SC-PK-01 命令目录不再列出已删除的pack · 2707.719209ms、SC-CMD-01 命令目录搜索与清除 · 5766.975542ms、SC-CMD-03 执行输出与最近记录刷新恢复 · 2179.400334ms、SC-CMD-11 存储不可用会话可用刷新不恢复 · 3730.388958ms、SC-CMD-12 默认空态参数归属与历史回看 · 2804.704625ms、W1a index.html 引入顺序 i18n.js 在 app.js 之前 · 2688.242459ms、SC-PROJECT-15 初始化落盘分支与首单 · 3915.581708ms、SC-PROJECT-16 Git工作流幂等与真实提交索引 · 3225.944625ms、SC-PROJECT-24 提交索引轮询联动与签名剪枝 · 3067.392375ms、SC-PROJECT-01 路径校验与初始化预检 · 3023.887833ms、SC-01 最近一次成功上报覆盖旧摘要且重读不重跑 · 32856.749084ms、SC-02 未完成核验保留上轮结果 · 30475.847834ms、SC-03 无红灯声明显示未执行及原因 · 30668.62875ms、SC-04 无历史执行证据时展示空态 · 2074.270958ms、SC-01 AI 快捷入���按档图标化且读屏名称按档正确 · 2627.801083ms、页面可创建携带大截图的需求 · 4886.675208ms、页面截图总量超限后可修改草稿重试 · 10801.820625ms、页面描述超限后可修改草稿重试 · 5381.151042ms、SC-01 待测试档需求卡片不再出现提交号（多条关联提交） · 5499.531125ms、SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交） · 3596.517417ms、SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号 · 7484.377667ms、SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」 · 3383.578291ms、SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号 · 6433.145125ms、SC-01 覆盖率统计只计登记用例 · 2636.49325ms、SC-BUG-32-01 弹层只列本分类有变更文件的提交 · 5165.150416ms、SC-BUG-32-02 超过一笔提交时标明排序方向 · 3386.59225ms、SC-01 复制内容包含条目信息、未覆盖行说明与清单 · 2335.93625ms、SC-01 覆盖率报告不再带执行日期 · 2031.260958ms、SC-REQ-TRACE-01 创建留痕提交范围与徽标 · 2006.109584ms、SC-10 待接受卡片删除后条目与关联工作区一并删除 · 2315.710833ms、SC-01 打开详情无查询，展开关联提交 · 4623.7615ms、SC-01 测试详情的复制是标题行图标并与关闭同行 · 3950.2095ms、SC-02 切换文件后标题行复制随当前文件变化 · 3294.576375ms、SC-03 配置与文档详情的复制同样在标题行 · 3770.103791ms、SC-04 空分类的标题行不显示复制 · 3294.808208ms、SC-05 标题行复制失败保留原剪贴板且可重试 · 3238.705792ms、SC-06 标题行复制提示随界面语言切换 · 4023.080542ms、SC-07 配置与文档详情的说明行保持显示 · 3544.43975ms、SC-08 切换测试文件后代码差异说明行保持隐藏 · 3712.138458ms、SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口 · 3755.993042ms、SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示 · 2924.291875ms、SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口 · 3330.327667ms、SC-BUG-005-04 弹层只列当前分类下有文件的提交 · 3502.101083ms、SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层 · 3435.087625ms、SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新 · 3555.938125ms、SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成 · 3281.970334ms、SC-07 不选文字右键按落点块取行范围且不带原文 · 2021.069459ms、SC-REQ-TABSROW-01 页签行收进单号行 · 2137.562375ms、SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵 · 2077.681917ms、SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态 · 2081.136083ms、SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息 · 3990.851083ms、SC-ITEM-REPORT-02 生成完成不跨条目跳转 · 2048.898292ms、SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表 · 3112.626333ms、SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖 · 4175.565625ms、SC-01 长原因停放标注不遮盖单号、不挤占按钮（1280px） · 4348.061084ms、SC-01 需求说明只高亮待确认小节 · 2907.681791ms、SC-PER-COMMIT-01 保留临时测试及分析与混合提交 · 3207.996083ms、SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留 · 3483.205167ms、SC-01 基线可用时测试行显示文件数与登记用例总数 · 5451.630875ms、SC-03 无登记用例总数时测试行省略用例段 · 4027.475083ms、SC-01 摘要区不再重复提供代码检视按钮 · 3523.296542ms、SC-02 测试行描述与其他三行同模板 · 3174.127208ms、SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染 · 2669.242666ms、SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 · 2737.477583ms、SC-CASES-TAB-07 覆盖率报告按源码文件归属真实规则模块 · 4459.163ms、SC-CASES-TAB-08 本单范围不限提交条数并按净新增代码行计算 · 2168.102167ms、SC-REQ-ROW-01 行内按钮顺序与信息区无复制 · 2028.727291ms、SC-REQ-ROW-04 在需求和 Bug 详情顶部使用列表同款图标 · 2055.46775ms、SC-REQ-AIBLK-01 概况五态独立反馈 · 4835.220208ms、SC-REQ-AIBLK-03 blocker 侧栏五态与重试 · 6654.301417ms、SC-REQ-AIBLK-06 分阶段失败重试与忙态防重复 · 10436.57675ms、SC-REQ-AIBLK-07 确认成功态与计数口径 · 4209.475583ms、SC-REQ-AIBLK-10 README 界面展示节抽屉承接 · 2040.980375ms、demo-embed 路由匹配与放行 · 2542.819167ms、SC-DEMO-TAB-01/02 页签按演示文件显隐且紧邻说明 · 3032.322417ms、COV-DEMO-TAB-01 页签函数矩阵、迟到回调隔离与失败形态 · 5313.4ms、SC-REQ-DEMO-01 浏览只读与编辑拖拽 · 2216.032708ms、SC-REQ-DEMO-02 钳制与保存刷新恢复 · 2911.00275ms、SC-REQ-DEMO-03 模拟保存失败不谎报 · 3559.929375ms、SC-REQ-DEMO-04 场景切换与未保存保持 · 3377.732083ms、SC-REQ-BATCH-01 全选全不选和选择不打开详情 · 2705.963333ms、SC-REQ-CREATE-01 新建面板打开取消与重开 · 2951.883875ms、SC-REQ-CREATE-09 截图数量与类型大小校验 · 2070.737292ms、SC-REQ-CREATE-15 创建迟到隔离新项目草稿 · 2143.736125ms、SC-REQ-DETAIL-01 详情打开高亮与关闭 · 2479.235916ms、SC-REQ-DETAIL-07 刷新恢复筛选搜索详情与文档 · 2941.152666ms、SC-REQ-DOC-04 演示链接完整形态矩阵 · 3009.904875ms、SC-REQ-EDIT-01 编辑初始值与取消 · 2731.63925ms、SC-REQ-EDIT-10 非待接受条目没有编辑删除入口 · 2453.531709ms、SC-REQ-HOLD-01 人工决策聚合卡与时间线 · 3142.151791ms、SC-REQ-HOLD-11 旧项目清单迟到隔离 · 3639.448792ms、SC-REQ-HOLD-12 正式命令页作废声明 · 4011.342959ms、SC-REQ-LIFE-01 创建需求完整持久化与留痕 · 4363.518208ms、SC-REQ-LIFE-02 创建并接受及计划刷新 · 2955.4865ms、SC-REQ-LIFE-03 驳回再接受与计划重入完整历史 · 5906.725083ms、SC-REQ-LIST-01 已初始化的空列表 · 3773.576583ms、SC-REQ-LIST-09 基础种子与扩展播种顺序 · 2214.377709ms、SC-REQ-LIST-03 六档状态与 Bug 统一展示 · 2078.615459ms、SC-REQ-LIST-04 排序与浏览器刷新记忆 · 2139.179875ms、SC-REQ-SEARCH-01 新搜索胜过迟到旧响应 · 3120.449375ms、SC-REQ-ROBUST-01 首次看板读取失败与重载恢复 · 3126.316542ms、SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更 · 3144.168917ms、SC-REQ-RICH-02 Mermaid真实渲染与缓存重开 · 3661.645458ms、SC-REQ-TAB-01 旧测试用例页签快照恢复 · 3060.221709ms、SC-REQ-TASK-01 AI 快捷入口资格和完善徽标跳转 · 4189.612125ms、SC-REQ-TASK-07 快捷创建复制失败仍保留任务 · 3403.281084ms、SC-REQ-FLOW-01 卡片接受与撤销 · 4400.29225ms、SC-REQ-FLOW-13 计划入口前置条件与重复保护 · 2203.998167ms、SC-01 详情页不再出现批量执行设置 · 4170.3315ms、SC-SEARCH-01 单号片段跨类型命中大小写不敏感 · 3773.023ms、SC-01 现有报告在详情直接可读 · 2957.8185ms、用例外代码判定护栏保留文件归类和计数 · 5620.363917ms、SC-01 右栏直接显示代码差异 · 3702.252875ms、SC-02 测试差异把同处旧行和新行放在一起 · 3755.48875ms、SC-03 配置差异沿用同一种文件内顺序 · 3133.845292ms、SC-04 复制结果保留区域标题提示和差异顺序 · 3333.646708ms、SC-05 新增删除和长差异在独立代码区展示 · 3786.900292ms、SC-01 分析阶段测试文件开发后修改归修改 · 4694.037334ms、SC-02 分析阶段文件开发未改不计开发净变化 · 3015.556042ms、SC-03 关联范围总用例包含开发未改用例 · 3035.070709ms、SC-05 开发增删用例计入净变化且删除不计总数 · 2938.815291ms、SC-06 开发改后还原不计净变化 · 2723.862333ms、SPEC-01 SC-01 看板接口按运行账本下发 testState · 2381.669834ms、SPEC-01 SC-09 多条运行记录时只看最新一条 · 2052.73675ms、SPEC-02 SC-15 徽标随轮询更新且配色沿用既有胶囊 · 4934.59475ms、SPEC-03 SC-16 抽屉打开期间状态变化自动更新 · 2578.303291ms、SPEC-05 SC-19 重新上报后回到可领队列且徽标清除 · 2529.496167ms、SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 · 6096.346834ms、SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数 · 4163.379584ms、SC-BUG-05-03 左栏按提交时间线列出有文件的提交 · 3612.756333ms、SC-01 查看未覆盖源码并切换区间 · 3747.010458ms、SC-11 看板详情经「解除清理记录」解除并保留工作区 · 5700.289208ms、SC-12 看板解除失败时保留原因并可重试 · 3418.939292ms、SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口 · 3002.510708ms、SC-14 英文界面下解除入口、确认框与提示均为英文 · 3242.53125ms、SC-25 解除请求在途时按钮置灰且确认框不关闭 · 3406.154167ms、SC-26 解除接口与服务端拒绝原因如实呈现且可重试 · 3305.795458ms、SC-27 确认框细节、遮罩关闭与成功后卡片标注 · 3595.255417ms、SC-28 确认框按 Esc 关闭后详情保持打开 · 3150.560459ms、SC-30 有工作区时才出现切换按钮，可以切换并切回 · 3151.454083ms、SC-01 复验进行期间 /api/health 立即返回且任务显示 lint 阶段 · 4352.786709ms、SC-04 进行中提示条显示阶段并在刷新后保持、阶段推进随之更新 · 6210.701667ms、SC-06 进行中重复请求返回已在进行中且不启动第二次复验 · 2941.280875ms、SC-08 失败结论与步骤记录文件口径与同步版一致 · 2897.574667ms、SC-09 全部通过时收口待处理关闭且结论与同步版一致 · 5307.144625ms、SC-11 复验进行中 dev 前进时结果作废 · 2959.169333ms、SC-12 复验进行中服务重启不记通过且条目仍可复验 · 4661.675125ms、SC-13 中断后再次复验可完整走完 · 5094.749833ms、SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口 · 6921.021875ms、SC-WTDEMO-01 工作区里有演示文件时页签显示并装载工作区版本 · 3608.445292ms、SC-HOMEPAGE-01 初始化查看官网仓库设置 · 2563.805458ms、SC-HOMEPAGE-02 修改保存官网仓库设置 · 2002.587167ms、SC-SETTING-19 操作 toast 轮询重翻幂等不叠字 · 5983.597334ms、SC-SETTING-20 toast 中英往返与 en 重翻幂等 · 2792.52625ms、SC-LITENVI-BUGDOC-01 Bug三段正文保留信息与界面演示门槛 · 2822.049875ms、SC-LITENVI-01 清单依赖推导引入状态 · 2839.113083ms、SC-LITENVI-SCOPE-01 引入后明确无需运行全量用例 · 2561.443791ms、SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入 · 2581.907875ms、SC-SETTING-LAYOUT-01 布局检测失败后重试恢复 · 2327.785583ms、SC-RT-01 上架目标面板真实读取并回显当前项目配置 · 2808.202417ms、SC-RT-07 保存失败后更改草稿重试按新草稿落盘 · 2765.3045ms、SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑 · 3202.153875ms、SC-SETTING-01 批量任务设置保存与刷新 · 3319.854417ms、SC-SETTING-03 任务设置读取失败重试 · 2770.031792ms、SC-SETTING-04 上架目标保存与项目隔离 · 2806.821833ms、SC-SETTING-09 切换dev与重复读取 · 2093.612041ms、SC-SETTING-16 官网保存跨项目迟到与再次保存 · 3619.437041ms、SC-SETTING-18 配置读取保存迟到成功与错误矩阵 · 5680.695917ms、SC-BOARD-ISOLATION-01 旧页面离开时补写的快照不污染下一次装配 · 3076.48025ms、SC-SITE-07 空开发面板启动按钮禁用态视觉 · 3430.0055ms、SC-SITE-08 终态启动新一轮按钮禁用态视觉 · 2826.857292ms、SC-HIDDEN-API-01 发布模块接口删除返回404 · 2076.387542ms、SC-01 需求发布任务不再显示副标题且副标题行不占高度 · 5213.299125ms、SC-02 搜索入口固定在窗口左下角且默认收起 · 2279.678542ms、SC-07 刷新后有关键词直接展开而无关键词保持收起 · 2319.773667ms、SC-13 排序入口只在需求模块且看板已初始化时显示 · 2194.687541ms、SC-15 排序菜单展开时自动刷新不重建入口 · 2718.067ms、SC-01 收起状态搜索图标放大且按钮尺寸位置不变 · 3725.116708ms、SC-BUG-004-02 六档筛选档往返逐档还原 · 3515.553625ms、SC-BUG-004-08 语言按钮连点两下停在中文 · 6150.980792ms、SC-BUG-004-13 读取失败恢复后的筛选档往返 · 2826.533958ms、SC-SITE-I18N-01 顶栏切换往返 · 3458.688292ms、SC-SITE-I18N-03 属性翻译与语言记忆 · 2430.158208ms、SC-SITE-01 窄窗口顶栏降级 · 3361.970834ms、SC-SITE-02 窄屏单列列表与详情覆盖抽屉 · 2109.094417ms、SC-SITE-03 应用重入保持单轮询与离开停止 · 2529.559ms、SC-SITE-11 模块导航结构与 CI 无残留 · 4255.532959ms、SC-SITE-POLL-01 徽标结构与叠加定位 · 3229.5775ms、SC-SITE-POLL-03 离线降级与自动恢复 · 5442.432ms、SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全 · 3243.717917ms、testBoardPollSkipsWhileListRequestInFlight · 23028.3935ms、testBoardPollResumesNormalRhythmAfterSlowPeriod · 18932.424792ms、同源模块：完整页面启动与资源白名单 · 4461.849542ms、SC-01 开发一轮未结束时点开始提示后直接拷贝本轮提示词 · 4407.9255ms、SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者 · 4456.901666ms、SC-AF-01 复制提示词包含写入问题文件指令与绝对路径 · 3093.129458ms、SC-CONFIRM-DIFF-01 Git差异完整页面矩阵 · 2418.760458ms、SC-04 英文界面窄窗口下按钮文字单行且整颗换行排布整齐 · 2146.798084ms、SC-LK-01 权限形态归类与如实失败 · 3870.540792ms、SC-LK-03 确认并继续自动清理残留锁后补交成功 · 2395.692375ms、SC-LK-04 活动git进程持锁时不清理不误删 · 2614.270958ms、SC-LK-05 进程探测不可用时保守按瞬时且不清理 · 2400.446959ms、SC-LK-06 清理后重试权限失败仍留痕 · 2397.162292ms、SC-LK-08 查看后出现活动git进程时不清理 · 2472.22325ms、SC-LK-09 重新核验不清理残留锁 · 2397.090917ms、SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目 · 2401.04425ms、分析挂起到续跑完成的留痕保存在 runtime · 4140.99ms、Agent 声明决策与页面复工生成多轮 runtime 留痕 · 3535.031875ms、SC-CF-01 重新核验只运行本单涉及用例 · 3588.1655ms、SC-CF-03 无涉及用例时跳过测试复验 · 2556.616375ms、SC-CF-04 涉及用例失败仍拦截确认 · 2438.431958ms、SC-B4-01 一次确认闭环且补交真实入库 · 2889.189042ms、SC-B4-02 核验通过且不泄漏内部报错 · 2074.611375ms、SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文 · 4007.572708ms、SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文 · 8488.898708ms、SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文 · 4779.549709ms、SC-CONFIRM-14 关闭后迟到成功不发布 · 2446.684959ms、SC-CONFIRM-20 分析答复归一完整矩阵 · 2289.111792ms、SC-CONFIRM-21 关闭停止观察与默认终态返回 · 4225.535209ms、SC-01 测试分区点复制调度提示词后剪贴板是完整提示词 · 2001.357916ms、SC-QA-02 任务行历史行与复制文本显示整轮耗时 · 2770.048ms、SC-QA-08 重跑期间人工终止后迟到结果不改写耗时 · 2530.606542ms、SC-CRONFOOT-01 空列表时底部说明写清全量测试与覆盖率耗时统计 · 3494.761334ms、SC-CRONFOOT-02 切换英文后底部说明同步更新 · 2728.121834ms、SC-CRONFOOT-03 空状态提示写清覆盖率与耗时统计 · 2719.469708ms、SC-CRONFOOT-04 切换英文后空状态提示整段显示英文 · 2809.706916ms、SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件 · 3204.769167ms、SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新 · 2790.316834ms、SC-MD-01 手工认领在途时到点延后并留痕 · 9468.404875ms、SC-MD-05 定时测试运行中收口不合回结束后自动补做 · 4007.550167ms、SC-MD-02 上���收尾后定时任务可启动 · 10109.875291ms、SC-MD-03 交回分析后定时任务可启动 · 9891.556792ms、SC-MD-04 会话中断认领锁过期后定时任务可启动 · 9120.598917ms、SC-CR-15 重跑期间终止后丢弃迟到结果 · 2535.248667ms、SC-MR-01 空闲时立即运行直接提交并落账 · 3317.020458ms、SC-MR-03 停用任务立即运行后保持停用 · 3085.422834ms、SC-MR-04 手动运行失败后复用重跑流程 · 2301.3805ms、SC-MR-05 手动运行可人工终止 · 2924.991125ms、SC-MR-06 已有定时测试运行时拒绝并提示原因 · 2500.726458ms、SC-MR-07 AI任务在途时拒绝并写在途来源 · 2429.765666ms、SC-CR-02 在途时按小时延后留痕解除后触发 · 19223.833584ms、SC-CR-07 运行中人工终止后等待任务可开始 · 2601.845542ms、SC-CR-11 账本超出保留上限时裁最旧并留痕 · 39430.482042ms、SC-CT-05 到点被延后时的任务行 · 14194.527166ms、SC-TP-01 定时测试运行期间AI面板的提示 · 4271.460208ms、SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情 · 3911.341541ms、SC-13 已不存在的Bug编号给出既有提示并保持详情关闭 · 2924.995958ms、SC-14 切换英文后结果区新增文案全部显示英文 · 3257.203625ms、SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签 · 3621.571042ms、SC-02 最近一次摘要常显且查看输出就地展开明细 · 2907.620417ms、SC-03 历史运行默认收起且某一轮明细按需读取 · 3031.849708ms、SC-04 任务页结果与全局面板同一轮运行一致 · 2987.210666ms、SC-05 多条任务的运行各归各且改名与已删除任务不混淆 · 3061.516042ms、SC-06 无运行记录与无定时任务两种空态不报错 · 5138.434625ms、SC-CT-01 定时任务页签创建任务并持久化重启恢复 · 4068.031083ms、SC-CT-03 启停切换即时生效删除需二次确认 · 2933.323167ms、SC-GT-04 复制结果与输出 · 2035.692041ms、SC-TR-01 输出截断且有失败用例时如实报告测试失败 · 2009.538958ms、testServiceBlockageLoggedWhenEventLoopStalls · 3097.342833ms、testShortStallBelowThresholdDoesNotLogBlock · 7037.417834ms、SC-DISPATCH-16 当前执行停止取消与开关持久化 · 3307.876792ms、SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目 · 2248.841583ms、SC-DISPATCH-25 续跑上限转 blocked · 2172.509ms、SC-DISPATCH-20 超时强杀：SIGINT 回收、failed(timeout) 落账、不重派不阻塞 · 2638.662709ms、SC-DISPATCH-01 存量快照恢复与配置默认值 · 2273.446667ms、SC-DISPATCH-02 配置保存与零次重试持久化 · 2458.605042ms、SC-DISPATCH-11 恢复与重试资格矩阵 · 2166.43375ms、SC-01 强制收尾需二次确认且取消或空原因不产生改动 · 3812.41925ms、SC-02 未认领的运行强制收尾后释放预留并恢复取单 · 4288.521125ms、SC-03 已认领的运行强制收尾后停放工作区并保留改动 · 3135.7375ms、SC-04 已上报未交回执的运行强制收尾后回已计划并留痕 · 3133.686042ms、SC-05 强制收尾失败时保留确认框且可重试 · 3988.961875ms、SC-07 英文界面下强制收尾入口与确认框显示英文 · 3638.483541ms、testSyncCommandLoggedWithCommandDurationAndRequestId · 4463.693375ms、testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold · 3295.945208ms、testNonApiRequestGetsNoRequestIdAndNoPerfRecord · 3228.933042ms、领取后未修改拒绝完成，Agent 补全后收口 · 3433.003084ms、页面终止后 Agent 不能暂停或恢复完善任务 · 3085.579917ms、挂起不阻止领取后续条目 · 2009.255917ms、SC-06 完善任务页按「单条挂起、其余继续」展示 · 3299.483958ms、SC-08 完善任务页待确认横幅中英文同步 · 3371.124583ms、SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目 · 4439.184834ms、C01 终止后点「开始」清除标记且 refine next 恢复领取 · 2057.781333ms、C01 终止后点「开始」开出新一轮并清除终止标记 · 4702.030625ms、C02 清除标记后 refine next 能正常领取 · 3603.272291ms、C06 终止与再开都不影响在途运行交回执 · 3772.982375ms、C07 反复终止-再开循环每次都清除标记并恢复派发 · 3056.662125ms、SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答 · 4677.192416ms、SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案 · 4159.450625ms、SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致 · 3256.48425ms、SC-TASK-REFINE-01 在途卡片与统计联动 · 2222.817958ms、SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage · 2438.048667ms、SC-TASK-06 全局搜索筛选与读取失败恢复 · 5157.647917ms、SC-TASK-13 启动预览排除已认领与离开面板零确认读 · 4227.313166ms、8.6 运行中展示当前条目已用时长计数与逐条绿红的记录 · 2552.024375ms、SPEC-04 SC-10 指定条目收尾后本轮自动结束 · 2150.104875ms、SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度 · 3733.522958ms、SC-TR-02 未知类型文件跳过并说明且不判失败 · 2402.136416ms、SC-TR-06 Python 组失败时核验失败并写明组与命令 · 2343.066667ms、SC-TR-07 声明的 Python 命令被复验消费 · 2317.885417ms、SC-TR-08 Python FAILED 行计为失败用例 · 2275.276709ms、SC-TR-09 识别不了的输出不伪造用例条数 · 2221.288375ms、SC-TR-10 JS 与 Python 两组各用运行器并按序记录 · 2301.742584ms、SPEC-05 SC-07 领取跳过已测试条目且看板状态一致 · 3680.05575ms、SC-TASK-VERIFY-01 核验异步任务闭环 · 3493.537792ms、SC-TASK-VERIFY-02 运行中互斥与完成解除 · 3667.697208ms、SC-PROG-01 测试运行中卡片实时显示具体用例与计数 · 4021.795041ms、SC-PROG-02 测试失败后不重跑即可见失败用例与计数 · 2277.50725ms、SC-PROG-03 非用例输出不显示假用例且结论照常 · 4455.587375ms、SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变 · 2314.698875ms、SC-44 运行记录页签已打开时合回失败状态随账本刷新 · 5894.578791ms、SC-40 运行记录显示工作区路径与状态 · 3512.472042ms、SC-41 「交回分析」的回执显示原因 · 2854.275958ms、SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回 · 4460.015708ms、SC-43 合回失败挂起时运行记录如实显示合回失败 · 2831.908833ms
- 失败用例：SC-03 beta 模式缺省端口 7777
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs
- 错误信息：源码启动（beta 模式）缺省端口应为 7777，实际 8888

'8888' !== '7777'
- 失败用例：SC-01 最近一次成功上报覆盖旧摘要且重读不重跑
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
- 错误信息：locator.click: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('#filterBar [data-filter="accepted"]')
- 失败用例：SC-02 未完成核验保留上轮结果
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
- 错误信息：locator.click: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('#filterBar [data-filter="accepted"]')
- 失败用例：SC-03 无红灯声明显示未执行及原因
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
- 错误信息：locator.click: Timeout 30000ms exceeded.
Call log:
  - waiting for locator('#filterBar [data-filter="accepted"]')
- 失败用例：SC-BUG-004-08 语言按钮连点两下停在中文
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs
- 错误信息：BUG-20261205-004 SC-08：连点两下后应停在中文

expect(locator).toHaveText(expected) failed

Locator:  locator('#btnLang')
Expected: "EN"
Received: "中"
Timeout:  5000ms

Call log:
  - BUG-20261205-004 SC-08：连点两下后应停在中文 locator('#btnLang') with timeout 5000ms
  - waiting for locator('#btnLang')
    14 × locator resolved to <button class="btn" id="btnLang" type="button" title="切换到中文 · current: English">中</button>
       - unexpected value "中"

### 归因裁定（2026-12-07 分析轮补充）

上方保留的 5 条失败全部不在 269 清单，本轮已逐条实跑核查并定位引入提交：analysis-test-result 3 条由 REQ-20261206-002 的 c593c764（beta 模式）引入、SC-BUG-004-08 由 REQ-20261126-002 的 8e7677f1（反馈渠道）引入、SC-03 beta 端口为 REQ-20261206-002 自身用例（当前 dev 单跑绿，现场失败未复现）。五条均裁定不并入本单，证据链、复验结果与人工决策点见「验收说明」节与 design.md 2026-12-07 轮记录。

## 追加失败记录 2026-12-09T00:38:17.396Z

- 运行：cr-mxfe61sy-se4r · 触发 2026-12-09T00:30:00.000Z · 结果摘要：npm test 失败（保留 1 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符），通过/失败总数未知；本次未采集到分支覆盖率；用例耗时告警：424 条用例超过 2 秒：SC-03 beta 模式缺省端口 7777 · 10205.280125ms、健康检查持续失败时 serve 应明确提示端口已有监听 · 2536.056084ms、待确认提交不阻塞 Agent 领取，确认完成后继续派发 · 2052.458ms、SC-BATCH-COMMIT-03 已完成条目未提交徽标 · 3225.437084ms、页面启动后 Agent 可按回执提示修正缺失参数 · 2777.558166ms、SC-09 AI 开发面板不再提受依赖阻塞 · 2008.359833ms、SC-API-05 页面检测清单与空态 · 2786.282959ms、SC-API-07 差异回执与清单展示 · 2359.547958ms、SC-API-08 人工确认与决断持久化 · 2258.496083ms、SC-API-10 定稿后随文档合并入库 · 3594.66425ms、SC-API-14 中断后重试开新一轮且旧决断不带入 · 2891.574667ms、SC-API-15 全部拒绝时直接定稿 · 2895.969708ms、内测查询兼容不同 ASC 凭据格式 · 2890.065125ms、SC-BUILD-BETA-05 凭据缺失前置报错且不裸调 altool · 3196.606459ms、SC-BUILD-BETA-06 缺省 ExportOptions 生成与成功清理 · 6648.727459ms、SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退 · 5051.061833ms、SC-BUILD-BETA-08 显式 ExportOptions 优先 · 6609.376666ms、SC-BUILD-BETA-09 缺团队与无工程前置报错不静默生成 · 2437.896458ms、SC-BUILD-BETA-12 Release 配置优先于 Debug · 6648.831375ms、SC-BUILD-BP-01 能力预检失败指引首屏 · 2120.682458ms、页面提交发布文档时只包含引用的本地图片 · 3362.453334ms、页面提交区分仅图片变化与全部无变化 · 3864.671166ms、SC-BUILD-DE-01 提示词预览默认折叠无旧文案 · 2213.203125ms、BUG-20261207-004 SC-01 进入文档页签装配不逐提交分析 · 2250.516416ms、SC-BUILD-DOC-PROMPT-01 总结提示词关联范围精简 · 3239.2455ms、总结提示词在大型计划下保持精简且空范围不编造条目 · 2211.232625ms、Agent 文档任务按任务类型携带关联范围 · 2048.887208ms、SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退 · 4108.404125ms、Agent 领取三类文档任务时提示词使用发行版本号 · 3182.551042ms、SC-BUILD-DOC-PROMPT-03 翻译提示词不带单号 · 2173.174417ms、SC-BUILD-DOC-PROMPT-04 翻译链接文本保持基准 · 2244.766208ms、多语言自定义文档翻译提示词按文件派发 · 5598.229291ms、SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对 · 2589.669916ms、SC-BUILD-DOC-PROMPT-06 图片改写措辞消歧 · 2308.841709ms、SC-BUILD-DOC-PROMPT-07 多语言切换行进三提示词 · 3644.762833ms、SC-BUILD-DOC-PROMPT-08 单语言免切换行 · 3076.786042ms、不同语言顺序的总结和校对提示覆盖页面与 Agent · 29926.703083ms、SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约 · 2271.476042ms、实际中英文发布文档在审查页展示正确图片和链接 · 4892.369625ms、SC-BUILD-DOC-08 语言集校验与持久化 · 2386.441916ms、SC-BUILD-DOC-11 五步操作条与审核门禁 · 2863.639416ms、SC-BUILD-DOC-12 自定义文档边界与展开冲突 · 2644.290709ms、SC-BUILD-DOC-13 校对文本解析行号分类矩阵 · 2070.586417ms、SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵 · 9104.640958ms、SC-BUILD-DOC-15 缺失自定义文档与翻译进度 · 2369.877334ms、SC-BUILD-DOC-16 校对决断运行隔离与非终态 · 5928.277083ms、SC-BUILD-EDIT-01 版本编辑回显与取消 · 2791.06775ms、SC-BUILD-EDIT-03 版本信息保存与刷新持久化 · 2479.487583ms、SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开 · 4528.199916ms、SC-GUIDE-02 总结提示词纳入教程写法与 README 互链 · 2845.920917ms、SC-GUIDE-03 审核门禁计入 GUIDE · 3069.732583ms、SC-GUIDE-04 翻译与校对提示词纳入 GUIDE · 5880.339959ms、SC-GUIDE-05 文档提交包含 GUIDE.md · 3406.399209ms、SC-GUIDE-06 GUIDE 保留名拒绝自定义文档 · 2829.08325ms、SC-GUIDE-08 自定义文档与教程共存且语言集往返后清单一致 · 2171.975334ms、SC-GUIDE-09 审核缺口与计数刷新后保持 · 4510.775375ms、SC-BUG-20261208-001-01 英文模式版本列表区无残留中文 · 2753.102834ms、SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场 · 2809.528416ms、dependencies 引入 file: 依赖时合并被拒 · 3586.485292ms、替换既有污染并重新关联后重试合并使 main 自愈 · 2105.592333ms、SC-BUILD-LOG-01 分页失败保留与目标页重试 · 3651.856833ms、内容已在 main 的提交按已包含合并且后续提交继续重放 · 3225.959583ms、已包含条目展示合并依据且重试不重复处理 · 2336.150916ms、SC-05 误标提交重试重新入队重放 · 3558.625625ms、页面合并版本后保存主分支提交快照 · 4088.955375ms、合并页分析 Git 调用数不随未选祖先数量增加 · 2227.720958ms、SC-01 依赖提交失败记入条目失败行 · 4290.43525ms、SC-BUILD-PUBLISH-01 检查与明确确认分离 · 3919.963458ms、SC-BUILD-PUBLISH-04 草稿和已发布版本禁止重复发布 · 2462.768292ms、SC-BUILD-PUBLISH-06 发布零 git 工作区操作 · 2076.757709ms、SC-BUILD-PUBLISH-07 冻结链主分支解析 · 2099.229708ms、SC-BUILD-RESTORE-01 首次读取失败后重试仍恢复分支页签 · 4406.472417ms、testReviewApproveBusyStateWhileRequestInFlight · 3506.842667ms、testReviewFailureReasonStaysBesideButtonAndRetry · 5768.298042ms、SC-BUILD-RICH-01 相对图片与失败占位 · 4141.166833ms、SC-BUILD-RICH-02 相对路径矩阵与占位双语 · 3928.293083ms、SC-BUILD-API-01 分支日志 ref 注入与参数归一 · 3460.904333ms、SC-SKILL-01 检测并列出技能及配套文档 · 6350.037709ms、SC-SKILL-02 技能核对提示词与启动门禁 · 7801.354584ms、SC-SKILL-03 核对回执与清单展示 · 5593.209041ms、SC-SKILL-04 人工确认与决断持久化 · 5049.627667ms、SC-SKILL-05 文档合并前的技能核对门禁 · 6845.568958ms、SC-SKILL-06 文档合并时应用已接受的技能文档修改 · 4497.874833ms、SC-SKILL-07 原文已变化时暂停应用 · 3282.079208ms、SC-SKILL-08 缺失原文或替换文字的回执被拒 · 3078.30825ms、SC-SKILL-09 中断门禁与重试新一轮不带入旧决断 · 4397.265292ms、SC-SKILL-10 原文片段出现多次时暂停应用 · 3417.424375ms、SC-SKILL-11 缺失类建议合并时按位置插入或追加 · 3683.347375ms、SC-SKILL-12 不在 dev 分支时合并被拦 · 3540.479667ms、构建状态事件保存选中版本，刷新两次恢复 · 7462.079792ms、SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵 · 7199.454958ms、SC-BUILD-VC-01 五步页签名称顺序与外层导航 · 2371.612334ms、SC-BUILD-VC-03 标题栏三键与切步隐藏 · 2169.061708ms、SC-BUILD-FLOW-01 候选资格与全选全不选 · 2786.708083ms、SC-BUILD-FLOW-03 创建版本与刷新 · 2281.253708ms、SC-BUILD-FLOW-13 轮询随进出收敛 · 9587.663125ms、SC-BUILD-FLOW-14 删除资格与失效旧快照 · 2385.520667ms、SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布 · 3212.04175ms、SC-03 同版本重跑仍失败不重复提 Bug 只追加记录 · 2015.575792ms、SC-RET-07 发布前main全量测试追加后自动退回已接受且发布结论不变 · 2768.172709ms、SC-18 失败用例恰好 5 个时逐个列全不加收尾 · 3287.945125ms、SC-NPM-01 二次确认才提交到仓库 · 3140.841791ms、SC-01 发布按顺序推送 main 和 dev 后才置为已发布 · 4073.124833ms、SC-01 本地项目检查显示版本且不改文件 · 4106.140166ms、SC-32 锁文件被截断或末尾多逗号时回写快速失败不卡死 · 2273.708875ms、SC-24 构建号合法而 v 前缀与预发布前导零不合法 · 3377.883333ms、SC-01 中文发布说明删除不构建字样且其余保留 · 2967.935375ms、SC-APR-03 注册表登记apidocs组且看板隐藏 · 2568.766958ms、SC-PK-01 命令目录不再列出已删除的pack · 2575.385459ms、SC-CMD-01 命令目录搜索与清除 · 4496.3905ms、SC-CMD-03 执行输出与最近记录刷新恢复 · 2397.656125ms、SC-CMD-06 危险命令取消与明确确认 · 2292.96925ms、SC-CMD-07 最近去重与失败不入最近 · 2672.849542ms、SC-CMD-08 损坏最近记录容错 · 2474.893ms、SC-CMD-10 最近记录项目隔离与切回 · 2659.389625ms、SC-CMD-11 存储不可用会话可用刷新不恢复 · 2913.895708ms、W1a index.html 引入顺序 i18n.js 在 app.js 之前 · 2110.797042ms、SC-PROJECT-15 初始化落盘分支与首单 · 3279.548ms、SC-PROJECT-16 Git工作流幂等与真实提交索引 · 3015.544334ms、SC-PROJECT-24 提交索引轮询联动与签名剪枝 · 2793.005ms、SC-PROJECT-01 路径校验与初始化预检 · 3594.987875ms、SC-PROJECT-05 隐藏模块旧深链回落需求 · 2154.859791ms、SC-PROJECT-22 启动优先级与失效快照恢复矩阵 · 2338.417542ms、SC-01 最近一次成功上报覆盖旧摘要且重读不重跑 · 4713.454583ms、SC-01 AI 快捷入口按档图标化且读屏名称按档正确 · 2654.053083ms、页面可创建携带大截图的需求 · 4342.292208ms、页面截图总量超限后可修改草稿重试 · 10078.906459ms、页面描述超限后可修改草稿重试 · 5722.404ms、SC-01 待测试档需求卡片不再出现提交号（多条关联提交） · 5981.372916ms、SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交） · 3218.054041ms、SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号 · 7495.843042ms、SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」 · 3708.056709ms、SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号 · 7038.698417ms、SC-01 覆盖率统计只计登记用例 · 3035.52525ms、SC-FACADE-01 复制条目编号经剪贴板门面且观察接口可读 · 3878.914291ms、SC-BUG-32-01 弹层只列本分类有变更文件的提交 · 5166.708292ms、SC-BUG-32-02 超过一笔提交时标明排序方向 · 3467.027625ms、SC-FACADE-03 复制完整提交号经剪贴板门面 · 2208.707292ms、SC-01 复制内容包含条目信息、未覆盖行说明与清单 · 2279.322042ms、SC-01 有未覆盖行时块头按钮成组靠右 · 2436.632584ms、SC-01 覆盖率报告不再带执行日期 · 3152.863291ms、SC-REQ-TRACE-01 创建留痕提交范围与徽标 · 2753.518709ms、SC-10 待接受卡片删除后条目与关联工作区一并删除 · 4046.343042ms、SC-12 英文界面显示对应的英文文案 · 2072.148458ms、SC-14 确认框只在带工作区时提示会一并清理并给出路径 · 2383.889333ms、SC-01 打开详情无查询，展开关联提交 · 5000.3035ms、SC-REQ-COPY-02 详情复制失败后保留图标并重试 · 3144.496709ms、SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示 · 2663.527709ms、SC-01 测试详情的复制是标题行图标并与关闭同行 · 5748.366917ms、SC-02 切换文件后标题行复制随当前文件变化 · 3998.060208ms、SC-03 配置与文档详情的复制同样在标题行 · 4579.607125ms、SC-04 空分类的标题行不显示复制 · 3780.000209ms、SC-05 标题行复制失败保留原剪贴板且可重试 · 3990.87925ms、SC-06 标题行复制提示随界面语言切换 · 4038.011ms、SC-07 配置与文档详情的说明行保持显示 · 4262.704958ms、SC-08 切换测试文件后代码差异说明行保持隐藏 · 3395.677167ms、SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口 · 4881.407083ms、SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示 · 3821.805291ms、SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口 · 3781.692209ms、SC-BUG-005-04 弹层只列当前分类下有文件的提交 · 4397.903291ms、SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层 · 3988.012583ms、SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新 · 3703.239917ms、SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成 · 3743.170583ms、SC-07 不选文字右键按落点块取行范围且不带原文 · 3615.836042ms、SC-09 点外部滚动视口变化收起菜单且重复右键不叠加 · 2236.098958ms、SC-12 Bug 详情右键出菜单且独立与归属两种路径正确 · 2264.350708ms、SC-16 工作区与看板目录两边内容不同时引用不串源 · 2324.874375ms、SC-01 文档页签右键弹出讨论菜单且零页面报错 · 3043.983791ms、SC-08 待测试详情显示退回已接受按钮且点击流转成功 · 3057.226417ms、SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置 · 2973.1725ms、SC-REBUILD-SCROLL-06 摘要装载窗口内切换条目不受待恢复位置影响 · 2211.276625ms、SC-REQ-TABSROW-01 页签行收进单号行 · 3334.370417ms、SC-REQ-TABSROW-03 页签切换交互不回归 · 2292.775375ms、SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵 · 3866.3935ms、SC-01 默认模式非 ATB 项目看板显示反馈入口并可打开面板 · 3357.891708ms、SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态 · 3518.401459ms、testInitRemainsAvailableWhenPerfLoggingIsEnabled · 3038.495292ms、SC-08 看板删除的确认说明与结果提示列出同步删除的文件 · 3250.257833ms、SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息 · 7568.662709ms、SC-ITEM-REPORT-02 生成完成不跨条目跳转 · 2087.9095ms、SC-01 迟到的说明回包不顶掉界面演示加载提示 · 3705.522875ms、SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表 · 5870.068959ms、SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖 · 6320.405542ms、SC-01 长原因停放标注不遮盖单号、不挤占按钮（1280px） · 4849.108958ms、SC-01 需求说明只高亮待确认小节 · 3024.054959ms、SC-PER-COMMIT-01 保留临时测试及分析与混合提交 · 2783.316375ms、SC-06 列表头不留双入口且筛选栏控件 DOM 顺序即纵排顺序 · 2444.145875ms、SC-11 轮询刷新不重建筛选栏入口、勾选与显隐保持 · 2063.198042ms、SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留 · 3397.394542ms、SC-01 基线可用时测试行显示文件数与登记用例总数 · 5804.572ms、SC-03 无登记用例总数时测试行省略用例段 · 3968.327958ms、SC-01 摘要区不再重复提供代码检视按钮 · 4684.441583ms、SC-02 测试行描述与其他三行同模板 · 3851.810458ms、SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染 · 3100.105416ms、SC-CASES-TAB-02 JS 单用例运行状态机与结果归属 · 2301.1615ms、SC-CASES-TAB-03 引用块错误隔离与缺文档空态 · 2034.807958ms、SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 · 2699.225625ms、SC-CASES-TAB-07 覆盖率报告按源码文件归属真实规则模块 · 3562.431ms、SC-REQ-ROW-01 行内按钮顺序与信息区无复制 · 3362.735375ms、SC-REQ-ROW-04 在需求和 Bug 详情顶部使用列表同款图标 · 3154.865417ms、SC-REQ-AIBLK-01 概况五态独立反馈 · 4285.774375ms、SC-REQ-AIBLK-03 blocker 侧栏五态与重试 · 6844.466209ms、SC-REQ-AIBLK-06 分阶段失败重试与忙态防重复 · 10071.745875ms、SC-REQ-AIBLK-07 确认成功态与计数口径 · 3728.369542ms、demo-embed 路由匹配与放行 · 4090.452791ms、SC-DEMO-TAB-01/02 页签按演示文件显隐且紧邻说明 · 3856.300667ms、COV-DEMO-TAB-01 页签形态矩阵、迟到回调隔离与失败形态 · 5256.910458ms、SC-REQ-DEMO-01 浏览只读与编辑拖拽 · 2819.066458ms、SC-REQ-DEMO-02 钳制与保存刷新恢复 · 2053.478333ms、SC-REQ-DEMO-03 模拟保存失败不谎报 · 3056.983708ms、SC-REQ-DEMO-04 场景切换与未保存保持 · 3401.696291ms、SC-REQ-BATCH-01 全选全不选和选择不打开详情 · 2521.619667ms、SC-REQ-CREATE-01 新建面板打开取消与重开 · 2160.782166ms、SC-REQ-CREATE-09 截图数量与类型大小校验 · 2033.925125ms、SC-REQ-DETAIL-01 详情打开高亮与关闭 · 2334.406541ms、SC-REQ-DOC-04 演示链接完整形态矩阵 · 3674.154166ms、SC-REQ-EDIT-01 编辑初始值与取消 · 2330.664042ms、SC-REQ-HOLD-01 人工决策聚合卡与时间线 · 2013.495584ms、SC-REQ-HOLD-11 旧项目清单迟到隔离 · 3441.3755ms、SC-REQ-LIFE-01 创建需求完整持久化与留痕 · 3225.807291ms、SC-REQ-LIFE-02 创建并接受及计划刷新 · 2640.074666ms、SC-REQ-LIFE-03 驳回再接受与计划重入完整历史 · 4116.841083ms、SC-REQ-LIST-01 已初始化的空列表 · 2842.427209ms、SC-REQ-SEARCH-01 新搜索胜过迟到旧响应 · 3229.930083ms、SC-REQ-ROBUST-01 首次看板读取失败与重载恢复 · 2845.10775ms、SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更 · 2492.245458ms、SC-REQ-RICH-02 Mermaid真实渲染与缓存重开 · 2908.785209ms、SC-REQ-TAB-01 旧测试用例页签快照恢复 · 2126.853333ms、SC-REQ-TASK-01 AI 快捷入口资格和完善徽标跳转 · 3099.288584ms、SC-REQ-TASK-07 快捷创建复制失败仍保留任务 · 2981.720875ms、SC-REQ-FLOW-01 卡片接受与撤销 · 2673.732792ms、SC-01 详情页不再出现批量执行设置 · 2698.021958ms、SC-FACADE-04 右键 defaultPrevented 经事件观察门面 · 2132.981541ms、SC-SEARCH-01 单号片段跨类型命中大小写不敏感 · 2097.424916ms、SP-01 搜索打开右侧面板且列表不再收窄 · 2013.859541ms、SC-01 现有报告在详情直接可读 · 2130.678958ms、报告不再做基线用例对照并按提交列出测试文件 · 4402.158667ms、SC-01 右栏直接显示代码差异 · 2977.498ms、SC-02 测试差异把同处旧行和新行放在一起 · 3050.189917ms、SC-03 配置差异沿用同一种文件内顺序 · 2573.6695ms、SC-04 复制结果保留区域标题提示和差异顺序 · 2717.464042ms、SC-05 新增删除和长差异在独立代码区展示 · 3540.251291ms、SC-01 分析阶段测试文件开发后修改归修改 · 4669.682167ms、SC-02 分析阶段文件开发未改不计开发净变化 · 2689.577166ms、SC-03 关联范围总用例包含开发未改用例 · 2883.403875ms、SC-05 开发增删用例计入净变化且删除不计总数 · 2785.732041ms、SC-06 开发改后还原不计净变化 · 2772.408291ms、SPEC-02 SC-15 徽标随轮询更新且配色沿用既有胶囊 · 4639.435542ms、SPEC-03 SC-16 抽屉打开期间状态变化自动更新 · 2673.209083ms、SPEC-05 SC-19 重新上报后回到可领队列且徽标清除 · 2498.813125ms、SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 · 4872.520209ms、SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数 · 3515.949666ms、SC-BUG-05-03 左栏按提交时间线列出有文件的提交 · 3336.336125ms、SC-01 查看未覆盖源码并切换区间 · 2438.9695ms、SC-11 看板详情经「解除清理记录」解除并保留工作区 · 4644.497541ms、SC-12 看板解除失败时保留原因并可重试 · 2689.784917ms、SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口 · 3069.104875ms、SC-14 英文界面下解除入口、确认框与提示均为英文 · 2685.882333ms、SC-25 解除请求在途时按钮置灰且确认框不关闭 · 2853.428834ms、SC-26 解除接口与服务端拒绝原因如实呈现且可重试 · 2826.018917ms、SC-27 确认框细节、遮罩关闭与成功后卡片标注 · 2981.725334ms、SC-28 确认框按 Esc 关闭后详情保持打开 · 3001.428333ms、SC-30 有工作区时才出现切换按钮，可以切换并切回 · 2100.050791ms、SC-01 复验进行期间 /api/health 立即返回且任务显示 lint 阶段 · 3712.282084ms、SC-04 进行中提示条显示阶段并在刷新后保持、阶段推进随之更新 · 5381.88425ms、SC-06 进行中重复请求返回已在进行中且不启动第二次复验 · 3082.909958ms、SC-08 失败结论与步骤记录文件口径与同步版一致 · 2965.654333ms、SC-09 全部通过时收口待处理关闭且结论与同步版一致 · 5281.686625ms、SC-11 复验进行中 dev 前进时结果作废 · 2783.97525ms、SC-12 复验进行中服务重启不记通过且条目仍可复验 · 4101.126875ms、SC-13 中断后再次复验可完整走完 · 3986.834333ms、SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口 · 6258.724833ms、SC-WTDEMO-01 工作区里有演示文件时页签显示并装载工作区版本 · 2226.617542ms、SC-SETTING-19 操作 toast 轮询重翻幂等不叠字 · 5487.746375ms、SC-SETTING-20 toast 中英往返与 en 重翻幂等 · 2504.901292ms、SC-LITENVI-BUGDOC-01 Bug三段正文保留信息与界面演示门槛 · 2129.502334ms、SC-LITENVI-01 清单依赖推导引入状态 · 2036.104833ms、SC-RT-01 上架目标面板真实读取并回显当前项目配置 · 2116.576958ms、SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑 · 2348.554834ms、SC-SETTING-01 批量任务设置保存与刷新 · 2501.007ms、SC-SETTING-18 配置读取保存迟到成功与错误矩阵 · 4420.606208ms、SC-BOARD-ISOLATION-01 旧页面离开时补写的快照不污染下一次装配 · 2049.889917ms、SC-SITE-07 空开发面板启动按钮禁用态视觉 · 2400.601542ms、SC-01 需求发布任务不再显示副标题且副标题行不占高度 · 3117.521666ms、SC-15 排序菜单展开时自动刷新不重建入口 · 2902.697625ms、SC-BUG-004-02 六档筛选档往返逐档还原 · 2004.316333ms、SC-BUG-004-13 读取失败恢复后的筛选档往返 · 2922.226875ms、SC-SITE-I18N-01 顶栏切换往返 · 2360.461833ms、SC-SITE-01 窄窗口顶栏降级 · 2260.514875ms、SC-SITE-11 模块导航结构与 CI 无残留 · 2302.51925ms、SC-SITE-POLL-03 离线降级与自动恢复 · 5398.729375ms、SC-01 切英文后标题和顶栏不增高 · 2313.494875ms、SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者 · 2491.345917ms、SC-04 解除挂起入口作废记录且不触发核验 · 2078.110584ms、SC-04 关联用例未通过时面板归类不再显示原因未知 · 2701.069833ms、SC-CONFIRM-COPY-01 分析面板复制背景与问题全文 · 2169.279208ms、SC-CONFIRM-DIFF-01 Git差异完整页面矩阵 · 3252.965792ms、SC-04 英文界面窄窗口下按钮文字单行且整颗换行排布整齐 · 2478.003875ms、SC-LK-01 权限形态归类与如实失败 · 4286.8575ms、SC-LK-03 确认并继续自动清理残留锁后补交成功 · 2551.250958ms、SC-LK-04 活动git进程持锁时不清理不误删 · 2504.145625ms、SC-LK-05 进程探测不可用时保守按瞬时且不清理 · 2532.193208ms、SC-LK-06 清理后重试权限失败仍留痕 · 2457.912458ms、SC-LK-08 查看后出现活动git进程时不清理 · 2427.910291ms、SC-LK-09 重新核验不清理残留锁 · 2486.865333ms、SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目 · 3075.382375ms、分析挂起到续跑完成的留痕保存在 runtime · 5274.222208ms、Agent 声明决策与页面复工生成多轮 runtime 留痕 · 3390.936625ms、SC-CF-01 重新核验只运行本单涉及用例 · 4401.246542ms、SC-CF-03 无涉及用例时跳过测试复验 · 2509.11175ms、SC-CF-04 涉及用例失败仍拦截确认 · 2439.561458ms、SC-B4-01 一次确认闭环且补交真实入库 · 3733.604167ms、SC-B4-02 核验通过且不泄漏内部报错 · 2028.502208ms、SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文 · 4935.824208ms、SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文 · 7900.650833ms、SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文 · 4468.835625ms、SC-CONFIRM-14 关闭后迟到成功不发布 · 2504.827875ms、SC-CONFIRM-20 分析答复归一完整矩阵 · 2249.482125ms、SC-CONFIRM-21 关闭停止观察与默认终态返回 · 4231.780958ms、SC-RET-01 已计划的自动Bug追加失败记录后自动退回已接受 · 2688.015125ms、SC-RET-04 待接受的自动Bug追加后保持待接受且明细不显示受阻行 · 2937.187375ms、SC-RET-06 受阻原因在查看输出与复制文本可见 · 3051.6205ms、SC-CV-01 首次运行采集覆盖率并说明暂无比较基准 · 2254.718083ms、QA-CV-08 覆盖率取 all files 行的分支列而不是行覆盖列 · 2140.249959ms、SC-004-01 仅有批次出局记录时按时启动 · 2137.15825ms、SC-QA-02 任务行历史行与复制文本显示整轮耗时 · 2763.401125ms、SC-QA-08 重跑期间人工终止后迟到结果不改写耗时 · 2577.52025ms、SC-01 重跑轮耗时覆盖整轮 · 2048.108458ms、SC-CRONFOOT-01 空列表时底部说明写清全量测试与覆盖率耗时统计 · 3259.247917ms、SC-CRONFOOT-02 切换英文后底部说明同步更新 · 2381.099ms、SC-CRONFOOT-03 空状态提示写清覆盖率与耗时统计 · 2714.0625ms、SC-CRONFOOT-04 切换英文后空状态提示整段显示英文 · 2756.92ms、SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件 · 3085.959208ms、SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新 · 2892.218875ms、SC-MD-01 手工认领在途时到点延后并留痕 · 8934.719833ms、SC-MD-05 定时测试运行中收口不合回结束后自动补做 · 3279.243583ms、SC-MD-02 上报收尾后定时任务可启动 · 8943.356791ms、SC-MD-03 交回分析后定时任务可启动 · 10965.910375ms、SC-MD-04 会话中断认领锁过期后定时任务可启动 · 7976.420416ms、SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程 · 2525.036083ms、SC-CR-15 重跑期间终止后丢弃迟到结果 · 2713.845541ms、SC-MR-01 空闲时立即运行直接提交并落账 · 3220.671667ms、SC-MR-03 停用任务立即运行后保持停用 · 2506.448333ms、SC-MR-04 手动运行失败后复用重跑流程 · 2521.541042ms、SC-MR-05 手动运行可人工终止 · 2744.099792ms、SC-MR-06 已有定时测试运行时拒绝并提示原因 · 2670.124959ms、SC-MR-07 AI任务在途时拒绝并写在途来源 · 2391.812417ms、SC-CR-02 在途时按小时延后留痕解除后触发 · 18387.324583ms、SC-CR-07 运行中人工终止后等待任务可开始 · 2635.61825ms、SC-CR-11 账本超出保留上限时裁最旧并留痕 · 30758.255167ms、SC-CT-05 到点被延后时的任务行 · 11934.977417ms、SC-TP-01 定时测试运行期间AI面板的提示 · 4281.389125ms、SC-13 时长文字在秒、分、时的分界上落在正确一侧 · 2164.507ms、SC-01 运行中显示当前阶段与已用时间并随执行推进 · 2405.292709ms、SC-01 失败运行的第四行呈现整轮结论而不是步骤失败 · 2356.700708ms、SC-05 上线前的历史运行不显示阶段且不报错 · 2107.838875ms、SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情 · 4503.745958ms、SC-13 已不存在的Bug编号给出既有提示并保持详情关闭 · 2778.080417ms、SC-14 切换英文后结果区新增文案全部显示英文 · 3167.855958ms、SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签 · 3304.492292ms、SC-02 最近一次摘要常显且查看输出就地展开明细 · 2931.64875ms、SC-03 历史运行默认收起且某一轮明细按需读取 · 3161.009041ms、SC-04 任务页结果与全局面板同一轮运行一致 · 2600.845375ms、SC-05 多条任务的运行各归各且改名与已删除任务不混淆 · 2923.173167ms、SC-06 无运行记录与无定时任务两种空态不报错 · 5514.62175ms、SC-CT-01 定时任务页签创建任务并持久化重启恢复 · 4140.027334ms、SC-CT-03 启停切换即时生效删除需二次确认 · 2919.63575ms、testServiceBlockageLoggedWhenEventLoopStalls · 3173.11425ms、testShortStallBelowThresholdDoesNotLogBlock · 7282.32875ms、SC-FACADE-05 调度提示词复制经剪贴板门面 · 2113.438ms、SC-DISPATCH-16 当前执行停止取消与开关持久化 · 3159.68375ms、SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目 · 2204.58975ms、SC-DISPATCH-20 超时强杀：SIGINT 回收、failed(timeout) 落账、不重派不阻塞 · 2029.800417ms、SC-DISPATCH-01 存量快照恢复与配置默认值 · 2228.77625ms、SC-DISPATCH-11 恢复与重试资格矩阵 · 2171.619083ms、SC-01 强制收尾需二次确认且取消或空原因不产生改动 · 4892.698541ms、SC-02 未认领的运行强制收尾后释放预留并恢复取单 · 3852.544ms、SC-03 已认领的运行强制收尾后停放工作区并保留改动 · 3660.709416ms、SC-04 已上报未交回执的运行强制收尾后回已计划并留痕 · 3005.13375ms、SC-05 强制收尾失败时保留确认框且可重试 · 3724.117875ms、SC-07 英文界面下强制收尾入口与确认框显示英文 · 3715.466083ms、SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制 · 2483.9995ms、testSyncCommandLoggedWithCommandDurationAndRequestId · 4325.785208ms、testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold · 3549.651583ms、testNonApiRequestGetsNoRequestIdAndNoPerfRecord · 3234.293292ms、领取后未修改拒绝完成，Agent 补全后收口 · 2689.923792ms、页面终止后 Agent 不能暂停或恢复完善任务 · 3157.352042ms、SC-06 完善任务页按「单条挂起、其余继续」展示 · 2646.467917ms、SC-08 完善任务页待确认横幅中英文同步 · 2842.34525ms、SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目 · 3951.539167ms、C01 终止后点「开始」开出新一轮并清除终止标记 · 3886.992208ms、C02 清除标记后 refine next 能正常领取 · 3388.433292ms、C06 终止与再开都不影响在途运行交回执 · 3515.627708ms、C07 反复终止-再开循环每次都清除标记并恢复派发 · 3540.041834ms、SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答 · 3807.460084ms、SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案 · 3780.018667ms、SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致 · 3251.832291ms、SC-TASK-REFINE-01 在途卡片与统计联动 · 2134.079834ms、SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage · 2487.865917ms、SC-TASK-01 空任务与文档任务空态 · 2342.6545ms、SC-TASK-06 全局搜索筛选与读取失败恢复 · 5756.398458ms、SC-TASK-13 启动预览排除已认领与离开面板零确认读 · 5106.942708ms、6.2 合回成功才算完成 · 2172.977167ms、8.6 运行中展示当前条目已用时长计数与逐条绿红的记录 · 2466.191834ms、8.8 AI 测试分区文案中英文同步 · 3080.653792ms、SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度 · 3349.804833ms、SC-TR-02 未知类型文件跳过并说明且不判失败 · 2355.72875ms、SC-TR-06 Python 组失败时核验失败并写明组与命令 · 2336.443917ms、SC-TR-07 声明的 Python 命令被复验消费 · 2340.9795ms、SC-TR-08 Python FAILED 行计为失败用例 · 2113.332708ms、SC-TR-09 识别不了的输出不伪造用例条数 · 2129.621083ms、SC-TR-10 JS 与 Python 两组各用运行器并按序记录 · 2128.188291ms、SPEC-05 SC-07 领取跳过已测试条目且看板状态一致 · 3485.579041ms、SC-TASK-VERIFY-01 核验异步任务闭环 · 3521.700458ms、SC-TASK-VERIFY-02 运行中互斥与完成解除 · 3613.973333ms、SC-PROG-01 测试运行中卡片实时显示具体用例与计数 · 3427.328958ms、SC-PROG-02 测试失败后不重跑即可见失败用例与计数 · 2314.131875ms、SC-PROG-03 非用例输出不显示假用例且结论照常 · 4614.170791ms、SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变 · 2221.121583ms、SC-44 运行记录页签已打开时合回失败状态随账本刷新 · 5477.300791ms、SC-40 运行记录显示工作区路径与状态 · 3580.927667ms、SC-41 「交回分析」的回执显示原因 · 2726.259291ms、SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回 · 4277.558917ms、SC-43 合回失败挂起时运行记录如实显示合回失败 · 2637.137083ms
- 失败用例：SC-03 beta 模式缺省端口 7777
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs
- 错误信息：命令启动（默认模式）缺省端口应保持 8888，实际 7777

'7777' !== '8888'
