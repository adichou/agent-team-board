# REQ-20261021-010 按业务目录拆分黑盒测试公共方法

- 状态：submitted（待人工接受）
- 创建：2026-10-21T13:21:53.112Z

## 描述

将 blackbox/utils.mjs 中需求相关方法移至 requirements/req-util.mjs，设置相关方法移至 setting/setting_util.mjs，公共层保留通用装配并更新所有调用和数据初始化依赖。

## 验收标准

- [x] 需求方法仅从 requirements/req-util.mjs 使用，设置方法仅从 setting/setting_util.mjs 使用。
- [x] 公共层保留浏览器装配、剪贴板与常量，不反向依赖业务工具或公共数据。
- [x] baord-data 可依赖工具层；用例导入更新且行为不变。
- [x] 实测变更函数分支覆盖率 3/3，并执行全量测试（批量复验 439 文件全部通过、退出码 0；初次执行时的 2 例既有黑盒缺陷已由 BUG-20261021-001/002 修复，见 test-report.md）。
- [ ] 全量测试全绿及人工验收。
