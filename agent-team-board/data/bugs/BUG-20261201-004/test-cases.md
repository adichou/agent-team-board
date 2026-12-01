# 用例 — BUG-20261201-004 定时任务页脚说明没讲清什么时候会自动提 Bug

本单只改「定时任务」面板底部那段灰色说明的文字与排列，不改定时任务的运行逻辑。用例分两类：一类通过真实页面看说明文字是否逐行正确（新写和修订），另一类借用既有可执行用例证明说明里写的提 Bug 条件确实与代码行为一致（不新写）。

## 用例统计

- 总数：4 条，全部是真实行为用例，没有占位；本轮新写 2 条、修订 2 条。
- 按预期行为分布：
  - EXPECT-01（有任务时中文说明分五行、逐字为定稿）：2 条（SC-CRONFOOT-01 修订、SC-CRONFOOT2-01 新增）。
  - EXPECT-02（切英文后五行英文、不残留中文）：2 条（SC-CRONFOOT-02 修订、SC-CRONFOOT2-02 新增）。
  - EXPECT-03（说明里的提 Bug 条件与运行结果口径与代码一致）：与 EXPECT-01 共用 SC-CRONFOOT2-01，不另计；支撑事实的 5 条既有用例为绿灯，只列证据不登记引用。
  - EXPECT-04（范围外行为不变）：不登记用例（护栏口径），见该组说明。
- 涉及文件与方法：
  - `scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs`：testCronFooterZhFiveLinesWithTask、testCronFooterEnFiveLinesFollowsLanguage。
  - `scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs`（BUG-20261130-001 名下）：testCronFooterZhListsTwoSteps、testCronFooterEnFollowsLanguage（本轮修订）。
  - EXPECT-03 的支撑事实引用 REQ-20261030-001、REQ-20261127-001 名下的既有用例，见该组表格。

### 入口与装配（atb/no-undeclared-entry-in-test）

- 文件分区：两个 cron-footer 文件都在 `scripts/tests/ui/`，走 UI 入口：实际执行 `uiTest.startup`（`atb serve`，对应 `scripts/atb.mjs serve`）并导航到 `http://127.0.0.1:{port}/`，端口由装配结果给出。
- 调用的 helper 链：`i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ 启动服务并打开真实页面；本文件内 `f_openCronPanel` 只做页面操作（顶栏「任务」→「定时任务」页签），`f_footerText` 只读可见文本，断言都留在用例本体。
- 环境边界：定时任务数据经 litenvi 内存卷写入 `runtime/cron/tasks.json`（种子只写初始条件），不 Mock 任何业务函数。
- 既有用例（REQ-20261030-001 / REQ-20261127-001）的入口与装配沿用其各自条目文档，本单不改动。

### 用例影响与变更说明

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-CRONFOOT-01 空列表时底部说明写明全量测试与变异测试两步（BUG-20261130-001） | `scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` → testCronFooterZhListsTwoSteps | EXPECT-01：页脚说明从一整段改为五行定稿文字 | 输入不变；期望从旧整段文字改为五行定稿中文；读取方式由 textContent 改为 innerText（要含换行） | 修改：本单改变了页脚说明文字，登记时验收条件 4 要求同步该用例期望值 | `node --test scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs` |
| SC-CRONFOOT-02 切换英文后底部说明同步更新（BUG-20261130-001） | 同上 → testCronFooterEnFollowsLanguage | EXPECT-02：英文说明改为五行定稿英文 | 输入不变；期望改为五行定稿英文；读取方式改为 innerText | 修改：同上，中英文同步 | 同上 |
| SC-CRONFOOT-03 / SC-CRONFOOT-04 空状态提示（BUG-20261130-001） | 同上 → testCronEmptyHintZhMentionsMutation、testCronEmptyHintEnFollowsLanguage | EXPECT-04：不变 | 无 | 保留：本单明确不改空状态短提示 | 同上 |

修改的都是 BUG-20261130-001 名下的用例（SC-CRONFOOT-01、SC-CRONFOOT-02）。没有删除或放宽任何断言；SC-CRONFOOT-03 / 04 继续通过。

### 本轮执行结果

- 命令：`node --test scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs`
- 结果：通过 2（SC-CRONFOOT-03、04），断言红灯 4（SC-CRONFOOT-01、02、CRONFOOT2-01、02），原因均为页脚仍是旧的整段文字、不分五行。
- lint：`npx eslint <上述两个文件> --max-warnings 0`，0 错误 0 警告。
- EXPECT-03 列出的既有用例本轮未重新执行，沿用其各自条目的结论；开发收口时一并运行。

## 具体用例

### EXPECT-01 有定时任务时页脚说明分五行、中文与定稿逐字一致

#### 正常流程

##### SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件

- 对应预期：EXPECT-01。
- 前置数据：内存卷里一条已启用的定时任务「夜间全量测试」。
- 入口操作：顶栏「任务」→「定时任务」页签，等任务名出现。
- 预期：面板底部只有一段灰色说明；可见文本分五行，与定稿中文逐行逐字一致；第四行以「什么情况会自动提 Bug：」开头并含 lint 失败、重跑后仍失败、跑绿；第五行以「运行结果怎么算：」开头。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs", "method": "testCronFooterZhFiveLinesWithTask"}
```

