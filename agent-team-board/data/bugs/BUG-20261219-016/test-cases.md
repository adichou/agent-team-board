# 用例 — BUG-20261219-016 定时任务静态检查段直启 eslint 报 spawn eslint ENOENT

## 用例统计

- 总用例数：2（均为本单新登记的红灯用例，当前红、随开发实现转绿）；另有 3 项预期行为按下方说明豁免专用用例。
- 各预期行为分布：
  - EXPECT-01 静态检查段经 npm run lint 执行：SC-LN-01（1 例）。
  - EXPECT-02 lint 命令仍取自栈对象：豁免专用用例（见下）。
  - EXPECT-03 上报收口 lint 经栈对象取命令：豁免专用用例（见下）。
  - EXPECT-04 多栈命中同一 lint 步骤仍只执行一次：SC-LN-02（1 例）。
  - EXPECT-05 清单没有 lint 脚本的行为不变：豁免专用用例（见下）。
- 涉及测试文件与方法：`scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs` 的 `testCronLintRunsViaNpmRun`、`testMultiStackLintDedupedToSingleNpmRun`（浏览器黑盒：真实页面 + 生产前后端，命令边界经 litenvi 命令替身）。
- 本轮执行命令（工作区根目录）：
  - 用例：`node --test scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs`
  - lint：`npm run lint`（当前 0 错误 0 警告）
- 当前红绿结果：两条用例已随实现转绿（实现后单跑循环 5 次全部通过，与 cron-two-step-scripts / cron-stage-run 同族文件并行跑一次也全部通过）。受影响清单内 3 个 bin 层已确认用例（cron-abort-group-kill / cron-shutdown-cleanup / cron-shutdown-paths，bug-20261204-006）已按新命令形态修订并经分析轮复核确认（替身命令名与 spawn 观测断言从 eslint 改为 npm run lint，实参 `['run', 'lint']`；3 个用例在新形态下单跑全部通过）；其余 ui 层用例经 litenvi 内置 `npm run` 实现间接执行脚本行，行为断言仍然成立、未改动。
- 测试数据形状（步骤三口径）：lint 脚本行取本体仓库真实形态 `eslint . --max-warnings 0`（带旗标），并刻意不注册 eslint 替身来模拟「eslint 只在 `node_modules/.bin`、全局 PATH 没有」的真实环境——替身能被找到正是 REQ-20261218-006 当时漏测的原因。

### 用例影响（既有用例核对清单）

本单把 lint 命令从「脚本行拆出的裸命令」改回 `npm run <脚本名>`，REQ-20261218-006 修订过的一批定时任务用例（断言 eslint 命令、使用 eslint 替身）将随之失效，需在开发阶段按新命令形态修订。按入口反查调用痕迹（检索 `t_defineUserCommand('eslint'` 与 eslint 形态断言）核对到的影响面：

| 测试文件 | 用例 | 是否受影响 | 说明 |
| --- | --- | --- | --- |
| scripts/tests/ui/tasks/ 下约 40 个 cron-*.test.mjs（含 cron-two-step-scripts / cron-rerun-paths / cron-rerun-timeout / cron-duration-qa-branches / cron-stage-run / cron-failure-message* 等） | 各文件内注册 eslint 替身或断言 eslint 形态的用例 | 受影响 | 静态检查段命令从 `eslint …` 变为 `npm run lint`，替身与形态断言随本单口径修订；清单未声明 lint 脚本与覆盖率段（node）相关用例不受影响 |
| scripts/tests/bin/tasks/cron-abort-group-kill / cron-shutdown-cleanup / cron-shutdown-paths（bug-20261204-006） | 同上 | 受影响 | 同一口径，替身命令名随修订调整 |

核对命令（开发阶段执行可复现清单）：`grep -rln "t_defineUserCommand('eslint'" scripts/tests/`。受影响用例的修订属开发阶段工作（人工确认的回退方案见 design.md「方案」第 4 条），本轮分析不改已确认用例；未在清单内的用例不受影响——覆盖率段与 Swift 栈 lint（`swift build`，全局命令）命令形态不变。

## 具体用例

### EXPECT-01 静态检查段经 npm run lint 执行，不再直启 eslint

#### 正常流程

##### SC-LN-01 eslint 只装在项目本地时静态检查段经 npm run lint 执行

- 对应预期行为：EXPECT-01（关联 EXPECT-02——用例经栈对象驱动的完整路径执行）。
- 前置数据：一条启用的定时任务；`/mock/project/package.json` 声明 `lint: "eslint . --max-warnings 0"` 与 `test:coverage` 脚本。
- 真实入口操作：浏览器任务页「定时任务」页签，任务行点「立即运行」。
- 明确预期：命令账本里静态检查段恰一次 `npm run lint`（实参 `['run', 'lint']`）、全程无直启 eslint 的调用；静态检查段与覆盖率段均记 passed；运行整体 ok、摘要无「启动失败」。
- 独立观测：`runtime/cron/runs.json` 运行账本（stages / summary）+ litenvi 命令账本 `calls`，两处互相印证。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs",
  "method": "testCronLintRunsViaNpmRun"
}
```

#### 异常流程

异常口径随 EXPECT-01 一并覆盖：lint 脚本执行失败（npm 退出码非 0）时按既有 lint 失败口径落账并自动提 Bug，命令来源改变不改变失败处理，既有用例已覆盖，本单不重复登记。

### EXPECT-04 多栈命中同一 lint 步骤仍只执行一次

#### 正常流程

##### SC-LN-02 多栈命中同一 lint 脚本时 npm run lint 只执行一次

- 对应预期行为：EXPECT-04。
- 前置数据：同 SC-LN-01，另在清单 `devDependencies` 声明 `typescript`，使 js + ts 两个栈命中同一 lint 脚本。
- 真实入口操作：同 SC-LN-01，点「立即运行」。
- 明确预期：去重后 `npm run lint` 只执行一次；覆盖率段照常执行一次；静态检查段 passed。
- 独立观测：命令账本 `calls`（npm 调用恰一条）+ 运行账本 stages。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs",
  "method": "testMultiStackLintDedupedToSingleNpmRun"
}
```

### EXPECT-02 / EXPECT-03 / EXPECT-05 豁免专用用例说明

- EXPECT-02（lint 命令仍取自栈对象，调用方不写死）：豁免专用用例——这是取命令方式的内部结构约定，修复后黑盒行为与「调用方写死 `npm run lint`」完全一致，无可独立观察的用户可见差异；SC-LN-01 已覆盖「经栈对象驱动的完整路径」，结构本身由评审核对，不做关键字断言。
- EXPECT-03（上报收口 lint 经栈对象取命令）：豁免专用用例——收口 lint 当前写死的命令恰为 `npm run lint`，与改后从栈对象取得的命令形态相同，黑盒无可观察差异；「不再写死」由开发阶段人工核对 `worktree-verification.mjs` 落实（README 验收说明第 2 条），不做源码形态的用例断言。
- EXPECT-05（清单没有 lint 脚本的行为不变）：豁免专用用例——该行为在本单改动前后一致（现状即符合预期），写不出有效红灯断言；回归由既有用例保障（`cron-two-step-scripts-req-20261209-001.test.mjs` 的 SC-2S-05 / SC-2S-08：缺 lint 脚本时段记 not-run、不判失败），开发修订既有用例时一并核对。
