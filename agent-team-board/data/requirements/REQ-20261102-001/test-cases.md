# 测试用例 — REQ-20261102-001 确认请求超时统一可测时钟

## 用例统计

本单登记总计 **2个真实行为用例**，均修改既有用例，新增0、删除0；本轮实际执行2例，2例有效断言红灯。按用例计数，不把装配文件或测试文件数计作用例数。开发后的净变更由开发开始时的基线另行计算，本轮分析修订不计作开发新增。

| 规格维度 | 编号与数量 | 实际文件/方法 |
| --- | --- | --- |
| SPEC-01/03 续跑60秒超时、迟到隔离 | SC-CONFIRM-11 · 1 | scripts/tests/ui/tasks/confirms.test.mjs / test_SC_CONFIRM_11_六十秒超时释放忙态 |
| SPEC-01/02/03 挂起超时后重试落盘 | SC-TIMER-01 · 1 | scripts/tests/ui/tasks/browser-timer.test.mjs / test_确认超时_page_clock_触发_释放忙态与重试落盘 |

### 用例影响与修订依据

先阅读现有用例与实际页面请求，再记录影响并修订：

| 用例编号、名称 | 文件/方法 | 规格影响、输入与预期 | 修订及原因 |
| --- | --- | --- | --- |
| SC-CONFIRM-11 六十秒超时释放忙态 | confirms.test.mjs / test_SC_CONFIRM_11_六十秒超时释放忙态 | SPEC-01/03：waiting分析确认，填写Q1并提交续跑，响应闸门挂起；快进60秒，应提示超时且可重试 | 修改：用page.clock替代信号门面触发。再分析将Playwright文案轮询换为当轮时钟调度完成后Node assert.match，文案、按钮、请求次数及迟到隔离预期不变 |
| SC-TIMER-01 确认超时后释放忙态与重试落盘 | browser-timer.test.mjs / test_确认超时_page_clock_触发_释放忙态与重试落盘 | SPEC-01/02/03：提交“稍后继续”并挂起keep响应，60秒后超时，重试需真实落盘 | 修改：同上，保留说明内容、waiting状态、重读一致及恰2次请求；纯上游库信号行为按SPEC-04退役，不替代本项目业务断言 |
| SC-CONFIRM-15 阶段进度与终态收敛 | confirms.test.mjs / test_SC_CONFIRM_15_确认任务阶段进度与终态收敛 | 已有page.clock持久注入影响轮询调度，进度值预期不变 | 前轮已修订为页签重入主动拉取，本轮保留；不按本单新行为登记 |
| SC-CONFIRM-34 成功后无延迟副作用 | confirms.test.mjs / test_SC_CONFIRM_34_成功返回后计时器清理无延迟副作用 | SPEC-01成功收尾后推进61秒，成功提示和请求次数不变 | 保留护栏；本轮不登记绿灯为新行为 |
| 同源模块白名单、模块故障恢复 | browser-timer.test.mjs / test_同源模块_完整页面启动与资源白名单、test_模块故障_缺失_读取错误与恢复 | SPEC-04保留周期gate所依赖的模块服务 | 保留，关联回归不登记新行为 |
| 确认面板其余行为及批量周期gate | confirms.test.mjs、scripts/tests/ui/batch/batch-agent.test.mjs | SPEC-02/04要求原有交互及轮询不回归 | 保留整个关联文件验证范围，不修改预期 |

入口分区为ui。package.json登记CLI scripts/atb.mjs；helper链 i_openConfirmation → i_openBoard 通过 atb serve 启动完整生产服务，再进入 http://127.0.0.1:{动态端口}/ 并操作任务页确认卡片。环境复用litenvi-node 0.1.0内存卷、真实浏览器及响应阶段故障闸门；t_mock/t_inject由既有装配管理并清理，不替换业务函数。

实际命令：`node --test --test-name-pattern 'SC-CONFIRM-11|确认超时：page.clock' scripts/tests/ui/tasks/confirms.test.mjs scripts/tests/ui/tasks/browser-timer.test.mjs`。退出1，2例均在页面超时文案的 assert.match 处 ERR_ASSERTION（实际为空），无加载失败、取消或超时。初始 `npm run lint` 退出0。开发验证还须完整运行这两个文件及 `node --test scripts/tests/ui/batch/batch-agent.test.mjs`，不得只跑登记2例缩小关联范围。

未覆盖：计时器内部数量无公开业务观测面，不能声称直接证明clearTimeout执行；由成功路径行为护栏及开发评审核对清理纪律。重试/迟到等后续断言当前因前置文案红灯未执行到，不算已通过。

## 具体用例

### SPEC-01/03 续跑请求60秒超时与迟到隔离

#### 异常流程

##### SC-CONFIRM-11 六十秒超时释放忙态

前置：waiting分析确认，Q1必答；初始页面已加载。输入：Q1“等待超时的回答”，continue响应闸门挂起。操作：真实页面点击确认并继续，确认在途按钮禁用且请求恰1次，page.clock快进60秒并完成当轮调度。预期：显示“请求超时…60秒…可重试”，按钮恢复可用，不自动重发；放行迟到响应后提示不被覆盖、请求仍1次。独立观测页面文案/按钮及HTTP请求账本；finally释放闸门、恢复时钟。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirms.test.mjs","method":"test_SC_CONFIRM_11_六十秒超时释放忙态"}
```

### SPEC-01/02/03 挂起请求超时后恢复与说明落盘

#### 异常流程

##### SC-TIMER-01 确认超时后释放忙态与重试落盘

前置：waiting分析确认、keep请求账本为空。输入：处理说明“稍后继续”。操作：真实页面点保持挂起，响应闸门阻塞；确认按钮禁用与请求恰1次，page.clock快进60秒并完成当轮调度，之后放行响应并人工重试。预期：出现60秒超时反馈且按钮恢复，不自动重发；重试提示“已保持挂起”，独立确认账本keepNote为“稍后继续”、状态仍waiting、重复读取一致，请求恰2次。finally释放闸门并恢复时钟。

```code-ref-js
{"path":"scripts/tests/ui/tasks/browser-timer.test.mjs","method":"test_确认超时_page_clock_触发_释放忙态与重试落盘"}
```
