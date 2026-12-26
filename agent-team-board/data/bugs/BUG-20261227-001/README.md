# BUG-20261227-001 dev 根目录残留误提交的 Swift 探测夹具 tmp-probe-pkg/（无任何代码引用，将随 2.0.3 进入源码历史）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-26T16:04:33.725Z

## 现象

2.0.3 发布检查（REQ-20261226-003 第 2 次）复核 main…dev 变更清单时发现：仓库根目录的 tmp-probe-pkg/（Package.swift + Tests/Library/LiteUITests/ 两个 Swift 文件）由 BUG-20261222-012 的修复提交 d4fe8a391 一起带入 dev，是当时排查 Swift 展示名行为的探测夹具，属误提交。全仓 scripts/、skills/、arch/、配置清单均无对它的引用；package.json files 白名单不含它，npm 包不会带出，但它会留在源码树与源码归档里，且不属于清单对比四组中的任何一组，发布前宜清理（删除目录并留痕）。

## 复现步骤

1.

## 期望行为
