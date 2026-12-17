# 测试报告 — REQ-20261218-002 技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由

- 时间：2026-12-17T23:15:05.447Z
- 执行者：zcode-dev-d6
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-002
- 上报时工作区 HEAD：5945799a277e89e6f571c6f08227c5c0d94d7bf2

按交回分析新基线复核已批准实施并上报：stack-support 骨架（lang-router/registry/load-stack-support）、litenvi-policy 迁移 getLanguages、atb-local lint 规则接线、q1 夹具修订（js 整目录改名 JS+精确比对）、q2 exports 三子路径+i_atbLocalPlugin、q3 两处行内豁免均逐项核实落实。npm run lint 0错0警；本单关联用例 lang-router 6 过、stack-support-load 6 过、eslint.config.test 32 过。CLI 入口失败路径与非空登记表契约属未覆盖范围，无阻塞。遗留既有问题已登记 BUG-20261218-002/003，不属本单。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T23:19:04.964Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-002 · 5945799a277e89e6f571c6f08227c5c0d94d7bf2 · `npm run lint` · 通过（退出码 0）
- 2026-12-17T23:20:45.542Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-002 · 5945799a277e89e6f571c6f08227c5c0d94d7bf2 · `node --test --test-name-pattern ^(?:SC-01-01 纯JS项目识别为js|SC-02-01 TS项目命中js与ts且主栈为ts|SC-02-02 Swift项目识别为swift|SC-02-03 混合项目全部命中且主栈为swift|SC-02-04 清单损坏按未声明处理且不抛错|SC-08-01 未识别项目返回空且不抛错)$ scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01-01 纯JS项目识别为js
ok 2 - SC-02-01 TS项目命中js与ts且主栈为ts
ok 3 - SC-02-02 Swift项目识别为swift
ok 4 - SC-02-03 混合项目全部命中且主栈为swift
ok 5 - SC-02-04 清单损坏按未声明处理且不抛错
ok 6 - SC-08-01 未识别项目返回空且不抛错
````

- 2026-12-17T23:20:45.990Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-002 · 5945799a277e89e6f571c6f08227c5c0d94d7bf2 · `node --test --test-name-pattern ^(?:SC-04-01 版本写错时报错并指出文件与实际版本|SC-05-01 / SC-06-02 空登记表加载通过且合规栈目录返回登记语言|SC-05-02 必选方法缺失时报错并指出文件与方法|SC-05-03 目录名不一致与语言重复均报错|SC-05-04 登记表不是数组时报错|SC-06-01 内置登记表存在且为空数组)$ scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06-01 内置登记表存在且为空数组
ok 2 - SC-05-01 / SC-06-02 空登记表加载通过且合规栈目录返回登记语言
ok 3 - SC-04-01 版本写错时报错并指出文件与实际版本
ok 4 - SC-05-02 必选方法缺失时报错并指出文件与方法
ok 5 - SC-05-03 目录名不一致与语言重复均报错
ok 6 - SC-05-04 登记表不是数组时报错
````

- 2026-12-17T23:20:46.401Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-002 · 5945799a277e89e6f571c6f08227c5c0d94d7bf2 · `node --test --test-name-pattern ^(?:REQ-20261218-002 SC-07-01 栈目录外按清单名与扩展名分流被拦截|REQ-20261218-002 SC-07-02 本地规则接线块范围与豁免清单在位)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261218-002 SC-07-01 栈目录外按清单名与扩展名分流被拦截
ok 2 - REQ-20261218-002 SC-07-02 本地规则接线块范围与豁免清单在位
````


## 合回后复验

- 2026-12-17T23:20:47.650Z · /Users/adichou/Documents/src/agent-team-board · 0351de321a77ffa93f3c716abb40f36c66156de9 · `npm install` · 通过（退出码 0）

- 2026-12-17T23:20:48.245Z · /Users/adichou/Documents/src/agent-team-board · 0351de321a77ffa93f3c716abb40f36c66156de9 · `node --test --test-name-pattern ^(?:SC-01-01 纯JS项目识别为js|SC-02-01 TS项目命中js与ts且主栈为ts|SC-02-02 Swift项目识别为swift|SC-02-03 混合项目全部命中且主栈为swift|SC-02-04 清单损坏按未声明处理且不抛错|SC-08-01 未识别项目返回空且不抛错)$ scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01-01 纯JS项目识别为js
ok 2 - SC-02-01 TS项目命中js与ts且主栈为ts
ok 3 - SC-02-02 Swift项目识别为swift
ok 4 - SC-02-03 混合项目全部命中且主栈为swift
ok 5 - SC-02-04 清单损坏按未声明处理且不抛错
ok 6 - SC-08-01 未识别项目返回空且不抛错
````

- 2026-12-17T23:20:48.777Z · /Users/adichou/Documents/src/agent-team-board · 0351de321a77ffa93f3c716abb40f36c66156de9 · `node --test --test-name-pattern ^(?:SC-04-01 版本写错时报错并指出文件与实际版本|SC-05-01 / SC-06-02 空登记表加载通过且合规栈目录返回登记语言|SC-05-02 必选方法缺失时报错并指出文件与方法|SC-05-03 目录名不一致与语言重复均报错|SC-05-04 登记表不是数组时报错|SC-06-01 内置登记表存在且为空数组)$ scripts/tests/bin/commands/stack-support-load-req-20261218-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06-01 内置登记表存在且为空数组
ok 2 - SC-05-01 / SC-06-02 空登记表加载通过且合规栈目录返回登记语言
ok 3 - SC-04-01 版本写错时报错并指出文件与实际版本
ok 4 - SC-05-02 必选方法缺失时报错并指出文件与方法
ok 5 - SC-05-03 目录名不一致与语言重复均报错
ok 6 - SC-05-04 登记表不是数组时报错
````

- 2026-12-17T23:20:49.255Z · /Users/adichou/Documents/src/agent-team-board · 0351de321a77ffa93f3c716abb40f36c66156de9 · `node --test --test-name-pattern ^(?:REQ-20261218-002 SC-07-01 栈目录外按清单名与扩展名分流被拦截|REQ-20261218-002 SC-07-02 本地规则接线块范围与豁免清单在位)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261218-002 SC-07-01 栈目录外按清单名与扩展名分流被拦截
ok 2 - REQ-20261218-002 SC-07-02 本地规则接线块范围与豁免清单在位
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-002/1797549544840-3f92b2fb`。
