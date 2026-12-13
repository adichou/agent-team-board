# BUG-20261212-008 定时测试失败：H4 Skill 回执速查与 CLI 帮助按结果说明必填参数 等 23 条用例

- 状态：accepted（已接受；2026-12-13 人工交回分析复核）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261211-010（领取指引两句被通用版盖掉，EXPECT-01）+ REQ-20261211-009（补做兜底定时器固定节奏自排，EXPECT-03）；随迁用例的其余来源（REQ-20261211-011 / REQ-20261211-004 / REQ-20261211-008 / REQ-20261212-001 / REQ-20261210-011）见 design「引入来源（源单）」
- 创建：2026-12-12T13:20:11.381Z

本文按「问题现象 → 复现步骤 → 预期行为」组织。用例清单见 [test-cases.md](./test-cases.md)。

一句话结论：这不是一个缺陷，而是**24 条用例的分诊单**。定时任务在 2026-12-12 的全量测试里有 23 条失败（分析复测时又多 1 条同类），逐条查下来分成四类。人工已在看板上答复 5 个口径问题，下表是按答复落实后的归属：

1. **页面文字、命令清单、文件位置被后来的条目改了，旧用例的期望没跟着改**——10 条，分析阶段已全部直接修订并实测转绿，开发阶段不用再动。
2. **产品行为确实缺了一块**——3 条（领取指引漏了文档范围和界面演示要求，2 条；根 AGENTS.md 的瘦身版还没提交到 dev，1 条）。领取指引那 2 条留给开发修产品；AGENTS.md 那 1 条等根文档提交到 dev 后自然转绿。
3. **人工已定口径**——2 条。补做兜底定时器：选「没有待补做事项时不安排」（改产品，并新增 1 条红灯用例守「补做完成后不再空转」）；真实执行用例：等 litenvi-node 上游支持 `--test-reporter`，上游单号 litenvi-node REQ-20261212-001。
4. **已有独立条目在处理，不在本单修**——9 条。其中依赖主刷新链的 4 条按人工答复并入 BUG-20261212-006；cron 时间戳 4 条、SC-TP-01 归各自的 Bug。

## 问题现象

**用户看到的现象**：看板定时任务「每天自动化测试」每天跑一次全量测试，连续两次运行都以失败收尾，并且每次都自动追加了同一批失败用例：

| 运行编号 | 触发时刻（UTC） | 退出码 | 耗时 | 结果 |
| --- | --- | --- | --- | --- |
| cr-mxkfplq3-t8hu | 2026-12-12T13:12:19.509Z | 1 | 约 472 秒 | npm test 失败，保留 23 条失败用例，排除 0 条预期红灯 |
| cr-mxkgcc9l-p6n9 | 2026-12-12T13:30:00.000Z | （登记时未带） | — | 同样保留 23 条失败用例 |

两次的分支覆盖率都是 46% 左右（基准 45.74%，没有下降），所以**不是功能整体坏掉，而是这些用例各自和当前代码对不上**。

**已复现的事实**（2026-12-12，dev 提交 ac6f7b2e，在本单工作区逐文件单跑）：

- 登记的 23 条全部稳定失败，失败形态和登记时一致（断言失败或等条件超时，没有挂死）。
- 同一个文件里还多出 1 条同类失败：`skill-reorg-req-20261211-010` 的 SC-08（AGENTS.md 仍指向旧技能路径），登记时的输出被截断没列进来。所以实际是 24 条。

**逐条根因**（每条都查了引入它的提交；「去向」一栏说明由谁处理）：

