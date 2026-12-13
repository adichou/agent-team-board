# BUG-20261212-008 定时测试失败：H4 Skill 回执速查与 CLI 帮助按结果说明必填参数 等 23 条用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-12T13:20:11.381Z

## 现象

- 来源：定时任务自动登记（REQ-20261030-001）
看板定时任务「每天自动化测试」在 2026-12-12T13:12:19.509Z 触发的全量测试有未被排除的失败用例，由看板自动登记。

- 失败用例：H4 Skill 回执速查与 CLI 帮助按结果说明必填参数
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/receipt-usage-hint.test.mjs
- 错误信息：ENOENT: no such file or directory, open '/Users/adichou/Documents/src/agent-team-board/skills/agent-team-board/SKILL.md'
- 失败用例：SC-02 目录结构与技术栈文件就位
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：skills/atb-req/atb-test-writing.md 应存在
- 失败用例：SC-05 references 条件表述与测试规范抽取
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：skills/atb-req/atb-test-writing.md 应存在（暂留）
- 失败用例：SC-02 说明段落全部消失，命令一条不少，共 107 行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：用法应共 107 行（删 23 行说明、合并组间残留空行并去掉末尾空行；REQ-20261210-011 再移除 atb test 组 9 行命令与 1 行组间空行），实际 109 行

109 !== 107
- 失败用例：SC-2S-09 真实执行两个脚本读到大于 0 的分支覆盖率
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs
- 错误信息：测试进程应真实执行过（标记文件缺失）

false !== true
- 失败用例：SC-BUILD-FLOW-13 轮询随进出收敛
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/build/build-workflows.test.mjs
- 错误信息：空闲停留期间全局轮询应推进第 1 拍

空闲停留期间全局轮询应推进第 1 拍

expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false

Call Log:
- Timeout 2000ms exceeded while waiting on the predicate
- 失败用例：SC-08 重新生成后摘要区同步更新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs
- 错误信息：重新生成后摘要区应换成新报告（配置变更新增 0），实际：配置变更 · OK 详情 / 测试用例变更 · OK · 已登记用例共 0 条 详情 / 公开接口变更 · OK 详情 / 需求说明文档变更 · 无变更 详情

false !== true
- 失败用例：SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs
- 错误信息：分析主调度应区分需求与 Bug 的用例分组依据
- 失败用例：SC-CONFIRM-14 关闭后迟到成功不发布
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirms.test.mjs
- 错误信息：迟到成功不向已关闭面板发布「已确认恢复」toast——面板已关，确认端点轮询停增，：boardPolls

迟到成功不向已关闭面板发布「已确认恢复」toast——面板已关，确认端点轮询停增，：boardPolls

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：SC-CRONFOOT-01 空列表时底部说明写清全量测试与覆盖率耗时统计
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
- 错误信息：底部说明应分五行且与定稿中文逐字一致（现为一整段、提 Bug 条件没讲清的旧说明）
+ actual - expected

  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。\n' +
    '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。\n' +
+   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
-   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过 2 秒也告警；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
    '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。\n' +
    '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。'
- 失败用例：SC-CRONFOOT-02 切换英文后底部说明同步更新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
- 错误信息：切换语言前应显示五行中文说明
+ actual - expected

  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。\n' +
    '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。\n' +
+   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
-   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过 2 秒也告警；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
    '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。\n' +
    '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。'
- 失败用例：SC-MR-01 空闲时立即运行直接提交并落账
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs
- 错误信息：triggerAt 应为受理时刻：2026-11-30T10:00:36.600Z
+ actual - expected

+ '2026-11-30T10:00:36.600Z'
- '2026-11-30T10:00:30.000Z'
                     ^
- 失败用例：SC-TP-01 定时测试运行期间AI面板的提示
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs
- 错误信息：两个面板均提示定时测试在运行

expect(locator).toContainText(expected) failed

Locator: locator('#runsView')
Timeout: 5000ms
- Expected substring  -  1
+ Received string     + 32

- 定时测试运行中
+
+     
+     
+       
+         AI 分析
+         AI 开发
+         AI 总结
+         AI 翻译
+         定时任务
+       
+       去新建 Zcode 会话（未检测到）去新建 Codex 会话（未检测到）
+     
+       
+         
+         
+         
+       
+         AI 分析 loop
+         AI 分析：对已接受条目批量补全文档——需求补 README（描述 + 验收标准；涉及 UI 需含界面展示），Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须提供可交互 ui-demo.html 演示）。派子代理只补文档：条目保持已接受、不写业务源码、未知事实标「待确认」。
+         候选：已接受未完善 0 项（每轮实时读取，含本轮新接受的单）
+         暂无可完善候选：已接受条目均已完善（或尚无已接受条目）。
+       
+       
+     
+       
+         待处理队列
+         最近 0 条 / 共 0 条
+       
+       暂无待处理条目。
+     
+       
+   

Call log:
  - 两个面板均提示定时测试在运行 locator('#runsView') with timeout 5000ms
  - waiting for locator('#runsView')
    14 × locator resolved to <section id="runsView" aria-label="任务" class="runs-view">…</section>
       - unexpected value "



        AI 分析
        AI 开发
        AI 总结
        AI 翻译
        定时任务

      去新建 Zcode 会话（未检测到）去新建 Codex 会话（未检测到）






        AI 分析 loop
        AI 分析：对已接受条目批量补全文档——需求补 README（描述 + 验收标准；涉及 UI 需含界面展示），Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须提供可交互 ui-demo.html 演示）。派子代理只补文档：条目保持已接受、不写业务源码、未知事实标「待确认」。
        候选：已接受未完善 0 项（每轮实时读取，含本轮新接受的单）
        暂无可完善候选：已接受条目均已完善（或尚无已接受条目）。




        待处理队列
        最近 0 条 / 共 0 条

      暂无待处理条目。


  "
- 失败用例：SC-08 npm静默时全量测试在lint进程结束后开始（进程边界）
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs
- 错误信息：静态检查结束时间应为 lint 进程结束时刻
+ actual - expected

+ '2026-12-04T09:30:21.800Z'
- '2026-12-04T09:30:17.000Z'
                    ^
- 失败用例：SC-01 运行中显示当前阶段与已用时间并随执行推进
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-stage-run-req-20261204-001.test.mjs
- 错误信息：静态检查开始时间应为运行开始时刻
+ actual - expected

+ '2026-12-04T09:30:09.600Z'
- '2026-12-04T09:30:05.000Z'
                     ^
- 失败用例：SC-QA-02 英文下lint失败排除计数覆盖率与耗时告警都不残留中文
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tasks-result-qa-req-20261204-002.test.mjs
- 错误信息：英文下最近一次摘要应包含「Slow-case alert: 1 case(s) took longer than 2 seconds」：Failed Manual run Triggered 12-03 10:30 · duration 1m0s 3 passed / 1 failed 1 expected red lights of not-yet-developed items excluded Branch coverage 50.00%, down 2.00% from baseline 52.00%, alert Slow-case alert: 1 case(s) over the limit Retained failures: 1 case(s) npm test failed (1 kept failure) View output Run history (1)

false !== true
- 失败用例：SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs
- 错误信息：页签应仍是既有的六个，不为运行结果新开页签：["AI 分析","AI 开发","AI 总结","AI 翻译","定时任务"]
+ actual - expected

  [
    'AI 分析',
    'AI 开发',
-   'AI 测试',
    'AI 总结',
    'AI 翻译',
    '定时任务'
  ]
- 失败用例：拨快一小时到期检查触发降到个位数且任务照常启动
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs
- 错误信息：拨快一小时的到期检查触发应不超过 10 次（实际 36003 次——调度器仍在固定间隔空转）
- 失败用例：SC-2S-01 先执行 npm run lint 通过后再执行 npm run test:coverage
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs
- 错误信息：静态检查开始时间应为运行开始时刻
+ actual - expected

+ '2026-12-09T09:30:10.600Z'
- '2026-12-09T09:30:05.000Z'
                    ^
- 失败用例：testSyncCommandLoggedWithCommandDurationAndRequestId
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs
- 错误信息：首屏应发起提交状态查询

首屏应发起提交状态查询

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：界面缺陷必须补演示才可完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：领取指引应覆盖 UI Bug
- 失败用例：页面接受需求后才能启动分析并由 Agent 领取
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：领取指引应说明需求文档范围
- 失败用例：SC-TASK-VERIFY-01 核验异步任务闭环
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/verify-async.test.mjs
- 错误信息：测试运行期间（闸门未放行）看板接口照常响应——不出现整页冻结：() => f.requests('GET', '/api/board').length

