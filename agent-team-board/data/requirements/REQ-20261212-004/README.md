# REQ-20261212-004 Node 一侧源码直接调用全局定时器的写法迁移到 lite-timer，为升级 lint 规则做准备

- 状态：submitted（待人工接受）
- 创建：2026-12-12T07:16:35.588Z

## 描述

atb-eslint-plugin 项目的 REQ-20261211-001 要让 atb/no-blacklist-module-imports 检出受管代码里对全局定时器的直接调用（浏览器代码目录除外）。那条规则发版后，本仓库一旦升级插件，Node 一侧所有直接调用 setTimeout、clearTimeout 的位置会全部报 lint 错误。本仓库在 2026-12-12 盘点时，Node 一侧源码有 44 处这种写法，分布在 16 个文件里（scripts/atb.mjs 1 处、scripts/server.mjs 5 处、scripts/lib 下 14 个文件 38 处）。本单在升级插件之前把这些位置改走 litenvi-node/lite-timer，使升级后 npm run lint 通过。它和插件那条需求配对：插件先发版，本单完成迁移后，本仓库才能升级插件版本。

## 验收标准

- [ ] （待补充）
