# 测试报告 — REQ-20261201-002 代码检视报告按提交逐笔展示测试、需求文档、配置及公开接口变更

- 时间：2026-11-30T20:21:33.134Z
- 执行者：zcode-batch-164-5
- 测试框架：node:test + Playwright(litenvi)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-002
- 上报时工作区 HEAD：d28a28f370d46cfcbfffef11ae4029a0dc0cb988

代码检视改为按提交逐笔展示：四类（配置/测试/需求说明/公开接口）从旧到新逐笔与父版本比较；纯报告留痕提交整笔排除、混合提交过滤留痕文件；读取失败标明该笔；新增需求说明文档变更分类与空态。关联四用例与整文件 14 例全绿，lint 通过；W1c 与 6 例相邻用例为基线既有失败（已核对）。

## 明细

### 验证命令与结果（均在条目工作区实际执行）

| 命令 | 范围 | 退出码 / 结果 |
| --- | --- | --- |
| `npx eslint scripts/tests/ui/requirements/{item-report,req-detail-testcase,per-commit-req-20261201-002}.test.mjs --max-warnings 0` | 本单三个关联用例文件 | 0 |
| `npx eslint scripts/lib/case-dev-changes.mjs scripts/web/app.js scripts/web/i18n.js --max-warnings 0` | 本单改动的三个源码文件 | 0 |
| `node --test --test-name-pattern='SC-ITEM-REPORT-01\|SC-CASES-TAB-06\|SC-PER-COMMIT-0[12]' scripts/tests/ui/requirements/{item-report,req-detail-testcase,per-commit-req-20261201-002}.test.mjs` | 确认的四条用例 | 0（4 通过 / 0 失败） |
| `node --test` 整文件跑上述三个用例文件 | 三文件全部用例 | 0（14 通过 / 0 失败） |
| `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs scripts/tests/ui/site/site-i18n.test.mjs scripts/tests/ui/setting/i18n-toast.test.mjs` | i18n 相关用例（本单改了 i18n.js 词条） | 8 通过 / 1 失败（见下） |

红灯基线（实现前，与分析轮记录一致）：SC-ITEM-REPORT-01 红在只有三个分类（3 !== 4）；SC-PER-COMMIT-01 红在报告缺少三笔历史编号；SC-PER-COMMIT-02 红在没有标明不可读的提交；SC-CASES-TAB-06 修订后本就通过。

### 既有失败（与本单无关，未处理）

- i18n 接线用例 W1c（app.js 不应包含 i18n 标识）：app.js 第 4514 行既有注释含「i18n 动态词条」，在本单改动前的 dev（d837c2b9）与合并后的 HEAD 上同样失败。
- 相邻检视用例（test-change-details-req-20261125-002、test-changes-bug-20261124-001）中 6 例失败：在本单改动前的 HEAD 临时工作区复跑，失败清单完全一致（既有失败，非本单引入）。按 litenvi 策略未跑、也未修复范围外用例，留待相应条目处理。

### 说明

- 开发阶段没有新增用例：四个用例均沿用分析轮已登记的 code-ref-js 引用，未改动任何用例、断言、lint 规则或配置。
- 认领同步把 dev 并入条目分支时 scripts/tests/lib/lite-board.mjs 出现一处冲突（双方对同一进程级收尾块做了等价改动），已按 dev 版本解决并随合并提交留痕；上报时的「测试文件相对认领基线有变化、解析失败」警告即来自该冲突中间态的基线快照，非用例改动。
- 覆盖率未测量，不报告数字（litenvi 策略）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-30T20:22:12.420Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-002 · d28a28f370d46cfcbfffef11ae4029a0dc0cb988 · `npm run lint` · 通过（退出码 0）
- 2026-11-30T20:22:59.810Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-002 · d28a28f370d46cfcbfffef11ae4029a0dc0cb988 · `node --test --test-name-pattern ^(?:SC-ITEM-REPORT-01 一键生成测试报告两块并切页签)$ scripts/tests/ui/requirements/item-report.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-ITEM-REPORT-01 一键生成测试报告两块并切页签
````

- 2026-11-30T20:23:01.645Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-002 · d28a28f370d46cfcbfffef11ae4029a0dc0cb988 · `node --test --test-name-pattern ^(?:SC-PER-COMMIT-01 保留临时测试及分析与混合提交|SC-PER-COMMIT-02 无法读取一笔时保留其余记录)$ scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PER-COMMIT-01 保留临时测试及分析与混合提交
ok 2 - SC-PER-COMMIT-02 无法读取一笔时保留其余记录
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-30T20:23:03.258Z · /Users/adichou/Documents/src/agent-team-board · a6595e34d9f75613eaf73f4229c2ed344e832f28 · `node --test --test-name-pattern ^(?:SC-ITEM-REPORT-01 一键生成测试报告两块并切页签)$ scripts/tests/ui/requirements/item-report.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-ITEM-REPORT-01 一键生成测试报告两块并切页签
````

- 2026-11-30T20:23:05.086Z · /Users/adichou/Documents/src/agent-team-board · a6595e34d9f75613eaf73f4229c2ed344e832f28 · `node --test --test-name-pattern ^(?:SC-PER-COMMIT-01 保留临时测试及分析与混合提交|SC-PER-COMMIT-02 无法读取一笔时保留其余记录)$ scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PER-COMMIT-01 保留临时测试及分析与混合提交
ok 2 - SC-PER-COMMIT-02 无法读取一笔时保留其余记录
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-002/1796070132367-28d33fa9`。
