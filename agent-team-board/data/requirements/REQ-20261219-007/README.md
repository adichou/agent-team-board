# REQ-20261219-007 升级 litenvi-node 后在 Windows 上做适配验证：npm 启动、自有平台相关写法与全量用例

- 状态：submitted（待人工接受）
- 创建：2026-12-19T10:05:43.193Z

## 描述

litenvi-node 仓库 REQ-20261219-001 让 lite-child_process 在 Windows 上能直接启动 npm / npx 并按平台解析 shell。本仓库的子进程调用全部经该门面（scripts/ 下 40 个文件，没有一处直接导入 node:child_process），理论上升级依赖即可受益、不用逐处改代码。但这是推演，没有在 Windows 上验证过；另外本仓库自己也有写死 macOS / POSIX 的地方，门面帮不上。需要一张单承接：等 litenvi-node 发布后升级依赖，在 Windows 上验证 npm 启动，并核对本仓库自有的平台相关写法与全量用例。

## 验收标准

- [ ] （待补充）
