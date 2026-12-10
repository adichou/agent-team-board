# 测试报告 — BUG-20261202-002 看板页面开着时服务 CPU 占满一个核、所有接口排队 20 秒以上：列表接口对每个条目都重读整份确认账本

- 时间：2026-12-02T02:40:44.917Z
- 执行者：zcode-exec-loop-1202
- 测试框架：node:test（litenvi lite 链）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-002
- 上报时工作区 HEAD：76ef843f7698f3d71f2e9ff8e2ceb6399fee73ab

列表接口挂待确认徽标时不再逐条目重读整份确认账本：改为循环外读一次、循环内按条目编号取值（与同一处理器里待人工决策的读法对齐），徽标六个字段与显示条件未动。引入来源 REQ-20260914-001（引入确认账本时在列表循环内逐条目调用按编号取值的函数，而该函数每次整份重读账本）。验证：本单 2 例红转绿（一次列表请求内账本读取 3 次降为 1 次；账本读失败一次时不再出现部分条目带徽标，恢复后徽标全部回来）；lint 零诊断；关联回归 7 个文件 67 例通过 66 例，唯一失败的 confirms 套件 SC-CONFIRM-11 经对照确认是 dev 既有红灯（换回修复前版本失败信息完全相同，BUG-20261127-004 文档早有记录），与本单无关。设计里的可选缓存未纳入（验收口径已满足，且跨进程有新鲜度风险，分析标注待人工确认）。真实规模下的服务 CPU 与接口耗时属人工核对项，待本单合回并重启看板服务后实测补记。未跑全量，未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T02:40:45.276Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-002 · 76ef843f7698f3d71f2e9ff8e2ceb6399fee73ab · `npm run lint` · 通过（退出码 0）
- 2026-12-02T02:42:17.782Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-002 · 76ef843f7698f3d71f2e9ff8e2ceb6399fee73ab · `node --test --test-name-pattern ^(?:SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全|SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致)$ scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全
ok 2 - SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T02:42:19.580Z · /Users/adichou/Documents/src/agent-team-board · 3c7be893d71256cf0b3e3e9346dfbbd3f12951e3 · `node --test --test-name-pattern ^(?:SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全|SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致)$ scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全
ok 2 - SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-002/1796179245166-8aae4dae`。