| # | 用例（测试文件） | 失败信息要点 | 根因 | 去向 |
| --- | --- | --- | --- | --- |
| 1 | H4 Skill 回执速查与 CLI 帮助一致（`bin/agent/receipt-usage-hint`） | 读 `skills/agent-team-board/SKILL.md` 报文件不存在 | REQ-20261211-010 把技能改名为 `atb-req`，用例的读取路径没跟 | 本单已修订，转绿 |
| 2 | SC-02 目录结构与技术栈文件就位（`bin/agent/skill-reorg-req-20261211-010`） | `skills/atb-req/atb-test-writing.md` 应存在 | REQ-20261211-011 已把这个文件迁出插件包（现位于 `skills/atb-refine-ext/test-writing.md`），REQ-20261211-010 的用例仍按「暂留」断言 | 分析阶段已修订，转绿（人工答复：由本单改） |
| 3 | SC-05 references 条件表述与测试规范抽取（同上） | 同上（「应存在（暂留）」） | 同上 | 分析阶段已修订，转绿（人工答复：由本单改） |
| 4 | SC-08 过时表述按现状修正（同上） | AGENTS.md 应指向 `skills/atb-req/SKILL.md` | AGENTS.md / AGENTS_en.md 的瘦身版只在主仓工作区里，**没有提交到 dev**；根文档不随收口提交 | 本单 EXPECT-02：等根文档提交到 dev |
| 5 | SC-02 说明段落全部消失…共 107 行（`bin/commands/help-no-item-ids-req-20261207-005`） | 用法应共 107 行，实际 109 行 | REQ-20261212-001 新增 `atb loop mergeback`、`atb loop fulltest` 两条命令 | 本单已修订为 109 行，转绿 |
| 6 | SC-2S-09 真实执行两个脚本读到大于 0 的分支覆盖率（`bin/tasks/cron-real-two-step-req-20261209-001`） | 测试进程的标记文件缺失 | REQ-20261211-004 给测试命令追加了 `--test-reporter=tap --test-reporter-destination=stdout --test-reporter=<文件>`；litenvi-node 1.1.0 的内置 node 命令遇到 `--test-reporter` 直接报「测试运行参数未实现」，测试进程根本没启动 | 本单 EXPECT-04：等 litenvi-node 上游支持 |
| 7 | SC-BUILD-FLOW-13 轮询随进出收敛（`ui/build/build-workflows`） | 等不到全局 `/api/board` 轮询推进 | REQ-20261211-009 SPEC-03：离开需求模块停止主刷新；用例拿 `/api/board` 当「时间走了」的观察时钟 | 并入 BUG-20261212-006 |
| 8 | SC-08 重新生成后摘要区同步更新（`ui/requirements/retire-batch-settings-req-20261124-004`） | 找不到「配置变更 · 新增 0」这一行 | REQ-20261211-008 把摘要行改成逐项「· OK」，不再显示「新增 N」；用例靠这一行的数字区分新旧报告 | 分析阶段已修订，转绿 |
| 9 | SC-LITENVI-BUGDOC-02 分析指令区分需求规格与 Bug 预期行为（`ui/setting/litenvi-bug-doc-req-20261031-001`） | 主调度提示词应含「按规格维度分组 / 按预期行为分组」 | REQ-20261211-010 SPEC-16：策略文字移入技能文件，提示词只留判定结果和文件路径 | 分析阶段已修订，转绿 |
| 10 | SC-CONFIRM-14 关闭后迟到成功不发布（`ui/tasks/confirms`） | 等不到 `/api/board` 轮询增长 | 同 #7 | 并入 BUG-20261212-006 |
| 11 | SC-CRONFOOT-01 空列表时底部说明…（`ui/tasks/cron-footer-bug-20261130-001`） | 底部说明第三行文字不一致 | REQ-20261211-004 把耗时告警写成「超过上限 + 可登记例外」，页面改了、这两条旧用例没改 | 本单已修订，转绿 |
| 12 | SC-CRONFOOT-02 切换英文后底部说明同步更新（同上） | 同上（英文第三行） | 同上 | 本单已修订，转绿 |
| 13 | SC-MR-01 空闲时立即运行直接提交并落账（`ui/tasks/cron-run-now-req-20261130-004`） | triggerAt 比受理时刻晚 1 秒以上 | 开板时驱动的共享虚拟时钟被拨快了约 4.6～6.2 秒 | 不在本单：BUG-20261211-010、BUG-20261212-003 |
| 14 | SC-TP-01 定时测试运行期间 AI 面板的提示（`ui/tasks/cron-run-trigger-req-20261030-001`） | 两个面板都没出现「定时测试运行中」 | 主刷新停了以后 AI 页签不再有定时任务数据 | 不在本单：BUG-20261212-007 |
| 15 | SC-08 npm 静默时全量测试在 lint 进程结束后开始（`ui/tasks/cron-stage-marker-req-20261204-001`） | 静态检查结束时间对不上 | 同 #13 | 不在本单：BUG-20261211-010 |
| 16 | SC-01 运行中显示当前阶段与已用时间…（`ui/tasks/cron-stage-run-req-20261204-001`） | 静态检查开始时间对不上 | 同 #13 | 不在本单：BUG-20261211-010 |
| 17 | SC-QA-02 英文下…都不残留中文（`ui/tasks/cron-tasks-result-qa-req-20261204-002`） | 找不到「took longer than 2 seconds」 | 同 #11：英文改成「over the limit」 | 本单已修订，转绿 |
| 18 | SC-01 运行结果区位于任务卡片与底部说明之间…（`ui/tasks/cron-tasks-result-req-20261204-002`） | 页签应是六个，实际五个 | REQ-20261210-011 下线 AI 测试，「AI 测试」页签随之移除 | 本单已修订为五个，转绿 |
| 19 | 拨快一小时到期检查触发降到个位数…（`ui/tasks/cron-tick-idle-req-20261208-006`） | 触发 36003 次，上限 10 次 | REQ-20261211-009 SPEC-03b 新增「延后合回补做」定时器，按兜底节奏固定间隔自排（测试里旋钮调到 100 毫秒，一小时正好 36000 次）；用例数的是模块里全部定时器 | 本单 EXPECT-03（改产品；用例不改，另加 1 条） |
| 20 | SC-2S-01 先执行 lint 通过后再执行 test:coverage（`ui/tasks/cron-two-step-order-req-20261209-001`） | 静态检查开始时间对不上 | 同 #13 | 不在本单：BUG-20261211-010 |
| 21 | testSyncCommandLoggedWithCommandDurationAndRequestId（`ui/tasks/perf-cmd-log-bug-20261203-005`） | 首屏没有发起提交状态查询 | REQ-20261211-009 SPEC-02：提交状态只在「待测试 / 已完成」两档拉取，用例用的是「待接受」档的条目 | 并入 BUG-20261212-006 |
| 22 | 界面缺陷必须补演示才可完成（`ui/tasks/refine-agent`） | 领取指引应覆盖 UI Bug | 见下方「产品缺口」 | 本单 EXPECT-01 |
| 23 | 页面接受需求后才能启动分析并由 Agent 领取（同上） | 领取指引应说明需求文档范围 | 见下方「产品缺口」 | 本单 EXPECT-01 |
| 24 | SC-TASK-VERIFY-01 核验异步任务闭环（`ui/tasks/verify-async`） | 等不到 `/api/board` 请求 | 同 #7 | 并入 BUG-20261212-006 |

