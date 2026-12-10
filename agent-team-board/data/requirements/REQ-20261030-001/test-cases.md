# 测试用例 — REQ-20261030-001 定时运行自动化测试

## 用例统计

本轮登记 3 个新红灯用例。工作区中已有定时任务实现，23 个既有用例已全部通过。本轮沿用这些用例作为回归基线，保留可执行文件和断言，既有用例不计入本轮红灯登记。原用例映射与首次红灯证据见本条目设计文档及本文件 Git 历史。

| 规格 | 新用例 | 数量 | 文件 |
| --- | --- | --- | --- |
| SPEC-08 人工终止 | SC-CR-15 | 1 | `scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` |
| SPEC-10 失败重跑 | SC-CR-13、SC-CR-14 | 2 | 同上 |

### 用例影响与入口

新用例补上未覆盖的混合重跑结果、重跑拿不到结果以及终止后收到迟到结果。现有 SC-CR-07（终止全量）、SC-CR-08（单例转通过）、SC-CR-09（单例两轮仍失败）和 SC-CR-10（排除预期红灯）的输入和预期仍成立，无需修改。SC-CT-01 至 SC-CT-05、SC-GT-01 至 SC-GT-05、SC-CR-01 至 SC-CR-12 与 SC-TP-01 的原有规格不变。服务重启补记漏跑、时区边界、同分钟竞态和三类在途分别触发仍缺少直接用例。

三个用例都在 UI 分区。调用 `i_openBoard` → 启动 `node scripts/atb.mjs serve` → 进入 `http://127.0.0.1:<port>/?project=/mock/project`，用服务公开配置入口准备每分钟执行的定时任务，从真实页面打开全局结果或在任务行进行终止。复用 npm 目录依赖 litenvi-node 0.1.0、虚拟时钟、内存卷和命令门面。只在 npm / Node 测试子进程边界提供原始 TAP（Node 测试输出）、退出码和等待；归属、解析、调度、存储和界面都由项目自身执行。

- 验证命令：`node --test --test-name-pattern 'SC-CR-1[345]' scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs`。
- 回归命令：`node --test scripts/tests/ui/tasks/*req-20261030-001.test.mjs`。
- 静态检查：`npm run lint`，退出 0，0 错误、0 警告。
- 本轮实跑：定向 3 例均为断言红灯。三个文件合计 26 例，23 通过、3 断言失败，无取消、跳过或待办，退出码 1。各红灯的实际观测见下文和 design.md。

## 具体用例

### SPEC-08 人工终止

#### 异常流程

##### SC-CR-15 重跑期间终止后丢弃迟到结果

首轮有一条失败用例，第一轮重跑在命令边界等候。确认此时同一条运行仍在进行，从任务模块「定时任务」页签点「终止」，在对话框再次确认。账本应记为已人工终止。随后放行本应返回失败的迟到结果，再读取账本与 Bug 目录，确认原终止结果仍在、只调用过第一轮重跑、没有自动提 Bug。页面上的定时任务应恢复为可用状态并显示终止结果。实际已写入终止记录，但放行迟到失败后出现了第二次重跑调用。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"testAbortDuringRerun"}
```

### SPEC-10 失败重跑

#### 正常流程

##### SC-CR-13 同文件已转通过的用例不进入第二轮

首轮同一个文件的「读取空列表」与「保存后重开」均失败。第一次重跑时前者通过，后者继续失败；第二次只应重跑后者。通过全局页面核对「1 通过 / 1 失败」，同时核对独立执行账本的首轮计数、转通过用例和最终失败用例；自动提的 Bug 只记录最终失败的用例。实际第二轮仍选中了读取用例。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"testRerunOnlyRemainingFailures"}
```

#### 异常流程

##### SC-CR-14 重跑命令退出却未返回用例结果

首轮有一条失败。两轮重跑命令均非零退出并输出环境错误，未返回该用例的通过或失败结果。账本仍记录首轮错误和最终失败，不能把用例计为通过；全局结果以及独立的账本摘要都说明第 1 轮和第 2 轮均未取得结果。实际账本只给出失败数量，没有说明第一轮的情况。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs","method":"testRerunWithoutCaseResults"}
```
