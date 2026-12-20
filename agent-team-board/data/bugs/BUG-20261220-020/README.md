# BUG-20261220-020 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-20T14:43:46.178Z

## 现象

- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）
看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。

- 转通过用例：SC-03 缺失版本可发起原运行补传
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs
- 转通过轮次：第 1 轮
- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:

- 当次运行：fulltest-2026-12-20T14-43-42-390Z.log
- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/fulltest-2026-12-20T14-43-42-390Z.log
- 被测提交：8222fc28af93ab76b6923a63f6fb65982120b5ed

重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。

## 复现步骤

1.

## 期望行为

## 追加出现记录 2026-12-20T18:01:35.606Z

- 运行：fulltest-2026-12-20T18-01-31-914Z.log
- 转通过轮次：第 1 轮
- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements:
