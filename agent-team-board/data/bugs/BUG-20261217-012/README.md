# BUG-20261217-012 收口提交遇到中文名路径失败：git status 的八进制转义未被还原，pathspec 匹配不到文件

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:42:34.213Z
- 引入来源：REQ-20260916-007（引入了收口时的分组提交与逐路径 git add / git commit）

## 问题现象

在一个看板项目（idiom-defense，Node.js + TypeScript，v2 模式）里，条目的改动包含中文名的文档：`docs/UI预览与接入.md`、`docs/调试与协作指南.md`。合回前验证全部通过，到了「整理提交」这一步失败，条目进入「待人工确认提交」，dev 没有任何新提交。

失败信息原文（路径里的反斜杠数字串是 git 对中文字符的八进制转义，外层还包着双引号——说明这条假路径连首尾引号都没被去掉）：

```text
合回失败：整理提交时 Git 写入失败：git commit失败：error: pathspec '"docs/UI\351\247\210\350\247\210\344\270\216\346\216\245\345\205\245.md"' did not match any file(s) known to git
```

绕过办法：在目标仓库执行 `git config core.quotepath false`，让 git 直接输出原始中文路径，之后对同一个运行重试 `atb run autocommit` 成功。这说明问题出在 atb 读取 git 输出的方式上，和条目内容无关。

## 复现步骤

1. 准备一个 git 看板项目，`core.quotepath` 保持默认值（未设置，这是 git 的出厂行为）。
2. 让一个条目改动路径里含中文的文件（例如 `docs/UI预览与接入.md`），文件可以是工作分支上已提交的草稿，也可以是上报时仍未提交的现场改动——两种形态都会踩中。
3. 执行 `atb loop mergeback`、`atb run autocommit <RUN-ID>`，或让该条目走 `atb report` / `run receipt reported` 触发收口（四者共用同一合回引擎）。
4. 观察整理提交阶段报 `pathspec ... did not match`（或同类「nothing to commit」的 Git 写入失败），条目停在「待人工确认提交」，dev 没有新提交。

## 期望行为

- EXPECT-01：条目改动里含中文（或任何非 ASCII 字符）路径的文件时，收口提交成功——无论这些文件是工作分支上已提交的草稿，还是上报时仍未提交的现场改动；dev 上的提交包含这些文件的原始路径与原文内容，合回成功后工作区照常清理。收口的三条触发通道（手动 `atb report` 收口、批量 `run receipt reported` 收口、`loop mergeback` / `run autocommit` 重试）行为一致。
- EXPECT-02：目标仓库 `core.quotepath` 保持默认值（不设置）时同样成功；修复不得以「要求用户把 core.quotepath 设为 false」为方案。
- EXPECT-03：收口全程不再出现由路径转义引起的「pathspec ... did not match」整理提交失败；一次收口完成全部改动分组（doc / test / 业务），不留下只提交一半且无指向原因的中间态。

## 验收标准

- 新增回归用例覆盖「中文名路径的收口提交」，分别覆盖已提交草稿通道、上报时未提交现场通道与批量回执通道，三例在修复前真实跑红、修复后转绿（登记于 test-cases.md，SC-01 / SC-02 / SC-03）。
- 用例环境不改目标仓库的任何 git 配置：`core.quotepath` 维持默认值形态（测试环境按真实 git 默认输出契约模拟，见 test-cases.md「测试环境说明」）。
- `npm run lint` 0 错误 0 警告；本单关联用例命令与执行结果记入 test-cases.md。

## 界面展示

不涉及界面改动（本单只影响收口提交的 Git 路径处理，无任何看板界面与交互变化）。
