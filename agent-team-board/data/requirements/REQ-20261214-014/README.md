# REQ-20261214-014 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.2.0

- 状态：submitted（待人工接受）
- 创建：2026-12-14T13:02:51.939Z

## 描述

litenvi-node 与 atb-eslint-plugin 都已发布 1.2.0，本仓库仍依赖旧版本（atb-eslint-plugin 锁定 1.1.0，litenvi-node 为 ^1.1.0、实际安装 1.1.0）。需要把两个依赖升级到 1.2.0，同步锁文件，并确认升级后 lint 与测试不受影响。

范围：
- package.json：atb-eslint-plugin 改为 1.2.0，litenvi-node 改为 ^1.2.0。
- package-lock.json 随 npm install 同步。
- 升级后跑 npm run lint 与本单关联用例，确认通过。

不在范围：
- 不改用两个库的新能力，不调整现有测试写法。
- litenvi-node 1.2.0 新增的请求体替换入口（atb 测试侧接入）由 REQ-20261212-006 另行承接。

验收标准：
- package.json 与锁文件中两个依赖均为 1.2.0，与 npm 上的 latest 一致。
- npm run lint 通过，本单关联用例通过。

## 验收标准

- [ ] （待补充）
