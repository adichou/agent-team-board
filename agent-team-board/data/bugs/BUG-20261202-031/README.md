# BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261201-005（删除发布模块时，在 scripts/server.mjs 留下了对已删除代码的两处引用）
- 创建：2026-12-02T04:54:13.971Z

## 现象

2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 `scripts/tests/ui/build/` 下。修复前直接跑 `node --test scripts/tests/ui/build/build-service-contract.test.mjs`，4 条用例都是「应返回 400，实际返回 500」。页面上点文档合并，提示是「文档合并失败：i_ReleaseConflictError is not defined」，版本一直停在草稿（draft）。

## 原因

提交 `3d417870`（REQ-20261201-005）删除了发布模块的 `scripts/lib/release-store.mjs` 以及它在 `scripts/server.mjs` 里的 import，但 `server.mjs` 里还有两处用到这次一起删掉的代码：

1. `runPost` 的错误处理里写着 `e instanceof i_ReleaseConflictError`。`runPost` 是所有版本类 POST 接口共用的入口，只要接口抛出的不是 `BuildConflictError`，就会去求值这个已经不存在的名字，抛 `ReferenceError`，于是本来该返回 400 的业务报错全部变成 500。
2. 「挑选合并入 main」和「文档合并」两个接口在执行前各调用一次 `i_assertTargetFree(board, 'git', {})`，用来和发布模块互斥。这个名字同样来自被删除的文件。

## 复现步骤

1. 在修复前的代码上执行 `node --test scripts/tests/ui/build/build-service-contract.test.mjs`。
2. 看到 `SC-BUILD-STORE-01/02/06/07` 四条失败，报 `500 !== 400`。

## 期望行为

1. 业务校验失败按原设计返回 400（`AtbError`）或 409（`BuildConflictError`），页面显示真实原因。
2. 挑选合并入 main、文档合并两个接口不再引用已删除的发布模块代码；发布模块已不存在，互斥检查随之去掉。

## 范围说明

今天失败里新出现的一批符合这个问题：`SC-BUILD-STORE`、`SC-SKILL`、本地依赖合并、合并快照、`SC-BUILD-FLOW-10`。

内测（`SC-BUILD-BETA-03` 至 `12`、ASC 轮询几条）和 ASC 测试说明（`SC-WN-01` 至 `06`）这 31 条不属于本单：它们在 12-01 的定时任务里就已经失败，早于引入提交，修复后仍然失败，根因待查。「长标题在 Agent 自动收口提交中完整保留」同样早于引入提交，不在本单范围。