**产品缺口（#22、#23 的根因，代码阅读已确认）**：`atb refine next` 的文本输出里，「下一步」这一行有两个版本——有 litenvi 说明时用通用的一句话，没有时才按条目类型写明「需求只补 README…」或「Bug…涉及 UI 的 Bug 同样须界面展示…」（`scripts/atb.mjs` 里 `refine next` 的文本分支，变量 `target`）。REQ-20261211-010 之前，未引入 litenvi 的项目没有 litenvi 说明，走的是按类型的那一版；REQ-20261211-010 让未引入的项目也输出 v1 的技能路径说明，于是**所有项目都改走通用版**，文档范围和「界面 Bug 也要演示」这两句就从领取指引里消失了。本轮分析自己的领取输出里同样没有这两句，可以佐证。

**待确认的线索**（没有查实，不作为结论）：#21 除了档位问题，是否还受页面时钟影响，本轮没有单独验证。

## 复现步骤

环境：本仓库 dev 分支（提交 ac6f7b2e），依赖已 `npm install`，Node v22.12.0。不需要真实定时任务，直接单跑下面的文件即可。

1. 进入仓库目录（或在条目工作区里），确认分支与依赖：`git rev-parse --short HEAD` 应为 ac6f7b2e 或更新的 dev。
2. 命令行与入口类（4 个文件，约半分钟）：

   ```bash
   node --test scripts/tests/bin/agent/receipt-usage-hint.test.mjs \
     scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs \
     scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs \
     scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs
   ```

   修订前的结果：第 1 个文件 0 过 1 败；第 2 个 9 过 3 败；第 3 个 5 过 1 败；第 4 个 1 过 1 败。
