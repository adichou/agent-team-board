# 设计 — REQ-20261221-002 atb 每次 serve 命令增加打印当前版本

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

`atb serve` 执行完只输出服务地址、项目、PID、日志路径，用户想知道「现在跑起来的看板是哪个版本」只能开页面或手动请求 `/api/health`；复用旧实例时尤其看不到那个常驻实例的版本。

## 方案

（技术选型、接口设计、影响面）

不引入新依赖（开源选型评估：纯内部输出改动，无合适也无必要引入外部库，未使用开源库故不建 licenses.md）。改动只在 `scripts/atb.mjs` 的 `f_serveCmd`，两个成功出口各追加一行「  版本：<值>」（缩进与「  项目：」等既有行一致）：

- **冷启动出口**（含「版本过旧自动重启成功」走到的同一出口，SPEC-01）：版本取 `scripts/lib/build-consistency.mjs` 的 `i_executingBuildIdentity().version`——即本次启动构建自身 package.json 顶层 version，与 `/api/health` 下发的 version 同源同口径（BUG-20261218-013 既有公开导出，仅导入复用，不新增公共接口）；读不到（清单缺失/损坏）为 null，按「未知」占位，不因版本行阻断或新增失败。
- **复用出口**（SPEC-02 / SPEC-03）：版本取探活已解析的运行实例健康载荷 `info.version`——打印的是正在运行的看板版本，不是本次命令所在构建的版本；载荷没有 version 字段（旧实例）或取不到时按「未知」占位，复用行为与既有提示完全不变。

失败退出路径（异端口报错、健康检查未通过、启动轮询耗尽、无法自动重启）与 `atb serve --help` 不加版本行（README 异常流程节范围决策）。

## 风险与边界

- 影响面只有 serve 两个成功出口的 stdout 追加一行，既有 serve 输出行与文案不动；既有用例对 serve 输出的断言均为「包含」型，无全等断言，不受影响（test-cases.md 用例影响节核查结论）。
- `i_executingBuildIdentity` 全进程惰性缓存一次，冷启动出口每次 serve 进程各算一次，无性能顾虑；git 身份取不到时只影响 commit/dirty 字段，version 来自 package.json 直读，不受 git 可用性影响。
- 工作区（worktree）布局下既有 serve 同族用例的「安装形态源码根」装配软链仓库本地 `node_modules` 不存在（依赖在存放根共享链接），该批用例在本工作区环境性失败且基线同样失败、主仓 dev 全绿——与本单无关，详见 test-report.md「已验证 / 未验证」区分。
