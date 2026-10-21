# REQ-20261021-010 按业务目录拆分黑盒测试公共方法

- 状态：submitted（待人工接受）
- 创建：2026-10-21T13:21:53.112Z

## 描述

将 blackbox/utils.mjs 中需求相关方法移至 requirements/req_util.mjs，设置相关方法移至 setting/setting_util.mjs，公共层保留通用装配并更新所有调用和数据初始化依赖。

## 验收标准

- [ ] （待补充）
