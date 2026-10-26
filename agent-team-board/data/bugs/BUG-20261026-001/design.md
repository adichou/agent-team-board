# 根因分析

## 引入来源（源单）

未定位（已定位 `scripts/web/actions/app.mjs` 的 submitProjInit 调用顺序，尚未完成引入提交与源单的历史核验）。

## 根因

成功预检返回后，先调用 setProjBusy(false)，View 立即调用 projectSubmitLabel，此时 projPanel.preview 仍为空。其后写入 preview，仅更新目标和提示文字，没有重新同步提交按钮。按钮留在「解析路径」，而提示已要求点击「确认初始化」。

## 回归

`blackbox/project/project.test.mjs` SC-PROJECT-06 从页面填写绝对路径并解析，等待真实目标回显后断言确认按钮，稳定失败。

本轮只添加黑盒用例，不改生产源码。
