# BUG-20261202-006 独立工作区收口漏掉重命名的旧路径：git mv 改名只提交新路径，旧文件留在 dev 导致 lint 失败，工作区卡在清理待处理

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-02T02:59:01.619Z

## 现象

## 问题现象

在条目的独立工作区里用 git mv 把文件改名（例如 release-apple.mjs 改成 beta-apple.mjs）并继续修改新文件，然后上报。系统的收口提交只包含新路径，旧路径的删除没有进提交。后果有三个：

1. 来源分支 dev 上旧文件还在。本例里 dev 上的 scripts/lib/release-apple.mjs 引用的两个模块已经随同一单删除，npm run lint 在 dev 上报 15 个错误，之后每个条目收口前的 lint 验证都会失败。
2. 条目工作区里留下一个未暂存的删除（D scripts/lib/release-apple.mjs），工作区记录变成「已合回，清理待处理：工作区存在未交付的改动」。
3. 这之后没有合规出口：atb report 提示「条目已合回，请使用重试清理入口」；atb worktree-cleanup 按设计遇到未交付改动就保留现场，同样拒绝。

## 证据

- REQ-20261201-005 的业务组提交 3d417870 新增了 scripts/lib/beta-apple.mjs（942 行），删除了 release-store.mjs 等 7 个文件，但没有删除 scripts/lib/release-apple.mjs。
- 同一单里 release-store.mjs 改名为 beta-store.mjs 没有出问题：新文件是整体重写的，git 不认为它是重命名，输出成「删除一行、新增一行」两条，删除被正常提交。
- 该单工作区当前状态：D scripts/lib/release-apple.mjs；工作区记录的原因是「已合回，清理待处理：工作区存在未交付的改动：scripts/lib/release-apple.mjs」。
- 在主仓对 scripts/lib/release-apple.mjs 单独跑 eslint 得到 15 个错误（2 处引用的内部库不存在、13 个导出无消费方）；git grep 确认没有任何代码引用它。

## 原因定位

scripts/lib/worktree.mjs 的 f_porcelainPathsOf 解析 git status 时，遇到重命名条目（形如 R 空格 旧路径 箭头 新路径）只保留新路径：

    if (p.includes(' -> ')) p = p.split(' -> ').pop().trim();

旧路径不在改动路径集合里，后面的冲突检查、分组、git add 和 git commit 都只带新路径。合回前还有一次 git reset --soft 加 git reset，把原来已暂存的重命名拆开，旧路径的删除变成未暂存形态留在工作区。第 1112 行的冲突检查是同样的写法。

引入来源：REQ-20261125-005（提交 882e8bd6，2026-11-26，独立工作区收口）。

## 期望

- 重命名的两个路径都进入改动路径集合：新路径按分组提交，旧路径的删除随同一次收口提交。dev 上不再残留旧文件，工作区不留未交付改动。
- 已经卡住的现场要有合规出口：工作区里未交付的改动只是一个删除、而 dev 上该路径已经不存在时，重试清理不应再拒绝。
- dev 上残留的 scripts/lib/release-apple.mjs 随修复一并删除，让 npm run lint 在 dev 上恢复通过。

## 复现步骤

1.

## 期望行为