3. 页面类（16 个文件，每个 10 秒到 2 分钟不等，建议逐个跑避免互相抢 CPU）：

   ```bash
   for f in ui/build/build-workflows \
     ui/requirements/retire-batch-settings-req-20261124-004 \
     ui/setting/litenvi-bug-doc-req-20261031-001 \
     ui/tasks/confirms \
     ui/tasks/cron-footer-bug-20261130-001 \
     ui/tasks/cron-run-now-req-20261130-004 \
     ui/tasks/cron-run-trigger-req-20261030-001 \
     ui/tasks/cron-stage-marker-req-20261204-001 \
     ui/tasks/cron-stage-run-req-20261204-001 \
     ui/tasks/cron-tasks-result-qa-req-20261204-002 \
     ui/tasks/cron-tasks-result-req-20261204-002 \
     ui/tasks/cron-tick-idle-req-20261208-006 \
     ui/tasks/cron-two-step-order-req-20261209-001 \
     ui/tasks/perf-cmd-log-bug-20261203-005 \
     ui/tasks/refine-agent \
     ui/tasks/verify-async; do
     echo "== $f"; node --test "scripts/tests/$f.test.mjs" 2>&1 | grep -E "^# (pass|fail)|^not ok"
   done
   ```

   登记时每个文件恰好 1 条失败（`cron-footer`、`refine-agent` 各 2 条，`skill-reorg` 3 条）。后来分两类处理：10 条属于「用例期望被后来的条目改掉」，已在分析阶段修订转绿（`receipt-usage-hint`、`help-no-item-ids`、`cron-footer`、`cron-tasks-result-qa`、`cron-tasks-result`、`skill-reorg` 的 SC-02 / SC-05、`litenvi-bug-doc`、`retire-batch-settings`）；产品缺口两处（EXPECT-01 领取指引、EXPECT-03 补做定时器）已由开发轮修好，改动停放在本单工作区、尚未合回 dev。2026-12-13 复核（本单工作区，含 dev 至 14bb8d2b 的全部提交）：除 `cron-real-two-step` 的 SC-2S-09 外全部通过——SC-06 在工作区本地链接的 litenvi-node 1.2.0 下通过，npm 最新仍是 1.1.0，正式依赖环境下保持红灯（命令见 [test-cases.md](./test-cases.md)）。在未含工作区改动的 dev 上，`refine-agent` 2 条、`cron-tick-idle` 1 条、`cron-idle-catchup-stop-bug-20261212-008` 1 条仍会失败，直到本单合回。
4. 想看真实场景：在看板「定时任务」里点「每天自动化测试」的「立即运行」，结束后结果区会列出同一批失败用例，并自动追加到本 Bug。

## 预期行为

修完以后：**本单负责的用例全部通过，定时测试不再因为这一批失败而自动提 Bug**。判断口径只有一条——每条用例以「引入它的那条已确认规格」为准：页面文字、命令清单、文件位置被后来的条目改掉的，用例期望随迁（分析阶段已完成）；产品行为确实缺了的，补产品；两种都说得通的，按人工答复的口径办（已全部答复，落实情况见文末「人工答复与落实」）。

下面先逐项说明每条预期（正常流程在前，异常或等待在后），文末「规格清单」是给开发对照用例的同一批条目。

