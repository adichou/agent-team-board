# 测试用例 — BUG-20261202-004 确认 60 秒超时在 page.clock 口径下无法触发（生产实现未落库）

## 用例统计

本单登记总计 **2 个真实行为用例**，均复用既有用例（引用不修改、不新增用例文件），新增 0、修改 0、删除 0；本轮实际执行 2 例，**2 例均为有效断言红灯**（`ERR_ASSERTION`，实际值为空字符串）。按用例计数，不把装配文件或测试文件数计作用例数。

| 预期行为 | 编号与数量 | 实际文件/方法 | 本轮结果 |
| --- | --- | --- | --- |
| EXPECT-01 60 秒可测时钟到期显示超时并释放忙态（可重试） | SC-CONFIRM-11 · 1 | scripts/tests/ui/tasks/confirms.test.mjs / test_SC_CONFIRM_11_六十秒超时释放忙态 | 红灯（本单缺陷证据） |
| EXPECT-01 60 秒可测时钟到期显示超时并释放忙态（保持挂起动作，同根因） | 「确认超时：page.clock 触发、释放忙态与重试落盘」 · 1 | scripts/tests/ui/tasks/browser-timer.test.mjs / test_确认超时_page_clock_触发_释放忙态与重试落盘 | 红灯（本单排查新登记） |
| EXPECT-02 迟到响应不改写超时结果 | 无独立用例（断言位于上述两例内部后段） | 同上两例 | 因前置超时文案红灯未执行到，不算已通过 |
| EXPECT-03 修复补齐后登记红灯转绿、其余行为不变 | 无新登记（转绿与回归由开发验证） | — | 开发验收口径，见下方回归范围 |

### 用例影响与修订依据

先阅读既有用例、生产实现与提交历史，再确定影响：

| 用例编号、名称 | 文件/方法 | 对应预期行为与影响 | 修订动作及原因 |
| --- | --- | --- | --- |
| SC-CONFIRM-11 六十秒超时释放忙态 | confirms.test.mjs / test_SC_CONFIRM_11_六十秒超时释放忙态 | EXPECT-01/02：waiting 分析确认，填写 Q1 提交续跑，响应闸门挂起；快进 60 秒应提示超时且可重试，迟到响应不改写、请求恰 1 次 | 保留不修改：用例断言与本单预期行为逐字一致，红灯原因是生产实现缺失（根因见 design.md），修订用例反而会掩盖缺陷 |
| 确认超时：page.clock 触发、释放忙态与重试落盘 | browser-timer.test.mjs / test_确认超时_page_clock_触发_释放忙态与重试落盘 | EXPECT-01/02（保持挂起动作）：说明落盘、重读一致、超时与人工重试各请求一次 | 新登记引用（用例本体不动）：本单排查发现与 SC-CONFIRM-11 同根因、同红灯特征（实际值为空字符串），一并登记为缺陷证据与转绿验收 |
| 确认面板其余用例（SC-CONFIRM-01～10、12～15、19、34 等） | confirms.test.mjs | EXPECT-03：其余动作与面板既有口径不变 | 保留为回归范围，不登记——当前为绿灯护栏，登记绿灯违反「分析只登记新行为红灯」门槛 |
| 批量周期 gate 用例 | scripts/tests/ui/batch/batch-agent.test.mjs | EXPECT-03：importmap 与 /vendor 路由收敛保留的旁证 | 保留为回归范围，不登记、不修改 |

入口分区为 ui。helper 链：`i_openConfirmation` → `i_openBoard`，通过 atb serve 启动完整生产服务（真 action、内存卷 litenvi-node 0.1.0、真实浏览器 headless Chromium），进入 `http://127.0.0.1:{动态端口}/` 操作任务页确认卡片；HTTP 响应闸门与 page.clock 由既有装配注入并在 finally 清理，不替换业务函数、不 Mock 自研业务步骤。

本轮实际执行（2026-12-02，条目工作区）：

