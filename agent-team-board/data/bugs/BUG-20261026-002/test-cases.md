# BUG-20261026-002 测试用例

回归验证以黑盒页面用例为主体（真实浏览器 + 真实服务进程，process 后端），红灯基线为迁移期登记（REQ-20261025-001 test-report：环境限制之外保留的产品缺陷红）。

## 用例清单

| 编号 | 场景 | 关键断言 | 结果 |
| ---- | ---- | ---- | ---- |
| SC-SETTING-10 | 旧项目任务设置保存迟到不覆盖新项目 | 闸门挂起保存响应期间切第二项目：开关回默认未勾选且可操作；放行后迟到响应不回填新项目；仅主项目落盘 `runtime/tasks/settings.json`，第二项目无保存文件 | 修复前红 → 修复后绿 |
| SC-SETTING-11 | 旧官网读取迟到不回填新项目草稿 | 闸门挂起读取响应期间切第二项目：官网保存按钮恢复可用（不永久禁用）；填写新草稿后放行迟到读取，草稿保持不被覆盖，无保存请求 | 修复前红 → 修复后绿 |
| SC-SETTING-01~09、11 项 settings 全套 | 设置读写、官网配置、布局检测、分支切换等主链路 | 回归不破坏（switchProject 新增重置不影响单项目行为） | 全绿 |
| tasks / project / build 黑盒套件 | 任务面板、项目切换、版本流程 | switchProject / resetModulesForProject 改动无跨模块回归 | 全绿 |

## 覆盖说明

- 修改函数分支覆盖（黑盒路径覆盖）：
  - `actions/project.mjs switchProject`：新增语句无新分支；切换路径由 SC-SETTING-10/11 与 project 套件覆盖。
  - `actions/app.mjs resetModulesForProject`：`state.view === 'settings'` 真分支由 SC-SETTING-10/11（停在设置视图切换）覆盖，假分支由 project 套件（需求视图下切换）覆盖。
  - `actions/settings.mjs refreshTaskSettingsData / saveTaskSettingsFlow`：项目未变的常规路径由 settings 全套覆盖；项目已换的丢弃路径由 SC-SETTING-10（迟到保存）/ SC-SETTING-11（迟到读取）闸门场景覆盖。

## 实测

- settings 套件 11/11；tasks 7/7；project 7/8（SC-PROJECT-06 属 BUG-20261026-001，非本单范围）；黑盒聚合入口 199/199。
- 上层单测：task-settings ×2、settings ×4、multi-project、project-manage 全过；全量 `npm test` 结果见 test-report.md。
