# 测试用例 — REQ-20260908-024 支持AI 测试 loop流程

> TDD 流程：开发阶段先在这里登记可执行用例（code-ref-js 引用）并跑红，再实现代码跑绿。
> 本阶段（手工分析，2026-12-04）只写文档用例：先定行为预期，不写可执行测试、不加 code-ref-js 登记——开发阶段按规格逐条登记。
> 开发阶段（2026-12-04）：46 条文档用例已逐条登记为可执行测试并全部通过（其中 5.3 一条用例对应「未执行」「被跳过」两个测试）；另补充 3 条开发阶段用例（1.8 定时测试运行中领取暂缓、1.9 调度核对、1.10 命令帮助）。
> 复分析完善（2026-12-04，refine）：只补 README「界面设计 / 界面展示」文字说明与条目内 `ui-demo.html` 可交互演示（对应用例 8.1～8.8 的界面形态），不新增、不修改任何用例；下方登记与统计不变。
> 如实发现（待人工判读）：README 规格 1「支持指定一条符合领取条件的待测试条目」与规格 8 第 4 条「为指定条目发起、调度提示词带该条目编号」在当前实现中未见落点——`atb test next` 只接受 `--by`（scripts/atb.mjs f_testCmd），`i_nextTestItemLoop` 无指定条目参数（scripts/lib/test-store.mjs），`/api/test/create` 忽略请求体（scripts/server.mjs），且 1.1～1.10 与 8.1～8.8 均无用例覆盖该点；本清单按铁律不改用例、不代答，交回执如实报告。
> 缺口补齐（2026-12-04，第二轮开发）：按调度授权实现上述两个规格点（CLI 指定领取 / 指定提示词、看板按条目发起、指定轮收尾自动结束、不可领明确报错不改装）。验收基准采用同日条目 REQ-20261204-004 已确认的 10 条红灯用例（SC-01～SC-10，测试文件与方法名保持其登记原名），复制进本单工作区后先跑红、实现后跑绿，登记为下方 1.11～1.19 与 8.9；既有 50 个测试无一改动、全部保持通过。

## 用例统计

总数 59 条，已全部登记为可执行测试（共 60 个测试，全部通过）。按规格节分组（README「#### 1～8」）：

| 规格 | 分组 | 用例编号 | 数量 | 说明 |
| --- | --- | --- | --- | --- |
| #### 1 队列与领取 | 领取与队列 | 1.1～1.19 | 19 | 待测试判定、最旧优先、单飞、实时入队、取空即停、终止、确认互斥、调度核对、命令帮助、定时测试让行（1.8～1.10 为开发阶段补充）；指定条目领取 / 指定提示词 / 不可领明确报错 / 定时测试暂缓带编号 / 指定轮收尾自动结束（1.11～1.19 为第二轮开发补充，采自 REQ-20261204-004 已确认用例 SC-01～SC-08 与 SC-10） |
| #### 2 工作位置 | 工作区 | 2.1～2.4 | 4 | 回执带路径、复用、非 Git 回退、失效跳过 |
| #### 3 Agent 做什么 | QA 两步补用例 | 3.1～3.8 | 8 | 对照规格补缺 + 头脑风暴代表用例（边界 / 失败回滚 / 取消超时 / 并发竞态 / 外部环境）+ 覆盖率参考 + 如实报告 |
| #### 4 铁律 | 只增用例约束 | 4.1～4.6 | 6 | 改 / 删已有用例、放宽断言、改业务实现、改 lint 配置被拒；写错只报告 |
| #### 5 回执核验 | done 核验 | 5.1～5.6 | 6 | 引用解析、lint、真实执行、绿灯红灯如实记录、已有登记不重复核验 |
| #### 6 收口与合回 | 合回 | 6.1～6.4 | 4 | 分组合回、成功才算完成、失败如实、定时测试让行 |
| #### 7 状态流转 | 合回后流转 | 7.1～7.3 | 3 | 待人工确认口径（7.1 / 7.2 依赖人工拍板，暂按草案预期） |
| #### 8 界面 | 面板 | 8.1～8.9 | 9 | 按钮、分区、四种操作提示、运行展示、加载失败、中英同步；按条目发起入口与指定提示词（8.9 为第二轮开发补充，采自 REQ-20261204-004 已确认用例 SC-09） |

用例影响说明：本单为新功能，无既有用例需要修改或删除；上表全部为新增（1.11～1.19 与 8.9 引入自 REQ-20261204-004 的已确认用例）。可执行用例分八个文件：领取与工作位置（`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`，13 个测试）、Agent 做什么与命令帮助（`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`，9 个）、只增约束 / 回执核验 / 合回 / 状态流转（`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`，18 个）、定时测试延后合回（`scripts/tests/ui/tasks/test-loop-defer-req-20260908-024.test.mjs`，2 个）、界面（`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`，8 个）、指定条目 CLI 领取 / 提示词 / 报错 / 暂缓（`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`，8 个）、看板按条目发起（`scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs`，1 个）、指定轮收尾自动结束（`scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs`，1 个）；逐个文件执行 `node --test <文件>`。