### EXPECT-01 领取指引（refine next 的文本输出）在两种模式下都写明文档范围与「涉及 UI 的 Bug 同样须提供界面展示」

- 前置环境：项目未引入 litenvi（v1），或已引入（v2）；各有一条已接受的界面类 Bug、一条已接受的需求。
- 操作：Agent 执行 `atb refine next --by <会话名>`（不带 `--json`，看文本输出）。
- 预期结果：
  - 领取界面类 Bug 时，文本输出含「涉及 UI 的 Bug…同样须提供界面展示」，并说明演示文件 `ui-demo.html` 和链接方式。
  - 领取需求时，文本输出写明需求要补的文档范围（README：背景、痛点、规格）。v1 下是「需求只补 README：描述 + 验收标准…」，v2 下是「需求补 README 与测试用例…」。
  - v1 的技能路径说明（入口 SKILL.md、v1.md）照旧保留，不能为了找回这两句把路径说明删掉。
- 判定：`scripts/tests/ui/tasks/refine-agent.test.mjs` 两条用例通过。这两条用例的断言不用改，改的是 `scripts/atb.mjs` 里 `refine next` 的文本分支（现在只要带技能路径说明就一律输出通用的「补全文档、引入对应 litenvi 依赖…」，把按条目类型写明文档范围和界面演示要求的那一版盖掉了）。

##### SC-01 界面类 Bug 的领取指引覆盖界面演示要求（分析阶段登记，当前红灯）

##### SC-02 需求的领取指引写明文档范围（分析阶段登记，当前红灯）

### EXPECT-02 根 AGENTS.md 的瘦身版提交到 dev 后，过时表述修正用例通过

- 前置环境：dev 上提交的 `AGENTS.md` / `AGENTS_en.md` 是 REQ-20261211-010 SPEC-19 的瘦身版（只留硬约束、ATB 专属内容和指向 `skills/atb-req/SKILL.md` 的指针）。
- 操作：执行 `atb help` 后读取仓库真实文件（用例现有装配）。
- 预期结果：`AGENTS.md` 指向 `skills/atb-req/SKILL.md`，不再指向旧路径，不复述 refine done 的核验明细；`AGENTS_en.md` 同步指向 atb-req。用例本身不需要改。
- 判定：`skill-reorg` 的 SC-08 通过。
- 现状与落实：瘦身版已提交到 dev（中文 `11e3f5c9`、英文 `ab8fcde1`，2026-12-13），SC-03 复跑通过。人工答复的「按发布文档放行口径提交」已落实，本条预期已达成。

##### SC-03 根 AGENTS.md 过时表述修正（分析阶段登记，当前红灯）

### EXPECT-03 没有待补做事项时不安排补做兜底定时器，有待补做事项时再按兜底节奏调度

- 前置环境：一个已初始化的看板项目，服务在运行；`ATB_CRON_TICK_MS` 决定兜底节奏（生产默认 30 秒）。
- 系统触发：服务启动、项目登记、看板列表请求都会「确保补做定时器在跑」；定时任务到期检查与看板请求到来时也会顺带补做（这两处不变）。
- 预期结果（人工确认的口径）：
  - 没有待补做的延后合回时，不安排补做兜底定时器——服务空闲期间不会每 30 秒空转一次。REQ-20261208-006 的「拨快一小时到期检查触发不超过 10 次」用例照此通过，用例不改。
  - 有待补做的延后合回时，按兜底节奏调度补做；定时测试运行中照旧让路，运行结束后补做，判定条件和执行内容不变（REQ-20261211-009 SPEC-03b 的产品行为不回退）。
  - 补做完成、已没有待补做事项后，定时器停止，不再自排。
  - 延后标记写入时（手工开发在定时测试运行中收口）必须把补做定时器拉起来，不能指望之后正好有看板请求——主刷新停止后，页面可能不再发列表请求。
- 判定：`cron-tick-idle` 既有用例通过；新增的「延后合回补做完成后补做定时器不再按固定节奏空转」通过；REQ-20261211-009 的 `deferred-mergeback-server-timer` 用例在改产品时同步修订后保持通过（见 test-cases.md「用例影响」）。

