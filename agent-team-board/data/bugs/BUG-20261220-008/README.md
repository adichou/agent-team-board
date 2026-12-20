# BUG-20261220-008 全量测试重跑转通过：SC-07 已有报告时摘要区无重复按钮，从基本信息重新生成就地刷新

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-20T08:27:41.951Z

## 现象

- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）
看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。

- 转通过用例：SC-07 已有报告时摘要区无重复按钮，从基本信息重新生成就地刷新
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs
- 转通过轮次：第 1 轮
- 首轮错误：生成中基本信息按钮应显示检视中

- 当次运行：fulltest-2026-12-20T08-27-40-139Z.log
- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/fulltest-2026-12-20T08-27-40-139Z.log
- 被测提交：fe635afaeac9f26b94ad01d92ccd40eae1326b1c

重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。

## 复现步骤

1.

## 期望行为
