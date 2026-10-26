# BUG-20261025-003 版本信息编辑点击保存将 MouseEvent 误当表单输入，合法名称被判空

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261007-001（action 输入签名迁移与既有 DOM 事件接线不兼容；e4984b3c）
- 创建：2026-10-25T15:45:05.069Z

## 现象

真实页面复现：发布→选择草稿版本→编辑版本信息→输入非空名称和描述→点击保存，提示版本名称不能为空且未发送 /api/build/version/save。源码 scripts/web/build.js 将 click 事件直接透传至 submitPlanEdit(...arguments)，scripts/web/actions/build.mjs submitPlanEdit(input) 以非空事件作为字段输入。新黑盒 build/build-edit.test.mjs SC-BUILD-EDIT-02/03/04 稳定复现。当前任务禁止修改生产业务代码，保留失败用例。

## 复现步骤

1. 发布 → 选择草稿版本 → 编辑版本信息。
2. 输入非空名称和描述，点击「保存」，错误提示名称为空，未发出保存请求。
3. 同版本点击「AI 完善」，粘贴「版本名称：新版\n版本描述：新版描述」，解析并修改预览后点击「应用」。弹窗保持打开，未保存。

## 期望行为

点击保存或应用应采集真实表单值，合法输入保存一次并关闭编辑状态；不能把 DOM 事件对象当业务输入。

## 回归证据

新增页面黑盒 `scripts/tests/blackbox/build/build-edit.test.mjs` 的 SC-BUILD-EDIT-02/03/04，以及 `build-answer.test.mjs` 的 SC-BUILD-ANSWER-04 实测失败。未修改生产代码。
