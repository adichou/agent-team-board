# 排查记录

## 引入来源（源单）

未定位（已检查scripts/web/actions/project.mjs的switchProject与app.mjs的resetModulesForProject；设置与任务配置未随项目切换重新装配。尚未核验历史源单，不编造归因）。

## 根因线索

switchProject重置列表、refine、summary、translate等领域，并调用resetModulesForProject；后者只处理隐藏模块与命令模块。当前settings上下文与state.tasks.settings旧缓存没有相应重置或按新项目读取，导致旧值/加载状态仍呈现在设置页。

SC-SETTING-10在旧保存响应延迟时切项目，第二项目仍勾选开启；SC-SETTING-11在官网初始读取延迟时切项目，新项目保存按钮持续禁用。

## 边界

本轮用户禁止修改业务源码，故仅登记和保留黑盒红灯。未实施修复、未报告完成、未作覆盖率结论。
