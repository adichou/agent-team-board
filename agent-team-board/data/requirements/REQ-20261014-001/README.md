# REQ-20261014-001 守卫测试栈迁移 litenvi-node（guard-core 决策内核 + cli-actions 用例集）

- 状态：submitted（待人工接受）
- 创建：2026-10-14T02:02:22.043Z

## 描述

把 state-guard.mjs 拆为进程壳与 cli/actions/guard-core.mjs 决策内核；测试从子进程 spawn 迁移到 litenvi-node VM（memfs 播种看板/锁/.git 形态），用例集落位 scripts/tests/cli-actions/ 经 action.test.mjs dirs 聚合；协议烟测用虚拟子进程保住真入口保真度。核验 litenvi-node memfs 已支持 symlink/realpath/.git 双形态，无需补能力。

## 验收标准

- [ ] （待补充）
