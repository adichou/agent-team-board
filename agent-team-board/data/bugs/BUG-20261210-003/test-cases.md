# BUG-20261210-003 用例清单

本单修的是测试自身的写法，看板产品行为没有变化。所以本单**没有新增用例**，也没有改动任何断言的预期值；受影响的是三条既有用例里共 8 处「推进时钟后等待」的写法。本文按预期行为（EXPECT-01 ~ EXPECT-03）登记这三条用例的修订。

## 用例统计

- **总数**：0 条新增；3 条既有用例修订写法（断言预期值不变）。
- **用例分组**：EXPECT-01 → SC-01、SC-02；EXPECT-02 → SC-03；EXPECT-03 → SC-04。
- **环境与边界**：litenvi-node lite 链（真实页面 + 内存后端），页面时钟经 lite-board 的 `pageClock` 选项安装并暂停，用 `page.clock.runFor` 推进触发轮询；未新增依赖。
- **文件分区与入口**：`ui/` 分区，启动命令 `atb serve`，首页 `http://127.0.0.1:{port}/`（端口动态分配）。

## 预期行为与用例

| 预期行为 | 说明 |
| --- | --- |
| EXPECT-01 | 被在途保护跳过的轮询拍，用例继续推进时钟能观察到预期的请求，不超时 |
| EXPECT-02 | 用例不会把真正坏掉的轮询等成通过（最多推进 5 轮，仍没有就失败） |
| EXPECT-03 | 在途保护本身的行为不变：请求在途时不叠加轮询，慢周期过后恢复正常节奏 |

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| SC-01 SC-BUILD-FLOW-13 轮询随进出收敛 | `scripts/tests/ui/build/build-workflows.test.mjs` | EXPECT-01 | 只改观察方式：4 处「runFor 一次 + expect.poll」改为 `i_advancePollUntil`；断言预期值不变（build/state 增量 ≤ 3、boardPolls 增量、离开后停增） | 修订：发布前 main 全量测试在此失败两次（见 README 现象与追加记录） |
| SC-02 预装页面时钟后推进即触发主轮询 | `scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs` | EXPECT-01 | 2 处改用 `i_advancePollUntil`；预期值不变（每轮推进至少触发一次 /api/board，页面保持已连接） | 修订：同一种写法，同一根因 |
| SC-03 testBoardPollSkipsWhileListRequestInFlight | `scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs` | EXPECT-02、EXPECT-03 | 1 处（`f_holdBoardResponses` 内）改用 `i_advancePollUntil`；断言预期值不变 | 修订：同上；本条同时在守 EXPECT-02——在途保护行为没变 |
| SC-04 testBoardPollResumesNormalRhythmAfterSlowPeriod | `scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs` | EXPECT-03 | 随 `f_holdBoardResponses` 的修改一并生效；断言预期值不变 | 修订：同上 |

其余用例逐一核查、确认不受影响：提交 211f122c 只改了上表 3 个测试文件和测试辅助文件 `scripts/tests/lib/lite-board.mjs`（新增 `i_advancePollUntil`），没有改看板产品代码，其他用例不调用被改的那几处写法。

### 红灯与执行事实

- **修复前红灯（看板自动留痕）**：发布 2.0.0 时，main 全量测试两次因这些用例失败而中止——SC-BUILD-FLOW-13 两次（12:15 与 12:52 的记录），`board-poll-inflight-bug-20261202-003.test.mjs` 两条各一次。都是「等请求出现」的断言超时。
- **修复后（提交 211f122c 之后）**：三轮全量测试（其中一轮人为压负载）这 8 处全部通过；2.0.0 发布时 main 全量测试 2079 条通过。
- 如实说明：这是偶发问题，单条用例单独运行在修复前后都是绿的，红灯只在全量并行、机器繁忙时出现。

### 运行命令

```bash
node --test scripts/tests/ui/build/build-workflows.test.mjs
node --test scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs
node --test scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs
```
