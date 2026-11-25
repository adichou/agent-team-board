# 测试用例 — BUG-20261104-001

## 用例统计

本单登记 4 个待修复行为用例，全部经真实 CLI 执行，不把环境失败作为红灯。关联文件另有 3 个已通过的恢复、暂停、终止护栏，继续保留和执行，但不登记为本单新行为。执行命令和当前结果放在 design.md，以下只说明用例本身。

| 对应预期 | 编号与名称 | 实际文件 / 方法 | 修订及依据 |
| --- | --- | --- | --- |
| EXPECT-01 挂起判断一致 | SC-01 挂起提示统一 | `scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs` / `test_挂起清标志后核对与领取同报挂起` | 保留全部原断言；当前首先在暂停标志仍存在时的文案断言失败 |
| EXPECT-01 挂起判断一致 | SC-07 清标志后仍停止 | 同上 / `test_清除暂停标志后仍以确认账本阻止派发` | 新增；SC-01 在前置文案断言失败后无法运行后段，因此单独验证核心误报 continue，不移动或放宽原断言 |
| EXPECT-01、EXPECT-04 挂起先于满槽 | SC-02 满槽且挂起 | 同上 / `test_挂起与满槽并存时核对与领取同报挂起` | 原样保留，当前误报 needs_attention |
| EXPECT-02 挂起先于取空 | SC-03 取空且确认未闭环 | 同上 / `test_取空后遗留挂起不误报处理完毕` | 原样保留，当前提示处理完毕并改写批次 finished |

入口与依赖：沿用 package.json 已有 `litenvi-node: file:../litenvi-node`（0.1.0，本地可解析），不新增依赖。文件位于 ui 分区，`i_openBoard` 执行 package.json.bin 声明的 `scripts/atb.mjs serve` 并导航首页，再通过 `i_createMockAgent` 完整执行 atb CLI。页面只用于已有环境装配；本 Bug 不改变页面控件和交互，验收对象是 CLI 的核对与领取输出，因此不以 HTTP 请求冒充页面操作。业务数据落内存卷，确认/批次/运行账本独立只读观测。

影响核查：已阅读关联文件全部 6 例、refine-store 的 next/check/hold/pause 流程和同源 batch 用例；既有 6 例的输入和预期不变，只新增 SC-07。修改任何业务源码、弱化断言、改变 lint 或 helper 均不在本轮范围。未覆盖：默认挂起原因、响应体积上限单独用例；这是同步核对，不新造取消或超时契约。

## 具体用例

### EXPECT-01 挂起未闭环时，核对与领取停止派发

#### 正常流程

##### SC-01 暂停标志仍在时，提示已经统一

准备 A/B 两条已接受未完善需求。实际领取 A 后执行 `refine hold`，读取确认账本验证 waiting 和批次 paused，再执行 `refine check`。预期核对停止、提示以“分析队列挂起”开头；原用例后续仍验证清标志后停止、提示与 next 一致及批次不变。当前第一处文案不一致即红灯，不宣称后段已经运行。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs","method":"test_挂起清标志后核对与领取同报挂起"}
```

##### SC-07 清掉暂停标志，仍以未闭环的确认记录阻止派发

准备 A/B 两条已接受需求，领取 A、声明“需求歧义”挂起，再执行 `refine pause --off`。独立读取确认账本仍 waiting、批次标志 false。先调用 next 确认拒绝，再调用 check：预期 nextAction=stop，提示与 next 相同，包含条目、原因和处理入口；check 前后批次判定字段相同，A 仍已接受。当前误报 continue 应形成有效断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs","method":"test_清除暂停标志后仍以确认账本阻止派发"}
```

#### 异常流程

##### SC-02 满槽与挂起并存，优先报告挂起

准备 A/B/C，分别实际领取占满 3 槽，对 C 声明挂起后清暂停标志。核对必须 stop 并提示 C 的挂起原因，领取仍拒绝且文案一致，不能报告等待回执后补派。当前误报 needs_attention。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs","method":"test_挂起与满槽并存时核对与领取同报挂起"}
```

### EXPECT-02 确认未闭环时，取空也不能宣告完成

#### 异常流程

##### SC-03 剩余归零仍报告挂起，不改写完成状态

准备 A，领取并 hold，再以 refine fail 登记当前尝试放弃、清暂停标志。确认账本仍 waiting。核对须 stop 且提示挂起，不得提示处理完毕或把批次置 finished；next 仍同报挂起，核对前后批次状态、标志与候选不变。当前先在提示断言处红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs","method":"test_取空后遗留挂起不误报处理完毕"}
```
