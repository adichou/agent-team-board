# REQ-20261021-003 拆分 Subcutaneous 公共数据初始化与公共方法

- 状态：submitted（待人工接受）
- 创建：2026-10-21T03:23:51.138Z

## 描述

按用户指定名称将 board-fixture 改为 baord-data.mjs，仅承载测试公共数据初始化；utils.mjs 承载浏览器装配及测试公共方法。baord-data 可以依赖 utils，utils 不得依赖 baord-data。更新全部用例引用，保持数据准备时序、配置、页面行为及清理检查。

## 验收标准

- [ ] （待补充）
