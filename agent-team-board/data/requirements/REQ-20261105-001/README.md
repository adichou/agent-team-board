# REQ-20261105-001 真实环境守卫迁移 ESM 并拦截文件系统、Git 与子进程回退

- 状态：submitted（待人工接受）
- 创建：2026-11-04T16:21:15.460Z

## 描述

按用户要求将 litenvi-node/network-guard.cjs 迁移并改名为 real-env-guard.mjs，入口改用 --import；保留网络封锁与退出审计，新增 lite-fs 真实文件系统回退、真实 Git 和原生子进程的拦截，mock 内存操作放行。同步迁移 ATB 聚合器、守卫协议测试、探针、MEIT 校验及文档；文件系统是否同时封锁直接 node:fs 调用等待用户明确范围。

## 验收标准

- [ ] （待补充）