##### SC-CRONFOOT-01 空列表时底部说明写明全量测试与变异测试两步（修订）

- 对应预期：EXPECT-01（无任务状态）。
- 前置数据：没有定时任务。
- 入口操作：顶栏「任务」→「定时任务」页签，等「还没有定时任务」出现。
- 预期：底部说明可见文本与五行定稿中文逐字一致。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs", "method": "testCronFooterZhListsTwoSteps"}
```

#### 异常流程

加载中 / 读取失败时不显示页脚说明属于既有护栏行为，不登记。

### EXPECT-02 切换英文后页脚说明同步为定稿英文且不残留中文

#### 正常流程

##### SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新

- 对应预期：EXPECT-02。
- 前置数据：一条已启用的定时任务。
- 入口操作：进入「定时任务」页签 → 先核对中文五行 → 点顶栏 `#btnLang` 切英文。
- 预期：说明段变为五行，与定稿英文逐行逐字一致；面板底部没有以「任务类型固定」开头的中文段；说明里没有汉字。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs", "method": "testCronFooterEnFiveLinesFollowsLanguage"}
```

##### SC-CRONFOOT-02 切换英文后底部说明同步更新（修订）

- 对应预期：EXPECT-02。
- 前置数据：一条已启用的定时任务。
- 入口操作：进入「定时任务」页签 → 点顶栏 `#btnLang` 切英文。
- 预期：英文说明五行逐字为定稿；不残留中文说明段。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261130-001.test.mjs", "method": "testCronFooterEnFollowsLanguage"}
```

#### 异常流程

无新增。

### EXPECT-03 说明里的提 Bug 条件与运行结果口径和代码实际行为一致

这一项要求文案里写的事实是真的。页面用例 SC-CRONFOOT2-01 的第四行、第五行断言就是它的验收：说明里必须同时出现第一步「lint 失败」「重跑后仍失败」与第二步「跑绿」三种提 Bug 情况，运行结果一行必须把「没有真正执行」归到运行失败而不是提 Bug。

这些事实本身由别的条目名下的既有用例证明（它们现在是绿灯，按「护栏用例不登记」口径不写引用块，只在这里列出供核对）：

| 事实 | 既有用例（文件 → 方法） | 结果 |
| --- | --- | --- |
| 第一步 lint 失败 → 自动提 Bug、不重跑、运行记为失败 | `scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` → test_SC_CR_05_lint失败测试未运行并提Bug | 通过 |
| 保留失败 → 提 Bug；同一用例再次失败追加到未完成 Bug | 同文件 → test_SC_CR_06_同一用例再次失败追加不重复提单 | 通过 |
| 第二步三轮跑绿 → 提 Bug、运行失败、复用未完成 Bug | `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` → testStableGreen | 通过 |
| 第二步没有真正执行 → 不提 Bug、运行记为失败 | 同文件 → testUnavailableBaseline | 通过 |
| 第二步跳过 → 不影响运行结果 | 同文件 → testSkipMutation | 通过 |

#### 正常流程

##### SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件（与 EXPECT-01 共用）

- 对应预期：EXPECT-03（主分组 EXPECT-01，统计只计一次）。
- 预期：第四行含「lint 失败」「重跑后仍失败」「跑绿」；第五行把「没有真正执行」写在运行结果的句子里。
- 实际位置：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs", "method": "testCronFooterZhFiveLinesWithTask"}
```

#### 异常流程

说明文字本身不产生异常分支，不登记。

### EXPECT-04 范围外行为不变

EXPECTED-04 是「不改动」声明，不对应新行为：空状态短提示（SC-CRONFOOT-03 / 04）和定时任务运行逻辑都保持原样，它们的既有用例继续按原断言通过，按「护栏用例不登记」口径不登记引用。SC-CRONFOOT-03 / 04 本轮已执行并通过（见上文执行结果），可作为开发收口时的回归范围。

## 未覆盖范围

- 读取失败 / 加载中不显示页脚属既有护栏，未登记。
