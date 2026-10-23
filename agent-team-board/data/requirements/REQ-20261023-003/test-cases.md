# 测试用例 — REQ-20261023-003 对齐浏览器版的界面可见的功能，移植到 JavaFX 版。包括需求，发布，任务，命令和设置的所有界面可见的功能

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 本单按人工决策 q2 按模块/批次分轮实施；本轮批次 =「命令」模块 JavaFX 迁移
>（REQ-20260920-004 / BUG-20260921-009 / BUG-20260921-010 / REQ-20260922-001 逐单对照见 alignment.md）。
> Java 侧：TestNG 用例（desktop/）+ JaCoCo board.core/board.vm 分支 100% 门禁；
> npm 侧：java-desktop-req-20261023-003.test.mjs（mvn verify 门禁 + 注册表同步比对）。
> board.ui 仅布线不进门禁（沿用 REQ-20261023-001 design 口径）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| C1 | CliRegistry 默认资源装载成功；visibleGroups 过滤 agentOnly（batch/refine/summary/translate/run 整组隐藏、claim/report/hold declare 组内隐藏且分组保留）；allCommands 归一化 agentOnly 并含全部命令 | 高 | 通过 |
| C2 | CliRegistry 自定义 JSON 装载容错：文件缺失/损坏/非数组 → 空清单；分组缺 id、命令缺 name、参数缺 label 跳过该条 | 高 | 通过 |
| C3 | findCommand 精确匹配：'batch delete' 命中（含组信息）；前缀/未注册/null 返回 null | 高 | 通过 |
| C4 | validateRunRequest 拒绝分支全覆盖：command 空、未注册、agentOnly、disabled、args 为 null、args 含 null 元素、携带 `--dir`、携带 `--dir=` 前缀项、必填位置参数不足、必填旗标完全缺失、旗标居末尾无值；通过分支：合法请求与 `--flag=值` 形式 | 高 | 通过 |
| C5 | 参数装配纯函数：buildArgs（空值跳过、带值旗标成对、附加参数按空白切分透传）；previewText（必填占位 `<标签>`、实际值、附加 token、有项目追加 `--dir`、无项目省略）；missingRequired（必填空列出、可空不计） | 高 | 通过 |
| C6 | CliRunner 成功执行：真实 argv（node atb.mjs tokens args --dir root）、cwd=项目根、stdout/stderr/退出码/耗时/展示 argv；非 0 退出码判失败 | 高 | 通过 |
| C7 | CliRunner 拉起失败（node 不存在）→ spawnError 结果不悬挂；同项目并发第二下发 → conflict（含占用命令名、不派生进程）；完成后互斥释放可再执行；不同项目不互斥 | 高 | 通过 |
| C8 | CliRunner 输出上限 512KiB：超出截断并置 truncated；未超不置 | 中 | 通过 |
| C9 | CliRunner 等待中断（InterruptedException）→ 销毁进程并以错误结果收尾，互斥释放 | 中 | 通过 |
| C10 | CommandRecents：加载缺失/损坏/非数组 → 空；逐字段非法记录过滤（name 非串、vals 缺失/非对象/值非串、extra 非串、at 非串）；超 10 截断；record 去重置前并限 10；save 持久化可回读；save 失败静默不抛 | 高 | 通过 |
| V1 | CommandsViewModel.enter：每次进入默认「最近执行」页签；切换项目重载该项目持久化 recents；同项目重复进入不覆盖内存态；未初始化项目 needsBoard 命令 needInit | 高 | 通过 |
| V2 | 浏览与搜索：switchTab 同值无操作；setQuery 按命令名/说明过滤、分组内无匹配隐藏分组、无匹配空态文案；recentModel 过滤已隐藏命令（localStorage/持久化残留记录保留不删除） | 高 | 通过 |
| V3 | 选择与回填：selectCommand 换命令重置参数与附加参数、同命令保留；selectRecent 未知命令/无记录返回 false，正常回填参数+附加参数并提示；updateArgument 就地更新；updateExtra 去首尾空白 | 高 | 通过 |
| V4 | 执行前校验：必填缺失 → 反馈并禁用（missing 联动）；高危命令 → confirmPending 置位（含完整预览）；取消 → 未执行且参数保留提示；确认 → 继续执行 | 高 | 通过 |
| V5 | 执行收敛：成功 → 结果/历史 unshift、历史上限 20 淘汰最旧、recents 去重上限 10 并持久化；失败（非 0 退出）不计 recents；spawnError 失败态；同项目占用 conflict 反馈；running 期间禁用；项目切换后代际不符的迟到结果丢弃 | 高 | 通过 |
| V6 | retryRun：running 时忽略；完成后同命令同参数就地重试 | 中 | 通过 |
| V7 | selectHistory：回看历史条目载入输出区；越界/非法索引清空不抛 | 中 | 通过 |
| G1 | npm 门禁：desktop mvn verify 全绿（TestNG 全部用例 + JaCoCo board.core/board.vm 100% 分支），jacoco.csv 断言本轮新增类（CliRegistry/CliRunner/CommandRecents/CommandsViewModel）零漏分支 | 高 | 通过 |
| G2 | 注册表同步：desktop 资源 cli-commands.json 与 scripts/lib/cli-registry.mjs 双向一致（分组顺序/标签/agentOnly、命令清单与顺序、desc/danger/long/serve/disabled/needsBoard/options/args 元数据），防止 Java 清单漂移 | 高 | 通过 |
