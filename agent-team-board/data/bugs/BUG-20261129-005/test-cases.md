# BUG-20261129-005 测试用例

本单是 Bug：人工在完善队列里答过并确认的分析问题，子代理重新领取时在命令输出里看不到答案，于是重复提问，人工被迫重答。修复范围已由人工确认（见 README「预期行为」）。用例按「预期行为」分组，每例写清准备什么、从哪里操作、应该看到什么。预期行为的完整说明见 [README.md](./README.md)。

## 用例统计

- 总用例数：登记 3 条，全部是本单新行为的真实用例，当前都是红灯（要修的行为还没实现）。另有 1 条护栏用例在同一个测试文件里，验证现有行为不被改坏，不登记、不计入红灯数。
- 未实现占位：0。未覆盖范围见本节末尾。

| 预期行为 | 用例编号 | 文件 / 方法 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 续跑领取时子代理能直接看到全部人工作答 | SC-CONTINUATION-01 | `scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs` / `testContinuationInTextOutput` | 红灯（文本输出没有作答区块） |
| EXPECT-01 同上（特殊字符与 JSON 一致） | SC-CONTINUATION-03 | 同文件 / `testSpecialCharactersKeptVerbatim` | 红灯（同上） |
| EXPECT-02 再次挂起时沿用已确认答案，不要求重答 | SC-CONTINUATION-02 | 同文件 / `testReholdCarriesConfirmedAnswers` | 红灯（再次挂起不沿用答案） |
| EXPECT-03 分析挂起后用户能直接找到作答入口 | 护栏（不登记，无编号） | 同文件 / `testPauseNoticePointsToConfirmEntry` | 绿灯（现有行为，要求保持不变） |

### 用例影响（既有用例）

**第 3 轮修订（条目回到「已接受」后再次分析）**：没有开发交回说明；重新分析的原因是本单分析工作区合入了 dev 的新提交，其中 REQ-20261129-001 改了「分析挂起」的行为——挂起只针对当前条目，队列继续派发，不再暂停。对照产品代码核实：`scripts/lib/refine-store.mjs` 的 `i_declareRefineHold` 不再给批次打暂停标志，`refine next` 与 `refine check` 里原来的「分析队列挂起：…」分支已删除。结论：**原 EXPECT-03 的前提（队列暂停）已不存在，开发意见不涉及；本单原红灯用例 SC-PAUSE-01 按新行为改为护栏用例，并从登记清单里拿掉**。原 SC-PAUSE-01 的断言（另一会话领取被拒）与 REQ-20261129-001 的规格直接矛盾，不能保留。

核查范围：`scripts/tests` 下所有提到「续跑 / 人工答案 / continuation / 待人工确认分析」的用例文件，本轮实际读了 5 个。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 确认闭环后核对恢复且续跑携带答案 | `scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs` / `test_确认闭环后核对恢复且续跑携带答案` | EXPECT-01 | 经 `--json` 读取 `continuation.questions[0].answer`，输入与预期不变 | 保留，不修改 | 本轮未执行（`--json` 行为不变，非本单范围） |
| SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目 | `scripts/tests/ui/tasks/refine-hold-lock-bug-20261127-005.test.mjs` / `testResumeHeldWorktree` | EXPECT-01 | 同样经 `--json` 读取答案，输入与预期不变 | 保留，不修改 | 本轮未执行（同上） |
| 挂起不阻止领取后续条目 / 挂起后核对放行且不改批次账本 | `scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs` / `test_挂起不阻止领取后续条目`、`test_挂起后核对放行且不改批次账本` | EXPECT-03 | 第 2 轮表里登记的 `test_满槽且挂起未闭环时核对应停止而非引导补派`、`test_遗留挂起时核对停止派发` 已被 REQ-20261129-001 改名并改写为这两条；它们断言挂起不拦队列，与本单修订后的 EXPECT-03 一致 | 保留，不修改 | 本轮未执行 |
| 挂起后取空时核对与领取同报待确认 | 同上 / `test_挂起后取空时核对与领取同报待确认` | EXPECT-03 异常流程 | 断言停止提示以「待人工确认分析：共 1 项（…）；原因；」开头。本单不改这条提示；「是否追加 `atb confirm list`」列为待人工确认，不在本单范围 | 保留，不修改 | 本轮未执行 |
| SC-05 仅剩挂起项时如实提示待确认（REQ-20261129-001 的用例，逐字断言停止提示全文） | `scripts/tests/ui/tasks/refine-hold-continue-req-20261129-001.test.mjs` | EXPECT-03 | 本单不改停止提示全文，故不受影响。若人工日后同意追加 `atb confirm list`，需另登记条目并修订这里的逐字断言 | 保留，不修改 | 本轮未执行 |
| 纯人工暂停单一文案恢复后可领 | `scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs` / `test_纯人工暂停单一文案恢复后可领` | EXPECT-03（不可改变） | 断言 `notice` 等于「已暂停后续领取（在途执行不受影响）」全文；本单规定纯人工暂停提示保持原文 | 保留，不修改；它同时是 EXPECT-03「人工暂停不混入确认入口」的护栏 | 本轮未执行 |
| **本单自己的** SC-PAUSE-01 分析挂起的暂停提示直达确认入口 | `scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs` / `testPauseNoticePointsToConfirmEntry` | EXPECT-03 前提变化 | 原：挂起后另一会话领取被拒、提示含两个入口。现：另一会话照常领到第二条；挂起声明的文本输出含两个入口；`hold list` 不变 | **修改**：断言按 REQ-20261129-001 改写，用例名改为「护栏：分析挂起不拦队列且声明输出列出确认入口」，方法名不变；从登记清单拿掉（现是现有行为，绿灯） | `node --test scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs` |