测试运行期间（闸门未放行）看板接口照常响应——不出现整页冻结：() => f.requests('GET', '/api/board').length

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 当次运行：cr-mxkfplq3-t8hu · 触发 2026-12-12T13:12:19.509Z · 退出码 1 · 耗时 471836ms
- 结果摘要：npm test 失败（保留 23 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符）；分支覆盖率 46.45%（基准 45.74%，未下降）；用例耗时告警：198 条用例超过上限：SC-NPM-02 包入口存在且各清单版本一致 · 2063.847ms、SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint · 2330.539709ms、SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令 · 2254.560834ms、SC-CLAUDE-01 发行包移除 Claude 专用写入守卫 · 2526.117666ms、SC-03 扩展技能落地仓库且 ATB 专属锚点齐全 · 2063.857292ms、SC-02 通用规范覆盖四要素、用例体内标注与单号归属规则 · 2014.520792ms、SC-02 开发薄入口技能有指向测试规范的可用入口 · 2013.447291ms、SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒 · 4144.041458ms、SC-2 批量提交徽标用例整文件门禁：全部通过且目标用例低于1500毫秒 · 5810.476709ms、SC-API-07 差异回执与清单展示 · 2025.9395ms、SC-API-10 定稿后随文档合并入库 · 2635.019ms、SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退 · 3220.101333ms、页面提交发布文档时只包含引用的本地图片 · 2583.555708ms、页面提交区分仅图片变化与全部无变化 · 3136.151333ms、SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退 · 2864.3105ms、Agent 领取三类文档任务时提示词使用发行版本号 · 2286.31ms、多语言自定义文档翻译提示词按文件派发 · 3333.491375ms、SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过 · 4493.62875ms、实际中英文发布文档在审查页展示正确图片和链接 · 2521.629542ms、SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵 · 4527.788375ms、SC-BUILD-DOC-16 校对决断运行隔离与非终态 · 2112.522417ms、SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开 · 2181.44375ms、SC-GUIDE-03 审核门禁计入 GUIDE · 2193.412709ms、SC-GUIDE-04 翻译与校对提示词纳入 GUIDE · 4074.160334ms、SC-GUIDE-05 文档提交包含 GUIDE.md · 2253.095417ms、SC-GUIDE-09 审核缺口与计数刷新后保持 · 2523.815042ms、SC-SKILL-01 检测并列出技能及配套文档 · 2571.249917ms、SC-SKILL-02 技能核对提示词与启动门禁 · 4736.086583ms、SC-SKILL-03 核对回执与清单展示 · 3073.050834ms、SC-SKILL-04 人工确认与决断持久化 · 3066.533667ms、SC-SKILL-05 文档合并前的技能核对门禁 · 4240.996792ms、SC-SKILL-06 文档合并时应用已接受的技能文档修改 · 2767.1735ms、SC-SKILL-07 原文已变化时暂停应用 · 2310.999417ms、SC-SKILL-09 中断门禁与重试新一轮不带入旧决断 · 3334.379542ms、SC-SKILL-10 原文片段出现多次时暂停应用 · 2286.001167ms、SC-SKILL-11 缺失类建议合并时按位置插入或追加 · 2129.1855ms、SC-SKILL-12 不在 dev 分支时合并被拦 · 2470.48ms、构建状态事件保存选中版本，刷新两次恢复 · 2149.560333ms、SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵 · 3720.845667ms、SC-BUILD-FLOW-13 轮询随进出收敛 · 10100.838584ms、SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单 · 2164.603584ms、SC-01 确定失败后提供查询版本入口且查到即收口不重复上传 · 2269.557458ms、SC-CMD-01 命令目录搜索与清除 · 2790.357625ms、SC-CMD-10 最近记录项目隔离与切回 · 2022.056041ms、SC-PROJECT-15 初始化落盘分支与首单 · 2233.93075ms、SC-01 最近一次成功上报覆盖旧摘要且重读不重跑 · 2911.185083ms、SC-01 流转收尾收起菜单后点菜单项能自动恢复 · 11922.563541ms、默认上限 12 MiB 边界：恰超一字节被拒恰少一字节受理 · 5771.886917ms、SC-01 待测试档需求卡片不再出现提交号（多条关联提交） · 3972.481958ms、SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交） · 3143.162625ms、SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号 · 7008.810041ms、SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」 · 3132.1325ms、SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号 · 6357.223125ms、SC-BUG-32-01 弹层只列本分类有变更文件的提交 · 3383.86175ms、SC-BUG-32-02 超过一笔提交时标明排序方向 · 3019.624959ms、SC-01 测试详情的复制是标题行图标并与关闭同行 · 3858.882916ms、SC-02 切换文件后标题行复制随当前文件变化 · 2953.125333ms、SC-03 配置与文档详情的复制同样在标题行 · 3223.38425ms、SC-04 空分类的标题行不显示复制 · 2490.298042ms、SC-05 标题行复制失败保留原剪贴板且可重试 · 2820.442375ms、SC-06 标题行复制提示随界面语言切换 · 3244.6065ms、SC-07 配置与文档详情的说明行保持显示 · 2817.004ms、SC-08 切换测试文件后代码差异说明行保持隐藏 · 2620.658208ms、SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口 · 3698.728166ms、SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示 · 2608.187291ms、SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口 · 2940.360958ms、SC-BUG-005-04 弹层只列当前分类下有文件的提交 · 3520.606042ms、SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层 · 2727.473708ms、SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新 · 2999.703834ms、SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成 · 2940.9975ms、SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵 · 2025.393958ms、SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息 · 2493.471667ms、SC-01 基线可用时测试行显示文件数与登记用例总数 · 3484.405708ms、SC-03 无登记用例总数时测试行省略用例段 · 3052.788875ms、SC-02 测试行描述与其他三行同模板 · 2479.032125ms、SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 · 2433.594292ms、SC-REQ-AIBLK-01 概况五态独立反馈 · 2651.700584ms、SC-REQ-AIBLK-03 blocker 侧栏五态与重试 · 5940.003458ms、SC-REQ-AIBLK-06 分阶段失败重试与忙态防重复 · 9585.36825ms、SC-REQ-AIBLK-07 确认成功态与计数口径 · 3082.858875ms、COV-DEMO-TAB-01 页签形态矩阵、迟到回调隔离与失败形态 · 3292.914541ms、SC-REQ-DEMO-03 模拟保存失败不谎报 · 2484.088625ms、SC-REQ-DEMO-04 场景切换与未保存保持 · 2548.90725ms、SC-REQ-HOLD-11 旧项目清单迟到隔离 · 3253.286334ms、SC-REQ-HOLD-12 正式命令页作废声明 · 2506.706583ms、SC-REQ-LIFE-03 驳回再接受与计划重入完整历史 · 2468.585708ms、SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更 · 2409.644917ms、报告不再做基线用例对照并按提交列出测试文件 · 3756.640709ms、SC-01 右栏直接显示代码差异 · 2533.573541ms、SC-02 测试差异把同处旧行和新行放在一起 · 2786.882625ms、SC-03 配置差异沿用同一种文件内顺序 · 2477.987042ms、SC-04 复制结果保留区域标题提示和差异顺序 · 2848.271333ms、SC-05 新增删除和长差异在独立代码区展示 · 3149.292541ms、SC-01 分析阶段测试文件开发后修改归修改 · 3560.655625ms、SC-02 分析阶段文件开发未改不计开发净变化 · 2733.662791ms、SC-03 关联范围总用例包含开发未改用例 · 2701.960292ms、SC-05 开发增删用例计入净变化且删除不计总数 · 2679.772792ms、SC-06 开发改后还原不计净变化 · 2694.609875ms、SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 · 3427.842708ms、SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数 · 3274.154583ms、SC-BUG-05-03 左栏按提交时间线列出有文件的提交 · 2963.945625ms、SC-11 看板详情经「解除清理记录」解除并保留工作区 · 3299.386042ms、SC-12 看板解除失败时保留原因并可重试 · 2949.33225ms、SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口 · 2356.477583ms、SC-14 英文界面下解除入口、确认框与提示均为英文 · 2405.539667ms、SC-25 解除请求在途时按钮置灰且确认框不关闭 · 2968.040167ms、SC-26 解除接口与服务端拒绝原因如实呈现且可重试 · 2621.514875ms、SC-27 确认框细节、遮罩关闭与成功后卡片标注 · 3036.892625ms、SC-28 确认框按 Esc 关闭后详情保持打开 · 2585.010458ms、SC-01 复验进行期间 /api/health 立即返回且任务显示 lint 阶段 · 3170.283916ms、SC-04 进行中提示条显示阶段并在刷新后保持、阶段推进随之更新 · 5216.248666ms、SC-06 进行中重复请求返回已在进行中且不启动第二次复验 · 2732.661584ms、SC-08 失败结论与步骤记录文件口径与同步版一致 · 2753.062708ms、SC-09 全部通过时收口待处理关闭且结论与同步版一致 · 4850.282667ms、SC-11 复验进行中 dev 前进时结果作废 · 2888.247583ms、SC-12 复验进行中服务重启不记通过且条目仍可复验 · 3229.698584ms、SC-13 中断后再次复验可完整走完 · 3163.738125ms、SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口 · 5245.511083ms、SC-SETTING-19 操作 toast 轮询重翻幂等不叠字 · 5484.214125ms、SC-SETTING-20 toast 中英往返与 en 重翻幂等 · 2236.880292ms、SC-SETTING-18 配置读取保存迟到成功与错误矩阵 · 2769.818459ms、SC-15 排序菜单展开时自动刷新不重建入口 · 2649.469541ms、SC-BUG-004-13 读取失败恢复后的筛选档往返 · 2672.546666ms、SC-SITE-POLL-03 离线降级与自动恢复 · 5011.53475ms、SC-01 确认并继续立即返回且 lint 挂起期间看板照常响应，放行后合回完成 · 5176.030625ms、SC-02 合回失败时面板显示真实原因而非请求超时 · 4430ms、SC-CONFIRM-DIFF-01 Git差异完整页面矩阵 · 2018.12725ms、SC-LK-01 权限形态归类与如实失败 · 3423.480709ms、SC-LK-03 确认并继续自动清理残留锁后补交成功 · 2287.428708ms、SC-LK-04 活动git进程持锁时不清理不误删 · 2404.686791ms、SC-LK-05 进程探测不可用时保守按瞬时且不清理 · 2240.113666ms、SC-LK-06 清理后重试权限失败仍留痕 · 2304.992667ms、SC-LK-08 查看后出现活动git进程时不清理 · 2242.879333ms、SC-LK-09 重新核验不清理残留锁 · 2166.240666ms、分析挂起到续跑完成的留痕保存在 runtime · 3887.515916ms、Agent 声明决策与页面复工生成多轮 runtime 留痕 · 2922.795333ms、SC-CF-01 重新核验只运行本单涉及用例 · 2946.297917ms、SC-CF-03 无涉及用例时跳过测试复验 · 2283.215959ms、SC-CF-04 涉及用例失败仍拦截确认 · 2246.191042ms、SC-B4-01 一次确认闭环且补交真实入库 · 2382.195792ms、SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文 · 3422.405625ms、SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文 · 8332.768709ms、SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文 · 4668.160333ms、SC-CONFIRM-14 关闭后迟到成功不发布 · 10377.148666ms、SC-CONFIRM-20 分析答复归一完整矩阵 · 2372.582542ms、SC-CONFIRM-21 关闭停止观察与默认终态返回 · 4241.413875ms、SC-MD-01 手工认领在途时到点延后并留痕 · 3567.051708ms、SC-MD-05 定时测试运行中收口不合回结束后自动补做 · 3481.685916ms、SC-MD-02 上报收尾后定时任务可启动 · 3592.088542ms、SC-CT-05 到点被延后时的任务行 · 2397.836542ms、SC-TP-01 定时测试运行期间AI面板的提示 · 5339.190416ms、SC-13 历史轮显示登记前的当时判定 · 3168.66675ms、SC-13 时长文字在秒、分、时的分界上落在正确一侧 · 2286.355334ms、拨快一小时到期检查触发降到个位数且任务照常启动 · 10083.2835ms、testServiceBlockageLoggedWhenEventLoopStalls · 3184.446125ms、testShortStallBelowThresholdDoesNotLogBlock · 7077.334583ms、SC-01 强制收尾需二次确认且取消或空原因不产生改动 · 4350.553875ms、SC-02 未认领的运行强制收尾后释放预留并恢复取单 · 3494.467708ms、SC-03 已认领的运行强制收尾后停放工作区并保留改动 · 3515.597291ms、SC-04 已上报未交回执的运行强制收尾后回已计划并留痕 · 3294.675583ms、SC-05 强制收尾失败时保留确认框且可重试 · 3468.235ms、SC-07 英文界面下强制收尾入口与确认框显示英文 · 3196.053875ms、SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制 · 2334.255583ms、预装页面时钟后推进即触发主轮询 · 2817.665292ms、testSyncCommandLoggedWithCommandDurationAndRequestId · 10830.194166ms、testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold · 3055.073625ms、testNonApiRequestGetsNoRequestIdAndNoPerfRecord · 3054.412458ms、页面终止后 Agent 不能暂停或恢复完善任务 · 2834.681291ms、SC-06 完善任务页按「单条挂起、其余继续」展示 · 2926.481334ms、SC-08 完善任务页待确认横幅中英文同步 · 2876.464375ms、SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目 · 3258.341333ms、C01 终止后点「开始」开出新一轮并清除终止标记 · 3611.158417ms、C02 清除标记后 refine next 能正常领取 · 2920.075875ms、C06 终止与再开都不影响在途运行交回执 · 3008.678125ms、C07 反复终止-再开循环每次都清除标记并恢复派发 · 2850.371917ms、SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答 · 3525.332ms、SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案 · 3399.523083ms、SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致 · 2948.098917ms、SC-TASK-06 全局搜索筛选与读取失败恢复 · 4517.06975ms、SC-TASK-13 启动预览排除已认领与离开面板零确认读 · 2160.015125ms、SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度 · 3194.56ms、SC-TR-02 未知类型文件跳过并说明且不判失败 · 2245.007167ms、SC-TR-06 Python 组失败时核验失败并写明组与命令 · 2125.92575ms、SC-TR-07 声明的 Python 命令被复验消费 · 2114.0345ms、SC-TR-08 Python FAILED 行计为失败用例 · 2127.657167ms、SC-TR-09 识别不了的输出不伪造用例条数 · 2092.617167ms、SC-TR-10 JS 与 Python 两组各用运行器并按序记录 · 2095.837167ms、SC-TASK-VERIFY-01 核验异步任务闭环 · 11035.857833ms、SC-TASK-VERIFY-02 运行中互斥与完成解除 · 3372.650417ms、SC-PROG-01 测试运行中卡片实时显示具体用例与计数 · 3444.690458ms、SC-PROG-02 测试失败后不重跑即可见失败用例与计数 · 2132.952875ms、SC-PROG-03 非用例输出不显示假用例且结论照常 · 4305.821083ms、SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变 · 2220.154584ms、SC-44 运行记录页签已打开时合回失败状态随账本刷新 · 4826.286208ms、SC-40 运行记录显示工作区路径与状态 · 3045.979208ms、SC-41 「交回分析」的回执显示原因 · 2551.662459ms、SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回 · 4172.055ms、SC-43 合回失败挂起时运行记录如实显示合回失败 · 2597.506458ms

