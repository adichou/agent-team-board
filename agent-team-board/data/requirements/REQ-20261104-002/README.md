# REQ-20261104-002 退役 litenvi-node 旧 VM 组件并迁移 MEIT lite 入口校验

- 状态：submitted（待人工接受）
- 创建：2026-11-04T14:53:12.638Z

## 描述

用户确认完整退役旧组件：删除 environment 及 11 个旧 VM/process/browser 组件，同步退役旧测试与仅供旧链使用的夹具；保留 network-guard 并将其测试迁到原生 node:test；ATB MEIT 校验改为核验实际 lite 入口，更新相关测试和说明。两个仓库均保留现有其他改动，分别运行全量回归；不自动提交源码或推送。

## 验收标准

- [ ] （待补充）
