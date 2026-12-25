# BUG-20261225-006 eslint 镜像基线清单仍引用 6 个已删除测试文件，REQ-20261215-007 SC-03 用 ENOENT 崩溃

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T05:13:35.930Z

## 现象

REQ-20261221-004 测试提交 8b662d95e 删除 6 个 release-diff 存量测试文件但未清理 scripts/tests/config/eslint.config.test.mjs 受影响文件清单，SC-03 逐个 readFileSync 在第一个缺失文件处抛 ENOENT；应清理陈旧条目并按现状重建镜像基线

## 复现步骤

1.

## 期望行为