引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。

## 复现步骤

1.

## 期望行为

## 追加失败记录 2026-12-12T13:37:46.675Z

- 运行：cr-mxkgcc9l-p6n9 · 触发 2026-12-12T13:30:00.000Z · 结果摘要：npm test 失败（保留 23 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符）；分支覆盖率 46.46%（基准 45.74%，未下降）；用例耗时告警：190 条用例超过上限：SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint · 2263.00425ms、SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令 · 2353.883125ms、SC-CLAUDE-01 发行包移除 Claude 专用写入守卫 · 2399.1995ms、SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒 · 4374.144083ms、SC-2 批量提交徽标用例整文件门禁：全部通过且目标用例低于1500毫秒 · 4450.993ms、SC-API-05 页面检测清单与空态 · 2061.666083ms、SC-API-10 定稿后随文档合并入库 · 2406.71025ms、SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退 · 3041.746625ms、页面提交发布文档时只包含引用的本地图片 · 2780.268875ms、页面提交区分仅图片变化与全部无变化 · 2902.529541ms、SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退 · 2442.296208ms、Agent 领取三类文档任务时提示词使用发行版本号 · 2110.578ms、多语言自定义文档翻译提示词按文件派发 · 3364.073958ms、SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过 · 4187.645875ms、实际中英文发布文档在审查页展示正确图片和链接 · 2587.096375ms、SC-BUILD-DOC-11 五步操作条与审核门禁 · 2033.969ms、SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵 · 4233.75025ms、SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开 · 2134.957875ms、SC-GUIDE-04 翻译与校对提示词纳入 GUIDE · 4241.73475ms、SC-GUIDE-05 文档提交包含 GUIDE.md · 2034.550167ms、SC-GUIDE-09 审核缺口与计数刷新后保持 · 2412.434917ms、SC-SKILL-01 检测并列出技能及配套文档 · 2297.579375ms、SC-SKILL-02 技能核对提示词与启动门禁 · 4316.611583ms、SC-SKILL-03 核对回执与清单展示 · 3187.512083ms、SC-SKILL-04 人工确认与决断持久化 · 2694.008542ms、SC-SKILL-05 文档合并前的技能核对门禁 · 3917.478958ms、SC-SKILL-06 文档合并时应用已接受的技能文档修改 · 2779.049875ms、SC-SKILL-07 原文已变化时暂停应用 · 2187.979875ms、SC-SKILL-09 中断门禁与重试新一轮不带入旧决断 · 3070.723333ms、SC-SKILL-10 原文片段出现多次时暂停应用 · 2071.388333ms、SC-SKILL-11 缺失类建议合并时按位置插入或追加 · 2172.66075ms、SC-SKILL-12 不在 dev 分支时合并被拦 · 2239.8885ms、构建状态事件保存选中版本，刷新两次恢复 · 2073.927916ms、SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵 · 3323.844208ms、SC-BUILD-FLOW-13 轮询随进出收敛 · 10102.9335ms、SC-8-01 等待超时结束并提示可重试 · 15655.733125ms、SC-01 确定失败后提供查询版本入口且查到即收口不重复上传 · 2023.01425ms、SC-CMD-01 命令目录搜索与清除 · 2559.576583ms、SC-01 最近一次成功上报覆盖旧摘要且重读不重跑 · 2821.742625ms、SC-01 流转收尾收起菜单后点菜单项能自动恢复 · 11817.702458ms、默认上限 12 MiB 边界：恰超一字节被拒恰少一字节受理 · 5272.340958ms、SC-01 待测试档需求卡片不再出现提交号（多条关联提交） · 3973.750209ms、SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交） · 3072.671833ms、SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号 · 7002.413792ms、SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」 · 3197.126041ms、SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号 · 6344.472792ms、SC-BUG-32-01 弹层只列本分类有变更文件的提交 · 3719.656083ms、SC-BUG-32-02 超过一笔提交时标明排序方向 · 2571.836ms、SC-01 测试详情的复制是标题行图标并与关闭同行 · 3546.885208ms、SC-02 切换文件后标题行复制随当前文件变化 · 2765.16075ms、SC-03 配置与文档详情的复制同样在标题行 · 3118.017083ms、SC-04 空分类的标题行不显示复制 · 2591.63375ms、SC-05 标题行复制失败保留原剪贴板且可重试 · 2713.818333ms、SC-06 标题行复制提示随界面语言切换 · 3065.239792ms、SC-07 配置与文档详情的说明行保持显示 · 3113.873709ms、SC-08 切换测试文件后代码差异说明行保持隐藏 · 3027.149666ms、SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口 · 3097.065875ms、SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示 · 2883.913084ms、SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口 · 2846.301917ms、SC-BUG-005-04 弹层只列当前分类下有文件的提交 · 3223.615917ms、SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层 · 3136.82825ms、SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新 · 3024.52ms、SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成 · 3010.808375ms、SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息 · 2215.788584ms、SC-01 基线可用时测试行显示文件数与登记用例总数 · 3031.006541ms、SC-03 无登记用例总数时测试行省略用例段 · 3175.859375ms、SC-02 测试行描述与其他三行同模板 · 2560.78025ms、SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 · 2326.991ms、SC-REQ-AIBLK-01 概况五态独立反馈 · 2699.209666ms、SC-REQ-AIBLK-03 blocker 侧栏五态与重试 · 5791.522417ms、SC-REQ-AIBLK-06 分阶段失败重试与忙态防重复 · 9451.104417ms、SC-REQ-AIBLK-07 确认成功态与计数口径 · 3044.714083ms、COV-DEMO-TAB-01 页签形态矩阵、迟到回调隔离与失败形态 · 3341.563666ms、SC-REQ-DEMO-03 模拟保存失败不谎报 · 2420.812958ms、SC-REQ-DEMO-04 场景切换与未保存保持 · 2456.497333ms、SC-REQ-HOLD-11 旧项目清单迟到隔离 · 3275.141584ms、SC-REQ-HOLD-12 正式命令页作废声明 · 2529.272125ms、SC-REQ-LIFE-03 驳回再接受与计划重入完整历史 · 2548.722334ms、SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更 · 2470.715042ms、报告不再做基线用例对照并按提交列出测试文件 · 3546.567458ms、SC-01 右栏直接显示代码差异 · 2828.479208ms、SC-02 测试差异把同处旧行和新行放在一起 · 2809.722ms、SC-03 配置差异沿用同一种文件内顺序 · 2924.730542ms、SC-04 复制结果保留区域标题提示和差异顺序 · 2832.455375ms、SC-05 新增删除和长差异在独立代码区展示 · 3123.231667ms、SC-01 分析阶段测试文件开发后修改归修改 · 3503.934166ms、SC-02 分析阶段文件开发未改不计开发净变化 · 2783.914625ms、SC-03 关联范围总用例包含开发未改用例 · 2666.752167ms、SC-05 开发增删用例计入净变化且删除不计总数 · 2397.318166ms、SC-06 开发改后还原不计净变化 · 2762.676166ms、SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 · 3691.159875ms、SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数 · 3236.513584ms、SC-BUG-05-03 左栏按提交时间线列出有文件的提交 · 2853.264833ms、SC-11 看板详情经「解除清理记录」解除并保留工作区 · 3156.991167ms、SC-12 看板解除失败时保留原因并可重试 · 2418.725959ms、SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口 · 2421.629791ms、SC-14 英文界面下解除入口、确认框与提示均为英文 · 2572.329709ms、SC-25 解除请求在途时按钮置灰且确认框不关闭 · 2505.288541ms、SC-26 解除接口与服务端拒绝原因如实呈现且可重试 · 2941.364209ms、SC-27 确认框细节、遮罩关闭与成功后卡片标注 · 2684.523125ms、SC-28 确认框按 Esc 关闭后详情保持打开 · 2575.594083ms、SC-01 复验进行期间 /api/health 立即返回且任务显示 lint 阶段 · 3195.1985ms、SC-04 进行中提示条显示阶段并在刷新后保持、阶段推进随之更新 · 5159.798333ms、SC-06 进行中重复请求返回已在进行中且不启动第二次复验 · 2818.608666ms、SC-08 失败结论与步骤记录文件口径与同步版一致 · 2730.831166ms、SC-09 全部通过时收口待处理关闭且结论与同步版一致 · 4852.625542ms、SC-11 复验进行中 dev 前进时结果作废 · 2660.634708ms、SC-12 复验进行中服务重启不记通过且条目仍可复验 · 3268.810292ms、SC-13 中断后再次复验可完整走完 · 3762.926334ms、SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口 · 5518.6555ms、SC-SETTING-19 操作 toast 轮询重翻幂等不叠字 · 5755.789084ms、SC-SETTING-20 toast 中英往返与 en 重翻幂等 · 2265.411458ms、SC-SETTING-18 配置读取保存迟到成功与错误矩阵 · 2989.635166ms、SC-01 需求发布任务不再显示副标题且副标题行不占高度 · 2135.351625ms、SC-15 排序菜单展开时自动刷新不重建入口 · 2543.760875ms、SC-BUG-004-13 读取失败恢复后的筛选档往返 · 2663.926708ms、SC-SITE-POLL-03 离线降级与自动恢复 · 5041.823041ms、SC-01 确认并继续立即返回且 lint 挂起期间看板照常响应，放行后合回完成 · 5142.628541ms、SC-02 合回失败时面板显示真实原因而非请求超时 · 4339.789959ms、SC-CONFIRM-DIFF-01 Git差异完整页面矩阵 · 2116.405916ms、SC-LK-01 权限形态归类与如实失败 · 3576.444333ms、SC-LK-03 确认并继续自动清理残留锁后补交成功 · 2282.1625ms、SC-LK-04 活动git进程持锁时不清理不误删 · 2330.404041ms、SC-LK-05 进程探测不可用时保守按瞬时且不清理 · 2306.0605ms、SC-LK-06 清理后重试权限失败仍留痕 · 2280.25625ms、SC-LK-08 查看后出现活动git进程时不清理 · 2237.359166ms、SC-LK-09 重新核验不清理残留锁 · 2185.286208ms、SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目 · 2010.486292ms、分析挂起到续跑完成的留痕保存在 runtime · 3463.730583ms、Agent 声明决策与页面复工生成多轮 runtime 留痕 · 2837.659875ms、SC-CF-01 重新核验只运行本单涉及用例 · 3048.877458ms、SC-CF-03 无涉及用例时跳过测试复验 · 2315.111667ms、SC-CF-04 涉及用例失败仍拦截确认 · 2410.334708ms、SC-B4-01 一次确认闭环且补交真实入库 · 2481.438709ms、SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文 · 3503.143833ms、SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文 · 8337.389291ms、SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文 · 4605.495916ms、SC-CONFIRM-14 关闭后迟到成功不发布 · 10419.302125ms、SC-CONFIRM-20 分析答复归一完整矩阵 · 2395.933875ms、SC-CONFIRM-21 关闭停止观察与默认终态返回 · 4079.99875ms、SC-MD-01 手工认领在途时到点延后并留痕 · 3565.275958ms、SC-MD-05 定时测试运行中收口不合回结束后自动补做 · 3469.168792ms、SC-MD-02 上报收尾后定时任务可启动 · 3525.218916ms、SC-CT-05 到点被延后时的任务行 · 2354.791292ms、SC-TP-01 定时测试运行期间AI面板的提示 · 5358.008792ms、SC-13 历史轮显示登记前的当时判定 · 3177.239625ms、拨快一小时到期检查触发降到个位数且任务照常启动 · 9001.34ms、testServiceBlockageLoggedWhenEventLoopStalls · 3209.402667ms、testShortStallBelowThresholdDoesNotLogBlock · 7090.943708ms、SC-01 强制收尾需二次确认且取消或空原因不产生改动 · 4367.200375ms、SC-02 未认领的运行强制收尾后释放预留并恢复取单 · 3424.08775ms、SC-03 已认领的运行强制收尾后停放工作区并保留改动 · 3321.754584ms、SC-04 已上报未交回执的运行强制收尾后回已计划并留痕 · 3326.143833ms、SC-05 强制收尾失败时保留确认框且可重试 · 3543.156ms、SC-07 英文界面下强制收尾入口与确认框显示英文 · 3235.425333ms、SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制 · 2322.049125ms、testSyncCommandLoggedWithCommandDurationAndRequestId · 10854.495083ms、testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold · 3208.832583ms、testNonApiRequestGetsNoRequestIdAndNoPerfRecord · 2997.755875ms、页面终止后 Agent 不能暂停或恢复完善任务 · 2850.266042ms、SC-06 完善任务页按「单条挂起、其余继续」展示 · 2762.592666ms、SC-08 完善任务页待确认横幅中英文同步 · 2815.546ms、SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目 · 3568.021833ms、C01 终止后点「开始」开出新一轮并清除终止标记 · 3629.677542ms、C02 清除标记后 refine next 能正常领取 · 2950.276833ms、C06 终止与再开都不影响在途运行交回执 · 2917.060667ms、C07 反复终止-再开循环每次都清除标记并恢复派发 · 2738.525833ms、SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答 · 3345.378334ms、SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案 · 3309.615625ms、SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致 · 2905.0055ms、SC-TASK-06 全局搜索筛选与读取失败恢复 · 5385.204583ms、SC-TASK-13 启动预览排除已认领与离开面板零确认读 · 2193.194583ms、SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度 · 3101.307084ms、SC-TR-02 未知类型文件跳过并说明且不判失败 · 2259.67675ms、SC-TR-06 Python 组失败时核验失败并写明组与命令 · 2128.682334ms、SC-TR-07 声明的 Python 命令被复验消费 · 2116.106333ms、SC-TR-08 Python FAILED 行计为失败用例 · 2116.742708ms、SC-TR-09 识别不了的输出不伪造用例条数 · 2129.791583ms、SC-TR-10 JS 与 Python 两组各用运行器并按序记录 · 2121.872667ms、SC-TASK-VERIFY-01 核验异步任务闭环 · 11095.213083ms、SC-TASK-VERIFY-02 运行中互斥与完成解除 · 3374.597208ms、SC-PROG-01 测试运行中卡片实时显示具体用例与计数 · 3429.900125ms、SC-PROG-02 测试失败后不重跑即可见失败用例与计数 · 2152.879167ms、SC-PROG-03 非用例输出不显示假用例且结论照常 · 4348.819708ms、SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变 · 2243.448416ms、SC-44 运行记录页签已打开时合回失败状态随账本刷新 · 4916.746792ms、SC-40 运行记录显示工作区路径与状态 · 3054.523958ms、SC-41 「交回分析」的回执显示原因 · 2578.814791ms、SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回 · 4265.519541ms、SC-43 合回失败挂起时运行记录如实显示合回失败 · 2569.193583ms
- 失败用例：H4 Skill 回执速查与 CLI 帮助按结果说明必填参数
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/receipt-usage-hint.test.mjs
- 错误信息：ENOENT: no such file or directory, open '/Users/adichou/Documents/src/agent-team-board/skills/agent-team-board/SKILL.md'
- 失败用例：SC-02 目录结构与技术栈文件就位
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：skills/atb-req/atb-test-writing.md 应存在
- 失败用例：SC-05 references 条件表述与测试规范抽取
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：skills/atb-req/atb-test-writing.md 应存在（暂留）
- 失败用例：SC-02 说明段落全部消失，命令一条不少，共 107 行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：用法应共 107 行（删 23 行说明、合并组间残留空行并去掉末尾空行；REQ-20261210-011 再移除 atb test 组 9 行命令与 1 行组间空行），实际 109 行

