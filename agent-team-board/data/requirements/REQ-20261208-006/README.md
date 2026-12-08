# REQ-20261208-006 界面测试的时钟统一到 page.clock，退役 lite-browser-timer

- 状态：submitted（待人工接受）
- 创建：2026-12-08T14:18:01.548Z

## 描述

### 背景

界面测试里现在有两套控制时间的办法：

- **`page.clock`**：Playwright 提供的页面假时钟。装上之后，页面里的全部时间都由测试控制，包括 `performance.now()`、`Date`、`setTimeout`、`setInterval`。页面代码不用为它做任何改动。
- **`lite-browser-timer`**：`litenvi-node` 提供的页面门面。页面代码必须显式导入它，并通过它注册周期定时；测试再经 `liteBrowser.t_timer` 扣住或推进这些周期。它只管 `AbortSignal.timeout` 和 `setInterval`，不提供时间读数。

REQ-20261102-001 已经把「确认超时」的测试从门面改到了 `page.clock`，门面的超时信号部分随之退役。现在它在 ATB 里只剩一个用途：看板主页轮询。

### 痛点

1. **同一条用例里可能出现两套时钟。** 验证轮询的门面和验证其他计时的 `page.clock` 各管一半，测试要分两步驱动，读的人要同时理解两套口径。
2. **页面代码背着一个只为测试存在的导入。** `scripts/web/actions/board.mjs` 导入门面来注册轮询，`index.html` 的 import map、服务端的依赖资源白名单（`browser-timer-resource.mjs`、`development-testing.mjs`）都要为它留一条路。这些对用户没有功能价值。
3. **门面管不到时间读数，有些用例只能靠真实等待。** BUG-20261203-005 的耗时用例要用真实定时器拖住回包 500 毫秒，断言下限因此依赖「点击开销不超过 50 毫秒」，机器负载高时会失败。统一到 `page.clock` 后，这类用例可以直接拨动页面时间，精确断言。

### 目标

界面测试统一用 `page.clock` 控制时间：轮询、超时、时间读数都由它管。`lite-browser-timer` 在 ATB 里退役，页面代码改回原生 `setInterval`。

### 现状盘点（登记时统计）

| 位置 | 内容 |
| --- | --- |
| 页面代码 | `scripts/web/actions/board.mjs` 一处导入，每 2 秒轮询一次 |
| 页面资源 | `scripts/web/index.html` import map 一条；`scripts/lib/browser-timer-resource.mjs`、`development-testing.mjs` 白名单各一条 |
| 测试辅助 | `scripts/tests/lib/browser-signals.mjs` 整个文件；`lite-board.mjs`、`batch-util.mjs` 里的 `timerMock` 选项和推进方法 |
| 用到门面的测试文件 | 15 个，主要集中在任务模块的批量、轮询和定时任务相关用例 |
| 已在用 `page.clock` 的测试文件 | 10 个 |
| `litenvi-node` | `scripts/lite-browser-timer.mjs` 整个模块；`lite-browser.mjs` 的 `t_timer` 驱动子对象；对应测试和文档 |
| `atb-eslint-plugin` | 装配与清理配对表、未 Mock 检查表、清理规则测试里各有一处登记 |

### 待分析阶段确定的问题