结论：本单不改变 `--json` 输出、状态流转和账本结构里既有字段的含义，只在文本输出里新增内容、在再次挂起时给新轮沿用答案。除本单自己的原 SC-PAUSE-01 外，没有既有用例需要修改。

> 注意：开发实现后请把上表 4 个测试文件一起跑一遍，确认 `--json` 路径和停止提示没有被改坏。

### 测试入口与装配（项目启用了测试入口检查）

- 文件分区：`ui/`。启动命令沿用项目配置 `uiTest.startup = 'atb serve'`，用例经 `i_openRefine` 打开任务页面（首页 `http://127.0.0.1:{port}/`，端口由装配结果给出）。
- 调用的 helper 链：`i_openRefine`、`i_boardData`、`i_item`（`scripts/tests/lib/batch-util.mjs` 及其引用的 `lite-board.mjs`）→ 页面装配；`i_createMockAgent`、`i_hookPluginRoot`（`scripts/tests/lib/mock-agent.mjs`）→ 以子进程方式执行真实的 `atb refine next / hold / check / release`、`atb confirm list`、`atb hold list`。
- 本文件内的局部 helper：`f_prepare`（装配并创建完善批次）、`f_readConfirms`（只读取确认账本）、`f_answerOnBoard`（在任务页面板填写答案并点「确认并继续」）。它们只做装配、操作、读取，断言全部在各用例本体里。
- 环境边界：文件与子进程走 litenvi 的 `lite-fs` / `lite-child_process` 内存实现；Git 仓库在内存卷里真实 `init / commit`。业务逻辑（领取、挂起、作答、确认、续跑）全部真实执行，没有替换业务函数，也没有预置结果。

### 运行命令

```bash
node --test scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs
npx eslint scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs --max-warnings 0
```

第 3 轮实际结果（分析工作区，已合入 dev 至 82f2c611）：3 条登记用例失败，即 3 条有效红灯，每条都停在本单要修的断言上；1 条护栏用例通过。

- SC-CONTINUATION-01：文本输出没有「第 1 轮」；
- SC-CONTINUATION-02：再次挂起的声明输出没有「2 项沿用」；
- SC-CONTINUATION-03：文本输出不含带引号换行的答案；
- 护栏（原 SC-PAUSE-01）：通过。

第 4 轮（run-20261129-210803-bfda）重跑同一命令，结果与第 3 轮一致：3 条登记用例仍是有效断言红灯，护栏用例通过，lint 0 错误 0 警告。

第 5 轮（run-20261129-214953-1526）：分析工作区里留着上一轮开发的实现（提交 7292138d，未合入 dev）。在这份工作区上跑，SC-CONTINUATION-01、03 是绿的——**这是旧实现造成的通过，不代表分析阶段的真实红灯**；在未合入该实现的 dev 代码上它们仍是红灯。SC-CONTINUATION-02 更正断言前停在「按钮应禁用」这条错误断言上；更正后 4 条全部通过（同样属于旧实现造成的通过）。lint 0 错误 0 警告。

lint：0 错误 0 警告。

### 未覆盖范围

- 「全部题目都逐字重复」「旧题无答案不沿用」两种边界：前者是 SC-CONTINUATION-02 的子情形（沿用逻辑相同），后者经真实入口造不出来（确认要求必答题答齐），都没有单独写用例。
- 「待确认轮里只有草稿、再次声明不沿用草稿」：需要先在看板存草稿再不确认就重新挂起，路径可走但本轮没写；开发若实现时把草稿也当答案沿用，需要补这条。
- 纯人工暂停提示不变：由既有护栏用例 `test_纯人工暂停单一文案恢复后可领` 覆盖，本单不重复登记。
- 「只剩待确认条目时停止提示是否追加 `atb confirm list`」：需要人工确认，未写用例（见 EXPECT-03「不在本单范围」）。
- 真实批次 RFB-20261129-120 没有重跑（会影响人工当前环境）；根因依据是代码核实加内存环境里的真实命令输出。

## 具体用例

### EXPECT-01 续跑领取时子代理能直接看到全部人工作答

#### 正常流程

##### SC-CONTINUATION-01 续跑领取的文本输出带出已确认的人工作答