109 !== 107
- 失败用例：SC-2S-09 真实执行两个脚本读到大于 0 的分支覆盖率
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs
- 错误信息：测试进程应真实执行过（标记文件缺失）

false !== true
- 失败用例：SC-BUILD-FLOW-13 轮询随进出收敛
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/build/build-workflows.test.mjs
- 错误信息：空闲停留期间全局轮询应推进第 1 拍

空闲停留期间全局轮询应推进第 1 拍

expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false

Call Log:
- Timeout 2000ms exceeded while waiting on the predicate
- 失败用例：SC-08 重新生成后摘要区同步更新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs
- 错误信息：重新生成后摘要区应换成新报告（配置变更新增 0），实际：配置变更 · OK 详情 / 测试用例变更 · OK · 已登记用例共 0 条 详情 / 公开接口变更 · OK 详情 / 需求说明文档变更 · 无变更 详情

false !== true
- 失败用例：SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs
- 错误信息：分析主调度应区分需求与 Bug 的用例分组依据
- 失败用例：SC-CONFIRM-14 关闭后迟到成功不发布
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirms.test.mjs
- 错误信息：迟到成功不向已关闭面板发布「已确认恢复」toast——面板已关，确认端点轮询停增，：boardPolls

迟到成功不向已关闭面板发布「已确认恢复」toast——面板已关，确认端点轮询停增，：boardPolls

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：SC-CRONFOOT-01 空列表时底部说明写清全量测试与覆盖率耗时统计
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
- 错误信息：底部说明应分五行且与定稿中文逐字一致（现为一整段、提 Bug 条件没讲清的旧说明）
+ actual - expected

  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。\n' +
    '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。\n' +
