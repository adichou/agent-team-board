# API 参考 — 命令行接口

> 初稿（系统自动生成）：对 package.json bin 清单里的每个命令执行 --help，把用法原文结构化收录。

## atb

`atb` 是 npm 安装后得到的命令行入口。它本身是一个 POSIX sh 包装脚本（`bin/atb`），只负责定位插件根目录，再执行 `node scripts/atb.mjs --via-wrapper` 并把参数原样透传；所以对包装器执行 `--help`（如 `sh bin/atb --help`）等价于 `node scripts/atb.mjs --help`，退出码为 0。下面是 `--help` 的实际输出。

```text
atb —— 智能体团队看板 CLI

用法：
  atb init                                     初始化 agent-team-board/（data/ 用户数据 + runtime/ 应用数据）
  atb migrate                                  旧布局（docs/agent-team-board/）一键迁移到新布局（幂等）
  atb rebuild                                  从 git 历史重建条目状态（clone 后恢复看板；仅 runtime 条目
                                               状态为空时允许；对 git 只读，不产生提交）
  atb new req  <标题> [--desc <描述>] [--accept]  创建需求（缺省状态 submitted；--accept 一步创建并接受）
  atb new bug  <标题> [--desc <描述>] [--accept]  创建 Bug（缺省状态 submitted；--accept 一步创建并接受；
                                               一律独立 Bug，引入来源写 design.md）
  atb claim <ID> [--by <会话标识>]             认领条目（accepted/planned → in-progress，原子锁）
  atb rename <ID> <新标题> [--desc <文本|->]   更改待接受条目标题与描述（仅待接受；--desc - 从 stdin 读多行，
                                               可省略标题仅改描述，标题/描述一次保存）
  atb delete <ID>                              删除待接受条目（目录整体移除，不可恢复；一并清理关联工作区及专属且已提交的测试文件）
  atb status <ID> <状态> [--force]            变更状态；accepted/planned/done 仅限人工在终端执行；
                                               --force 越过待人工决策未答项的确认完成拦截（显式二次确认后）
  atb report <ID> [--framework 名称] [--summary 文本] [--by 会话] [--run RUN-ID]
                                               写 test-report.md，标记待人工确认完成（--run 关联批量执行）
  atb worktree-cleanup <ID> [--at-current]     重试已合回条目的工作区清理；--at-current 在包含原合回提交的当前 dev 上重新复验；
                                               --release --reason "<原因>" 解除清理记录（人工专属）：不再复验，
                                               工作区与分支保留、条目可重新认领后继续开发
  atb return-analysis <ID> --reason 短句 [--by 会话]
                                               交回分析（REQ-20261125-005）：怀疑已确认用例有误时，
                                               条目退回已接受、工作区停放，重新走 AI 分析
  atb loop next [--by 会话]                    worker 领取一项（原子预留 + 项目实施互斥；领取即开新一轮，队列只看条目状态）
  atb loop check                              主调度最小核对（当前项/计数/nextAction，≤2KiB）
  atb loop prompt [--json]                    输出主调度提示词（复制到 Agent 会话开一轮）
  atb loop abort                              终止本轮（停止派发后续项；在途需人工停止）
  （批次子命令已移除：执行 atb batch 只会给出迁移提示，存量账本保留只读——REQ-20261201-012）
  atb run receipt <RUN-ID> --result reported --report-ref 文件
                                               上报回执（reported 必带 --report-ref：条目 test-report 相对引用）
  atb run receipt <RUN-ID> --result blocked|failed --reason 短句
                                               [--safe-to-continue|--no-safe-to-continue]
  atb run receipt <RUN-ID> --result returned --reason 短句
                                               交回分析（REQ-20261125-005）：条目退回已接受、
                                               工作区停放待重新分析
                                               阻塞/失败回执（必带 reason；≤2KiB，详细错误落盘后引用）
  atb run release <RUN-ID> [--reason 短句]     释放未认领的预留（认领冲突换单等）
  atb run autocommit <RUN-ID>                  重试到待测试自动提交（REQ-20260911-009；幂等，
                                               已提交分组不重复；仅 reported 运行可重试）
  atb hold declare <ID> (--question 问题)... [--reason 短句] [--run RUN-ID] [--by 会话]
                                               worker 声明条目待人工决策（附问题清单；随后仍交 blocked 回执）
  atb hold list [--all]                        待人工确认清单（等待时长 / 未答计数 / 原因；不随批次结束消失）
  atb hold show <ID>                           单条详情（问题清单 / 作答进度 / 事件留痕）
  atb hold answer <ID> --q <问题号> --text <答复> [--note 补充] [--by 人工]
                                               人工补决策（仅人工；支持草稿，缺项时复工禁用）
  atb hold resume <ID> [--by 人工]             人工复工（决策齐备 → 条目回已计划队列重新取单）
  atb hold cancel <ID> [--note 说明] [--by 人工]
                                               人工作废声明（条目状态不变）
  atb confirm list [--all]                     挂起确认清单（自动提交不完整 / AI 分析问题；REQ-20260914-001）
  atb confirm show <ID>                        单条详情（文件状态 / 问题与作答 / 核验结果 / 事件留痕）
  atb refine hold <RUN-ID> --reason 短句 (--question 问题)... [--background 背景]
                                               worker 声明分析挂起（待人工确认分析；只挂起当前条目，队列继续）
  atb list [--type req|bug] [--status <状态>]  列出条目（--json 输出 JSON）
  atb show <ID>                                查看条目详情（--json 输出 JSON）
  atb move <BUG-ID> [--req <REQ-ID>|--standalone]
                                               移动 Bug 归属
  atb prune-locks [--dry-run]                  清理失效认领锁（条目不在办/不存在/已过期的锁）
  atb serve [--port N] [--open] [--log FILE]   后台启动看板服务；--open 同时打开系统浏览器

终端命令（REQ-20261126-001；经 package.json 的 bin 声明安装，装好后直接敲 atb …，无需 node 全路径）：
  用 npm pack 在发布包目录打出安装包，再 npm install -g <安装包路径> 安装 atb 命令；
  卸载用 npm uninstall -g agent-team-board。

AI 测试（REQ-20260908-024；第三套实时 loop：Agent 以 QA 身份给「待测试」条目只补用例，不改业务实现——
队列是已上报测试报告、等待人工确认完成的条目，按上报时间最旧优先；同一时间只跑一个运行，不占项目实施互斥；
领取即开一轮，无需 create）：
  atb test next [--by 会话]                QA 子 Agent 领取一条待测试条目（回执带工作区路径、条目目录与 QA 指引）
  atb test check                           主调度最小核对（≤2KiB；nextAction=dispatch 可领取 / continue 等回执 / stop 结束）
  atb test prompt [--json]                 输出主调度提示词（复制到 Agent 会话开一轮）
  atb test abort                           终止本轮（停止派发后续项；在途需在对应子代理会话人工停止）
  atb test done <RUN-ID> --summary <要点> [--issue <问题>]...
                                           完成回执（只增用例核验：已有用例未被改动、lint 0 错误 0 警告、新用例真实执行；
                                           绿灯红灯都如实记录，红灯不算核验失败；合回成功才算完成，有红灯时条目自动退回已计划）
  atb test fail <RUN-ID> --reason <短句>   失败回执（无法补用例时登记原因；条目仍在待测试）
  atb test release <RUN-ID> [--reason 短句]  释放未回执的领取（没开始就换单等）

需求完善（REQ-20260907-003；REQ-20260908-020 起面向已接受单批量补 README 说明文档，涉及 UI 需含界面展示；design/test-cases 留待开发阶段；全程保持 accepted，不占实施互斥；REQ-20261201-012 起为实时 loop，无需 create）：
  atb refine next [--by 会话]                子 Agent 领取一项（并行 ≤3：不同子代理同时领取不同条目；在途满 3 提示等待回执；领取即开新一轮）
  atb refine done <RUN-ID> --summary <要点>  完成回执（须真实改过条目文档；无红灯用例须 --no-red-tests --reason 具体原因；
                                               核验通过后系统提交本单文档与登记用例，提交完成才记完善成功）
  atb refine fail <RUN-ID> --reason <短句>   失败回执
  atb refine release <RUN-ID> [--reason 短句] 释放未回执的预留
  atb refine check                           主调度最小核对（≤2KiB；在途列表 + nextAction=continue 即补派）
  atb refine abort                           终止本轮分析（停止派发后续项；在途需在对应子代理会话人工停止）

发布文档 AI 总结（REQ-20260921-008；文档编写三阶段（REQ-20260921-012）阶段一「默认语言先行」；
独立锁 summary.lock，与 AI 分析 / AI 开发互不占用；只总结默认语言四个发布文档，人工审查与提交
在看板「文档编写」页执行）：
  atb summary start --id <BLD-ID> [--by 会话]  启动一轮 AI 总结（返回 runId + 提示词）
  atb summary file <RUN-ID> --file <文件名> --state <summarizing|summarized>
                                              逐文件进度回执（正在总结 / 已总结待审核）
  atb summary done <RUN-ID> --summary <要点>   完成回执
  atb summary fail <RUN-ID> --reason <短句>    中断回执（不悬挂「正在总结」，可重启续跑）
  atb summary show [RUN-ID]                    进度视图（x/4、当前文件、锁占用）

发布文档 AI 翻译（REQ-20260921-012；阶段二「AI 翻译与审查」——默认语言四文件全部人工审核后，
以已审核默认语言文档为唯一基准产出剩余语言文档；独立锁 translate.lock，与总结/分析/开发互不占用）：
  atb translate start --id <BLD-ID> [--by 会话] 启动一轮 AI 翻译（默认语言 4/4 已审核才可启动；
                                                返回 runId + 提示词；基准更新时按最新磁盘基准）
  atb translate file <RUN-ID> --file <文件名> --state <translating|translated>
                                              逐文件进度回执（正在翻译 / 已翻译待审核）
  atb translate done <RUN-ID> --summary <要点> 完成回执（待翻译文件均进入已翻译待审核）
  atb translate fail <RUN-ID> --reason <短句>   中断回执（残留「正在翻译」回退，不悬挂）
  atb translate show [RUN-ID]                   进度视图（x/N、当前文件、锁占用；缺省最新 run）

发布文档 AI 校对（REQ-20260924-001；默认语言文档错别字与语言习惯行文规范核查，
校对只读不改文档；独立锁 docscheck.lock，与总结/翻译/分析/开发互不占用）：
  atb docscheck start --id <BLD-ID> [--by 会话] 启动一轮 AI 校对（默认语言文件 pending；返回 runId + 提示词）
  atb docscheck file <RUN-ID> --file <文件名> --state <checking|pass|fail> [--issues <问题清单>]
                                              逐文件结果回执（fail 必带 issues：行号/原文片段与修改建议）
  atb docscheck done <RUN-ID> --summary <要点>  完成回执（核查结果自动上报看板展示）
  atb docscheck fail <RUN-ID> --reason <短句>   中断回执（残留「核查中」回落，不悬挂）
  atb docscheck show [RUN-ID]                   结果视图（pass/fail/pending、问题清单；缺省最新 run）

AI 技能核对（REQ-20261201-007；以已审核的发布文档为口径，只读核对项目根 skills/ 下的技能及配套文档，
只读核对：不修改、不保存、不提交任何技能文档；独立锁 skillscheck.lock，与总结/翻译/校对/分析/开发互不占用）：
  atb skillscheck start --id <BLD-ID> [--by 会话] 启动一轮 AI 技能核对（返回 runId + 提示词；默认语言文档全部已审核才可启动）
  atb skillscheck issue <RUN-ID> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"
                                                回执一条建议（缺失类建议 --orig 可为空串，但不可省略）
  atb skillscheck done <RUN-ID> --summary <要点>  完成回执（建议自动回显到看板，供人工逐条接受 / 拒绝）
  atb skillscheck fail <RUN-ID> --reason <短句>   中断回执（看板显示原因并提供重试入口）
  atb skillscheck show [RUN-ID]                   结果视图（清单 / 建议 / 决断 / 锁占用；缺省最新 run）

提交索引（REQ-20260911-009；条目 ↔ commit 双向查询，只读）：
  atb commit log <ITEM-ID>                     查该单全部提交（hash+消息；账本与 git 历史合并）
  atb commit which <HASH|消息文本>             从提交反查条目（消息含单号 REQ-/BUG-）
  （人工触发的批量 commit 命令组已随 REQ-20260911-010 回退下线；本地提交唯一路径为
   开发完成到待测试的自动提交，见 atb run autocommit）

状态机：submitted → accepted → planned → in-progress → done（人工驳回：done → in-progress、accepted → submitted、planned → accepted 移出计划）
```

