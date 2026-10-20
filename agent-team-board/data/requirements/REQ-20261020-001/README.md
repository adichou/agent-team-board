# REQ-20261020-001 Playwright 无头浏览器结合 litenvi-node 验证官网仓库设置

- 状态：submitted（待人工接受）
- 创建：2026-10-20T08:34:16.414Z

## 描述

在 scripts/tests/subcutaneous.test.mjs 新增聚合入口，scripts/tests/subcutaneous/ 内编写官网仓库设置初始化查看、修改保存两个用例；从真实浏览器界面进入，HTTP 请求桥接 litenvi-node 真实服务端，初始数据及文件/Git 使用内存环境，禁止替换业务方法或手写成功回包。按场景、输入、预期、稳定 ID、单号和生产方法路径记录；执行测试和覆盖率核验。

## 验收标准

- [ ] （待补充）
