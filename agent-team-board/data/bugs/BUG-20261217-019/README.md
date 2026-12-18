# BUG-20261217-019 开发代码变更报告写死 scripts/tests/，不认项目声明的测试目录

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261203-001（引入「项目声明测试目录」时，只有提交分组与复验跟进了，报告分类仍写死）
- 创建：2026-12-17T02:24:18.530Z

## 现象

idiom-defense 项目的测试放在 `tests/ui/` 和 `tests/export/`。该项目的 BUG-20261217-001 两笔修复提交一共改了 9 个测试文件，但条目详情「代码变更明细 → 测试用例变更」弹层是空的：左侧显示「本分类无变更」，右侧显示「左侧暂无变更项」。

`dev-changes.md` 末尾的界面数据里，`e6f52d8`、`d76985e` 两笔提交的 `"tests":[]` 都是空数组。这些测试文件被归到了「其它代码」，而报告正文与弹层都没有「其它代码变更」栏目，所以它们的变更在界面上无处可看，只计入了概览的「开发变更文件」数量。

## 复现步骤

1. 在测试目录不是 `scripts/tests/` 的项目（如 idiom-defense）里，认领一个条目并改动 `tests/` 下的测试文件后上报。
2. 打开该条目详情，点「代码变更明细」，选「测试用例变更」。
3. 左侧显示「本分类无变更」。

辅助核对：`agent-team-board/data/<条目>/dev-changes.md` 末尾 `dev-changes-json` 围栏中，改动过测试的提交 `"tests"` 为空。

## 期望行为

报告判定「测试文件」时不再写死目录，按下面的顺序解析，全部命中项都算测试文件：

1. **项目配置文件**（优先）：
   - 项目依赖 atb-eslint-plugin 时，取根 `eslint.config.mjs` 里 `createConfig` 的 `testDir`。idiom-defense 即 `testDir: 'tests'`。
   - 项目有 `Package.swift` 时，取各 `testTarget` 的 `path`；未写 `path` 时按 SwiftPM 约定取 `Tests/<target名>`。
2. **设置模块**：任务设置「测试运行器」里声明的 `testing.testDirs`。
3. **两处都没有声明时**：退回缺省目录 `scripts/tests/`。

按上面的顺序修复后，idiom-defense 的 BUG-20261217-001 重新生成报告，9 个测试文件出现在「测试用例变更」里。

## 验收条件

1. 测试目录的判定统一走一个解析函数，各判定点不再各自写死目录；`scripts/tests/` 只作为两处都未声明时的缺省值。
2. 声明了 `eslint.config.mjs` 的 `testDir` 的项目，其测试文件的变更出现在报告的「测试用例变更」里。
3. 声明了 `Package.swift` 的 `testTarget` 的项目同理，含未写 `path` 的默认目录。
4. 项目配置解析不到时，读设置模块的 `testing.testDirs`。
5. 两处都声明时都算，不互相覆盖。
6. 报告、提交分组、确认复验、worktree 归组使用同一个解析结果，不再各算各的。
7. 项目配置和设置模块都解析不到时退回 `scripts/tests/`，有用例覆盖。
