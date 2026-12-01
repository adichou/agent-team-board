# BUG-20261201-004 定时任务页脚说明没讲清什么时候会自动提 Bug

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261130-001（该单把页脚说明更新为两步执行的版本，提 Bug 的条件写在第二步的长句里，且漏写第一步也会提 Bug）
- 创建：2026-11-30T23:50:20.927Z
- 整理：2026-12-01 AI 分析（RUN-ID run-20261201-101813-bcc0）。对照 `scripts/lib/cron-tasks.mjs` 核对后，对登记时的建议文案改了两处事实（见「预期行为」开头的说明）。

## 问题现象

任务页「定时任务」卡片下方有一段灰色说明文字，介绍定时任务做什么、什么情况算失败。这段话读完后仍回答不了「什么时候会自动提 Bug」：

- 提 Bug 的条件只出现在第二步「变异测试」那一长句的中间（「用例跑绿或没有真正执行就算有问题，自动提 Bug」），和跳过条件、失败判定混在同一句里。
- 第一步「全量测试」里用例重跑后仍然失败也会提 Bug，说明里完全没提；lint 失败同样会提 Bug，说明里也没写（实际行为见 `scripts/lib/cron-tasks.mjs` 的 `f_ensureAutoBug` 调用：lint 失败分支和保留失败分支都会调用）。
- 「这次运行记为失败」「这次运行也不算通过」散在两处，和提 Bug 的条件缠在一起，分不清哪些情况是提 Bug、哪些是运行算失败。

## 复现步骤

1. 环境与数据：打开 Status Board，进入顶栏「任务」页，选中任意项目。不需要提前配置定时任务（有、无任务时各看一次）。
2. 在任务模块里点「定时任务」页签，等列表加载完。
3. 看卡片下方那段灰色说明（有定时任务的那版是完整说明；没有任务时同样显示这段完整说明，只是列表位置换成「还没有定时任务」卡片）。
4. 对照说明找「第一步什么情况会提 Bug」「lint 失败会不会提 Bug」「没有真正执行会不会提 Bug」——三处都找不到答案；而且原文把「没有真正执行」写成会提 Bug，这与代码不一致（代码里只有「跑绿」才提 Bug，没有真正执行只把运行记为失败）。

## 预期行为

**与登记时建议文案的差异（已按代码核对，请人工过目）**：登记时的建议文案写「第一步重跑后仍失败的用例，以及第二步里跑绿或没有真正执行的用例」会提 Bug。核对 `scripts/lib/cron-tasks.mjs` 后有两处与代码不符，定稿文案已改正：

1. 第一步 **lint 失败也会自动提 Bug**（lint 失败分支调用 `f_ensureAutoBug`，既有用例 SC-CR-05 验证）。建议文案漏了这一条，定稿补上。
2. 第二步 **「没有真正执行」的用例不提 Bug**，只把这次运行记为失败；只有三轮都跑绿的用例才提 Bug（既有用例 SC-MUT-03、SC-MUT-04、SC-MUT-06 验证）。建议文案写成会提 Bug，定稿改为只算运行失败。

另外，定稿把说明从一整段改成五行分行显示（每行一个话题），让「什么情况会提 Bug」一眼能找到。定时任务的实际运行逻辑、提 Bug 逻辑都不改，本单只改说明文字和它的排列方式。

定稿中文（五行，逐字）：

```text
任务类型固定为「跑自动化测试（npm test）」，分两步执行，不接受自定义命令。
第一步跑全量测试：先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。
第二步做变异测试：用昨天 0 点的代码核对昨天合入的测试用例；昨天没有条目提交、或提交没改测试文件时跳过这一步。
什么情况会自动提 Bug：第一步 lint 失败，或有用例重跑后仍失败；第二步有用例跑绿（说明用例没有验证到当天合入的实现）。同一用例不会重复提，会追加到之前未完成的 Bug 上。
运行结果怎么算：第一步 lint 失败或有保留失败、或第二步有用例跑绿或没有真正执行，这次运行记为失败；变异测试没做完时也不算通过。
```

定稿英文（五行，逐字；中文原文即 `scripts/web/i18n.js` 的词条键）：

```text
The task type is fixed to "run automated tests (npm test)" and runs in two steps; custom commands are not accepted.
Step 1 runs the full test suite: lint first, then all test files; failed cases are rerun automatically up to twice, rerun passes count as passed, lint failures are not rerun; failures of not-yet-developed items (submitted / accepted / planned) are expected red lights and are not treated as problems.
Step 2 runs mutation checks: test cases merged yesterday are run against the code as of midnight yesterday. This step is skipped when no item commit was made yesterday or those commits changed no test files.
When a Bug is filed automatically: in Step 1, when lint fails or a case still fails after the reruns; in Step 2, when a case passes (the case does not verify the implementation merged that day). The same case is not filed twice; new records are appended to the earlier Bug that is still open.
How the run result is decided: the run counts as failed when Step 1 has a lint failure or retained failures, or when Step 2 has cases that pass or never really ran; when the mutation checks do not finish, the run does not count as passed either.
```

