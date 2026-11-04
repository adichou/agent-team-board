# 设计 — BUG-20261102-003 SC-DISPATCH-08 聚合入口环境（--experimental-vm-modules / NODE_OPTIONS 存在）下响应闸门失效，在途单飞断言 4!==3

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261031-004（blackbox扩展：部分覆盖缺口场景补齐——SC-DISPATCH-08 场景③初版在该单引入（提交 e96c4b5，`git log -S 'wait: gate.promise'` 核验），条目经 `atb show` 核验真实存在；初版形态：503 传输层故障注入后不移除、回包闸门缺 `phase: 'response'` 落传输层、程序化 `dispatchEvent` 复点）

## 根因分析

故障注入面分两层：传输层 `lite-http.inject`（请求未达 handler）与服务端回包层 `lite-server.inject`
（handler 已执行、回包待投递），`injectFault` 的 `phase: 'response'` 字段决定归属。两层故障串各自
**按注入顺序命中**（litenvi-node lite-http.mjs `f_route` / lite-server.mjs `f_settle` 的
`for (const fault of matched)`）。

场景③初版（登记时 HEAD af759cf 的形态）同时违反两条前提：

1. 场景①的 503 故障注入在传输层且**无 `once`、从不清除**——第 3 次请求到达时 `matched` 按注入序
   先命中残留 503（无 `wait`、带 `status`）→ 立即按 503 结算返回，**排在其后的 wait 闸门永远等不到
   命中**。这正是登记症状「第 3 次验证请求立即按 503 结算、响应闸门未挂住」的机理：假「在途」瞬间
   结束，probeModel 的 codex.probing 守卫复位，随后的程序化点击合法触发第 4 次请求，单飞断言 4!==3。
2. 闸门故障缺 `phase: 'response'`，落到传输层而非服务端回包层，即使 503 已清除也无法表达
   「handler 已执行、回包被挂起」的语义。

登记时描述的 `--experimental-vm-modules` / `NODE_OPTIONS` 环境相关性经复核不再成立：上述机理与运行
入口无关，登记 README 本身已注明「不代表任意环境均可复现」。BUG-20261101-001 实施期间（提交
3bce6d8，晚于本单登记数小时）已把场景③改为 `clearFailure()` 先行清除 + `phase: 'response'` 回包层
注入 + 真实鼠标复点，本单登记的全部复现命令在修复前复核即已通过——缺陷形态已不存在，但用例缺少
「闸门确实挂住」的显式证据（`toBeDisabled` 在响应提前结算时存在通过竞态），无法按要求区分
「环境注入失效」与「页面真实重复请求」。

## 方案

**开源选型（REQ-20260909-015）**：不引入新库——本单修复为测试断言强化，纯既有设施（litenvi-node
故障注入面 + node:test/playwright 既有依赖）即可表达，无合适/必要引入。未使用开源库，不创建
licenses.md。

生产代码零改动（probeModel 单飞守卫本就在位）。全部改动收敛在
`scripts/tests/blackbox/tasks/dispatch.test.mjs` SC-DISPATCH-08：

1. 场景③注入前显式保留既有 `clearFailure()` 清除语义并加注释钉住「故障串按注入序命中」的分层规则
   （防回归：再有人在闸门前残留传输层故障即红）。
2. 保留 `phase: 'response'` 回包层闸门并加注释钉住注入阶段归属。
3. 新增预期 4a：第 3 次请求到账后、放行前断言其 `status === 0`（未结算）——显式证明用例确实经过
   回包等待而非提前结算，并把失败信息从晦涩的 4!==3 变为「闸门释放前第 3 次响应应仍在等待，
   不得提前结算」，满足期望行为「用例结论能区分环境注入失效和被测页面实际产生重复请求」。

TDD 跑红：临时还原登记时缺陷形态（503 不清除 + 闸门落传输层）跑新断言，确定性失败
`闸门释放前第 3 次响应应仍在等待，不得提前结算 / 503 !== 0`（实际值 503 即根因直证）；跑绿：恢复
正确形态后三种入口形态（聚合参数+空 NODE_OPTIONS、聚合参数+默认环境、`env -u NODE_OPTIONS` 无
flag）及整文件聚合形态（21/21，含 SC-DISPATCH-10 独立重试场景保持不变）全部通过。首两次失败与
重试验证（预期 1–3）与 SC-DISPATCH-10 未混作同一原因、保持原状。

## 风险与边界

- 断言 `status === 0` 依赖 lite-server 观测账本「记录在收到时创建、完成时回填」契约（闸门挂起期间
  status 恒 0）；该契约属 litenvi-node 公共门面行为，若上游变更需同步本用例。
- 本单不涉及用户界面改动（登记验收说明第四点：排查未发现需改 UI，页面行为符合期望）。
- 不执行 `npm test` 全量（本轮用户特别指示），按修改文件口径验证。
