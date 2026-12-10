# 设计 — REQ-20261021-007

将 scripts/tests/subcutaneous 整体移动为 blackbox，业务用例、baord-data 与 utils 的依赖方向、内容和相对层级保持原样。对应根聚合入口同步更名为 blackbox.test.mjs，继续由 run-all.mjs 自动发现。

更新当前代码中的显式路径与入口副本测试，保留带历史条目编号的独立合同测试文件名。报告器与其断言统一使用英文 Blackbox summary，聚合缺统计错误改为 Blackbox execution。历史条目与覆盖率档案不回写路径；它们记录当时执行证据。

产品自身的 subcutaneousTdd 设置字段与配置协议不属于测试目录重命名范围。没有修改生产业务、测试超时或业务断言。
