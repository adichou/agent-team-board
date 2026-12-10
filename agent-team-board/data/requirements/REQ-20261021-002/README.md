# REQ-20261021-002 Subcutaneous 用例集结束时输出执行统计

- 状态：submitted（未代替人工接受或移入计划）

## 描述

执行 `node scripts/tests/subcutaneous.test.mjs` 后，在输出末尾显示英文统计：总用例数、通过、失败、取消、跳过、待办与执行耗时。保留现有实时执行明细、失败详情和退出状态。用户明确要求统计使用英文。

## 执行展示

```text
Subcutaneous summary: total=95 passed=93 failed=2 cancelled=0 skipped=0 todo=0 duration=98.68s
```

未得到完整官方摘要时：

```text
Subcutaneous summary: unavailable (execution did not produce a complete summary)
```

## 验收标准

- [x] 英文统计为聚合进程最后一行标准输出，晚于失败详情与网络审计。
- [x] 从 Node 官方最终总摘要取数，保留原始明细，不解析或相信测试日志中的摘要文本。
- [x] 多文件、嵌套套件与通过/失败/取消/跳过/待办计数正确。
- [x] 全部通过返回零；用例失败、缺少完整摘要或空目录返回非零。
- [x] 最终覆盖率与全量回归结果已归档：变更分支 6/6、函数 10/10；全量 430 文件仅业务 Subcutaneous 因既有两项缺陷失败。

## 范围

仅修改 Subcutaneous 聚合入口，新增轻量报告器及回归测试；不修复 REQ-20261021-001 已发现的两项产品缺陷，不调整业务测试预期。

见 [design.md](./design.md)、[test-cases.md](./test-cases.md)、[test-report.md](./test-report.md)。
