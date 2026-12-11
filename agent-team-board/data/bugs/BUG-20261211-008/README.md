# BUG-20261211-008 t_mock 冻结时钟下 i_openBoard 页面用例合入 REQ-20261211-001 后超时卡死

- 状态：accepted（待人工移入计划）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-11T13:00:21.342Z

## 问题现象

问题现象：REQ-20261211-001（serve 探活等待改走 lite-timer）合回 dev 后，凡以「t_mock 冻结时钟 + i_openBoard」装配的页面用例超时卡死；与本单无关的既有用例 cron-run-trigger 同样卡死。卡死是全或无的：文件里第一个开板的用例就把整个测试文件拖到运行器超时（实测 cron-tick-idle 用 25 秒运行器超时才报 `ERR_TEST_FAILURE: test timed out`，2026-12-11 在本单工作区复现），后面的用例全部连带跑不了。REQ-20261210-013（定时发布）的 SC-3/4/8/9/10 五例因此阻塞，已按人工决策 blocked 停放，等本单修复合回 dev 后补跑。已排除本单业务致因的隔离实验留痕见主仓 runtime/dispatch/runs/run-20261211-937/、run-20261211-938/ 与 REQ-20261210-013 的 hold 留痕。

一句话根因（详细推演见 design.md）：lite-timer 的虚拟时钟是模块级单例，任何测试 `t_mock` 后，REQ-20261211-001 改成从 lite-timer 导入 setTimeout 的 serve 等待（启动轮询「先睡 200ms 再探测」）也一起被冻结；i_openBoard 的装配 spawn `atb serve` 后只等子进程退出、不推进时钟，于是首个等待永不触发，子进程不退出，整例挂死。

## 复现步骤

1. 准备环境：本仓库工作区（含 REQ-20261211-001 合入后的代码，本单工作区即复现现场），依赖已装配（node_modules 就绪）；UI 用例用内置 chromium，无需外部服务与真实看板端口。
2. 运行任一「先冻结 lite-timer 时钟、再开板」的既有页面用例文件（cron 系用例都是这个装配顺序）：
   `node --test --test-timeout=25000 scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs`
3. 记录出现问题的位置：首个用例被运行器 25 秒超时报 `ERR_TEST_FAILURE`（2026-12-11 实测），整文件 0 通过；卡点在 i_openBoard 装配内——spawn `atb serve` 后 `await liteChildProcess.waitForClose(child)` 不返回，serve 冷启动的首轮 `f_sleepMs(200)` 挂在冻结时钟上。
4. 也可直接运行本单红灯用例复现（带 20 秒竞赛守护，挂死会转成断言红灯并直接给出定位，不会把整个文件拖死）：
   `node --test scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs`

## 预期行为

### EXPECT-01 冻结 lite-timer 时钟下开板应完成且页面就绪

- **前置环境**：测试已把 lite-timer 时钟冻结（`t_mock`），随后经 i_openBoard 开板（首例含 serve 冷启动装配）。
- **操作**：i_openBoard 正常装配链：spawn `atb serve` → 等子进程退出 → 卷复位与播种 → 页面 goto → 首屏轮询落定。
- **预期结果**：装配在守护时限内完成；serve 的两处等待（启动轮询 25×200ms、探活复探 10×250ms）要么不受冻结影响、要么由装配侧按「排空待处理事件 → 推进虚拟时钟 → 再排空」驱动到完成；`#reqView` 可见，`#pollState` 标题离开「连接中…」。验收条件：开板全程不得挂死——若仍挂死，用例必须以断言失败收场（不得拖到运行器超时）。

### EXPECT-02 冻结时钟下重复开板不回归

同进程第二次 i_openBoard（服务装配复用、共享浏览器复用、逐例卷复位与重新 goto）同样在守护时限内完成且页面就绪。修复不得只治首例、让后续开板退化。

### EXPECT-03 既有语义不变（回归边界）

- 未冻结 lite-timer 时钟的页面用例行为不变（绝大多数 UI 用例不冻结时钟，开板照常）。
- cron-tasks.mjs 的时钟仍只由用例经 register hook 注入并显式推进，注入面不变；REQ-20261210-013 冻结时钟下定时发布到点触发的语义不变。
- REQ-20261211-001 的 serve 三用例（serve-beta-mode / serve-command-module-mode / serve-probe-recovery）的虚拟时钟驱动语义不回退。

### 界面展示

不涉及界面改动：本缺陷与修复都只落在测试装配层（页面用例能否开板），看板产品界面无任何变化，因此不提供 ui-demo.html 演示。
