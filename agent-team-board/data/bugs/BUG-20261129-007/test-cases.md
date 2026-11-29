# BUG-20261129-007 测试用例

## 用例统计

**结论**：本 Bug 的修复提交 `0401aad9` 已在 dev，复现用例 SC-D10 现为绿灯，本轮没有新增红灯用例（`refine done` 使用 `--no-red-tests`）。

- 本单新登记的可执行用例：0 例。
- 回归验证依赖的既有用例：1 例（属于 REQ-20261129-001，本轮加固断言，不计入本单用例数）。
- 占位用例：0。未执行：0。

| 预期行为 | 用例 | 文件 / 方法 | 状态 |
| --- | --- | --- | --- |
| EXPECT-01 确认一条后横幅更新为 1 项且只剩 B | REQ-20261129-001 SC-D10（本轮加固） | `scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` / `testTwoCommitConfirmsResolvedOneByOne` | 绿（修复后）；撤掉修复时红 |
| EXPECT-02 全部确认后可派发 | 同上 SC-D10 | 同上 | 绿 |
| EXPECT-03 其他触发重画的情况 | 未覆盖（派发结论变化由 SC-D06/D10 间接覆盖） | — | 未覆盖 |
| EXPECT-04 刷新失败恢复 | 未覆盖（沿用面板既有容错） | — | 未覆盖 |

### 用例影响

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-D10 两条待确认提交并存时逐项确认后队列可派发（REQ-20261129-001） | 上述文件 / `testTwoCommitConfirmsResolvedOneByOne` | EXPECT-01 | 输入不变；预期新增「横幅只剩 B 的编号、不含 A」「A 确认后 B 的编号仍可点击跳转」两条断言 | 修改（只加固，不删不放宽）：原用例只断言数量文字，Bug 报告还要求编号列表更新 | `node --test scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` |

核查范围：`scripts/tests/ui/batch/`、`scripts/tests/ui/` 下引用 `confirm-queue-banner`、`refreshBatchData`、`待确认提交` 的用例，以及 `scripts/tests/lib/confirms-util.mjs`、`confirm-data.mjs`。未发现其他断言「确认后横幅不变」的用例，无需修改。

### 红灯验证记录（对照用，不是本单登记用例）

在分析工作区临时反向应用 `0f9351cb..0401aad9` 对 `scripts/web/actions/tasks.mjs` 的改动后运行 SC-D10：`not ok`，Received `开发队列：2 项待确认提交，后续条目继续派发 · REQ-20261008-001、REQ-20261008-002 · （…）`，30 秒超时；随后 `git checkout` 还原该文件。该改动只用于确认修复点，未保留。

### 入口与装配

- 文件分区：`scripts/tests/ui/`（UI 分区）。启动命令 `atb serve`（`package.json.bin` → `scripts/atb.mjs`），首页 `http://127.0.0.1:{port}/`。
- helper 链：`i_openDevelop`（`scripts/tests/lib/batch-util.mjs`）、`i_seedBatch`、`i_seedDevelopConfirm`（`confirm-data.mjs`）、`i_createMockAgent`（`mock-agent.mjs`，经 bin 跑真实 `atb batch check/next`）。世界为 litenvi `lite-fs` 内存卷，未 Mock 业务函数。
- lint：`npx eslint scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs --max-warnings 0`。

## 具体用例

### EXPECT-01 确认一条后横幅立即反映剩余待确认

#### 正常流程

##### （沿用）SC-D10 前半：确认 A 后横幅变为 1 项且只剩 B

- 对应预期：EXPECT-01。
- 前置数据：A=`REQ-20261008-001`、B=`REQ-20261008-002` 均待确认提交，C 已计划，批次 running 未暂停。
- 入口操作：任务页待确认区点 A 的「查看并确认」→ 面板「确认并继续」。
- 预期与观测：A 记录 `resolved`、B 仍 `waiting`（读 `runtime/confirms/confirms.json`）；`#batchDrawer .confirm-queue-banner` 文字含「1 项待确认提交，后续条目继续派发」；横幅内 `[data-goto-item]` 只有 B；B 的编号元素带 `data-goto-item=REQ-20261008-002`；批次账本 `running`、`pauseRequested=false`。
- 实际：`testTwoCommitConfirmsResolvedOneByOne`。

#### 异常流程

未新增。EXPECT-04（轮询失败恢复）未覆盖。

### EXPECT-02 全部确认后队列可派发

#### 正常流程

##### （沿用）SC-D10 后半：确认 B 后无等待项，check 放行、next 领到 C

- 对应预期：EXPECT-02。
- 预期与观测：B 记录 `resolved`；`atb batch check --batch <id>` 的 `nextAction=continue`；`atb batch next --batch <id> --by <owner>` 的 `itemId=REQ-20261001-001`（C）。
- 实际：同上方法。
