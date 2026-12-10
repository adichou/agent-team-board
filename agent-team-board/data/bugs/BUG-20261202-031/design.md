# 设计 — BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-005（删除已隐藏的各模块代码）。它的提交 `3d417870` 删除了 `scripts/lib/release-store.mjs` 和 `scripts/server.mjs` 中对应的 import，但 `server.mjs` 里还有两处用到这个文件导出的名字（`i_ReleaseConflictError`、`i_assertTargetFree`），没有一并清掉。编号已经用 `atb show REQ-20261201-005` 核验存在。
- 排查过程：从失败信息「i_ReleaseConflictError is not defined」定位到 `scripts/server.mjs` 的 `runPost`；用 `git grep ReleaseConflictError 3d417870~1` 与 `3d417870` 对比，确认定义和 import 在这次提交里被删、引用还在；再对 `server.mjs` 做一次「用到但没有 import 或声明」的标识符扫描，找到同一提交留下的 `i_assertTargetFree`。

## 根因分析

`runPost` 是所有版本类 POST 接口共用的入口，它的错误处理原来同时识别两种冲突错误：版本模块的 `BuildConflictError` 和发布模块的 `ReleaseConflictError`。发布模块删除后第二个名字未定义。JavaScript 的 `||` 只在左边为假时才求值右边，所以接口正常返回时不出错，一旦抛出任何非 `BuildConflictError` 的错误（包括预期的业务校验失败 `AtbError`），就会在错误处理里再抛一个 `ReferenceError`，最终返回 500，页面提示变成「… is not defined」。

`i_assertTargetFree` 是「与发布模块互斥」的检查，发布模块删除后这个检查没有对象，两处调用同样会抛 `ReferenceError`。

## 方案

只改 `scripts/server.mjs`，共三处：

1. `runPost` 的错误处理去掉 `|| e instanceof i_ReleaseConflictError`，只保留 `BuildConflictError` → 409 的分支；其余错误照原样抛给外层（`AtbError` → 400）。
2. 「挑选合并入 main」接口删掉 `i_assertTargetFree(board, 'git', {})` 及其说明注释。
3. 「文档合并」接口同样删掉 `i_assertTargetFree(board, 'git', {})` 及其说明注释。

没有新增测试：`scripts/tests/ui/build/` 下既有用例已经覆盖这三条路径（`SC-BUILD-STORE-01/02/06/07` 校验拒绝应返回 400，`SC-BUILD-SNAPSHOT` 三个合并快照用例与 `SC-BUILD-FLOW-10` 走真实的合并入 main，`SC-SKILL-06/07` 走文档合并），修复前红、修复后绿。

**开源选型（REQ-20260909-015）**：本次只删除三行对已删代码的引用，不引入任何开源库，不创建 licenses.md。

## 验证

在条目工作区里执行：

- `npm run lint`：通过（退出码 0）。
- `node --test "scripts/tests/ui/build/*.test.mjs"`：210 条，179 通过，31 失败。失败的 31 条全部是内测（BETA）与 ASC 测试说明（WN）两组，修复前就失败，不属于本单（见 README「范围说明」）。
- 修复前先跑了其中五个文件（`build-service-contract`、`build-skills-doc-req-20261201-007`、`build-local-deps-req-20261116-003`、`build-merge-snapshot`、`build-workflows`）：共 54 条，修复前失败（`build-service-contract` 4 条、`build-skills-doc-req-20261201-007` 4 条、`build-local-deps-req-20261116-003` 7 条均实测红），去掉第一处引用后仍剩 14 条（提示变成「i_assertTargetFree is not defined」），三处都去掉后 54 条全部通过。

## 风险与边界

- 去掉「与发布模块互斥」不改变现有行为：发布模块及其数据已在 REQ-20261201-005 整体删除，不存在需要互斥的运行。
- 内测与 ASC 测试说明两组失败需要另行登记 Bug 排查。