### 补充：API 接口文档命令组（`atb apidocs`）

总 `--help` 文本里没有列出 `apidocs` 命令组，但该命令实际存在且可用。它以版本计划为单位生成并核对接口文档，放在「提交索引」段之后、状态机一行之前。单独执行 `atb apidocs` 或参数错误时，会输出下面的用法块，并以 `✗` 开头、退出码非 0。下面是 `atb apidocs` 不带参数时的实际输出（退出码 1）：

```text
✗ 用法：
  atb apidocs start --id <BLD-ID> [--by 会话]   生成 API-export.md / API-bin.md 初稿并返回查漏补缺提示词（runId 形如 api-…）
  atb apidocs issue <RUN-ID> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"
                                                回执一条差异（缺失 = 代码里有、初稿没有或写错；多余 = 初稿里有、代码里没有或已变）
  atb apidocs done <RUN-ID> --summary <要点>    收尾回执（差异自动回显看板，供人工逐条接受 / 拒绝）
  atb apidocs fail <RUN-ID> --reason <短句>     中断回执（看板显示原因并提供重试入口）
  atb apidocs show <RUN-ID>                     视图（初稿全文 / 差异 / 决断 / 状态；缺省最新 run）
  atb apidocs finalize --id <BLD-ID>            定稿：初稿写入项目根并登记为发布文档（差异全部决断后才可用）
（检测：项目根 package.json + scripts/tests/{export,bin} 目录存在性；初稿写在版本运行目录 api-docs/ 下，
 不进发布文档清单；独立锁 apidocs.lock，与总结/翻译/校对/技能核对/分析/开发互不占用）
```

阅读提示：loop 段里「（批次子命令已移除…）」一行是说明文字，不是命令。