+   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
-   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过 2 秒也告警；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
    '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。\n' +
    '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。'
- 失败用例：SC-CRONFOOT-02 切换英文后底部说明同步更新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
- 错误信息：切换语言前应显示五行中文说明
+ actual - expected

  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。\n' +
    '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。\n' +
+   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
-   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过 2 秒也告警；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
    '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。\n' +
    '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。'
- 失败用例：SC-MR-01 空闲时立即运行直接提交并落账
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs
- 错误信息：triggerAt 应为受理时刻：2026-11-30T10:00:35.600Z
+ actual - expected

+ '2026-11-30T10:00:35.600Z'
- '2026-11-30T10:00:30.000Z'
                     ^
- 失败用例：SC-TP-01 定时测试运行期间AI面板的提示
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs
- 错误信息：两个面板均提示定时测试在运行

expect(locator).toContainText(expected) failed

Locator: locator('#runsView')
Timeout: 5000ms
- Expected substring  -  1
+ Received string     + 32

- 定时测试运行中
+
+     
+     
+       
+         AI 分析
+         AI 开发
+         AI 总结
+         AI 翻译
+         定时任务
+       
+       去新建 Zcode 会话（未检测到）去新建 Codex 会话（未检测到）
+     
+       
+         
+         
+         
+       
+         AI 分析 loop
+         AI 分析：对已接受条目批量补全文档——需求补 README（描述 + 验收标准；涉及 UI 需含界面展示），Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须提供可交互 ui-demo.html 演示）。派子代理只补文档：条目保持已接受、不写业务源码、未知事实标「待确认」。
+         候选：已接受未完善 0 项（每轮实时读取，含本轮新接受的单）
+         暂无可完善候选：已接受条目均已完善（或尚无已接受条目）。
+       
+       
+     
+       
+         待处理队列
+         最近 0 条 / 共 0 条
+       
+       暂无待处理条目。
+     
+       
+   

Call log:
  - 两个面板均提示定时测试在运行 locator('#runsView') with timeout 5000ms
  - waiting for locator('#runsView')
    14 × locator resolved to <section id="runsView" aria-label="任务" class="runs-view">…</section>
       - unexpected value "



        AI 分析
        AI 开发
        AI 总结
        AI 翻译
        定时任务

      去新建 Zcode 会话（未检测到）去新建 Codex 会话（未检测到）






        AI 分析 loop
        AI 分析：对已接受条目批量补全文档——需求补 README（描述 + 验收标准；涉及 UI 需含界面展示），Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须提供可交互 ui-demo.html 演示）。派子代理只补文档：条目保持已接受、不写业务源码、未知事实标「待确认」。
        候选：已接受未完善 0 项（每轮实时读取，含本轮新接受的单）
        暂无可完善候选：已接受条目均已完善（或尚无已接受条目）。




        待处理队列
        最近 0 条 / 共 0 条

      暂无待处理条目。


  "
- 失败用例：SC-08 npm静默时全量测试在lint进程结束后开始（进程边界）
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-stage-marker-req-20261204-001.test.mjs
- 错误信息：静态检查结束时间应为 lint 进程结束时刻
+ actual - expected

+ '2026-12-04T09:30:23.000Z'
- '2026-12-04T09:30:17.000Z'
                    ^
- 失败用例：SC-01 运行中显示当前阶段与已用时间并随执行推进
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-stage-run-req-20261204-001.test.mjs
- 错误信息：静态检查开始时间应为运行开始时刻
+ actual - expected

+ '2026-12-04T09:30:10.400Z'
- '2026-12-04T09:30:05.000Z'
                    ^
