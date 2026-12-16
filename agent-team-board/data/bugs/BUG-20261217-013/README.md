# BUG-20261217-013 全量测试失败被记成通过：npm 项目按 TAP 失败清单判通过、不看退出码，pretest lint 失败时清单为空

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:42:34.739Z
- 引入来源：BUG-20261212-010（引入了合回后自动发起全量测试并按结果留痕）

## 问题现象

在一个看板项目（idiom-defense）里，dev 基线的 `package.json` 有一处 lint 错误，`npm test` 的 `pretest` 钩子就是 lint，所以在跑到任何测试用例之前就失败了。ATB 在 `loop mergeback` 之后自动发起了全量测试，这次运行**实际失败**，但被记成了**通过**：

- 日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-16T15-34-27-266Z.log` 的内容：开始到结束只有 0.6 秒，末尾是 `✖ 1 problem (1 error, 0 warnings)` 和 `Command failed: npm test`，全文没有一行 TAP 输出。
- 账本 `runtime/dispatch/loop.json` 的 `fulltestRun.status` 却是 `"passed"`。
- `loop mergeback` 末尾的 notice 和 `atb loop check` 都写「全量测试已由 ATB 自动发起并真实通过」。
- 调度方按日志申报失败：`atb loop fulltest --result fail --summary "…"`，被拒绝：`申报结果（fail）与该轮最近一次真实全量测试结果（pass）不一致`。

结果是：一次失败的全量测试在账本里是「通过」，而且没有办法改成失败，只能用 `--rerun` 重跑一次。这会让调度方按账本误判「dev 是绿的」继续开新一轮，失败信号丢失。

## 复现步骤

1. 准备一个 npm 看板项目，`package.json` 的 `test` 脚本带 `pretest`（或任何在输出 TAP 之前就会失败的步骤）。
2. 让 `pretest` 失败，例如让 lint 报一个错误。
3. 触发合回后的全量测试（`atb loop mergeback` 处理完待合回条目后自动发起）。
4. 对比全量测试日志和 `runtime/dispatch/loop.json` 里的 `fulltestRun.status`：日志显示失败，账本记为 `passed`。
5. 执行 `atb loop fulltest --result fail --summary "…"`，观察被拒。

## 预期行为

- **EXPECT-01 无 TAP 输出的非 0 退出按失败留痕**：`npm test` 退出码非 0 时，这一轮留痕为失败——包括「还没输出 TAP 就失败、解析不出失败用例」的情况（如 pretest lint 失败）。验收：`fulltestRun.status` 为 `failed`；留痕的 `reason` 点名是哪条命令、退出码是多少；全量测试日志落在 `runtime/dispatch/` 下且原文保留（lint 报错输出不被改写或丢弃）。
- **EXPECT-02 失败留痕后按真实结果申报放行**：上述情形下 `loop mergeback` 返回与 `atb loop check` 的 notice 写「真实失败」而不是「真实通过」；`atb loop fulltest --result fail --summary "摘要"` 能成功归档留痕（申报与账本一致，不再被「结果不一致」拒绝），归档后合回清单收起、loop 回到空闲、可开新一轮。
- **EXPECT-03 既有「失败用例重跑后转通过」口径不变**：首轮解析出 TAP 失败用例、失败用例重跑后全部转通过的，整轮仍按通过留痕（重跑轮次与转通过名单随留痕记录）。本单只收紧「没有失败清单却退出码非 0」的判定，不改变已确认的偶发失败重跑口径。

### 界面展示

不涉及界面改动：本单只改全量测试的成败判定与对应 notice 文案，任务页对 fulltestRun 状态的展示沿用既有渲染，不新增或调整界面控件。

## 影响面（本单核查过的通道）

全量测试结果「fulltestRun」会被这些地方读取，修复判定后各处行为随之归正，均不需要另行改动：

- `loop mergeback` / `atb loop fulltest` 返回的 notice 与 `atb loop check` 的 fulltest 字段、notice（同一留痕记录的人话视图）。
- `atb loop fulltest --result` 的申报一致性校验（拿申报结果与账本真实结果比对；账本正确后 `--result fail` 自然放行）。
- Status Board 任务页对全量测试状态的展示（读同一留痕记录，不重复判定）。