- `node --test --test-name-pattern 'SC-CONFIRM-11' scripts/tests/ui/tasks/confirms.test.mjs` → 退出 1，SC-CONFIRM-11 在第 255 行 `assert.match` 处 `ERR_ASSERTION`（期望 `/请求超时.*60 秒.*可重试/`，实际 `''`），无加载失败、取消或超时。
- `node --test --test-name-pattern '确认超时：page.clock' scripts/tests/ui/tasks/browser-timer.test.mjs` → 退出 1，同一红灯特征（期望 `/请求超时.*60 秒/`，实际 `''`）。
- `npx eslint scripts/tests/ui/tasks/confirms.test.mjs scripts/tests/ui/tasks/browser-timer.test.mjs --max-warnings 0` → 退出 0（0 错误 0 警告）。

开发验证（EXPECT-03 转绿时）须完整运行这两个文件及 `node --test scripts/tests/ui/batch/batch-agent.test.mjs`，并跑 `npm run lint`；不得只跑登记 2 例缩小关联范围。

未覆盖：setTimeout 计时器内部数量无公开业务观测面，clearTimeout 清理纪律由 SC-CONFIRM-34 成功路径护栏与开发评审核对；EXPECT-02 的迟到/重试断言当前因前置文案红灯未执行到，不算已通过。

## 具体用例

### EXPECT-01 60 秒可测时钟到期显示超时并释放忙态（可重试）

#### 异常流程（动作请求 60 秒无响应的超时恢复）

##### SC-CONFIRM-11 确认并继续 60 秒超时释放忙态

前置：waiting 分析确认，Q1 必答，页面已加载；page.clock 冻结在 2026-10-08T04:00:00Z。输入：Q1「等待超时的回答」，continue 响应被 HTTP 闸门挂起。操作：真实页面点击「确认并继续」，确认在途按钮禁用且请求恰 1 次，`fastForward(60_000)` 并 `runFor(0)` 完成当轮调度。预期：`#confirmPanelMsg` 匹配「请求超时…60 秒…可重试」，按钮恢复可用，不自动重发（请求仍 1 次）。独立观测页面文案/按钮与 HTTP 请求账本；finally 放行闸门并恢复时钟。当前红灯：超时提示永远不出（根因见 design.md）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirms.test.mjs","method":"test_SC_CONFIRM_11_六十秒超时释放忙态"}
```

##### 确认超时：page.clock 触发、释放忙态与重试落盘（保持挂起动作，同根因）

前置：waiting 分析确认，keep 请求账本为空；page.clock 冻结。输入：处理说明「稍后继续」，keep 响应被闸门挂起。操作：真实页面点击「保持挂起」，确认按钮禁用与请求恰 1 次，`fastForward(60_000)` 并完成当轮调度。预期：出现「请求超时…60 秒」反馈且按钮恢复，不自动重发；放行迟到响应后人工重试成功（「已保持挂起」、说明落盘、状态仍 waiting、重复读取一致、请求恰 2 次）。当前红灯：与 SC-CONFIRM-11 同因，超时提示为空。

```code-ref-js
{"path":"scripts/tests/ui/tasks/browser-timer.test.mjs","method":"test_确认超时_page_clock_触发_释放忙态与重试落盘"}
```

### EXPECT-02 迟到响应不改写超时结果

无独立登记用例：对应断言位于 EXPECT-01 两例的内部后段（SC-CONFIRM-11 的「迟到响应不触发重复确认」、SC-TIMER-01 的「重试落盘与重读一致」）。统计只计 EXPECT-01 一次，不重复编号；两例转绿后这些断言随之真正执行。

### EXPECT-03 修复补齐后登记红灯转绿，其余行为不变

验收口径（不登记红灯）：按 design.md 方案补齐生产实现后，EXPECT-01 登记 2 例转绿；确认面板其余用例与批量周期 gate 用例作为关联回归保持通过（范围见用例影响表）。修复验收不由本轮红灯登记承担。