- 失败用例：SC-QA-02 英文下lint失败排除计数覆盖率与耗时告警都不残留中文
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tasks-result-qa-req-20261204-002.test.mjs
- 错误信息：英文下最近一次摘要应包含「Slow-case alert: 1 case(s) took longer than 2 seconds」：Failed Manual run Triggered 12-03 10:30 · duration 1m0s 3 passed / 1 failed 1 expected red lights of not-yet-developed items excluded Branch coverage 50.00%, down 2.00% from baseline 52.00%, alert Slow-case alert: 1 case(s) over the limit Retained failures: 1 case(s) npm test failed (1 kept failure) View output Run history (1)

false !== true
- 失败用例：SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs
- 错误信息：页签应仍是既有的六个，不为运行结果新开页签：["AI 分析","AI 开发","AI 总结","AI 翻译","定时任务"]
+ actual - expected

  [
    'AI 分析',
    'AI 开发',
-   'AI 测试',
    'AI 总结',
    'AI 翻译',
    '定时任务'
  ]
- 失败用例：拨快一小时到期检查触发降到个位数且任务照常启动
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs
- 错误信息：拨快一小时的到期检查触发应不超过 10 次（实际 36003 次——调度器仍在固定间隔空转）
- 失败用例：SC-2S-01 先执行 npm run lint 通过后再执行 npm run test:coverage
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-two-step-order-req-20261209-001.test.mjs
- 错误信息：静态检查开始时间应为运行开始时刻
+ actual - expected

+ '2026-12-09T09:30:11.200Z'
- '2026-12-09T09:30:05.000Z'
                    ^
- 失败用例：testSyncCommandLoggedWithCommandDurationAndRequestId
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs
- 错误信息：首屏应发起提交状态查询

首屏应发起提交状态查询

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：界面缺陷必须补演示才可完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：领取指引应覆盖 UI Bug
- 失败用例：页面接受需求后才能启动分析并由 Agent 领取
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：领取指引应说明需求文档范围
- 失败用例：SC-TASK-VERIFY-01 核验异步任务闭环
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/verify-async.test.mjs
- 错误信息：测试运行期间（闸门未放行）看板接口照常响应——不出现整页冻结：() => f.requests('GET', '/api/board').length

测试运行期间（闸门未放行）看板接口照常响应——不出现整页冻结：() => f.requests('GET', '/api/board').length

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate

## 追加失败记录 2026-12-13T01:38:19.903Z

