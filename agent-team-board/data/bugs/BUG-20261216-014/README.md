# BUG-20261216-014 全量测试红灯：性能门禁用例按路径引用已随 REQ-20261215-004 删除的测试文件

- 状态：accepted（AI 分析完善中）
- 归属：独立 Bug（引入来源：REQ-20261215-004，见 design.md）
- 创建：2026-12-16T07:18:39.112Z

## 问题现象

合回 BUG-20261216-005 与 REQ-20261215-004 后，dev 全量测试（npm test）新增 1 例红灯：scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs 的「SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒」失败，退出码 1。失败原因是它按固定路径整文件运行 scripts/tests/ui/build/build-review-approve-busy-20261207-008.test.mjs（原「审查发布文档弹窗逐文件通过审核」用例文件），该文件已随 REQ-20261215-004 淘汰旧「预检→二次确认」发布机制被删除，运行时报 Cannot find module。日志见 agent-team-board/runtime/dispatch/fulltest-2026-12-16T07-13-29-755Z.log（本地留存）。

影响：dev 全量测试红灯 +1，且属于装配损坏（模块加载失败），不是断言失败——同一份红灯也被看板定时测试自动登记进 BUG-20261216-015 的失败用例清单（本单修好后该条随之消除，其余失败用例仍归 015 处理）。

## 复现步骤

1. 准备环境：dev 分支工作区（含 REQ-20261215-004 合回后的代码），无需前置数据。
2. 从真实入口运行：`npm test`；或直接运行门禁文件 `node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs`。
3. 记录出现问题的位置及结果：「SC-1 审核失败提示用例整文件门禁」失败，断言消息为「审核失败提示用例所在文件应整体通过（退出码 1、signal null）：Error: Cannot find module …/scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs」，命令退出码 1。
4. 对照：同文件另一条门禁用例「SC-2 批量提交徽标用例整文件门禁」不受影响（目标文件 scripts/tests/ui/batch/batch-commit-retire.test.mjs 仍存活），单跑它可通过。

## 期望行为

修复后按下列各项验收；验收条件写在各项预期内，不另设第四段。

### EXPECT-01 门禁只守护仍存活的目标用例文件

门禁文件不再引用已删除的 build-review-approve-busy-bug-20261207-008.test.mjs：删除其 SC-1 门禁用例（原守护对象「审查弹窗逐文件通过审核失败提示」行为已随 REQ-20261215-004 从页面移除，前端已无 /api/build/docs/review 调用方，无存活目标可守护，门禁随旧机制一并淘汰），文件头注释同步说明这段历史。验收：`node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 退出码 0，文件内仅剩 SC-2 一条门禁用例。

### EXPECT-02 存活目标的守护不弱化

SC-2（批量提交徽标用例整文件门禁）的三条断言逐字保留：内层目标文件整体通过（退出码 0，含 45 秒看门狗强杀分支）、目标用例 SC-BATCH-COMMIT-03 在 TAP 顶层恰好一次且 ok、duration_ms 低于 1500 毫秒；目标文件 batch-commit-retire.test.mjs 及其 pageClock 假时钟改造（REQ-20261211-003 SC-2）不回退。验收：同上命令中 SC-2 通过；`node --test scripts/tests/ui/batch/batch-commit-retire.test.mjs` 退出码 0。

### EXPECT-03 不恢复已按规格删除的旧用例

不以任何形式恢复 build-review-approve-busy-bug-20261207-008.test.mjs 或旧「预检→二次确认」审查弹窗用例——它们随 REQ-20261215-004 按规格淘汰，恢复旧用例属于回退已确认的范围裁剪。验收：该路径文件不存在；门禁文件对它的提及仅剩文件头的淘汰说明文字，无任何按路径加载目标的代码（不再出现指向它的 `new URL` / 导入）。

### EXPECT-04 门禁失败判定保留（异常流程）

SC-2 沿用原失败判定口径：内层目标文件任一用例失败（含目标用例自身断言失败）或整体运行超过 45 秒看门狗被强杀（SIGKILL、退出码 null）时，门禁用例必须以断言失败（ERR_ASSERTION）报红退出，不得误报通过。验收：SC-2 断言文本与删除 SC-1 前一致。

### 界面展示

不涉及界面改动：本单只调整测试文件的目标指向，不改任何页面布局、控件、文案与交互，不创建 ui-demo.html 演示。

## 验收说明

- 门禁文件单独运行退出码 0（仅剩 SC-2），`npm run lint` 0 错误 0 警告。
- dev 全量测试不再出现本条 Cannot find module 红灯；BUG-20261216-015 清单中的该条失败随之消除。
- REQ-20261211-003 的原始验收（两条目标用例改假时钟、耗时低于 1500 毫秒）在存活目标上继续成立，不因本单弱化。