### EXPECT-01 有定时任务时页脚说明分五行、中文与定稿逐字一致

- 前置：界面为中文；`agent-team-board/runtime/cron/tasks.json` 里有一条已启用的定时任务。
- 操作：点顶栏「任务」→ 点「定时任务」页签，等任务列表加载完。
- 结果：面板底部灰色说明段仍是唯一一段 `p.muted.small`，内容由五段组成、每段独占一行（段间用换行分隔），每行文字与定稿中文对应行逐字一致。第四行以「什么情况会自动提 Bug：」开头，同时写出第一步 lint 失败、用例重跑后仍失败，以及第二步用例跑绿三种提 Bug 情况；第五行以「运行结果怎么算：」开头。
- 不变：列表里显示已配置的任务；页面其他区域不变。

### EXPECT-02 切换英文后页脚说明同步为定稿英文且不残留中文

- 前置：同 EXPECT-01，已进入「定时任务」页签且中文说明已显示。
- 操作：点顶栏语言按钮（`#btnLang`）切到英文。
- 结果：面板底部说明段变为五段英文，每段与定稿英文对应行逐字一致；面板底部不再有以「任务类型固定」开头的中文说明段。

### EXPECT-03 说明里的提 Bug 条件与运行结果口径和代码实际行为一致

本项不改代码，只要求文案说的事实是真的。以下每条都由既有可执行用例验证（引用见 test-cases.md）：

- 前置与触发：定时任务到点运行 `npm test`。第一步 lint 失败（命令非零退出且输出里没有测试汇总）→ 自动提一条 lint 失败 Bug，不重跑，运行记为失败。
- 第一步有保留失败（重跑两次后仍失败）→ 自动提 Bug，运行记为失败；同一用例再次失败时追加到之前未完成的 Bug，不重复提。
- 第二步用例三轮都跑绿 → 自动提 Bug，运行记为失败；同一用例再次跑绿追加到原 Bug。
- 第二步用例没有真正执行（加载失败、基线工作区建不出来）→ 不提 Bug，运行记为失败。
- 第二步跳过（昨天没有合入或合并没改测试文件）→ 不影响运行结果。

### EXPECT-04 范围外行为不变

- 没有定时任务时空状态卡片里的那句短提示（「用例跑绿的自动提 Bug」）文案不变，中文英文都不动。
- 定时任务的执行、重跑、提 Bug、结果展示逻辑都不改。
- 加载中显示「定时任务加载中…」、读取失败显示错误提示且不显示页脚说明，属于既有护栏行为，本单不登记用例。

### 界面设计

- 位置与样式不变：仍是「定时任务」面板底部的灰色小字说明段（`p.muted.small`），颜色、字号、间距沿用现有主题，不新增控件。
- 排列：一段说明内分五行，每行一个话题，依次是「做什么（固定类型、两步）→ 第一步 → 第二步 → 什么情况会自动提 Bug → 运行结果怎么算」。段间只加换行，不加标题、图标或列表符号，避免抢过上方任务列表的视觉重心。
- 状态：有任务、无任务两种列表状态下页脚说明完全相同；加载中和读取失败时不显示页脚（既有行为）。
- 中英文：切换语言后五段同步翻译，行数与顺序一致。

#### 界面展示

可交互演示：[./ui-demo.html](./ui-demo.html)。演示含「修改前 / 修改后」对照、有任务 / 无任务两种列表状态、中英文切换，以及加载中 / 读取失败两个不显示页脚的状态。

### 验收条件

1. 页脚说明分五行，「什么情况会自动提 Bug」单独一行，同时写出第一步（lint 失败、重跑后仍失败）和第二步（跑绿）的提 Bug 条件。
2. 原文已有的事实不丢：lint 失败不重跑、预期红灯的排除范围、变异测试的跳过条件、没做完不算通过。
3. 「同一用例不重复提，追加到未完成的 Bug」与代码一致（已核对，见 EXPECT-03）。
4. 中英文同步修改（中文原文即 `scripts/web/i18n.js` 词条键），既有用例 `scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` 的 SC-CRONFOOT-01 / 02 期望值同步更新为本定稿。
5. 没有定时任务时的短提示文案不变，不在本单范围。
