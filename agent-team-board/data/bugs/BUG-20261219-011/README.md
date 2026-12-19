# BUG-20261219-011 全量测试基线红灯：SC-12 指南引用的源码路径与函数名真实存在（REQ-20261218-011 改名 i_manifestTestTargets 未同步指南与测试）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T06:14:02.226Z

## 现象

合回后全量测试持续失败用例：scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs SC-12「指南引用的源码路径与函数名真实存在」。诊断结论：REQ-20261218-011 将函数/常量改名为 i_manifestTestTargets 后，GUIDE（stack-support 技术栈指南）引用与该测试断言未同步，属基线既有失败（被测提交 1289bb05d 之前已存在），与本轮合回（BUG-20261219-008、BUG-20261219-009、REQ-20261217-001）无关。修复方向：同步指南引用与 SC-12 断言至现名。

## 复现步骤

1. 进入仓库工作区（本单在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-011` 复现，dev 分支同样复现）。
2. 运行 `node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs`。
3. 观察结果：12 例中 11 过 1 败，SC-12 判负，报错 `scripts/lib/stack-support/swift/lintest-info.mjs 应定义 f_manifestTestTargets`——SC-12 的抽核清单与指南正文都还写着旧名 `f_manifestTestTargets`，而源码现名是 `i_manifestTestTargets`（lintest-info.mjs 第 56 行 `export function i_manifestTestTargets(root)`）。

## 期望行为

- EXPECT-01：技术栈接入指南（skills/references/stack-support.md）引用的清单解析函数名与源码现名一致——引用 `i_manifestTestTargets`，不再出现旧名 `f_manifestTestTargets`。
- EXPECT-02：SC-12 抽核清单同步为现名（lintest-info.mjs 一项由 `f_manifestTestTargets` 改为 `i_manifestTestTargets`），SC-12 用例通过，该文件全量用例转绿，测试基线恢复。

## 验收说明

1. `node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` 全部通过（含 SC-12 与本轮新增的 SC-13 现名守护用例），退出码 0。
2. `npx eslint scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs --max-warnings 0` 0 错误 0 警告。
3. `grep -n "f_manifestTestTargets" skills/references/stack-support.md` 无结果；指南第 164 行教训处引用 `i_manifestTestTargets`。
4. 改动范围仅限指南正文、SC-12 抽核清单一行与本条目文档，不改其他业务源码与其他用例。

## 界面展示

不涉及界面改动（本单只同步文档引用与文档守护测试断言，无 UI 变更）。

## 规格

- SC-1 指南现名同步：skills/references/stack-support.md 引用的清单解析函数为改名后的现名 `i_manifestTestTargets`，全文不再出现旧名 `f_manifestTestTargets`；该现名在 scripts/lib/stack-support/swift/lintest-info.mjs 中真实定义。
- SC-2 基线恢复绿灯：SC-12「指南引用的源码路径与函数名真实存在」抽核清单中 lintest-info.mjs 一项同步为现名 `i_manifestTestTargets`，SC-12 通过，stack-support-doc 测试文件全量用例通过，全量测试基线不再因本单现象判负。