## 具体用例

### 1 队列与领取（规格 #### 1）

##### 1.20 本轮已交失败回执的条目不再重领

- 前置：A 是唯一待测试条目，本轮已对 A 交过失败回执。
- 操作：再次执行 `atb test next`。
- 预期：本轮不再重领 A——取空即停并点名 A，跳过原因为「本轮已交失败回执（重新开始一轮后可再领）」；不为同一条目重复创建运行记录；失败回执后条目认领锁已释放。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_1_20_本轮已交失败回执的条目不再重领`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_1_20_本轮已交失败回执的条目不再重领"}
```

##### 1.21 已做过 AI 测试的上报不再派发

- 前置：A 已完成一轮 AI 测试（新用例全绿、done 回执且合回成功）。
- 操作：再次执行 `atb test next`。
- 预期：队列跳过 A，跳过原因为「本次上报已做过 AI 测试」；不新建运行记录；条目停在待测试等人工确认（状态 in-progress、上报标记不变）。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_1_21_已做过_AI_测试的上报不再派发`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_1_21_已做过_AI_测试的上报不再派发"}
```

##### 1.22 释放回执释放条目并可再领

- 前置：A 已被领取、运行在途未回执（QA 没开始就换单）。
- 操作：`atb test release <RUN-ID> --reason`，随后 `atb test check` 与再次 `atb test next`。
- 预期：运行记为 interrupted、释放原因落账、条目认领锁释放、工作区停放且现场保留（不删除）；核对计数「已释放」为 1；A 仍是待测试，能被下一次领取重新领到（新运行编号）。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_1_22_释放回执释放条目并可再领`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_1_22_释放回执释放条目并可再领"}
```

##### 1.23 指定轮 release 回执后本轮自动结束

- 前置：已用 `atb test next <B>` 开指定条目轮（本轮带指定标记、无结束时间）。
- 操作：`atb test release <RUN-ID>` 交释放回执，再查看本轮状态。
- 预期：指定条目收尾后本轮自动结束（写 finishedAt）并清除指定标记，面板可再点「开始」；释放的运行记录为 interrupted。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_1_23_指定轮_release_回执后本轮自动结束`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_1_23_指定轮_release_回执后本轮自动结束"}
```

#### 正常流程

##### 1.1 待测试条目被领取

- 前置：项目里有一条已上报条目（in-progress 且有测试报告与完成时间标记），无在途 AI 测试运行，本轮未被终止。
- 操作：主调度会话执行 `atb test next`。
- 预期：返回一条运行记录（runId）与该条目（编号、标题、条目目录）；条目状态保持 in-progress、owner 不被改写；同一时间该条目认领锁归 AI 测试会话。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_1_待测试条目被领取`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_1_待测试条目被领取"}
```

##### 1.2 队列最旧优先

- 前置：两条待测试条目 A、B，A 的上报时间早于 B。
- 操作：`atb test next` 领取一条。
- 预期：领到 A（先进入待测试的先领）；B 留在队列，A 回执后下一次领取领到 B。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_2_队列最旧优先`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_2_队列最旧优先"}
```

##### 1.3 同时只跑一个运行

- 前置：已有一个未回执的 AI 测试运行（在途），队列里仍有待测试条目。
- 操作：再执行 `atb test next`。
- 预期：返回 busy 与提示（在途运行未收尾，不派发新项）；不创建第二条运行记录。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_3_同时只跑一个运行`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_3_同时只跑一个运行"}
```

##### 1.4 运行中新入队可领

- 前置：一个 AI 测试运行在途处理条目 A。
- 操作：在途期间把条目 B 上报为待测试；A 回执后执行下一次 `atb test next`。
- 预期：领到 B，无需任何「并入队列」操作。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_4_运行中新入队可领`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_4_运行中新入队可领"}
```

##### 1.5 队列取空即停

- 前置：没有待测试条目。
- 操作：执行 `atb test next`。
- 预期：返回 stop（finished）与计数（remaining 0）；不创建运行记录。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_5_队列取空即停`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_5_队列取空即停"}
```

##### 1.6 终止后不再派发

- 前置：一轮运行中，队列仍有待测试条目。
- 操作：执行 `atb test abort`，之后再执行 `atb test next`。
- 预期：abort 返回成功与提示（停止派发后续项，在途不受影响）；之后的 next 一律返回 stop（aborted），不派发；可再次开始新一轮。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_6_终止后不再派发`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_6_终止后不再派发"}
```