- 运行：cr-mxl629h8-ve5n · 触发 2026-12-13T01:30:00.000Z · 结果摘要：npm test 失败（保留 22 条失败用例 · 排除 0 条预期红灯）；输出过长已截断（保存前 120000 字符）；第 1 轮重跑未取得结果：相关用例按仍失败处理（诊断：重跑 18 组，启动失败 0，退出码非 0 17，空输出 0；首组输出「TAP version 13 # Subtest: H4 Skill 回执速查与 CLI 帮助按结果说明必填参数 not ok 1 - H4 Skill 回执速查与 CLI 帮助按」）；第 2 轮重跑未取得结果：相关用例按仍失败处理（诊断：重跑 17 组，启动失败 0，退出码非 0 17，空输出 0；首组输出「TAP version 13 # Subtest: H4 Skill 回执速查与 CLI 帮助按结果说明必填参数 not ok 1 - H4 Skill 回执速查与 CLI 帮助按」）；分支覆盖率 47.95%（基准 45.74%，未下降）；用例耗时告警：221 条用例超过上限：SC-NPM-03 发行包依赖不引用本机路径 · 2056.569ms、SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令 · 2689.951916ms、SC-CLAUDE-01 发行包移除 Claude 专用写入守卫 · 3006.613083ms、SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒 · 6074.387042ms、SC-2 批量提交徽标用例整文件门禁：全部通过且目标用例低于1500毫秒 · 5589.870542ms、SC-API-05 页面检测清单与空态 · 2847.630125ms、SC-API-07 差异回执与清单展示 · 2238.933ms、SC-API-10 定稿后随文档合并入库 · 2849.279209ms、SC-BUILD-BETA-03 内测处理中禁止修复能力 · 2172.066416ms、内测查询兼容不同 ASC 凭据格式 · 2186.429291ms、SC-BUILD-BETA-07 缺省 method 版本矩阵与签名风格回退 · 3305.2035ms、SC-BUILD-BETA-08 显式 ExportOptions 优先 · 6343.696917ms、SC-BUILD-BETA-12 Release 配置优先于 Debug · 6005.973459ms、页面提交发布文档时只包含引用的本地图片 · 2453.405959ms、页面提交区分仅图片变化与全部无变化 · 3132.952209ms、SC-BUILD-DOC-PROMPT-02 三提示词版本号同源与回退 · 2643.197417ms、Agent 领取三类文档任务时提示词使用发行版本号 · 2273.019083ms、SC-BUILD-DOC-PROMPT-03 翻译提示词不带单号 · 2079.298458ms、多语言自定义文档翻译提示词按文件派发 · 3284.3555ms、SC-BUILD-DOC-PROMPT-05 图片语种进翻译与校对 · 2107.016709ms、SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过 · 5985.008458ms、实际中英文发布文档在审查页展示正确图片和链接 · 3543.094417ms、SC-BUILD-DOC-14 校对定位删除过期与已应用矩阵 · 4252.661709ms、SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开 · 2298.678167ms、SC-GUIDE-03 审核门禁计入 GUIDE · 2368.798375ms、SC-GUIDE-04 翻译与校对提示词纳入 GUIDE · 4463.534375ms、SC-GUIDE-05 文档提交包含 GUIDE.md · 2210.262584ms、SC-GUIDE-06 GUIDE 保留名拒绝自定义文档 · 2251.17975ms、SC-GUIDE-09 审核缺口与计数刷新后保持 · 2403.243417ms、SC-BUILD-LOG-01 分页失败保留与目标页重试 · 2978.806042ms、SC-01 已发布条目漏选提交缩小场景自动纳入并记原版本 · 2076.30775ms、SC-01 定向重放不再丢技能文档且后续提交正常重放 · 2114.389709ms、页面合并版本后保存主分支提交快照 · 2332.288ms、SC-BUILD-RESTORE-01 首次读取失败后重试仍恢复分支页签 · 2409.064792ms、SC-SKILL-01 检测并列出技能及配套文档 · 2259.517834ms、SC-SKILL-02 技能核对提示词与启动门禁 · 4892.260167ms、SC-SKILL-03 核对回执与清单展示 · 3905.037416ms、SC-SKILL-04 人工确认与决断持久化 · 3669.885583ms、SC-SKILL-05 文档合并前的技能核对门禁 · 4712.633666ms、SC-SKILL-06 文档合并时应用已接受的技能文档修改 · 3362.566583ms、SC-SKILL-07 原文已变化时暂停应用 · 2217.905291ms、SC-SKILL-09 中断门禁与重试新一轮不带入旧决断 · 3192.917542ms、SC-SKILL-10 原文片段出现多次时暂停应用 · 2348.803458ms、SC-SKILL-11 缺失类建议合并时按位置插入或追加 · 2300.111458ms、SC-SKILL-12 不在 dev 分支时合并被拦 · 2316.508375ms、构建状态事件保存选中版本，刷新两次恢复 · 2397.387166ms、SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵 · 3819.670459ms、SC-BUILD-FLOW-01 候选资格与全选全不选 · 2214.203625ms、SC-BUILD-FLOW-13 轮询随进出收敛 · 10269.153333ms、SC-RET-07 发布前main全量测试追加后自动退回已接受且发布结论不变 · 2095.531708ms、SC-18 失败用例恰好 5 个时逐个列全不加收尾 · 2575.479792ms、SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单 · 2608.408917ms、SC-NPM-01 二次确认才提交到仓库 · 2400.162167ms、SC-01 发布按顺序推送 main 和 dev 后才置为已发布 · 2564.641125ms、SC-01 确定失败后提供查询版本入口且查到即收口不重复上传 · 2608.535917ms、SC-APR-03 注册表登记apidocs组且看板隐藏 · 2164.666083ms、SC-CMD-01 命令目录搜索与清除 · 3001.871584ms、SC-PROJECT-15 初始化落盘分支与首单 · 2018.418042ms、SC-PROJECT-01 路径校验与初始化预检 · 2151.522708ms、SC-01 最近一次成功上报覆盖旧摘要且重读不重跑 · 2876.954083ms、SC-01 流转收尾收起菜单后点菜单项能自动恢复 · 11947.510792ms、默认上限 12 MiB 边界：恰超一字节被拒恰少一字节受理 · 6022.271875ms、SC-01 待测试档需求卡片不再出现提交号（多条关联提交） · 4066.292333ms、SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交） · 3095.491791ms、SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号 · 6983.572167ms、SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」 · 3167.973167ms、SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号 · 6343.445333ms、SC-BUG-32-01 弹层只列本分类有变更文件的提交 · 3730.970834ms、SC-BUG-32-02 超过一笔提交时标明排序方向 · 2599.246458ms、SC-01 测试详情的复制是标题行图标并与关闭同行 · 3716.29525ms、SC-02 切换文件后标题行复制随当前文件变化 · 2766.316875ms、SC-03 配置与文档详情的复制同样在标题行 · 3312.236542ms、SC-04 空分类的标题行不显示复制 · 2989.456375ms、SC-05 标题行复制失败保留原剪贴板且可重试 · 2782.579459ms、SC-06 标题行复制提示随界面语言切换 · 3169.25425ms、SC-07 配置与文档详情的说明行保持显示 · 3176.438375ms、SC-08 切换测试文件后代码差异说明行保持隐藏 · 3105.439791ms、SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口 · 3189.800292ms、SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示 · 2641.009625ms、SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口 · 2911.370125ms、SC-BUG-005-04 弹层只列当前分类下有文件的提交 · 3278.246417ms、SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层 · 2816.248417ms、SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新 · 2501.420791ms、SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成 · 2750.897208ms、SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息 · 2621.364167ms、SC-02 条目移入计划后无需重载，轮询后卡片即显示「已停放」 · 5206.103375ms、SC-01 基线可用时测试行显示文件数与登记用例总数 · 3160.898458ms、SC-03 无登记用例总数时测试行省略用例段 · 3013.1025ms、SC-02 测试行描述与其他三行同模板 · 2917.579125ms、SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 · 2443.515125ms、SC-REQ-AIBLK-01 概况五态独立反馈 · 2803.076625ms、SC-REQ-AIBLK-03 blocker 侧栏五态与重试 · 5969.442375ms、SC-REQ-AIBLK-06 分阶段失败重试与忙态防重复 · 9460.764584ms、SC-REQ-AIBLK-07 确认成功态与计数口径 · 3196.571625ms、COV-DEMO-TAB-01 页签形态矩阵、迟到回调隔离与失败形态 · 3142.319125ms、SC-REQ-DEMO-03 模拟保存失败不谎报 · 2483.91725ms、SC-REQ-DEMO-04 场景切换与未保存保持 · 2501.328584ms、SC-REQ-HOLD-11 旧项目清单迟到隔离 · 3332.410917ms、SC-REQ-HOLD-12 正式命令页作废声明 · 2639.89775ms、SC-REQ-LIFE-03 驳回再接受与计划重入完整历史 · 2745.110709ms、SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更 · 2424.6625ms、SC-01 详情页不再出现批量执行设置 · 2028.956333ms、报告不再做基线用例对照并按提交列出测试文件 · 4189.538125ms、SC-01 右栏直接显示代码差异 · 3180.437ms、SC-02 测试差异把同处旧行和新行放在一起 · 3038.02025ms、SC-03 配置差异沿用同一种文件内顺序 · 2946.722041ms、SC-04 复制结果保留区域标题提示和差异顺序 · 2973.927375ms、SC-05 新增删除和长差异在独立代码区展示 · 3171.390667ms、SC-01 分析阶段测试文件开发后修改归修改 · 3998.9185ms、SC-02 分析阶段文件开发未改不计开发净变化 · 2479.033333ms、SC-03 关联范围总用例包含开发未改用例 · 2847.65275ms、SC-05 开发增删用例计入净变化且删除不计总数 · 2554.189333ms、SC-06 开发改后还原不计净变化 · 2750.475042ms、SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 · 4432.246625ms、SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数 · 3411.089375ms、SC-BUG-05-03 左栏按提交时间线列出有文件的提交 · 3000.388166ms、SC-11 看板详情经「解除清理记录」解除并保留工作区 · 3725.926542ms、SC-12 看板解除失败时保留原因并可重试 · 2968.4065ms、SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口 · 2824.141667ms、SC-14 英文界面下解除入口、确认框与提示均为英文 · 2459.178916ms、SC-25 解除请求在途时按钮置灰且确认框不关闭 · 2923.618792ms、SC-26 解除接口与服务端拒绝原因如实呈现且可重试 · 2905.078334ms、SC-27 确认框细节、遮罩关闭与成功后卡片标注 · 3086.800042ms、SC-28 确认框按 Esc 关闭后详情保持打开 · 2689.826584ms、SC-01 复验进行期间 /api/health 立即返回且任务显示 lint 阶段 · 3420.2025ms、SC-04 进行中提示条显示阶段并在刷新后保持、阶段推进随之更新 · 5390.256417ms、SC-06 进行中重复请求返回已在进行中且不启动第二次复验 · 2465.778791ms、SC-08 失败结论与步骤记录文件口径与同步版一致 · 2876.225125ms、SC-09 全部通过时收口待处理关闭且结论与同步版一致 · 4923.955083ms、SC-11 复验进行中 dev 前进时结果作废 · 2907.845834ms、SC-12 复验进行中服务重启不记通过且条目仍可复验 · 3600.060959ms、SC-13 中断后再次复验可完整走完 · 3625.087833ms、SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口 · 5598.018708ms、SC-SETTING-19 操作 toast 轮询重翻幂等不叠字 · 5809.696959ms、SC-SETTING-20 toast 中英往返与 en 重翻幂等 · 2448.756917ms、SC-SETTING-18 配置读取保存迟到成功与错误矩阵 · 2963.335875ms、SC-15 排序菜单展开时自动刷新不重建入口 · 2677.242666ms、SC-BUG-004-13 读取失败恢复后的筛选档往返 · 2677.694875ms、SC-SITE-11 模块导航结构与 CI 无残留 · 2024.533834ms、SC-SITE-POLL-03 离线降级与自动恢复 · 5254.422667ms、SC-01 确认并继续立即返回且 lint 挂起期间看板照常响应，放行后合回完成 · 3859.432792ms、SC-02 合回失败时面板显示真实原因而非请求超时 · 4318.825042ms、SC-CONFIRM-DIFF-01 Git差异完整页面矩阵 · 2181.402042ms、SC-LK-01 权限形态归类与如实失败 · 3362.79425ms、SC-LK-03 确认并继续自动清理残留锁后补交成功 · 2309.791458ms、SC-LK-04 活动git进程持锁时不清理不误删 · 2293.707833ms、SC-LK-05 进程探测不可用时保守按瞬时且不清理 · 2410.442875ms、SC-LK-06 清理后重试权限失败仍留痕 · 2326.033833ms、SC-LK-08 查看后出现活动git进程时不清理 · 2262.281042ms、SC-LK-09 重新核验不清理残留锁 · 2235.424708ms、分析挂起到续跑完成的留痕保存在 runtime · 3532.069417ms、Agent 声明决策与页面复工生成多轮 runtime 留痕 · 2983.085541ms、SC-CF-01 重新核验只运行本单涉及用例 · 3262.273666ms、SC-CF-03 无涉及用例时跳过测试复验 · 2320.8615ms、SC-CF-04 涉及用例失败仍拦截确认 · 2315.156166ms、SC-B4-01 一次确认闭环且补交真实入库 · 2454.427708ms、SC-01 运行中切换英文：卡片与侧拉面板的阶段名、状态行显示英文并可切回中文 · 3429.681042ms、SC-02 界面已是英文时发起核验：进度直接以英文显示，切回中文恢复中文 · 7448.295417ms、SC-03 核验 / 补交 / 恢复队列阶段的状态行在英文界面显示英文 · 4731.124083ms、SC-CONFIRM-14 关闭后迟到成功不发布 · 10372.674833ms、SC-CONFIRM-20 分析答复归一完整矩阵 · 2717.067625ms、SC-CONFIRM-21 关闭停止观察与默认终态返回 · 4338.308291ms、SC-03 停留在 AI 分析页签期间定时测试开始时横幅自动出现 · 2649.440917ms、SC-04 停留在 AI 分析页签期间定时测试结束后横幅自动消失 · 2365.30525ms、SC-05 从定时任务页签切到 AI 开发页签后运行结束横幅会消失 · 2431.434375ms、SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新 · 4656.752125ms、SC-MD-01 手工认领在途时到点延后并留痕 · 4879.13425ms、SC-MD-05 定时测试运行中收口不合回结束后自动补做 · 3588.665917ms、SC-MD-02 上报收尾后定时任务可启动 · 8529.904959ms、SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程 · 2192.544083ms、SC-CT-05 到点被延后时的任务行 · 2848.740292ms、SC-13 历史轮显示登记前的当时判定 · 3548.917459ms、SC-03 登记成功落清单并留痕提交 · 2055.8295ms、SC-13 时长文字在秒、分、时的分界上落在正确一侧 · 2499.047542ms、SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情 · 2181.348875ms、拨快一小时到期检查触发降到个位数且任务照常启动 · 9905.901375ms、SC-TR-01 输出截断且有失败用例时如实报告测试失败 · 2079.846083ms、testServiceBlockageLoggedWhenEventLoopStalls · 3123.582542ms、testShortStallBelowThresholdDoesNotLogBlock · 7213.693333ms、SC-01 强制收尾需二次确认且取消或空原因不产生改动 · 4517.306ms、SC-02 未认领的运行强制收尾后释放预留并恢复取单 · 3480.682ms、SC-03 已认领的运行强制收尾后停放工作区并保留改动 · 3446.197917ms、SC-04 已上报未交回执的运行强制收尾后回已计划并留痕 · 3311.426459ms、SC-05 强制收尾失败时保留确认框且可重试 · 3441.790875ms、SC-07 英文界面下强制收尾入口与确认框显示英文 · 3321.189958ms、SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制 · 2313.117792ms、预装页面时钟后推进即触发主轮询 · 3325.110875ms、testSyncCommandLoggedWithCommandDurationAndRequestId · 11072.832334ms、testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold · 3096.1295ms、testNonApiRequestGetsNoRequestIdAndNoPerfRecord · 3133.887084ms、页面终止后 Agent 不能暂停或恢复完善任务 · 2981.43825ms、SC-06 完善任务页按「单条挂起、其余继续」展示 · 2865.827666ms、SC-08 完善任务页待确认横幅中英文同步 · 2846.718375ms、SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目 · 3247.261125ms、C01 终止后点「开始」开出新一轮并清除终止标记 · 3497.895583ms、C02 清除标记后 refine next 能正常领取 · 2927.728584ms、C06 终止与再开都不影响在途运行交回执 · 3166.504625ms、C07 反复终止-再开循环每次都清除标记并恢复派发 · 2863.686291ms、SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答 · 3762.477875ms、SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案 · 3505.839958ms、SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致 · 3145.489667ms、SC-TASK-06 全局搜索筛选与读取失败恢复 · 5336.532625ms、SC-TASK-13 启动预览排除已认领与离开面板零确认读 · 2224.454167ms、SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度 · 3328.104708ms、SC-TR-02 未知类型文件跳过并说明且不判失败 · 2318.149791ms、SC-TR-06 Python 组失败时核验失败并写明组与命令 · 2258.802084ms、SC-TR-07 声明的 Python 命令被复验消费 · 2116.871458ms、SC-TR-08 Python FAILED 行计为失败用例 · 2133.035917ms、SC-TR-09 识别不了的输出不伪造用例条数 · 2180.170125ms、SC-TR-10 JS 与 Python 两组各用运行器并按序记录 · 2111.470834ms、SC-TASK-VERIFY-01 核验异步任务闭环 · 11208.144834ms、SC-TASK-VERIFY-02 运行中互斥与完成解除 · 3390.453917ms、SC-PROG-01 测试运行中卡片实时显示具体用例与计数 · 3367.469959ms、SC-PROG-02 测试失败后不重跑即可见失败用例与计数 · 2188.578208ms、SC-PROG-03 非用例输出不显示假用例且结论照常 · 4374.430458ms、SC-PROG-04 确认并继续入口同口径显示进度且闭环语义不变 · 2247.760084ms、SC-44 运行记录页签已打开时合回失败状态随账本刷新 · 5190.061375ms、SC-40 运行记录显示工作区路径与状态 · 3225.393333ms、SC-41 「交回分析」的回执显示原因 · 2579.581542ms、SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回 · 4303.673ms、SC-43 合回失败挂起时运行记录如实显示合回失败 · 2659.989167ms
- 失败用例：H4 Skill 回执速查与 CLI 帮助按结果说明必填参数
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/receipt-usage-hint.test.mjs
- 错误信息：ENOENT: no such file or directory, open '/Users/adichou/Documents/src/agent-team-board/skills/agent-team-board/SKILL.md'
- 失败用例：SC-02 目录结构与技术栈文件就位
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：skills/atb-req/atb-test-writing.md 应存在
- 失败用例：SC-05 references 条件表述与测试规范抽取
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：skills/atb-req/atb-test-writing.md 应存在（暂留）
- 失败用例：TEST-RETIRED-01 atb test next给出下线说明且零副作用
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs
- 错误信息：下线说明应带本单编号便于追溯
- 失败用例：SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs
- 错误信息：子命令报错与初始化输出全文不应出现条目编号，命中：
第8行 BUG-20261212-010：atb loop fulltest --rerun               
+ actual - expected

