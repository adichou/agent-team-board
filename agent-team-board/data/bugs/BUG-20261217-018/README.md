# BUG-20261217-018 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261203-001（引入「测试运行器」面板时，保存按钮的调用写错了对象）
- 创建：2026-12-17T02:24:18.302Z

## 现象

在任意项目的 Status Board 打开「任务设置 → 测试运行器」，填写任意一项（例如测试目录填 `tests`）后点「保存」，按钮下方提示：

```
保存失败：f_applicationActions(...).settings.saveTaskSettingsFlow is not a function
```

设置没有写入 `agent-team-board/runtime/tasks/settings.json`。受影响的是整个「测试运行器」分区：测试目录、Swift target、scheme、destination、Python 命令、TypeScript 测试命令，全部无法从界面保存。

同一页面的其它保存入口（完善流转、定时发布、litenvi 开关、依赖库本地调试）不受影响。

## 复现步骤

1. 打开 Status Board，进入任意项目的「任务设置」。
2. 滚动到「测试运行器」分区，在「测试目录」里填一行 `tests`。
3. 点「保存」。

## 期望行为

保存成功，状态栏显示「已保存测试运行器设置」；刷新页面后输入框里仍是刚才填的值；`settings.json` 的 `testing` 分区写入对应内容。

## 验收条件

1. 界面上点保存成功，刷新后读回一致，覆盖测试目录与 TypeScript 测试命令两个字段。
2. 补一条从页面操作的用例（打开任务设置 → 填测试目录 → 点保存 → 刷新后读回），在修复前是红灯。原有 `SC-TR-03` 直接调接口、不经过按钮，不能作为本按钮的防护。
3. 运行 lint 与设置模块关联用例。