##### 1.9 调度核对给出下一步动作

- 前置：一条待测试条目、无在途运行。
- 操作：主调度会话执行 `atb test check`；随后 `atb test next` 领取一项，再执行 `atb test check`。
- 预期：没有在途且队列可领时 nextAction 为 dispatch、运行状态为 idle、可领计数如实；在途未收尾时 nextAction 为 continue、运行状态为 running 并给出当前运行；带 `--json` 时标准输出是可直接解析的 JSON，核对响应不超过 2048 字节。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_9_调度核对给出下一步动作`。（开发阶段补充）

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_9_调度核对给出下一步动作"}
```

##### 1.10 命令帮助列出 atb test 子命令

- 前置：任意项目。
- 操作：执行 `atb --help`。
- 预期：帮助文本列出 `atb test next / check / prompt / abort` 与回执 `done / fail / release` 的用法行，并说明这是给「待测试」条目补用例的 AI 测试 loop（Agent 与人都能从帮助找到入口）。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_命令帮助列出_atb_test_子命令`。（开发阶段补充）

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_命令帮助列出_atb_test_子命令"}
```

#### 异常流程

##### 1.7 挂着「待人工确认提交」的条目不进队列

- 前置：条目已上报为待测试，但其开发收口存在未闭环的「待人工确认提交」记录。
- 操作：`atb test next`。
- 预期：该条目不被领取（队列跳过）；其余待测试条目正常可领。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_7_挂着待人工确认提交的条目不进队列`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_7_挂着待人工确认提交的条目不进队列"}
```

##### 1.8 定时测试运行中领取暂缓

- 前置：项目定时测试正在运行（定时测试账本有 running 记录），队列里有待测试条目。
- 操作：执行 `atb test next`。
- 预期：领取暂缓、不派发：命令以非 0 退出，标准输出提示「定时测试运行中」并说明稍后重试；不产生运行记录、不取条目认领锁、不写本轮状态（与开发认领避让定时测试同一口径，避免收口合回与定时运行重叠）。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_1_8_定时测试运行中领取暂缓`。（开发阶段补充）

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_1_8_定时测试运行中领取暂缓"}
```

#### 指定条目（第二轮开发补充，采自 REQ-20261204-004 已确认用例 SC-01～SC-08 / SC-10）

##### 1.11 指定领取只领到该条目

- 前置：A、B 两条已上报条目（A 上报更早）；无在途 AI 测试运行。（对应 REQ-20261204-004 SC-01）
- 操作：`atb test next <B> --by qa-1 --json`。
- 预期：领到 B 而非最旧的 A；回执带运行编号、条目目录、工作区与 QA 指引；运行记录在途且指向 B；A 无认领锁、状态与上报标记不变；运行账本只有 B 的一条记录；工作区真实存在、合回目标分支 dev。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec01_sc01_指定领取只领到该条目`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec01_sc01_指定领取只领到该条目"}
```

##### 1.12 指定提示词带条目编号与指定指令

- 前置：A、B 两条已上报条目。（对应 REQ-20261204-004 SC-02）
- 操作：`atb test prompt <B> --json`，随后 `atb test prompt --json`（不带编号）。
- 预期：指定提示词含 B 的编号、`test next <B>` 领取命令与「只领取该条目 / 收尾后结束」说明；不带编号时仍是不绑定条目的通用提示词。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec02_sc02_指定提示词带条目编号与指定指令`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec02_sc02_指定提示词带条目编号与指定指令"}
```

##### 1.13 不在待测试队列或不存在时明确报错

- 前置：A 已上报；C 开发中未上报。（对应 REQ-20261204-004 SC-03）
- 操作：`atb test next <C> --by qa-1 --json`；`atb test next REQ-20261204-999 --by qa-1 --json`；`atb test prompt <C> --json`；随后 `atb test next --by qa-2 --json`（自动模式）。
- 预期：三种指定形式都失败退出（非 0），输出含条目编号与「不在待测试」原因；不建运行记录、A 无锁；自动模式照常领到最旧的 A。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec05_sc03_不在待测试队列或不存在时明确报错`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec05_sc03_不在待测试队列或不存在时明确报错"}
```

##### 1.14 挂起待人工的条目明确报错

- 前置：A 挂着「待人工确认提交」的提交记录；B 正常待测试。（对应 REQ-20261204-004 SC-04）
- 操作：`atb test next <A> --by qa-1 --json`；随后 `atb test next --by qa-2 --json`。
- 预期：指定 A 失败（非 0），输出含 A 编号与待人工原因；不建运行记录；自动模式照常领到 B。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec05_sc04_挂起待人工的条目明确报错`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec05_sc04_挂起待人工的条目明确报错"}
```

