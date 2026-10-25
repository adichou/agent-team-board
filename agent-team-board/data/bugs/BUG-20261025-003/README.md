# BUG-20261025-003 版本信息编辑点击保存将 MouseEvent 误当表单输入，合法名称被判空

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-25T15:45:05.069Z

## 现象

真实页面复现：发布→选择草稿版本→编辑版本信息→输入非空名称和描述→点击保存，提示版本名称不能为空且未发送 /api/build/version/save。源码 scripts/web/build.js 将 click 事件直接透传至 submitPlanEdit(...arguments)，scripts/web/actions/build.mjs submitPlanEdit(input) 以非空事件作为字段输入。新黑盒 build/build-edit.test.mjs SC-BUILD-EDIT-02/03/04 稳定复现。当前任务禁止修改生产业务代码，保留失败用例。

## 复现步骤

1.

## 期望行为
