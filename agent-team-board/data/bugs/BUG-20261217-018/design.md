# 设计 — BUG-20261217-018 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261203-001（提交 e0ba8f16b，新增「测试运行器」面板时保存按钮的调用写错了对象；编号经 `atb list` 核验存在）

## 根因分析

`scripts/web/app.js` 中「测试运行器」保存按钮的处理器写的是：

```js
await f_applicationActions().settings.saveTaskSettingsFlow({ state }, { testing });
```

而 `f_applicationActions().settings` 在 `scripts/web/actions/application.mjs` 里是一个 getter，返回 `createSettingsInteractionActions(...)` 的结果。这个对象只有加载与交互类方法，没有 `saveTaskSettingsFlow`。该方法只挂在 `window.ATBActions.settings`（`i_settingsActions`）上。同文件另外三处保存调用（完善流转、定时发布、litenvi 开关，以及依赖库本地调试）用的都是 `window.ATBActions.settings.saveTaskSettingsFlow`，只有这一处写错。

后端 `/api/tasks/settings` 接口本身正常：`SC-TR-03` 直接调它可以保存并读回。所以问题只在界面这一行。

## 为什么用例没拦住

`scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` 的 `SC-TR-03` 直接用 `http.request` 发 POST，没有经过按钮。全仓库没有任何用例点击过 `#trtSave`。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

- 修复：把该处调用改为 `window.ATBActions.settings.saveTaskSettingsFlow`，与同文件其它保存入口一致。
- 防护：新增从页面操作的用例，走真实点击保存并读回。
- 发布包内同样存在此问题（npm 全局 2.0.1 的 `app.js` 第 7902 行），修复随下次发布带上。
- 「点击后必须有结果断言」的规则由 atb-eslint-plugin 的 REQ-20261217-003 承接，不在本单范围。

## 风险与边界

- 只改一行调用，不影响其它分区。
- 新用例依赖设置落盘，需在用例内使用隔离项目或还原原设置，避免改动真实项目的 `settings.json`。