##### 1.15 认领锁被持有的条目明确报错

- 前置：A、B 已上报；B 的认领锁被 manual:human 新近持有（未过期）。（对应 REQ-20261204-004 SC-05）
- 操作：`atb test next <B> --by qa-1 --json`。
- 预期：失败（非 0），输出含 B 编号与锁被持有原因；不建运行记录；更早的 A 不被改领。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec05_sc05_认领锁被持有的条目明确报错`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec05_sc05_认领锁被持有的条目明确报错"}
```

##### 1.16 在途运行中指定领取明确报错

- 前置：自动领取 A（在途未收尾）。（对应 REQ-20261204-004 SC-06）
- 操作：`atb test next <B> --by qa-2 --json`。
- 预期：失败（非 0，不是自动模式 stop busy 的退出码 0），输出含 B 编号与在途原因；运行账本仍只有 A 的一条在途记录。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec05_sc06_在途运行中指定领取明确报错`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec05_sc06_在途运行中指定领取明确报错"}
```

##### 1.17 本轮已终止后指定领取明确报错

- 前置：自动领取 A 后执行 `atb test abort`。（对应 REQ-20261204-004 SC-07）
- 操作：`atb test next <B> --by qa-1 --json`。
- 预期：失败（非 0，不是自动模式 stop aborted 的退出码 0），输出含 B 编号与终止原因；不为 B 建运行记录；在途 A 的运行记录与认领锁逐字不变。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec05_sc07_本轮已终止后指定领取明确报错`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec05_sc07_本轮已终止后指定领取明确报错"}
```

##### 1.18 定时测试运行中指定领取暂缓并写明编号

- 前置：A、B 已上报；定时测试账本有一条运行中的运行。（对应 REQ-20261204-004 SC-08）
- 操作：`atb test next <B> --by qa-1 --json`。
- 预期：退出码非 0；提示含「定时测试运行中」与 B 的编号；无 B 认领锁、无运行记录、B 状态不变。

- 对应规格：#### 1；文件：`scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs`；方法：`test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs", "method": "test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号"}
```

##### 1.19 指定条目收尾后本轮自动结束

- 前置：A、B 两条待测试条目；已从看板点 B 行「按条目发起」开指定轮。（对应 REQ-20261204-004 SC-10）
- 操作：真实 CLI `atb test next <B> --by qa-1 --json` 指定领取，再 `atb test fail <RUN-ID>` 交失败回执。
- 预期：指定领取领到 B；回执后本轮自动结束（loop.json 落 finishedAt）；再点「开始」启动请求返回 200；A 仍 in-progress 且上报标记不变。

- 对应规格：#### 1；文件：`scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs`；方法：`test_spec04_sc10_指定条目收尾后本轮自动结束`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs", "method": "test_spec04_sc10_指定条目收尾后本轮自动结束"}
```

### 2 工作位置（规格 #### 2）

#### 正常流程

##### 2.1 领取回执带回工作区路径与条目目录

- 前置：待测试条目有有效工作区。
- 操作：`atb test next` 领取。
- 预期：回执包含工作区路径和工作区内的条目目录，条目文档清单取自工作区目录；Agent 的文件改动都落在工作区内，主仓看板目录无本单改动。

- 对应规格：#### 2；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_2_1_领取回执带回工作区路径与条目目录`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_2_1_领取回执带回工作区路径与条目目录"}
```

##### 2.2 已有工作区被复用

- 前置：待测试条目保留了开发期间的工作区（含未提交现场）。
- 操作：领取并在工作区查看。
- 预期：路径与开发期间一致（同一工作分支、同一现场），未提交改动原样保留；没有新建第二个工作区。

- 对应规格：#### 2；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_2_2_已有工作区被复用`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_2_2_已有工作区被复用"}
```

##### 2.3 非 Git 项目沿用主看板条目目录

- 前置：项目不是 Git 仓库，条目上报后进入待测试。
- 操作：`atb test next` 领取。
- 预期：回执不带工作区路径，条目目录为主看板目录（与开发认领同一口径），QA 在该目录内补用例。

- 对应规格：#### 2；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_2_3_非_Git_项目沿用主看板条目目录`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_2_3_非_Git_项目沿用主看板条目目录"}
```

#### 异常流程

##### 2.4 工作区登记存在但目录失效

- 前置：条目有工作区登记，但目录已被外部删除或损坏。
- 操作：`atb test next`。
- 预期：该条目本轮不派发，跳过原因如实返回或记录；队列中其余条目不受影响。

- 对应规格：#### 2；文件：`scripts/tests/bin/test/test-next-req-20260908-024.test.mjs`；方法：`test_2_4_工作区登记存在但目录失效`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-next-req-20260908-024.test.mjs", "method": "test_2_4_工作区登记存在但目录失效"}
```

