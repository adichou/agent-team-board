# REQ-20261226-006 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.4.0（清单、锁文件、登记键同步，并修订冻结旧版本的用例）

- 状态：submitted（待人工接受）
- 创建：2026-12-26T15:08:41.587Z

## 描述

本仓 package.json 仍声明 litenvi-node 1.3.0 与 atb-eslint-plugin 1.3.0；2026-12-26 核对 npm 上两者最新正式版本均为 1.4.0，本地调试目录（../litenvi-node、../atb-eslint-plugin，dev 分支）版本也是 1.4.0，声明与实际不一致。REQ-20261224-001 当时把清单升级延后到插件发布之后，现插件已发布。按 package.json「//」键的「升级依赖版本」五步执行，并同步修订 scripts/tests/config/package.test.mjs 里冻结 1.3.0 的断言。

## 验收标准

- [ ] （待补充）
