# 测试用例 — BUG-20261125-003 确认用例 SC-LK-03 断言 .gitignore 入库与候选归因语义冲突

> 本单是「用例自己写错预期」的 Bug：产品不改，受影响的既有用例按项目策略已在分析轮直接修订。本文先给统计与影响说明，再按预期行为列出用例。本单没有新行为红灯用例，回执以「无红灯」声明，因此不使用 code-ref-js 登记块，文件与方法用行内代码写明。

## 用例统计

- **本单验证用例共 1 例**，是对既有用例的修订（不是新增文件，也不是新增用例）：SC-LK-03「确认并继续自动清理残留锁后补交成功」，位于 `scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs`，方法 `test_SC_LK_03_确认并继续自动清理残留锁后补交成功`。
- **新行为红灯用例 0 例。** 原因见下方「为什么没有红灯用例」。
- **护栏用例只执行、不登记为本单用例**：同文件其余 5 例（SC-LK-01、02、04、05、06）与 `scripts/tests/ui/tasks/confirms.test.mjs` 的 31 例，用来确认产品行为与其余用例没有改变。
- 没有未实现的占位用例。
- **当前实跑结果（2026-11-25，修订后）**：关联文件 6 例全部通过，护栏套件 31 例全部通过，全仓 lint 0 错误 0 警告，退出码均为 0。

| 预期行为 | 用例 | 数量 | 实际文件 / 方法 | 当前结果 |
| --- | --- | --- | --- | --- |
| EXPECT-01 补交入库范围与候选归因口径一致 | SC-LK-03（修订的既有用例） | 1 | `scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs` / `test_SC_LK_03_确认并继续自动清理残留锁后补交成功` | 绿 |
| EXPECT-02 产品行为与其余用例不得改变 | 由护栏执行验证，不登记 | 0 | 同文件其余 5 例；`scripts/tests/ui/tasks/confirms.test.mjs` 全部 | 绿 |
| EXPECT-03 回归防线与文档同步 | SC-LK-03 同一用例内的负向检查，不重复计数 | 0 | 同 EXPECT-01 | 绿 |

### 为什么没有红灯用例

红灯用例应当在修复前失败、修复后通过。本单不具备这个结构：

1. 产品行为在登记前就已正确，断言正确产品行为的黑盒用例现在就是绿的，不能登记为红灯。
2. 修复动作是修订用例自身的错误预期；按策略该修订由分析轮直接完成，所以回执时登记命令已经全绿。
3. 唯一「修订前失败、修订后通过」的是 SC-LK-03 自己，它失败是因为预期写错，不是因为缺功能。把它原样登记为红灯，等于拿一条已知错误的断言充当「待开发功能」的证据。

因此回执使用 `--no-red-tests` 声明无红灯，条目不自动转入计划，待人工核对。

### 入口与装配

- 分区：`scripts/tests/ui/`（ui 分区）。清单入口 `package.json` 的 `bin.atb` → `scripts/atb.mjs serve`。
- 调用链：`i_openConfirmation` → `i_openBoard`，经浏览器进入业务首页 `http://127.0.0.1:{port}/?project=/mock/project`，再点「任务」、打开「待人工确认」卡片进入确认面板。端口由装配动态预检，不写死。
- 环境：沿用项目已有依赖 `litenvi-node` 0.1.0（`file:../litenvi-node`，本机可解析），文件、Git、子进程、HTTP、浏览器均经 lite 门面；`ps` 是用通用 `t_defineUserCommand` 装配的进程列表输入，不是业务结果替身。所有断言留在用例本体，文件内新增的 `f_statusLines`、`f_candidateRows` 只读取。

### 用例影响与修订依据（先记录，再改可执行文件）

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-LK-03 确认并继续自动清理残留锁后补交成功 | `scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs` / `test_SC_LK_03_确认并继续自动清理残留锁后补交成功` | EXPECT-01：补交入库范围与候选归因口径一致；预留前已脏且运行期未变的 `.gitignore` 不是候选、不入库 | 前置数据不变。基线由「`.gitignore` 或 `package.json` 至少一个未跟踪」改为精确清单（未跟踪三项、候选表两项）；入库断言的候选集由三个路径改为 `package.json`、`src/feature.js`；新增五条负向检查（补交提交文件恰为两个候选、未跟踪清单只剩 `.gitignore`、它不在任何提交里、不在 HEAD 树里、内容不变） | 修改。原断言要求 `.gitignore` 入库，与产品归因规则冲突、必然失败（修订前 6 例 5 过 1 失败），而产品行为正确。修订后断言更严：只去掉一个错误元素，新增基线精确化与五条负向检查 | `node --test scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs`（退出码 0，6 例全过） |
| SC-LK-01、02、04、05、06 | 同文件同名方法 | 无。它们与 SC-LK-03 共用 `f_DIRTY`、`f_seedDevelopWorld`，本次只补了注释 | 无 | 保留，断言未改 | 同上 |
| SC-CONFIRM-07 开发确认候选与保持挂起；SC-CONFIRM-13 归属未选全拦截与 include 载荷；SC-CONFIRM-23 批量归属排除已入库路径与摘要；SC-CONFIRM-12 busy关闭入口与原因归类 | `scripts/tests/ui/tasks/confirms.test.mjs` / 同名 `test_SC_CONFIRM_*` 方法 | 无。它们与 SC-LK-03 共用测试种子 `i_seedDevelopConfirm`，本单没有改种子 | 无 | 保留 | `node --test scripts/tests/ui/tasks/confirms.test.mjs`（退出码 0，31 例全过） |
| 文档登记：BUG-20261013-001 的 test-cases.md 中 SC-LK-03 条目与影响表 | `agent-team-board/data/bugs/BUG-20261013-001/test-cases.md` | EXPECT-03：文档与可执行用例一致 | 前置数据、基线、操作后预期由「候选含 `.gitignore`、全部入库」改为修订后口径 | 修改（文档）。避免用例已改而登记仍写旧预期 | 人工核对 |

