# BUG-20261217-012 收口提交遇到中文名路径失败：git status 的八进制转义未被还原，pathspec 匹配不到文件

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:42:34.213Z
- 引入来源：REQ-20260916-007（引入了收口时的分组提交与逐路径 git add / git commit）

## 现象

在一个看板项目（idiom-defense，Node.js + TypeScript，v2 模式）里，条目的改动包含中文名的文档：`docs/UI预览与接入.md`、`docs/调试与协作指南.md`。合回前验证全部通过，到了「整理提交」这一步失败，条目进入「待人工确认提交」，dev 没有任何新提交。

失败信息原文（路径里的反斜杠数字串是 git 对中文字符的八进制转义）：

```text
合回失败：整理提交时 Git 写入失败：git commit失败：error: pathspec '"docs/UI\351\247\210\350\247\210\344\270\216\346\216\245\345\205\245.md"' did not match any file(s) known to git
```

绕过办法：在目标仓库执行 `git config core.quotepath false`，让 git 直接输出原始中文路径，之后对同一个运行重试 `atb run autocommit` 成功。这说明问题出在 atb 读取 git 输出的方式上，和条目内容无关。

## 复现步骤

1. 准备一个 git 看板项目，`core.quotepath` 保持默认值（未设置）。
2. 让一个条目改动路径里含中文的文件（例如 `docs/UI预览与接入.md`），在条目工作区里完成并上报，不要手工提交到 dev。
3. 执行 `atb loop mergeback` 或 `atb run autocommit <RUN-ID>` 让系统收口。
4. 观察整理提交阶段报 `pathspec ... did not match`，条目停在「待人工确认提交」。

## 期望行为

路径含中文（或任何非 ASCII 字符）的文件和纯英文名文件一样正常收口提交，不依赖目标仓库的 `core.quotepath` 配置。

## 验收标准

- 条目改动里含中文名路径时，`loop mergeback` 与 `run autocommit` 都能收口成功，提交里包含这些文件。
- 目标仓库 `core.quotepath` 为默认值时同样成功。
- 新增一条回归用例覆盖「中文名路径的收口提交」。
