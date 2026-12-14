# BUG-20261214-003 REQ-20261214-003/004 合回后全量测试 6 例既有用例确定性失败（创建 409 拦截与 V1 提示文案断言过时）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T00:47:19.506Z

## 现象

现象：REQ-20261214-003（定时任务创建检测 package.json 脚本）与 REQ-20261214-004（设置模块 V1/V2 模式开关）合回 dev 后，全量测试 2300 例中 8 例失败；经两遍单文件复测确认 6 例为确定性回归、2 例偶发。确定性失败：① scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs 3 例（创建任务接口应成功：409）——003 新增的缺失脚本检测返回 409 拒绝创建，既有用例 fixture 的 package.json 未预置 lint 与 test:coverage 脚本；② scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs SC-CT-01、SC-CT-04（保存后列表不出现新任务）——同因 409 拦截；③ scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs SC-15——断言旧文案「应提示检查以项目引入 litenvi-node 为前提」，004 后实际输出为「本项目 litenvi 生效模式为 V1，不做用例登记检查」。修复方向：给文件 1、2 的 fixture 补 package.json 种子脚本（与分析阶段修订 cron-skip-reason 的做法一致），更新文件 3 的 SC-15 断言匹配新提示文案。偶发 2 例（不计入本 Bug 范围）：cron-create-script-setup-req-20261214-003 SC-CS-09 单跑两遍 11/11 全绿（全量下按钮超时疑状态干扰）；scheduled-release-skip-reason 1113 单跑通过（全量下 atb serve 版本检测自动重启偶发占用预算）。引入来源：REQ-20261214-003（409 拦截类）、REQ-20261214-004（文案断言类）。全量测试留痕：被测提交 83cfe9b40，日志 agent-team-board/runtime/dispatch/fulltest-2026-12-14T00-43-05-460Z.log。

## 复现步骤

1. 第二次全量测试复现证据（REQ-20261214-005 合回后，被测提交 2138e455a，日志 agent-team-board/runtime/dispatch/fulltest-2026-12-14T01-22-02-431Z.log）：2304 例中 8 失败——6 例确定性失败再次全部复现（cron-tick-log 3 例 409、cron-tasks-ui SC-CT-01/04、case-registration SC-15）；两例偶发也第二次复现（SC-CS-09「重复确认不重复写脚本不重复建任务」全量下按钮超时，scheduled-release 1113「服务运行中错过定时发布触发点时留痕原因」serve 装配失败）。两例偶发在单文件复跑中均绿（cron-create-script-setup 单跑两遍 11/11、scheduled-release 单跑通过），属于全量环境下的状态/时序敏感问题，修复 6 例确定性回归时建议一并排查其全量稳定性。
2.

## 期望行为