### 未覆盖范围

- 真实仓库中的补交行为没有验证，也不需要：本单不改产品，结论来自内存 Git 测试世界。
- 没有新增「认领后内容发生变化的全局文件会被补交」的正向场景；它属于既有归因规则的其他分支，不在本单范围。
- 未运行全量测试，未测覆盖率（litenvi 口径：lint 加本单关联用例）。

## 具体用例

### EXPECT-01 补交入库范围与候选归因口径一致

#### 正常流程

##### SC-LK-03 确认并继续自动清理残留锁后补交成功

- 对应预期行为：EXPECT-01 正常流程；EXPECT-03 异常流程（回归防线，同一用例内）。
- 前置数据：开发确认种子 `i_seedDevelopConfirm`，确认记录带 `index.lock` + `File exists` 完整报错；仓库内有残留锁 `/mock/project/.git/index.lock`；`ps` 替身返回无 git 进程。工作区三个未跟踪文件：`package.json`（认领后被覆写成无测试脚本版本，内容已变）与 `src/feature.js`（认领后新增）是候选；`.gitignore`（认领前已脏、之后未变）不是候选。
- 真实入口操作：打开任务页「待人工确认」卡片的确认面板，读取候选文件表，然后点「确认并继续」，轮询任务终态。
- 明确预期（操作前基线 → 操作 → 应有结果 → 独立最终事实 → 不应发生的变化）：
  - 操作前基线：确认记录 `waiting`；残留锁存在；无本单提交；未跟踪清单恰为 `?? .gitignore`、`?? package.json`、`?? src/feature.js`；候选文件表恰为 `package.json`、`src/feature.js`。观测位置：确认账本、内存卷锁文件、Git porcelain、页面 `#confirmForm td.cfile-path`。
  - 应有结果：任务 `done` 且 `result.ok` 为 true；确认记录 `resolved`；残留锁不存在。观测位置：任务端点最近一次响应、确认账本、内存卷。
  - 独立最终事实：恰有一个主题含「人工确认补交」与单号的提交，其文件清单排序后恰为 `package.json`、`src/feature.js`；补交后未跟踪清单恰为 `?? .gitignore`；确认账本 `events` 恰一条 `stale-lock-cleared` 且 note 含 `index.lock`；人读留痕文档含「残留锁」。观测位置：Git 提交清单（diff-tree）、porcelain、`confirms.json`、`runtime/confirms/confirmations/<单号>.md`。
  - 不应发生的变化：`.gitignore` 不出现在任何新提交的文件清单里；HEAD 提交树中没有它；它的内容与操作前一致。观测位置：Git 提交清单、`ls-tree` HEAD、内存卷文件内容。
  - 页面结果：归类条显示「git 残留锁（上次 git 进程异常退出遗留，重试无效）」；面板消息含「已确认恢复」。
- 独立观测：页面文本、内存卷文件、确认账本、Git 历史与工作区状态，四个来源互不依赖，不靠同一个返回值互相印证。
- 实际文件 / 方法：`scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs` → `test_SC_LK_03_确认并继续自动清理残留锁后补交成功`。

### EXPECT-02 产品行为与其余用例不得改变

本条没有登记用例，由护栏执行验证：同文件其余 5 例与 `confirms.test.mjs` 全部用例在修订后保持通过，且产品代码、共用测试种子、依赖清单均未改动。

### EXPECT-03 回归防线与文档同步

#### 异常流程

回归判别由 SC-LK-03 同一用例承担（不重复计数）。日后若出现下列情况，对应断言必须失败并给出可诊断信息：

| 回归情形 | 会失败的断言（断言说明原文） |
| --- | --- |
| 补交把预留前已脏且未变的文件卷进提交 | `.gitignore 不得出现在任何补交提交里`；`补交后未跟踪清单应只剩 .gitignore`；`.gitignore 预留前已脏且运行期未变，不得被补交提交` |
| 补交漏交候选路径 | `候选脏路径应全部入库`；`补交提交的文件应恰为候选路径 package.json 与 src/feature.js` |
| 候选面板把无关文件列为候选 | `基线候选文件表应只列 package.json 与 src/feature.js，不含预留前已脏且未变的 .gitignore` |
| 处理过程改动了无关文件 | `补交不得改动 .gitignore 内容` |
| 没有产生补交提交或主题不对 | `应产生本单补交提交`；`应恰有一个主题含人工确认补交与单号的提交` |

文档同步已完成：本文件，以及 BUG-20261013-001 的 test-cases.md 中 SC-LK-03 的登记。