### 3 Agent 做什么（规格 #### 3）

#### 正常流程

##### 3.1 对照规格补缺

- 前置：条目 README 规格里有某一点在 test-cases.md 没有对应用例。
- 操作：AI 测试领取该条目并执行第一步（对照规格核对）。
- 预期：缺的规格点被补上用例说明与用例代码，test-cases.md 用 code-ref-js 引用块登记（测试文件路径 + 具名用例方法），用例统计与编号同步更新。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_1_对照规格补缺`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_1_对照规格补缺"}
```

##### 3.2 头脑风暴——边界值与空值（代表用例）

- 前置：条目已有用例只覆盖正常输入。
- 操作：AI 测试执行第二步头脑风暴，检查边界值、空值路径。
- 预期：补出至少一条边界 / 空值用例（说明 + 代码 + 登记），对应分支在用例里被真实触达。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_2_头脑风暴覆盖边界值与空值`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_2_头脑风暴覆盖边界值与空值"}
```

##### 3.3 头脑风暴——失败与回滚（代表用例）

- 前置：条目实现里有依赖失败才走到的回滚分支，无用例覆盖。
- 操作：头脑风暴检查失败与回滚路径。
- 预期：补出失败回滚用例；用例通过注入失败触达该分支，预期写明原数据不部分落盘、可重试。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_3_头脑风暴覆盖失败与回滚`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_3_头脑风暴覆盖失败与回滚"}
```

##### 3.4 头脑风暴——取消与超时（代表用例）

- 前置：条目实现有取消 / 超时路径，无用例覆盖。
- 操作：头脑风暴检查取消与超时路径。
- 预期：补出取消或超时用例，预期写明后续副作用停止、状态可恢复。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_4_头脑风暴覆盖取消与超时`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_4_头脑风暴覆盖取消与超时"}
```

##### 3.5 头脑风暴——并发与竞态（代表用例）

- 前置：条目实现有并发 / 竞态敏感路径，无用例覆盖。
- 操作：头脑风暴检查并发与竞态路径。
- 预期：补出竞态用例（旧响应不覆盖新输入、重复操作不重复创建等，按实现实际场景取一）。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_5_头脑风暴覆盖并发与竞态`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_5_头脑风暴覆盖并发与竞态"}
```

##### 3.6 头脑风暴——外部环境资源状态（代表用例）

- 前置：条目实现依赖文件系统、网络、子进程、时钟、Git 或宿主能力等外部环境。
- 操作：头脑风暴检查外部环境异常分支（文件缺失 / 无权限、断连 / 超时、子进程非零退出、时钟回拨、仓库损坏 / 索引被锁、宿主能力不可用等，各适用项取代表）。
- 预期：补出至少一条外部环境异常用例，通过可控注入触达，不靠真实网络或真实睡眠猜时序。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_6_头脑风暴覆盖外部环境资源状态`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_6_头脑风暴覆盖外部环境资源状态"}
```

##### 3.7 覆盖率清单只作参考输入

- 前置：条目有 coverage-report.md（本单新增代码未覆盖行清单）。
- 操作：AI 测试对照清单确认未跑到的分支，同时补清单之外的分支。
- 预期：补用例不以清单为唯一来源——清单外有价值的分支（如清单未统计的文件）同样补用例；不把「覆盖率达标」当验收，不设覆盖率门槛。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_7_覆盖率清单只作参考输入`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_7_覆盖率清单只作参考输入"}
```

##### 3.8 规格问题如实报告

- 前置：条目 README 存在不可验证、前后矛盾或标注「待人工确认」的规格点。
- 操作：AI 测试核对规格时发现上述问题。
- 预期：问题如实列进回执，不替人工确认、不自行修改 README 规格；补用例只覆盖可验证部分。

- 对应规格：#### 3；文件：`scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs`；方法：`test_3_8_规格问题如实报告`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-prompt-req-20260908-024.test.mjs", "method": "test_3_8_规格问题如实报告"}
```

### 4 铁律（规格 #### 4）

#### 异常流程

##### 4.1 修改已有用例被拒

- 前置：条目领取时留有测试基线，test-cases.md 与测试文件里有既有用例。
- 操作：AI 测试运行中修改某条已有用例的内容，然后 `atb test done`。
- 预期：done 被拒（已确认用例保护拦截），提示恢复后重试；改动未进入收口。

- 对应规格：#### 4；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_4_1_修改已有用例被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_4_1_修改已有用例被拒"}
```

##### 4.2 删除已有用例被拒

- 前置：同 4.1。
- 操作：AI 测试删除一条已有用例（含整文件删除）后回执。
- 预期：done 被拒；基线对照按原题删除 / 文件删除识别。