1. **不装时钟的用例里轮询怎么办。** 现在没启用 `timerMock` 的用例，轮询按真实时间每 2 秒跑一次，和门面退役后行为相同。需要确认有没有用例其实依赖「门面默认扣住轮询」。登记时的看法是没有，因为 `timerMock` 是逐用例显式开启的，但未逐个核对。
2. **轮询用例怎么改写。** 建议：用例自己安装并暂停页面时钟，用 `runFor(2000)` 推进一轮。暂停会同时冻住页面里的动画和提示自动消失之类的计时，需要确认这些用例里有没有依赖它们的地方，有的话在步骤里显式推进。
3. **耗时用例的断言。** 建议：扣住回包期间把页面时钟推进 500 毫秒再放行，断言页面记录的耗时等于 500。这等于修订 BUG-20261203-005 的已确认用例，需要在该条目里列明。
4. **`litenvi-node` 侧是删除还是保留。** ATB 退役后，`lite-browser-timer` 和 `liteBrowser.t_timer` 在本仓库里没有使用方。建议从 `litenvi-node` 删除并同步插件里的三处登记；如果还有别的项目在用，则改为保留但不推荐，文档里写明首选 `page.clock`。
5. **顺带收紧「禁止固定睡眠」规则（已定方向）。** 测试代码里出现对真实 `setTimeout`、`setInterval`、`setImmediate` 的调用就报错，不判断用途；时间一律走可控时钟（Node 一侧 `lite-timer`，页面一侧 `page.clock`）。已定的两条口径：
   - 例外按文件登记：`litenvi-node` 的 `scripts/tests/export/native-reference.test.mjs` 验证的就是门面对原生定时器的封装行为，作为插件规则里的文件级例外。
   - 测「真实时间下的行为」的用例（如性能基线）不放在测试目录下，不占用例外。

   这条规则上线会扫出三个仓库测试里的既有真实定时调用。登记时逐个文件数过，除上一节的例外文件外还有：

   | 仓库 | 文件 | 处数 | 用途 | 处理方向 |
   | --- | --- | --- | --- | --- |
   | agent-team-board | `ui/tasks/codex-workdir-req-20261129-003.test.mjs`、`lib/dispatch-world.mjs` | 各 1 | 模拟子进程稍后输出内容 | 改成不经真实定时的延后方式，或走可控时钟 |
   | litenvi-node | `lite-timer`、`lite-child_process`、`lite-cmd-node`、`lite-cmd-mgr`、`lite-server`、`lite-http`、`lite-browser` 的测试及 `lite-http-helpers.mjs` | 合计约 32 | 多数同样是模拟子进程稍后输出 | 同上，逐个确认 |
   | litenvi-node | `lite-browser-timer.test.mjs` | 12 | 门面自身的测试 | 随门面退役一起删除 |
   | atb-eslint-plugin | 规则自己的测试 | 0 | 违规代码都写在字符串里拿去 lint，不是真实调用 | 预计不受影响，上线时复核 |

   其中模拟子进程输出的那类，是否属于「可以用例外」的情况，留给分析阶段逐个判断；登记时的看法是不属于，因为它们测的不是定时行为。

### 不在本单范围

- 服务端的定时器和时钟（`lite-timer` 管的 Node 一侧）。
- 测试里用 `setTimeout` 做固定等待的清理，见上一节第 5 点。

## 验收标准

- [ ] SPEC-01 页面代码不再导入 `lite-browser-timer`，轮询改用原生 `setInterval`，行为不变（每 2 秒轮询，离开页面时停止）。
- [ ] SPEC-02 ATB 里不再有 `lite-browser-timer` 的资源映射和白名单条目。
- [ ] SPEC-03 现有 15 个用到门面的测试文件改为 `page.clock` 口径，断言的验证内容不变，全部通过。
- [ ] SPEC-04 测试辅助里去掉门面的装配、推进、清理方法，用例有统一的安装和操作页面时钟的入口。
- [ ] SPEC-05 耗时用例（BUG-20261203-005）改为 `page.clock` 口径，不再有真实定时器，精确断言耗时，连跑多次稳定通过。
- [ ] SPEC-06 `litenvi-node` 与 `atb-eslint-plugin` 按分析阶段的结论同步处理，相关测试和文档一致，三个仓库 lint 通过。
- [ ] SPEC-07 全量测试通过，或既有失败与本单改动无关并逐条列明。

### 界面展示

本单不涉及界面改动。页面的轮询行为、显示效果都不变，改的是页面代码注册轮询的方式和测试控制时间的办法。
