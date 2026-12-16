# BUG-20261216-002 i18n 同族界面用例并行跑偶发失败：build-i18n-bug-20261208-001 SC-07 提交门禁缺口行英文断言 1/6 次红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T23:27:57.751Z

## 现象

问题现象：三文件并行（node --test 同族 build 用例）时，build-i18n-bug-20261208-001.test.mjs SC-07 偶发断言失败——.bld-docs-gate 提交门禁缺口行残留中文（ERR_ASSERTION，doesNotMatch CJK），绿锚点（AI 翻译按钮已翻译）已通过，失败发生在其后。复现：并行跑 build-merge-warnings-bug-20261215-006 + build-i18n-bug-20261208-001 + build-deps-req-20261208-003，2026-12-16 实测 6 遍中第 1 遍失败、其余全绿；SC-07 单文件单跑 10/10 稳定通过；不含本单文件的 17 例并行也全绿。疑似用例稳定性问题：两次断言之间页面状态请求插空完成、docs 面板重渲染回中文原文，翻译管线尚未重新应用。预期：SC-07 在并行场景下稳定通过（断言前等待面板渲染稳定或等待翻译管线应用完成）。证据：runtime/dispatch/runs/run-20261216-1083/parallel-run.log（失败）与 parallel-run-2~5.log（全绿）。

## 复现步骤

1.

## 期望行为