##### SC-04 拨快一小时到期检查触发降到个位数且任务照常启动（分析阶段登记，当前红灯，断言不改）

##### SC-05 延后合回补做完成后补做定时器不再按固定节奏空转（本轮新增红灯用例）

### EXPECT-04 真实执行两段脚本的用例在带 --test-reporter 参数的测试命令下可以执行并读到分支覆盖率

- 前置环境：真实临时夹具项目，lint 与 test:coverage 两个脚本都是真实脚本，经真实 `atb serve` 的公开接口触发。
- 操作：手动触发一次运行。
- 预期结果：两个脚本的标记文件都存在；运行通过；覆盖率是大于 0 的数值。
- 现状：定时任务给测试命令追加的 `--test-reporter=tap`、`--test-reporter-destination`、`--test-reporter=<自定义报告器文件>` 让内置 node 命令直接报错（实测运行记录：`lint.ok=false`、`test.ran=false`，错误为「lite-cmd-node：测试运行参数未实现：--test-reporter=tap」，摘要「lint 失败，测试未运行」——注意这个摘要本身也不准确，报错的是测试命令的参数检查）。
- **这是 litenvi 的能力缺口**：本用例要验证的正是「真实执行」，不能给 node 命令换替身。人工已答复「等上游支持」，不在本仓库做例外。

**litenvi 能力缺口说明（给人读）**：

- 本用例需要什么：在测试里真实运行 `node --test --experimental-test-coverage … --test-reporter=tap --test-reporter-destination=stdout --test-reporter=<文件> --test-reporter-destination=<文件>`，并读到真实的覆盖率和两个报告器的输出文件。
- 当前版本做不到什么：litenvi-node 1.1.0（`scripts/lite-cmd-node.mjs` 的测试运行分支）把 `--test-reporter` 列为未实现参数，遇到就抛错。
- 怎样复现：单跑 `node --test scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs`，断言消息里直接能看到上面的错误。
- 影响哪些用例：只有 SC-2S-09 这一条；同文件的 SC-2S-10（lint 失败后测试不启动）不受影响。
- 给 litenvi-node 的需求草案：内置 node 命令的测试运行分支识别 `--test-reporter=<名称>`、`--test-reporter-destination=<目标>`（可重复出现、按顺序成对），支持 tap / spec 等内置报告器，并把自定义报告器文件路径原样交给真实运行；验收场景是「带这两类参数时命令正常启动并产出对应输出，不再报未实现」。
- 上游单号：litenvi-node REQ-20261212-001「内置 node 命令的测试运行支持 --test-reporter 与 --test-reporter-destination」（2026-12-13 复核：该单 in-progress，开发已完成、尚未发版——npm 上 litenvi-node 最新仍是 1.1.0。经人工授权，本单停放工作区以本地链接的 litenvi-node 1.2.0（b9ac4d6）复验 SC-06 通过；该单发版并在本仓库升级依赖后，在正式依赖环境下复验）。
- 对本单的影响：这条用例在上游支持并升级依赖之前会一直是红灯，本单的开发收口（要求关联用例全绿）也会被它卡住。

##### SC-06 真实执行两个脚本读到大于 0 的分支覆盖率（分析阶段登记，当前红灯，等上游）

### 分析阶段已完成的随迁（不需要开发再动）

下面 10 条既有用例的期望被后来的条目改掉了，分析阶段已按「后一条已确认的规格」直接修订并实测转绿。列在这里是为了让读者知道改了什么、为什么改；它们不是本单新行为的红灯，所以不登记引用块（方法名见 test-cases.md「用例影响」表）。