- 对应规格：#### 4；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_4_2_删除已有用例被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_4_2_删除已有用例被拒"}
```

##### 4.3 放宽断言被拒

- 前置：同 4.1。
- 操作：AI 测试把已有用例的断言改弱（删除或替换断言使其恒过）后回执。
- 预期：按「修改已有用例」识别并拒绝；不允许以放宽断言换取通过。

- 对应规格：#### 4；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_4_3_放宽断言被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_4_3_放宽断言被拒"}
```

##### 4.4 改业务实现被拒

- 前置：同 4.1。
- 操作：AI 测试改动了业务实现文件后回执。
- 预期：done 被拒（本单改动清单出现业务文件，超出「只增用例」范围）；不进入合回。

- 对应规格：#### 4；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_4_4_改业务实现被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_4_4_改业务实现被拒"}
```

##### 4.5 改 lint 规则与配置被拒

- 前置：同 4.1。
- 操作：AI 测试修改 eslint 配置、忽略项或扫描范围后回执。
- 预期：done 被拒；不得通过改 lint 配置让核验通过。

- 对应规格：#### 4；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_4_5_改_lint_规则与配置被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_4_5_改_lint_规则与配置被拒"}
```

##### 4.6 发现已有用例写错只报告

- 前置：条目某条已有用例的断言与 README 规格矛盾（用例写错）。
- 操作：AI 测试核对该用例。
- 预期：不动该用例（不改、不删），只在回执里报告问题与依据，交人工 / 分析轮处理。

- 对应规格：#### 4；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_4_6_发现已有用例写错只报告`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_4_6_发现已有用例写错只报告"}
```

### 5 回执核验（规格 #### 5）

##### 5.7 done 成功后重复回执被拒

- 前置：一轮 done 已成功（新用例已合回）。
- 操作：对同一 RUN-ID 再次执行 `atb test done --summary`。
- 预期：重复回执被拒（退出码非 0，提示已完成、无需重复回执），运行记录不被改写。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_5_7_done_成功后重复回执被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_5_7_done_成功后重复回执被拒"}
```

##### 5.8 done 缺 summary 被拒

- 前置：已领取并补了一条用例。
- 操作：`atb test done <RUN-ID>`（不带 `--summary`，空值边界）。
- 预期：被拒（退出码非 0，提示 done 必须携带 summary），运行仍在途可补齐后重试，改动未进入来源分支。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_5_8_done_缺_summary_被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_5_8_done_缺_summary_被拒"}
```

##### 5.9 fail 缺 reason 被拒

- 前置：已领取（运行在途）。
- 操作：`atb test fail <RUN-ID>`（不带 `--reason`，空值边界）。
- 预期：被拒（退出码非 0，提示 fail 必须携带 reason），运行仍在途、认领锁保留、工作区未停放。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_5_9_fail_缺_reason_被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_5_9_fail_缺_reason_被拒"}
```

##### 5.10 期间被重新上报的 done 被拒

- 前置：已领取并补了用例；开发在 AI 测试期间对条目重新上报（上报标记变化）。
- 操作：`atb test done --summary`。
- 预期：done 被拒（提示条目被重新上报、领取基线已过期，指引改用 `atb test fail`），运行仍在途；条目 owner 不被回执改写。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_5_10_期间被重新上报的_done_被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_5_10_期间被重新上报的_done_被拒"}
```

##### 5.11 非 litenvi 项目核验未启用如实注明

- 前置：项目清单未声明 litenvi-node（核验门槛未启用的项目形态）；已领取并补了一条用例。
- 操作：`atb test done --summary`。
- 预期：done 照常收口成功；运行核验标记为 skipped，notes 如实说明核验未启用；不伪造逐条绿红（用例清单为空、绿红计数 0）；新用例仍随收口合回，无红灯时条目停在待测试。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs`；方法：`test_5_11_非_litenvi_项目核验未启用如实注明`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-receipt-req-20260908-024.test.mjs", "method": "test_5_11_非_litenvi_项目核验未启用如实注明"}
```

#### 正常流程

##### 5.1 新用例引用具名可解析

- 前置：本轮新登记的 code-ref-js 引用指向真实测试文件里的具名用例。
- 操作：`atb test done`。
- 预期：每条新引用解析到唯一具名用例，核验通过进入下一步（lint）。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_5_1_新用例引用具名可解析`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_5_1_新用例引用具名可解析"}
```

##### 5.2 lint 通过

- 前置：本轮新登记用例所在测试文件符合项目 lint 规则。
- 操作：`atb test done`。
- 预期：对引用文件真实执行 ESLint，0 错误 0 警告；任一文件不过则 done 被拒并列出诊断。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_5_2_lint_未通过被拒并列出诊断`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_5_2_lint_未通过被拒并列出诊断"}
```

##### 5.3 新用例实际执行过

- 前置：本轮新登记的用例已写入测试文件。
- 操作：`atb test done`。
- 预期：新用例按登记被真实执行并收集到逐条结果；未执行、被跳过（skip/todo）或只解析未跑的引用使 done 被拒。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_5_3_新用例实际执行过_未执行被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_5_3_新用例实际执行过_未执行被拒"}
```

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_5_3_新用例实际执行过_被跳过被拒`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_5_3_新用例实际执行过_被跳过被拒"}
```

