# BUG-20261219-007 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T20:30:06.845Z

## 现象

BUG-20261217-019 合回后 scripts/lib/commit-store.mjs 新增 import './stack-support/js/lintest-info.mjs' 与 './stack-support/swift/lintest-info.mjs'（统一测试目录解析改动，两文件在仓库存在），但守卫夹具用例族（guard-fixture-closure-bug-20261204-005 等）的拷贝清单未同步：夹具副本内相对导入解析不到文件（拷贝清单需同步），夹具世界守卫装配失败，Write 穿透到 litenvi 工具层被 fileState 拒绝（File has not been read yet），导致全量测试清单一致性类与各宿主拦截类守卫用例共 28 例红灯（fulltest-2026-12-18T20-26-42 被测提交 553e124b16）。修复方向：守卫夹具拷贝清单补入 scripts/lib/stack-support/js/lintest-info.mjs 与 scripts/lib/stack-support/swift/lintest-info.mjs，重跑守卫夹具族验证。

## 复现步骤

1.

## 期望行为
