# BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-02T04:54:13.971Z

## 现象

## 现象
2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 scripts/tests/ui/build/ 下：版本条目的校验拒绝应返回 400 却返回 500，页面提示「文档合并失败：i_ReleaseConflictError is not defined」，合并与内测流程停在 draft / failed。

## 原因
提交 3d417870（REQ-20261201-005）删除了 scripts/lib/release-store.mjs 和它在 scripts/server.mjs 的 import，但 server.mjs 第 1059 行的 runPost 仍写着 e instanceof i_ReleaseConflictError。这个 catch 是所有版本类 POST 接口共用的：只要接口抛出的不是 BuildConflictError，就会求值第二个操作数并抛 ReferenceError。

## 复现
node --test scripts/tests/ui/build/build-service-contract.test.mjs
当前结果：4 条失败，均为 500 !== 400。

## 期望
业务校验失败按原设计返回 400（AtbError）或 409（BuildConflictError），页面显示真实原因；build 目录下受本问题影响的用例恢复通过。

## 复现步骤

1.

## 期望行为
