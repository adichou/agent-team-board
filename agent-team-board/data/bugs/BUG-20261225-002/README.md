# BUG-20261225-002 设置页新增模块开关分区后三个存量分区计数用例仍断言恰七个入口，全量测试稳定红灯

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261219-004（特性提交 d4c23af2b 给设置页左栏新增第八类分区「模块开关」，未同步修订断言分区恰好七个的三个存量用例）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T03:35:54.385Z

## 现象

dev 全量测试 4 个红灯里有 3 个同根因（另 1 个 SC-06 与本单无关，见 BUG-20261225-003），断言均为「设置分区应恰为七类入口，实际 8 个」，多出的第 8 个入口是 REQ-20261219-004 依其 SPEC-04 新增的「模块开关」分区（插在「数据布局」之后）：

1. `scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs` — SC-01 设置导航新增项目目录面板且默认面板不变（`设置分区应恰为七类入口，实际 8 个：任务流程 / 项目目录 / 定时发布 / 依赖库调试 / 上架目标 / Git 工作流 / 数据布局 / 模块开关`）；
2. `scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs` — HP-OFFLINE-01 设置页七类分区且无官网入口（`设置分区应恰好为七类入口…8 !== 7`）；
3. `scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` — SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入（`七个设置分区均有分类入口…8 !== 7`）。

用例断言的七入口清单（含 REQ-20261224-003 新增的「项目目录」第二位）在实现里全部在位，实现行为与 REQ-20261219-004 的 SPEC-04 一致；红灯不是业务功能被改坏，而是三个存量用例的精确计数断言没有随 REQ-20261219-004 修订。

## 复现步骤

1. 在 dev 分支（含 d4c23af2b 及之后）任一目录执行（三个文件任跑其一即可稳定复现）：

   ```bash
   node --test scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs
   node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs
   node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs
   ```

2. 观察输出：每个文件恰有 1 条 `not ok`（对应上面第 1/2/3 条用例），断言 `8 !== 7`，实际入口清单末尾多出「模块开关」。

对照证据（引入提交前后）：在 `d4c23af2b^`（即 74b998dc5）上用 `git worktree` 临时检出后单跑同一批文件，11 例全部通过；回到 d4c23af2b 起稳定失败 3 例。

## 期望行为

REQ-20261219-004 的 SPEC-04 规定设置页左栏在任何模式下恒有「模块开关」分区（第八类，插在「数据布局」之后），因此：

- 三个存量用例的分区计数断言应修订为八入口，并在清单中按新顺序列入「模块开关」（同 74b998dc5 修订 settings.test.mjs、site-nav.test.mjs 等其他导航计数用例的口径）；
- 修订后 dev 全量测试这 3 例转绿，REQ-20261224-003 / REQ-20261210-006 / REQ-20261031-001 各自原有的其余断言（面板内容、无官网入口、输入保留等）不受影响。
