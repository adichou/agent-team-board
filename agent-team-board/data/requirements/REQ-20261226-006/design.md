# 设计 — REQ-20261226-006 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.4.0（清单、锁文件、登记键同步，并修订冻结旧版本的用例）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

本仓声明的 litenvi-node、atb-eslint-plugin 都还是 1.3.0，npm 上与本地调试目录里都已是 1.4.0。事实与依据见 README「描述」。

## 方案

（登记时只定方向，详细设计由分析阶段补充）

- 不另起做法，照 `package.json`「//」登记键「升级依赖版本」一节的五步执行，两个包都升到精确版本 1.4.0。
- 同步修订 `scripts/tests/config/package.test.mjs` 里冻结 1.3.0 的断言；其余出现 1.3.0 的测试文件先反查再决定是否修订。
- 验证必须跑在 npm 版 1.4.0 上，不能跑在本地调试目录上（本地目录有未提交改动）。
- 1.4.0 的变化内容、是否需要调整本仓代码与 lint 接线：待确认（见 README「待确认」）。

影响面：`package.json`、`package-lock.json`、上述测试文件；因为改了 `package.json`，合回时会按既有规则转人工确认差异（REQ-20261224-004）。不涉及公共接口（`arch/stack-public-api.json` 清单）的增删改。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
