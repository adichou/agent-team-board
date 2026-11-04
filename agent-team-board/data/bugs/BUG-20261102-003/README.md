# BUG-20261102-003 SC-DISPATCH-08 聚合入口环境（--experimental-vm-modules / NODE_OPTIONS 存在）下响应闸门失效，在途单飞断言 4!==3

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-02T00:17:54.972Z

## 现象

scripts/tests/blackbox/tasks/dispatch.test.mjs SC-DISPATCH-08（模型验证失败保留输入与重试）预期 4 在 blackbox 聚合入口 scripts/tests/blackbox.test.mjs 的调用形态（子进程带 --experimental-vm-modules、继承含 NODE_OPTIONS 的环境）下确定性失败：在途验证重复请求预期 3 实得 4——probeModel 侧 codex.probing 守卫在位，实因该环境下 injectFault({wait}) 响应闸门未挂住，第 3 次验证请求立即按 503 结算、守卫复位后 dispatchEvent 合法触发第 4 次请求。复现：node --experimental-vm-modules --test --test-concurrency=1 --test-name-pattern=SC-DISPATCH-08 scripts/tests/blackbox/tasks/dispatch.test.mjs（失败）；仅设空 NODE_OPTIONS 同样失败；env -u NODE_OPTIONS 且不带该 flag 则通过。HEAD（af759cf）同样失败，与本日 BUG-20261101-001（retry 侧守卫，已修）不同链路——SC-DISPATCH-10 在两种调用形态下均通过。发现于 BUG-20261101-001 实施期间（排查 npm test 全量阻断），未填引入来源。

## 复现步骤

以下为登记时记录的历史复现条件；当前代码和测试环境已发生变化，是否仍能复现待确认。

1. 准备安装好项目依赖及 `litenvi-node` 依赖的测试环境，确保可运行黑盒浏览器测试。
2. 使用聚合入口同类参数执行：
   ```sh
   node --experimental-vm-modules --test --test-concurrency=1 --test-name-pattern=SC-DISPATCH-08 scripts/tests/blackbox/tasks/dispatch.test.mjs
   ```
   记录运行时 `NODE_OPTIONS` 是否存在及其值，以及最终请求计数和失败信息；登记时描述为空值亦会触发，不代表任意环境均可复现。
3. 用不设置 `NODE_OPTIONS` 且不带上述 Node 选项的方式运行同一用例作为对照，比较结果。登记时对照通过；当前结果待确认。
4. 关注模型验证第 3 次响应被 `phase: 'response'` 的等待闸门挂起期间，用户再次点击验证按钮后 `/api/dispatch/preflight/model` 的请求次数；登记时预期总数为 3，实际为 4。

## 期望行为

- 模型验证响应被测试环境明确挂起时，在闸门释放前保持在途状态，不能因运行入口或环境变量差异提前结束等待。
- 验证在途期间重复操作不产生额外模型验证请求；在途结束后按钮恢复可用，用户可再次验证，已有输入保留，不隐式保存设置。
- 用例结论能区分环境注入失效和被测页面实际产生重复请求；不得通过放宽计数断言来掩盖问题。

## 验收说明

- 在与黑盒聚合入口一致的 Node 参数及继承环境下，复核 SC-DISPATCH-08：闸门释放前第 3 次响应仍在等待，重复操作后请求总数仍为 3；释放后响应完成、按钮恢复、输入保留且未产生设置保存请求。
- 同时核对不含上述 Node 参数、且未设置 `NODE_OPTIONS` 的对照运行；两种入口都应稳定通过，并确认测试确实经过响应等待而非提前结算。
- 保留首两次失败与重试的验证，以及 SC-DISPATCH-10 的独立重试场景；本 Bug 不将它们混作同一原因。
- 本条描述的是黑盒测试环境的响应故障注入与验证过程，并未提出页面布局或文案变更；若排查发现还需修改用户界面，其具体范围和展示待确认。

## 界面展示

[查看可交互演示](./ui-demo.html)。演示以模型配置区为中心，包含模型与推理强度输入、验证按钮、请求计数和状态反馈。可切换登记时的缺陷示意与期望行为：正常状态可发起验证；响应在途显示加载状态；失败显示错误并允许重试；输入为空时显示提示。演示为说明场景的静态模拟，当前真实界面和问题是否仍可复现待确认。
