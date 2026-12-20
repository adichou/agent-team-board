# BUG-20261215-008 用例（合并拒绝本地依赖的用例偶发失败）

本单修复对象是测试自身的等待条件：`f_runMerge` 在合并开始前就提前放行，偶发读到合并前的
draft 状态。用例按预期行为分组；被修的 helper（`f_runMerge`）不在用例登记范围内（它是本单
实现，不是验收用例），其修订说明见「用例影响」。

## 用例统计

- 总数：2 项预期行为，登记可执行用例 1 条（EXPECT-01 / SC-01，当前真实红灯），豁免 1 项
  （EXPECT-02，见具体用例节）。
- EXPECT-01（等待跨越在途窗口，读到合并终态后才读取）：SC-01，共 1 条，
  文件 `scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`，
  方法 `testMergeWaitHoldsUntilTerminalWhileRequestInFlight`。
- EXPECT-02（修订不掩盖问题）：豁免专用用例——约束的是修复手段而非可观察行为，由代码评审
  与既有用例核验。

### 用例影响

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 合并请求在途时等待到终态后才读取（新增） | `scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` / `testMergeWaitHoldsUntilTerminalWhileRequestInFlight` | EXPECT-01：等待以终态（merged / failed）为基线，服务端未开始处理时不得提前放行 | 新增；传输层闸门挂起合并请求，把偶发竞态变成确定性窗口 | 新增红灯用例：当前 `f_runMerge` 等待条件缺陷下稳定失败（`'draft' !== 'failed'`，与生产偶发失败的断言信息一致） | `node --test --test-name-pattern="合并请求在途时等待到终态后才读取" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |
| 「dependencies 引入 file: 依赖时合并被拒」等既有 15 条用例 | 同文件，均经 `f_runMerge` 执行合并 | 行为与断言均不变，仅稳定性受益 | 输入、预期、断言全部保持原样 | 保留不动：`f_runMerge` 修复后这些用例的偶发失败随之消失，不放宽任何断言 | `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |

- 被修对象：同文件 `f_runMerge`（helper，不登记为用例）。修复方向：等待条件从
  `not.toBe('merging')`（draft 天生满足、提前放行）改为等终态
  `toMatch(/^(merged|failed)$/)`——与本仓其他合并等待用例的主流写法一致（参照
  `build-merge-docpath-bug-20261209-005.test.mjs`、`build-deps-req-20261208-003.test.mjs` 等）。
  已验证：临时改用该写法后 SC-01 转绿（验证后已还原，修复留给开发）。
- 修复只改测试文件，不改任何业务源码；不加重试、不延长超时。
- 本轮基线：全文件 16 条用例（既有 15 + 新增 1）= 15 绿 1 红，红即 SC-01（预期红灯）。

## 具体用例

### EXPECT-01 等待跨越在途窗口，读到合并终态后才读取

#### 正常流程

##### SC-01 合并请求在途时等待到终态后才读取

- 对应预期行为：EXPECT-01。
- 前置数据：与「dependencies 引入 file: 依赖时合并被拒」同款夹具——main 基线干净清单与
  功能文件，dev 条目提交给 dependencies 引入 `file:` 本地依赖；版本记录初始状态 draft；
  内存 Git（litenvi lite 链）、真实页面与生产前后端。
- 真实入口操作：
  1. 经 `environment.http.injectFault` 在传输层挂起合并请求
     （`POST /api/build/version/merge`，请求未达服务端 handler，版本状态保持 draft）。
  2. 页面点击版本卡片 → 「挑选合并」→ 确认合并（即 `f_runMerge` 的操作序列）。
  3. 400 毫秒后闸门放行——远超等待轮询间隔（默认 100 毫秒），保证竞态窗口覆盖多次轮询；
     放行时机是测试编排，等待条件本身仍是终态。
- 明确预期：等待跨越整个挂起窗口，读到版本终态 failed（本地依赖守护拒绝合并），而不是
  合并开始前的 draft；放行后的拒绝路径不受注入影响，拒绝原因含分组（dependencies）可诊断。
- 独立观测：版本记录文件
  `agent-team-board/runtime/builds/versions/<版本ID>/version.json` 的 `status` 字段
  （经内存卷读取，与页面展示相互独立）；`merge.error` 与条目 `mergeError` 拼接的拒绝文本。
- 当前状态：真实红灯（登记用例）。断言失败信息
  `'draft' !== 'failed'`，与登记现象中的生产偶发失败完全一致。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeWaitHoldsUntilTerminalWhileRequestInFlight"
}
```

### EXPECT-02 修订不掩盖问题

豁免专用用例：本项约束的是修复手段，不是新的可观察行为——断言内容保持不变、不以业务重试
或延长超时掩盖、既有用例覆盖不缩水。核验途径：开发修订 `f_runMerge` 后代码评审对照本仓
合并等待主流写法（等终态），SC-01 转绿、全文件既有用例全绿即为佐证。