##### 5.4 红灯如实记录且不算核验失败

- 前置：本轮某条新用例真实执行结果为断言红灯（QA 找到的问题）。
- 操作：`atb test done`。
- 预期：done 成功——红灯是有效结果；该用例在运行记录里标记为红，附失败信息。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_5_4_红灯如实记录且不算核验失败`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_5_4_红灯如实记录且不算核验失败"}
```

#### 异常流程

##### 5.5 领取时已有的登记不重复核验

- 前置：条目领取前已有用例登记（原文与领取时一致）。
- 操作：本轮只新增部分用例后 `atb test done`。
- 预期：已有登记只做解析核对，不重复执行、不对其文件重复 lint；本轮新登记照常全量核验。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_5_5_领取时已有的登记不重复核验`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_5_5_领取时已有的登记不重复核验"}
```

##### 5.6 逐条绿红落盘

- 前置：本轮新登记多条用例，执行结果绿红都有。
- 操作：`atb test done` 后查看运行记录。
- 预期：每条新增用例的绿 / 红结果逐条随运行记录保存，面板记录可见；无「总体通过」式的模糊汇总代替逐条结果。

- 对应规格：#### 5；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_5_6_逐条绿红落盘`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_5_6_逐条绿红落盘"}
```

### 6 收口与合回（规格 #### 6）

#### 正常流程

##### 6.1 新用例分组合回

- 前置：done 核验通过，工作区内有本轮新增的用例说明与用例代码。
- 操作：收口合回。
- 预期：用例说明按 doc 组、用例代码按 test 组提交到条目工作分支，目标分支（通常 dev，主工作区）快进合入；主仓能看到新用例；工作区目录随后清理。

- 对应规格：#### 6；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_6_1_新用例分组合回`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_6_1_新用例分组合回"}
```

##### 6.2 合回成功才算完成

- 前置：一个 AI 测试运行已回执 done、尚未合回成功。
- 操作：观察运行状态。
- 预期：合回成功前运行不算完成；合回成功后才标记完成。

- 对应规格：#### 6；文件：`scripts/tests/ui/tasks/test-loop-defer-req-20260908-024.test.mjs`；方法：`test_6_2_合回成功才算完成`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-defer-req-20260908-024.test.mjs", "method": "test_6_2_合回成功才算完成"}
```

#### 异常流程

##### 6.3 合回失败如实报告

- 前置：合回前验证失败、目标分支前进或有会冲突的未提交改动。
- 操作：执行合回。
- 预期：合回失败原因如实写进运行记录（不静默吞掉），工作区现场保留可重试；重试成功后才算完成。

- 对应规格：#### 6；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_6_3_合回失败如实报告且可重试`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_6_3_合回失败如实报告且可重试"}
```

##### 6.4 定时测试运行中延后合回

- 前置：收口时项目定时测试正在运行。
- 操作：执行收口。
- 预期：不合回，留下延后标记；定时测试结束后的空闲检查自动补做合回，不与定时运行重叠。

- 对应规格：#### 6；文件：`scripts/tests/ui/tasks/test-loop-defer-req-20260908-024.test.mjs`；方法：`test_6_4_定时测试运行中延后合回结束后自动补做`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-defer-req-20260908-024.test.mjs", "method": "test_6_4_定时测试运行中延后合回结束后自动补做"}
```

### 7 合回后的状态流转（规格 #### 7，待人工确认口径）

#### 正常流程

##### 7.1 有红灯时退回已计划

- 前置：本轮新用例含红灯，合回成功。（本条预期依赖规格第 7 节人工拍板）
- 操作：合回完成后查看条目状态。
- 预期：条目自动退回「已计划」（历史留痕、完成标记清除），可被 AI 开发 loop 领走按新用例修实现。