- 技能文档迁出插件包（REQ-20261211-011）：`skill-reorg` 的 SC-02、SC-05 原来断言 `skills/atb-req/atb-test-writing.md` 应存在；现改为断言它不在 atb-req 下、ATB 专属测试要求在 `skills/atb-refine-ext/test-writing.md`（仍保留 `no-missing-test-comment`，不重复通用原则）。人工已答复由本单改。
- 分析主调度提示词瘦身（REQ-20261211-010 SPEC-16）：`litenvi-bug-doc` 的 SC-LITENVI-BUGDOC-02 原来断言提示词内联「按规格维度分组 / 按预期行为分组」；现改为断言提示词给出 atb-refine 技能入口路径、不再内联分组依据，三段式（问题现象、复现步骤、预期行为）的断言保留。
- 检视摘要改逐项 OK（REQ-20261211-008）：`retire-batch-settings` 的 SC-08 原来靠「配置变更 · 新增 0」区分新旧报告；现在该行显示「配置变更 · OK」，用例改为断言生成后出现「配置变更 · OK」且不残留「新增 1」。
- 回执速查的读取路径：`skills/agent-team-board/SKILL.md` → `skills/atb-req/SKILL.md`（REQ-20261211-010）。新位置里回执速查的三条断言原样成立。
- `atb --help` 行数：107 → 109，并把 `atb loop mergeback`、`atb loop fulltest` 加进「既有命令一条不少」的清单（REQ-20261212-001）。
- 定时任务底部说明第三行（中英文）：「超过 2 秒也告警」→「超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外的按登记的上限判定」，文字取自 REQ-20261211-004 自己的用例定稿。
- 耗时告警英文：`took longer than 2 seconds` → `over the limit`（REQ-20261211-004）。
- 任务模块页签：六个 → 五个，去掉「AI 测试」（REQ-20261210-011）。

涉及文件（修订后各自整文件通过）：`scripts/tests/bin/agent/receipt-usage-hint.test.mjs`、`scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`、`scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs`、`scripts/tests/ui/tasks/cron-tasks-result-qa-req-20261204-002.test.mjs`、`scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs`、`scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`、`scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs`、`scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs`。

### 不在本单处理（已有独立条目）

| 用例 | 归属 | 说明 |
| --- | --- | --- |
| SC-BUILD-FLOW-13（build-workflows）、SC-CONFIRM-14（confirms）、SC-TASK-VERIFY-01（verify-async）、testSyncCommandLogged…（perf-cmd-log） | BUG-20261212-006 | 人工答复：并入该单统一修订和验证。三条拿 `/api/board` 轮询当观察时钟或「看板没冻结」的证据，另一条用了不再拉取提交状态的档位（REQ-20261211-009 SPEC-02 / SPEC-03）。不管谁来修，不能靠恢复主刷新让它们变绿——人工已确认主刷新停了不回退 |
| SC-MR-01、cron-stage-marker SC-08、cron-stage-run SC-01、cron-two-step-order SC-2S-01 | BUG-20261211-010、BUG-20261212-003 | 开板虚拟时钟被拨快导致时间戳对不上，那两单已写明「修订需人工决策」；本单不重复改 |
| SC-TP-01 | BUG-20261212-007 | AI 页签的「定时测试运行中」横幅要不要恢复，待那单定口径 |

### 人工答复与落实

本次复核（2026-12-13，人工把条目退回已接受交回分析之后）：上一轮上报后的合回前验证因 npm 超时（`spawnSync npm ETIMEDOUT`）失败，本单改动仍停放在工作区、未合回 dev。复核确认：dev 已包含中英文根协作规则改版（`11e3f5c9` / `ab8fcde1`），SC-03 转绿；dev 也已包含 BUG-20261213-003 的帮助回归修复，上一轮的 3 条帮助失败解除；litenvi-node 在 npm 上最新仍是 1.1.0，上游 REQ-20261212-001 in-progress 未发版，SC-06 依赖工作区本地链接的 1.2.0（人工已授权）。ATB 清单仍锁定 1.1.0，正式依赖升级留待开发和发布流程。

5 个口径问题都已在看板答复，没有待答复的问题。落实情况：

