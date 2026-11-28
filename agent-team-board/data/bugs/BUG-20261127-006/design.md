# 设计 — BUG-20261127-006 测试注释编号检查

## 引入来源

REQ-20261031-001。提交 `9caae74c` 将根 ESLint 配置接入公共配置工厂。迁移前的本地 `atb/case-comments` 规则会检查注释中的条目编号。

## 根因分析

工厂默认关闭条目编号检查。ATB 迁移后的配置保留了非空注释检查，但没有传入 `requireItemNumberInTest`，缺少编号时不再报错。

## 方案

ATB 根配置显式开启 `requireItemNumberInTest: true`。现有配置守护文件读取真实生效规则，检查 `requireItemNumber: true`。分析中逐项核实定时任务的 10 个历史用例，并按 REQ-20261030-001 的原交付记录恢复注释编号。启用编号检查的临时 lint 诊断已无缺编号报告。
