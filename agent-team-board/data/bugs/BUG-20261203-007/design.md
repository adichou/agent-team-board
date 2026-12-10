# 设计 — BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261201-005（提交 3d417870，已用 `atb list` 核验该需求存在且为 done）

## 根因分析

点击「重试推送」后，页面确实发出了 `POST /api/build/version/beta/push`，但服务端立刻报错
「DEFAULT_APP_REPO is not defined」，所以任务停在 failed，模拟 ASC 一次查询都没收到。

原因是 REQ-20261201-005 删除发布模块时，把仍要保留的内测代码从 `scripts/lib/release-apple.mjs`
拆到了新文件 `scripts/lib/beta-apple.mjs`。拆分时 `i_createRealAdapter`（真实 Apple 适配器的工厂）
被搬了过去，但它默认参数里引用的两个常量、以及它和签名函数用到的两个文件私有函数没跟着搬：

- 常量 `DEFAULT_APP_REPO`（应用信息仓库的默认路径）与 `ASC_CONFIG_PATH`（ASC 凭据文件路径）；
- `f_runTool`（跑 xcodebuild 等外部命令）与 `f_derToJwsRaw`（把 EC 签名转成 JWT 需要的 64 字节格式）。

模块顶层没有执行到这些名字，所以 import 不报错、lint 也不报（项目 lint 未开未定义变量检查），
只在真正发起内测推送时才在运行期炸掉。这与 BUG-20261202-031 是同一类问题（那次是
server.mjs 里悬空的 `i_ReleaseConflictError`），只是悬空位置不同。

## 方案

按拆分前的原样，在 `scripts/lib/beta-apple.mjs` 补回上述两个常量和两个私有函数，不改任何行为。
四个名字原本都在同一个文件里，补回后与拆分前逐字一致（函数体直接取自提交 3d417870 之前的
release-apple.mjs）。

未引入开源库：只是把本仓库自己漏搬的代码放回去，无选型需要。

补充说明：`DEFAULT_APP_REPO` 原值就是写死的本机路径 `/Users/adichou/Documents/src/app-info-repo`，
本次只恢复原行为，不改成可配置——那属于另一项改进，不在本 Bug 范围。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 只动了 `scripts/lib/beta-apple.mjs` 一个文件，纯补回，既有行为断言全部保留，未改任何用例。
- 没有新增用例：`build-beta-boundary.test.mjs` 现有 25 条用例已经完整覆盖这条链路，修复前全部失败、修复后全部通过。
- 12 月 3 日全量日志里还有其他失败（设置页、批量调度、测试报告等），与本单无关，原因是别处的，
  本单未处理，需另行登记。本单只负责内测推送这条链路。
- 用例文档：本单是 Bug，只有 README 与设计文档，没有单独的用例文档，也没有带编号的规格清单，
  所以没有需要登记的新增用例引用。