- **补做定时器（没有待补做事项时不安排）**：落在 EXPECT-03；既有用例断言不改，新增 1 条红灯用例。
- **真实执行用例被 `--test-reporter` 挡住（等上游支持）**：落在 EXPECT-04；上游单号 litenvi-node REQ-20261212-001，本单不造替身、不做例外。
- **AGENTS.md 瘦身版现在提交到 dev**：落在 EXPECT-02；本轮分析执行者按约束没有执行 git 提交，需主会话或人工提交。
- **4 条主刷新相关失败并入 BUG-20261212-006**：已从本单范围移出，归属记录在上表。
- **`skill-reorg` 的 SC-02、SC-05 由本单改**：分析阶段已修订并转绿，见上一节。

### 界面设计

本单不涉及界面改动：修复内容是修订测试期望、补回领取指引里的两句话、提交一份根文档，以及调整一个服务端定时器的节奏。页面上的布局、控件、文案和交互都没有新增或移动；随迁的几处页面文字（底部说明、耗时告警英文、页签数、摘要行的「OK」）是别的条目已经改好的现状，本单只是让用例跟上。

#### 界面展示

[打开交互演示](./ui-demo.html)。上方是定时测试运行摘要，下方是 Agent 领取回显。「启动测试」模拟运行中到失败的过渡，「通过」与「清空」分别展示成功和空态。领取区可选择 Bug 或需求，切换「缺陷现象／修复预期」对照 CLI 指引。看板采用已有页面状态，本单的可见变化是补回 CLI 领取指引。

## 规格清单

开发对照用例时以这一份清单为准，编号和文字与 test-cases.md 逐项一致：

- EXPECT-01 领取指引补回文档范围与界面演示要求：前置环境为项目未引入或已引入 litenvi、各有一条已接受的界面类 Bug 与一条已接受的需求；操作为 Agent 执行 atb refine next 并读文本输出；预期结果是领取界面类 Bug 的输出含「涉及 UI 的 Bug…同样须提供界面展示」和演示文件 ui-demo.html，领取需求的输出写明要补的文档范围，v1 的技能路径说明保留。
- EXPECT-02 根 AGENTS.md 瘦身版落盘后过时表述用例通过：前置环境为 dev 上已提交 REQ-20261211-010 SPEC-19 的 AGENTS.md 与 AGENTS_en.md 瘦身版；操作为执行 atb help 后读取仓库真实文件；预期结果是 AGENTS.md 指向 skills/atb-req/SKILL.md 且不复述 refine done 核验明细，AGENTS_en.md 同步指向 atb-req，用例本身不改。
- EXPECT-03 没有待补做事项时不安排补做兜底定时器：前置环境为服务运行中的已初始化看板项目；系统触发为服务启动、项目登记、看板列表请求与延后标记写入；预期结果是没有待补做的延后合回时不排补做定时器，有待补做事项时按 ATB_CRON_TICK_MS 兜底节奏调度补做，补做完成且无剩余待补做事项后定时器停止，定时测试运行中照旧让路。
- EXPECT-04 真实执行两段脚本的用例在带 --test-reporter 参数的测试命令下可执行并读到分支覆盖率：前置环境为 lint 与 test:coverage 都是真实脚本的真实夹具项目；操作为经真实 atb serve 的公开接口手动触发一次运行；预期结果是两个脚本的标记文件都存在、运行通过、覆盖率是大于 0 的数值，由 litenvi-node 上游支持后达成。

## 附：当次运行记录

- cr-mxkfplq3-t8hu · 触发 2026-12-12T13:12:19.509Z · 退出码 1 · 耗时 471836 毫秒 · 分支覆盖率 46.45%（基准 45.74%，未下降）· 保留 23 条失败用例。
- cr-mxkgcc9l-p6n9 · 触发 2026-12-12T13:30:00.000Z · 保留 23 条失败用例 · 分支覆盖率 46.46%。
- 两次输出都因过长被截断（各保存前 120000 字符），完整输出和「用例耗时告警」名单（分别 198 条、190 条）看板上这两次运行的记录。耗时告警名单与本单的失败用例是两回事，这里不重复罗列。

<details>
<summary>原始运行记录补充摘录</summary>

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

</details>
