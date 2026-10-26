# BUG-20261026-002 切换项目后设置页沿用旧项目任务设置

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：未定位（已检查switchProject与resetModulesForProject，设置上下文没有随项目重置；历史源单待核验）
- 创建：2026-10-25T23:36:56.008Z

## 现象

真实页面进入设置，将主项目自动转计划开启并保存；通过项目选择器切到默认关闭的第二项目，开关仍显示开启。保存响应延迟时同样复现。期望切换后读取新项目配置，旧响应不覆盖新项目。黑盒 SC-SETTING-10 保留正确期望，遵守本轮限制未修改业务源码。

## 复现步骤

1. 准备两个已初始化项目，自动转计划初始均为关闭。
2. 在主项目进入设置，开启自动转计划并保存；将保存响应延迟。
3. 用顶栏项目选择器切到第二项目，开关仍显示主项目的开启值。
4. 同类路径：官网配置读取在途切项目，新项目保存按钮仍禁用，未重新装配新项目配置。

## 期望行为

任务设置应随项目切换清空旧缓存并读取新配置，官网配置也应按新项目恢复可编辑，旧保存/读取的完成回调不应回填新项目。

## 回归与边界

SC-SETTING-10、SC-SETTING-11通过真实项目选择器复现，保留正确业务期望。当前只修改测试和工程单据，未修改生产源码。

## 修复记录（2026-10-26，java-refactor 分支工作区）

按排查方向实施三处修复，黑盒 SC-SETTING-10/11 转绿：

1. `scripts/web/actions/project.mjs` switchProject：批量任务设置缓存随项目隔离重置（`state.tasks` 换新容器——旧项目在途保存/读取凭 project 或容器身份失效）。
2. `scripts/web/actions/app.mjs` resetModulesForProject：停在设置视图时切项目，设置各分区按新项目重新装配（renderSettingsView）——旧项目在途读取的加载态不再滞留，官网保存按钮不永久禁用。
3. `scripts/web/actions/settings.mjs` refreshTaskSettingsData / saveTaskSettingsFlow：数据层项目代际防护——请求期间项目已切换时不回写（服务端按发起项目落盘不变，本地收敛只归发起时的项目）。

验证：settings 套件 11/11、tasks 7/7、project 7/8（SC-PROJECT-06 属 BUG-20261026-001，本轮实测转稳 3/3，未归因于本修复）、上层 task-settings/settings 单测全过、黑盒聚合入口 199/199。状态流转（接受/完成）留待人工。
