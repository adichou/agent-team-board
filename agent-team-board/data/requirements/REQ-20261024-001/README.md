# REQ-20261024-001 黑盒 requirements 用例迁移 process 后端，根治 vm SIGSEGV

- 状态：submitted（待人工接受）
- 创建：2026-10-24T13:34:26.236Z

## 描述

扩展 litenvi-node process 环境协议（setup 钩子/可写 git/闸门故障注入），将 blackbox/requirements 12 个用例文件从 vm 后端迁到 process 后端，断言语义不变；消除并发 GC × experimental-vm-modules 原生 SIGSEGV（BUG-20261022-001）对测试套件的影响，迁移后评估重试护栏去留。

## 验收标准

- [ ] （待补充）