- 对应预期行为：EXPECT-01 验收条件 1、3、4。
- 前置数据：一条已接受的待完善条目；内存 Git 仓库 dev 分支有基线提交；`package.json` 声明 `litenvi-node` 依赖（让领取走带工作区的路径，与真实环境一致）。
- 入口操作：任务页点「创建完善批次」→ 代理 CLI `refine next --by first-worker`（`--json`）→ `refine hold` 提两题，带原因「修复范围待确认」和背景「领取结果缺少人工作答」→ 任务页「待人工确认」面板填两题答案，点「确认并继续」→ 代理 CLI 不带 `--json` 执行 `refine next --by second-worker`。
- 预期：
  - 首轮领取结果没有 `continuation`（还没有作答）；
  - 续跑文本输出包含「第 1 轮」、背景、原因、两题原文和两题答案；
  - 「下一步」提示含「不要再问」；
  - 确认账本里该条目仍是第 1 轮、状态「已确认续跑」、答案与填写一致。
- 独立观测：命令的完整标准输出；账本文件内容。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs","method":"testContinuationInTextOutput"}
```

#### 异常流程

##### SC-CONTINUATION-03 答案含引号换行井号时原样带出且 JSON 与文本一致

- 对应预期行为：EXPECT-01 异常流程第 1 条，验收条件 2、3。
- 前置数据：同 SC-CONTINUATION-01。
- 入口操作：挂起两题 → 面板填入含双引号、换行、井号、美元符、单引号的答案并确认 → 不带 `--json` 的 `refine next` → `refine release` 释放这次预留 → 带 `--json` 的 `refine next` 再领一次。
- 预期：
  - 文本输出原样包含两段答案（含换行）；
  - `--json` 结果的 `continuation.round` 为 1，两题答案与填写内容一致；
  - 账本答案与填写内容一致，状态仍为已确认续跑（两次领取都没改写）。
- 独立观测：两次命令的标准输出；账本文件内容。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs","method":"testSpecialCharactersKeptVerbatim"}
```

### EXPECT-02 再次挂起时沿用已确认答案，不要求重答

#### 正常流程

##### SC-CONTINUATION-02 再次挂起时逐字相同的问题沿用已确认答案

- 对应预期行为：EXPECT-02 验收条件 1～5，以及异常流程「改了措辞算新问题」。
- 第 5 轮修订：原写「按钮不可点」（断言 `isDisabled`）与分析第 2 轮的规格同样写错——现有产品在必答题没答齐时按钮可点，点击后提示「必答项未完成（缺 …）」并拦住确认。本轮把断言改成这个真实的可观察行为（面板提示 + 账本仍为待确认、轮次不变），并同步更正 README 验收条件 3。这不是放宽：确认仍然必须被拦住，只是观测点从「按钮状态」改为「面板提示 + 账本」。
- 前置数据：同 SC-CONTINUATION-01；第一轮两题为「修复范围选哪种？」「看板页面要不要改？」，答案「选 A+D」「不改看板页面」。
- 入口操作：第一轮挂起 → 面板作答确认 → `refine next`（`--json`）→ 再次 `refine hold`，问题为两题原文加一题改写「修复范围要不要含看板列表显示？」→ `confirm list --json` → 打开面板看回填 → 只答第 3 题并确认 → 不带 `--json` 的 `refine next`。
- 预期：
  - 声明输出含「第 2 轮」「3 项问题」「2 项沿用」；
  - 账本当前轮：第 2 轮、待确认，三题答案依次为旧答案 1、旧答案 2、空；
  - 历史轮次 1 条，是第 1 轮且答案完整；
  - 确认清单：共 3 项，必答未答只有 `q3`；
  - 面板第 1、2 题回填旧答案，第 3 题为空；此时点「确认并继续」不能确认：面板提示「必答项未完成（缺 q3）」，账本仍是第 2 轮、待确认（现有行为：按钮不置灰，点击后就地拦截）；
  - 答完确认后，续跑文本输出含「第 2 轮」和全部三题答案；历史轮次与当前轮号未被领取改写。
- 独立观测：声明命令的标准输出；账本文件；`confirm list` 的输出；面板控件的实际值与按钮状态；续跑领取的标准输出。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs","method":"testReholdCarriesConfirmedAnswers"}
```

### EXPECT-03 分析挂起后用户能直接找到作答入口

本项只要求现有行为保持不变，没有需要新实现的行为，所以**不登记红灯用例**。

#### 正常流程

##### 护栏：分析挂起不拦队列且声明输出列出确认入口（不登记）

- 对应预期行为：EXPECT-03 验收条件 1～3。
- 前置数据：两条已接受的待完善条目。
- 入口操作：`refine next` 领第一条 → `refine hold` 挂起（看文本输出）→ 另一会话 `refine next` → `hold list`。
- 预期：
  - 另一会话领到第二条（队列没有因分析挂起暂停）；
  - 挂起声明退出码 0，文本输出含被挂起条目编号、`atb confirm list`、「待人工确认」；
  - `hold list` 仍输出「当前没有待人工确认的条目」，不含该条目编号。
- 独立观测：三条命令的标准输出与退出码。
- 方法：`scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs` 的 `testPauseNoticePointsToConfirmEntry`（第 3 轮由原 SC-PAUSE-01 改写，不写引用块）。