+ [
+   '第8行 BUG-20261212-010：atb loop fulltest --rerun               '
+ ]
- []
- 失败用例：SC-01 atb --help 正常输出且全文没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：用法全文不应出现条目编号，命中：
第30行 BUG-20261212-010：atb loop fulltest --rerun               
+ actual - expected

+ [
+   '第30行 BUG-20261212-010：atb loop fulltest --rerun               '
+ ]
- []
- 失败用例：SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：atb --help 用法全文不应出现条目编号，命中：
第30行 BUG-20261212-010：atb loop fulltest --rerun               
+ actual - expected

+ [
+   '第30行 BUG-20261212-010：atb loop fulltest --rerun               '
+ ]
- []
- 失败用例：SC-02 说明段落全部消失，命令一条不少，共 107 行
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
- 错误信息：用法应共 107 行（删 23 行说明、合并组间残留空行并去掉末尾空行；REQ-20261210-011 再移除 atb test 组 9 行命令与 1 行组间空行），实际 110 行

110 !== 107
- 失败用例：SC-BUILD-FLOW-13 轮询随进出收敛
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/build/build-workflows.test.mjs
- 错误信息：空闲停留期间全局轮询应推进第 1 拍

空闲停留期间全局轮询应推进第 1 拍

expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false

Call Log:
- Timeout 2000ms exceeded while waiting on the predicate
- 失败用例：scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs
- 错误信息：test failed
- 失败用例：SC-08 重新生成后摘要区同步更新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs
- 错误信息：重新生成后摘要区应换成新报告（配置变更新增 0），实际：配置变更 · OK 详情 / 测试用例变更 · OK · 已登记用例共 0 条 详情 / 公开接口变更 · OK 详情 / 需求说明文档变更 · 无变更 详情

false !== true
- 失败用例：SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs
- 错误信息：分析主调度应区分需求与 Bug 的用例分组依据
- 失败用例：SC-CONFIRM-14 关闭后迟到成功不发布
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/confirms.test.mjs
- 错误信息：迟到成功不向已关闭面板发布「已确认恢复」toast——面板已关，确认端点轮询停增，：boardPolls

迟到成功不向已关闭面板发布「已确认恢复」toast——面板已关，确认端点轮询停增，：boardPolls

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：SC-CRONFOOT-01 空列表时底部说明写清全量测试与覆盖率耗时统计
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
- 错误信息：底部说明应分五行且与定稿中文逐字一致（现为一整段、提 Bug 条件没讲清的旧说明）
+ actual - expected

  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。\n' +
    '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。\n' +
+   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
-   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过 2 秒也告警；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
    '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。\n' +
    '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。'
- 失败用例：SC-CRONFOOT-02 切换英文后底部说明同步更新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs
- 错误信息：切换语言前应显示五行中文说明
+ actual - expected

  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。\n' +
    '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。\n' +
+   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
-   '全量测试同时统计分支覆盖率与用例执行耗时：分支覆盖率与本项目最近一次成功且采集到覆盖率的全量测试比较，比它低就告警；有用例执行超过 2 秒也告警；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。\n' +
    '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。\n' +
    '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。'
- 失败用例：SC-QA-02 英文下lint失败排除计数覆盖率与耗时告警都不残留中文
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tasks-result-qa-req-20261204-002.test.mjs
- 错误信息：英文下最近一次摘要应包含「Slow-case alert: 1 case(s) took longer than 2 seconds」：Failed Manual run Triggered 12-03 10:30 · duration 1m0s 3 passed / 1 failed 1 expected red lights of not-yet-developed items excluded Branch coverage 50.00%, down 2.00% from baseline 52.00%, alert Slow-case alert: 1 case(s) over the limit Retained failures: 1 case(s) npm test failed (1 kept failure) View output Run history (1)

false !== true
- 失败用例：SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs
- 错误信息：页签应仍是既有的六个，不为运行结果新开页签：["AI 分析","AI 开发","AI 总结","AI 翻译","定时任务"]
+ actual - expected

  [
    'AI 分析',
    'AI 开发',
-   'AI 测试',
    'AI 总结',
    'AI 翻译',
    '定时任务'
  ]
- 失败用例：拨快一小时到期检查触发降到个位数且任务照常启动
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs
- 错误信息：拨快一小时的到期检查触发应不超过 10 次（实际 36003 次——调度器仍在固定间隔空转）
- 失败用例：testSyncCommandLoggedWithCommandDurationAndRequestId
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs
- 错误信息：首屏应发起提交状态查询

首屏应发起提交状态查询

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：界面缺陷必须补演示才可完成
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：领取指引应覆盖 UI Bug
- 失败用例：页面接受需求后才能启动分析并由 Agent 领取
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/refine-agent.test.mjs
- 错误信息：领取指引应说明需求文档范围
- 失败用例：SC-TASK-VERIFY-01 核验异步任务闭环
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/tasks/verify-async.test.mjs
- 错误信息：测试运行期间（闸门未放行）看板接口照常响应——不出现整页冻结：() => f.requests('GET', '/api/board').length

测试运行期间（闸门未放行）看板接口照常响应——不出现整页冻结：() => f.requests('GET', '/api/board').length

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
