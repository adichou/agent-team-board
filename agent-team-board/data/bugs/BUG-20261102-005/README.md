# BUG-20261102-005 布局检测重试成功后旧错误未清除

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-02T07:52:03.886Z

## 现象

正式设置页首次 POST /api/layout/state 返回错误后显示布局检测失败；网络恢复，点击重试后接口返回200及modern=true，但页面仍显示上轮错误和重试按钮。refreshLayoutStateData成功路径只更新data/loading，没有清除state.layout.error。期望成功后清除错误并展示真实布局结果。2026-11-02 用户明确单独排期，当前REQ-20261031-004保留相关旧例，不修产品。

## 复现步骤

1.

## 期望行为