- 对应规格：#### 7；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_7_1_有红灯时退回已计划`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_7_1_有红灯时退回已计划"}
```

##### 7.2 全绿时停在待测试

- 前置：本轮新用例全部为绿，合回成功。（待人工确认口径）
- 操作：合回完成后查看条目状态。
- 预期：条目停在「待测试」，等人工确认完成；不自动流转。

- 对应规格：#### 7；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_7_2_全绿时停在待测试`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_7_2_全绿时停在待测试"}
```

##### 7.3 不自动建 Bug、不设挂起

- 前置：本轮发现红灯或规格问题。
- 操作：完成本轮 AI 测试。
- 预期：系统不自动创建 Bug 条目；流程没有挂起步骤（需人工决策走既有 blocked 通道）。

- 对应规格：#### 7；文件：`scripts/tests/bin/test/test-done-req-20260908-024.test.mjs`；方法：`test_7_3_不自动建_Bug_不设挂起`。

```code-ref-js
{"path": "scripts/tests/bin/test/test-done-req-20260908-024.test.mjs", "method": "test_7_3_不自动建_Bug_不设挂起"}
```

### 8 界面（规格 #### 8）

#### 正常流程

##### 8.1 待测试抽屉「AI 测试」按钮

- 前置：打开看板，待测试抽屉有条目。
- 操作：点条目列表处的「AI 测试」按钮。
- 预期：跳到任务页签的「AI 测试」分区。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_1_待测试档的_AI_测试入口跳到任务页签_AI_测试分区`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_1_待测试档的_AI_测试入口跳到任务页签_AI_测试分区"}
```

##### 8.2 「AI 测试 loop」分区布局

- 前置：打开任务页签。
- 操作：查看「AI 分析」「AI 开发」旁的「AI 测试」分区。
- 预期：标题「AI 测试 loop」，布局样式沿用 AI 开发分区；有「开始」「复制调度提示词」「终止本轮」三个按钮。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_2_AI_测试_loop_分区布局沿用_AI_开发分区`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_2_AI_测试_loop_分区布局沿用_AI_开发分区"}
```

##### 8.6 运行中展示

- 前置：一轮 AI 测试运行中，已处理部分条目。
- 操作：查看分区面板。
- 预期：显示当前条目、已用时长、可领与已处理计数、本轮记录；记录里能看出每条新增用例是绿是红。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_6_运行中展示当前条目已用时长计数与逐条绿红的记录`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_6_运行中展示当前条目已用时长计数与逐条绿红的记录"}
```

#### 异常流程

##### 8.3 队列已空时点「开始」

- 前置：没有待测试条目。
- 操作：点「开始」。
- 预期：提示「当前没有待测试条目」，面板保持未运行。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_3_队列已空时点开始提示当前没有待测试条目`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_3_队列已空时点开始提示当前没有待测试条目"}
```

##### 8.4 已有运行时点「开始」

- 前置：已有一轮 AI 测试在运行。
- 操作：再点「开始」。
- 预期：提示「已有进行中的任务：同一时间只有一轮执行」。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_4_已有运行时再点开始提示同一时间只有一轮执行`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_4_已有运行时再点开始提示同一时间只有一轮执行"}
```

##### 8.5 「终止本轮」二次确认

- 前置：一轮运行中。
- 操作：点「终止本轮」并确认。
- 预期：确认框文字与行为一致（停止派发后续项，在途不受影响）；之后可以再点「开始」开新一轮。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_5_终止本轮二次确认且之后可以再开始`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_5_终止本轮二次确认且之后可以再开始"}
```

##### 8.7 加载中与读取失败文案

- 前置：面板数据加载中 / 接口读取失败。
- 操作：查看分区面板。
- 预期：分别显示加载中、读取失败的文字说明，不出现空白或误导性的「运行中」。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_7_加载中与读取失败各有文字说明`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_7_加载中与读取失败各有文字说明"}
```

##### 8.8 中英文文案同步

- 前置：界面语言切换为英文。
- 操作：查看上述全部新增文案。
- 预期：中文原文为键，英文静态精确或动态插值同步，无漏翻（scripts/web/i18n.js 口径）。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs`；方法：`test_8_8_AI_测试分区文案中英文同步`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs", "method": "test_8_8_AI_测试分区文案中英文同步"}
```

##### 8.9 队列行按条目发起并复制指定提示词

- 前置：A、B 两条待测试条目；看板「AI 测试」分区处于启动区。（对应 REQ-20261204-004 SC-09；第二轮开发补充）
- 操作：点击 B 行「按条目发起」按钮。
- 预期：A、B 可领行各有一个「按条目发起」按钮；点击后发出按条目启动请求（200，请求带条目编号），返回提示词含 B 编号、`test next <B>` 领取命令与只领该条说明；本轮状态落盘（startedAt）。

- 对应规格：#### 8；文件：`scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs`；方法：`test_spec03_sc09_队列行按条目发起并复制指定提示词`。

```code-ref-js
{"path": "scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs", "method": "test_spec03_sc09_队列行按条目发起并复制指定提示词"}
```
