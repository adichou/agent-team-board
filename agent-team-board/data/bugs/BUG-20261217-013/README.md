# BUG-20261217-013 全量测试失败被记成通过：npm 项目按 TAP 失败清单判通过、不看退出码，pretest lint 失败时清单为空

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:42:34.739Z
- 引入来源：BUG-20261212-010（引入了合回后自动发起全量测试并按结果留痕）

## 现象

在一个看板项目（idiom-defense）里，dev 基线的 `package.json` 有一处 lint 错误，`npm test` 的 `pretest` 钩子就是 lint，所以在跑到任何测试用例之前就失败了。ATB 在 `loop mergeback` 之后自动发起了全量测试，这次运行**实际失败**，但被记成了**通过**：

- 日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-16T15-34-27-266Z.log` 的内容：开始到结束只有 0.6 秒，末尾是 `✖ 1 problem (1 error, 0 warnings)` 和 `Command failed: npm test`，全文没有一行 TAP 输出。
- 账本 `runtime/dispatch/loop.json` 的 `fulltestRun.status` 却是 `"passed"`。
- `loop mergeback` 末尾的 notice 和 `atb loop check` 都写「全量测试已由 ATB 自动发起并真实通过」。
- 调度方按日志申报失败：`atb loop fulltest --result fail --summary "…"`，被拒绝：`申报结果（fail）与该轮最近一次真实全量测试结果（pass）不一致`。

结果是：一次失败的全量测试在账本里是「通过」，而且没有办法改成失败，只能用 `--rerun` 重跑一次。

## 复现步骤

1. 准备一个 npm 看板项目，`package.json` 的 `test` 脚本带 `pretest`（或任何在输出 TAP 之前就会失败的步骤）。
2. 让 `pretest` 失败，例如让 lint 报一个错误。
3. 触发合回后的全量测试（`atb loop mergeback` 处理完待合回条目后自动发起）。
4. 对比全量测试日志和 `runtime/dispatch/loop.json` 里的 `fulltestRun.status`：日志显示失败，账本记为 `passed`。
5. 执行 `atb loop fulltest --result fail --summary "…"`，观察被拒。

## 期望行为

`npm test` 的退出码非 0 时，这一轮留痕为失败，包括「还没输出 TAP 就失败、解析不出失败用例」的情况。notice 写「真实失败」，并允许用 `--result fail` 留痕。

## 验收标准

- `pretest` 阶段失败、没有 TAP 输出时，`fulltestRun.status` 为 `failed`，日志保留原文。
- 上述情况下 notice 为「真实失败」，`atb loop fulltest --result fail` 可成功留痕。
- 「失败用例重跑后转通过」的既有逻辑不受影响：首轮有用例失败、重跑转通过的，仍按通过留痕。
- 新增用例覆盖「无 TAP 输出的非 0 退出」。
