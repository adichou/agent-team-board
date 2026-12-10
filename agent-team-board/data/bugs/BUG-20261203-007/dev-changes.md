## 概览

- 关联提交：5 条（其中纯报告留痕 2 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 8a42f37 doc: 创建条目 BUG-20261203-007
  - `agent-team-board/data/bugs/BUG-20261203-007/README.md`（新增文件）：行 +22 −0
    - + # BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态
    - + 
    - + - 状态：submitted（待人工接受）
    - + - 归属：独立 Bug（引入来源见 design.md）
    - + - 创建：2026-12-03T07:26:56.614Z
    - + 
    - + ## 现象
    - + 
    - + ## 问题现象
    - + 12 月 3 日在 dev 运行 npm test，lint 通过，build-beta-boundary.test.mjs 的多条用例失败。SC-BUILD-BETA-03 重试已有上传后仍显示失败和签名能力缺口，未进入「等待 ASC 处理」。模拟 ASC 返回 VALID 的用例也停在 failed，未达 testing。BUG-20261202-031 记录这组失败早于该单引入提交，并明确排除在该单范围外。
    - + 
    - + ## 复现步骤
    - + 运行 node --test scripts/tests/ui/build/build-beta-boundary.test.mjs，关注 SC-BUILD-BETA-03 与模拟 ASC 返回 VALID 的用例。核对点击重试后的任务状态和请求账本，定位从点击到 ASC 查询之间的第一处失败。全量复现日志在 /tmp/atb-full-dec03.log。
    - + 
    - + ## 预期行为
    - + 测试按已有规格进入处理状态并发起模拟 ASC 查询，按返回结果推进任务。修复导致共用流程失败的问题，保留已有行为断言。复验同文件及关联内测测试，并把其他条目尚未实现的行为与这次回归分别记录。
    - + 
    - + ## 复现步骤
    - + 
    - + 1.
    - + 
    - + ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261203-007/design.md`（新增文件）：行 +25 −0
    - + # 设计 — BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态
    - + 
    - + > 由 Agent 在 /dev 开发前补充，人可随时批注。
    - + 
    - + ## 引入来源（源单）
    - + 
    - + 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - + 
    - + - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - + - 引入来源：未定位（排查过程：…）
    - + - （登记时暂空：尚未排查）
    - + 
    - + ## 根因分析
    - + 
    - + ## 方案
    - + 
    - + **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - + （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - + 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - + MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - + 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - + 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - + 未使用开源库的条目不创建该文件。
    - + 
    - + ## 风险与边界
- e3b4a74 doc: 全量测试中 ASC 内测流程未进入处理状态 BUG-20261203-007
  - `agent-team-board/data/bugs/BUG-20261203-007/design.md`（修改文件）：行 +33 −3
    - + - 引入来源：REQ-20261201-005（提交 3d417870，已用 `atb list` 核验该需求存在且为 done）
    - + 点击「重试推送」后，页面确实发出了 `POST /api/build/version/beta/push`，但服务端立刻报错
    - + 「DEFAULT_APP_REPO is not defined」，所以任务停在 failed，模拟 ASC 一次查询都没收到。
    - + 
    - + 原因是 REQ-20261201-005 删除发布模块时，把仍要保留的内测代码从 `scripts/lib/release-apple.mjs`
    - + 拆到了新文件 `scripts/lib/beta-apple.mjs`。拆分时 `i_createRealAdapter`（真实 Apple 适配器的工厂）
    - + 被搬了过去，但它默认参数里引用的两个常量、以及它和签名函数用到的两个文件私有函数没跟着搬：
    - + 
    - + - 常量 `DEFAULT_APP_REPO`（应用信息仓库的默认路径）与 `ASC_CONFIG_PATH`（ASC 凭据文件路径）；
    - + - `f_runTool`（跑 xcodebuild 等外部命令）与 `f_derToJwsRaw`（把 EC 签名转成 JWT 需要的 64 字节格式）。
    - + 
    - + 模块顶层没有执行到这些名字，所以 import 不报错、lint 也不报（项目 lint 未开未定义变量检查），
    - + 只在真正发起内测推送时才在运行期炸掉。这与 BUG-20261202-031 是同一类问题（那次是
    - + server.mjs 里悬空的 `i_ReleaseConflictError`），只是悬空位置不同。
    - + 
    - + 按拆分前的原样，在 `scripts/lib/beta-apple.mjs` 补回上述两个常量和两个私有函数，不改任何行为。
    - + 四个名字原本都在同一个文件里，补回后与拆分前逐字一致（函数体直接取自提交 3d417870 之前的
    - + release-apple.mjs）。
    - + 
    - + 未引入开源库：只是把本仓库自己漏搬的代码放回去，无选型需要。
    - + 
    - + 补充说明：`DEFAULT_APP_REPO` 原值就是写死的本机路径 `/Users/adichou/Documents/src/app-info-repo`，
    - + 本次只恢复原行为，不改成可配置——那属于另一项改进，不在本 Bug 范围。
    - + 
    - + ## 方案
    - + 
    - + 
    - + - 只动了 `scripts/lib/beta-apple.mjs` 一个文件，纯补回，既有行为断言全部保留，未改任何用例。
    - + - 没有新增用例：`build-beta-boundary.test.mjs` 现有 25 条用例已经完整覆盖这条链路，修复前全部失败、修复后全部通过。
    - + - 12 月 3 日全量日志里还有其他失败（设置页、批量调度、测试报告等），与本单无关，原因是别处的，
    - +   本单未处理，需另行登记。本单只负责内测推送这条链路。
    - + - 用例文档：本单是 Bug，只有 README 与设计文档，没有单独的用例文档，也没有带编号的规格清单，
    - +   所以没有需要登记的新增用例引用。
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261203-007","commits":3,"excluded":2,"unreadable":[],"timeline":[{"short":"8a42f37","subject":"doc: 创建条目 BUG-20261203-007","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-007/README.md","status":"A","lines":{"added":["# BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态","","- 状态：submitted（待人工接受）","- 归属：独立 Bug（引入来源见 design.md）","- 创建：2026-12-03T07:26:56.614Z","","## 现象","","## 问题现象","12 月 3 日在 dev 运行 npm test，lint 通过，build-beta-boundary.test.mjs 的多条用例失败。SC-BUILD-BETA-03 重试已有上传后仍显示失败和签名能力缺口，未进入「等待 ASC 处理」。模拟 ASC 返回 VALID 的用例也停在 failed，未达 testing。BUG-20261202-031 记录这组失败早于该单引入提交，并明确排除在该单范围外。","","## 复现步骤","运行 node --test scripts/tests/ui/build/build-beta-boundary.test.mjs，关注 SC-BUILD-BETA-03 与模拟 ASC 返回 VALID 的用例。核对点击重试后的任务状态和请求账本，定位从点击到 ASC 查询之间的第一处失败。全量复现日志在 /tmp/atb-full-dec03.log。","","## 预期行为","测试按已有规格进入处理状态并发起模拟 ASC 查询，按返回结果推进任务。修复导致共用流程失败的问题，保留已有行为断言。复验同文件及关联内测测试，并把其他条目尚未实现的行为与这次回归分别记录。","","## 复现步骤","","1.","","## 期望行为"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态"},{"k":"add","t":""},{"k":"add","t":"- 状态：submitted（待人工接受）"},{"k":"add","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 创建：2026-12-03T07:26:56.614Z"},{"k":"add","t":""},{"k":"add","t":"## 现象"},{"k":"add","t":""},{"k":"add","t":"## 问题现象"},{"k":"add","t":"12 月 3 日在 dev 运行 npm test，lint 通过，build-beta-boundary.test.mjs 的多条用例失败。SC-BUILD-BETA-03 重试已有上传后仍显示失败和签名能力缺口，未进入「等待 ASC 处理」。模拟 ASC 返回 VALID 的用例也停在 failed，未达 testing。BUG-20261202-031 记录这组失败早于该单引入提交，并明确排除在该单范围外。"},{"k":"add","t":""},{"k":"add","t":"## 复现步骤"},{"k":"add","t":"运行 node --test scripts/tests/ui/build/build-beta-boundary.test.mjs，关注 SC-BUILD-BETA-03 与模拟 ASC 返回 VALID 的用例。核对点击重试后的任务状态和请求账本，定位从点击到 ASC 查询之间的第一处失败。全量复现日志在 /tmp/atb-full-dec03.log。"},{"k":"add","t":""},{"k":"add","t":"## 预期行为"},{"k":"add","t":"测试按已有规格进入处理状态并发起模拟 ASC 查询，按返回结果推进任务。修复导致共用流程失败的问题，保留已有行为断言。复验同文件及关联内测测试，并把其他条目尚未实现的行为与这次回归分别记录。"},{"k":"add","t":""},{"k":"add","t":"## 复现步骤"},{"k":"add","t":""},{"k":"add","t":"1."},{"k":"add","t":""},{"k":"add","t":"## 期望行为"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261203-007/design.md","status":"A","lines":{"added":["# 设计 — BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态","","> 由 Agent 在 /dev 开发前补充，人可随时批注。","","## 引入来源（源单）","","本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","## 根因分析","","## 方案","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。","","## 风险与边界"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 设计 — BUG-20261203-007 全量测试中 ASC 内测流程未进入处理状态"},{"k":"add","t":""},{"k":"add","t":"> 由 Agent 在 /dev 开发前补充，人可随时批注。"},{"k":"add","t":""},{"k":"add","t":"## 引入来源（源单）"},{"k":"add","t":""},{"k":"add","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":""},{"k":"add","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"add","t":"- 引入来源：未定位（排查过程：…）"},{"k":"add","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":""},{"k":"add","t":"## 根因分析"},{"k":"add","t":""},{"k":"add","t":"## 方案"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"add","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"add","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"add","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"add","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"add","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"add","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":""},{"k":"add","t":"## 风险与边界"}]}]}}],"entryFields":[]},{"short":"e3b4a74","subject":"doc: 全量测试中 ASC 内测流程未进入处理状态 BUG-20261203-007","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-007/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261201-005（提交 3d417870，已用 \u0060atb list\u0060 核验该需求存在且为 done）","点击「重试推送」后，页面确实发出了 \u0060POST /api/build/version/beta/push\u0060，但服务端立刻报错","「DEFAULT_APP_REPO is not defined」，所以任务停在 failed，模拟 ASC 一次查询都没收到。","","原因是 REQ-20261201-005 删除发布模块时，把仍要保留的内测代码从 \u0060scripts/lib/release-apple.mjs\u0060","拆到了新文件 \u0060scripts/lib/beta-apple.mjs\u0060。拆分时 \u0060i_createRealAdapter\u0060（真实 Apple 适配器的工厂）","被搬了过去，但它默认参数里引用的两个常量、以及它和签名函数用到的两个文件私有函数没跟着搬：","","- 常量 \u0060DEFAULT_APP_REPO\u0060（应用信息仓库的默认路径）与 \u0060ASC_CONFIG_PATH\u0060（ASC 凭据文件路径）；","- \u0060f_runTool\u0060（跑 xcodebuild 等外部命令）与 \u0060f_derToJwsRaw\u0060（把 EC 签名转成 JWT 需要的 64 字节格式）。","","模块顶层没有执行到这些名字，所以 import 不报错、lint 也不报（项目 lint 未开未定义变量检查），","只在真正发起内测推送时才在运行期炸掉。这与 BUG-20261202-031 是同一类问题（那次是","server.mjs 里悬空的 \u0060i_ReleaseConflictError\u0060），只是悬空位置不同。","","按拆分前的原样，在 \u0060scripts/lib/beta-apple.mjs\u0060 补回上述两个常量和两个私有函数，不改任何行为。","四个名字原本都在同一个文件里，补回后与拆分前逐字一致（函数体直接取自提交 3d417870 之前的","release-apple.mjs）。","","未引入开源库：只是把本仓库自己漏搬的代码放回去，无选型需要。","","补充说明：\u0060DEFAULT_APP_REPO\u0060 原值就是写死的本机路径 \u0060/Users/adichou/Documents/src/app-info-repo\u0060，","本次只恢复原行为，不改成可配置——那属于另一项改进，不在本 Bug 范围。","","## 方案","","","- 只动了 \u0060scripts/lib/beta-apple.mjs\u0060 一个文件，纯补回，既有行为断言全部保留，未改任何用例。","- 没有新增用例：\u0060build-beta-boundary.test.mjs\u0060 现有 25 条用例已经完整覆盖这条链路，修复前全部失败、修复后全部通过。","- 12 月 3 日全量日志里还有其他失败（设置页、批量调度、测试报告等），与本单无关，原因是别处的，","  本单未处理，需另行登记。本单只负责内测推送这条链路。","- 用例文档：本单是 Bug，只有 README 与设计文档，没有单独的用例文档，也没有带编号的规格清单，","  所以没有需要登记的新增用例引用。"],"removed":["- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"- 引入来源：REQ-20261201-005（提交 3d417870，已用 \u0060atb list\u0060 核验该需求存在且为 done）"},{"k":"ctx","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"点击「重试推送」后，页面确实发出了 \u0060POST /api/build/version/beta/push\u0060，但服务端立刻报错"},{"k":"add","t":"「DEFAULT_APP_REPO is not defined」，所以任务停在 failed，模拟 ASC 一次查询都没收到。"},{"k":"add","t":""},{"k":"add","t":"原因是 REQ-20261201-005 删除发布模块时，把仍要保留的内测代码从 \u0060scripts/lib/release-apple.mjs\u0060"},{"k":"add","t":"拆到了新文件 \u0060scripts/lib/beta-apple.mjs\u0060。拆分时 \u0060i_createRealAdapter\u0060（真实 Apple 适配器的工厂）"},{"k":"add","t":"被搬了过去，但它默认参数里引用的两个常量、以及它和签名函数用到的两个文件私有函数没跟着搬："},{"k":"add","t":""},{"k":"add","t":"- 常量 \u0060DEFAULT_APP_REPO\u0060（应用信息仓库的默认路径）与 \u0060ASC_CONFIG_PATH\u0060（ASC 凭据文件路径）；"},{"k":"add","t":"- \u0060f_runTool\u0060（跑 xcodebuild 等外部命令）与 \u0060f_derToJwsRaw\u0060（把 EC 签名转成 JWT 需要的 64 字节格式）。"},{"k":"add","t":""},{"k":"add","t":"模块顶层没有执行到这些名字，所以 import 不报错、lint 也不报（项目 lint 未开未定义变量检查），"},{"k":"add","t":"只在真正发起内测推送时才在运行期炸掉。这与 BUG-20261202-031 是同一类问题（那次是"},{"k":"add","t":"server.mjs 里悬空的 \u0060i_ReleaseConflictError\u0060），只是悬空位置不同。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"add","t":"按拆分前的原样，在 \u0060scripts/lib/beta-apple.mjs\u0060 补回上述两个常量和两个私有函数，不改任何行为。"},{"k":"add","t":"四个名字原本都在同一个文件里，补回后与拆分前逐字一致（函数体直接取自提交 3d417870 之前的"},{"k":"add","t":"release-apple.mjs）。"},{"k":"add","t":""},{"k":"add","t":"未引入开源库：只是把本仓库自己漏搬的代码放回去，无选型需要。"},{"k":"add","t":""},{"k":"add","t":"补充说明：\u0060DEFAULT_APP_REPO\u0060 原值就是写死的本机路径 \u0060/Users/adichou/Documents/src/app-info-repo\u0060，"},{"k":"add","t":"本次只恢复原行为，不改成可配置——那属于另一项改进，不在本 Bug 范围。"},{"k":"add","t":""},{"k":"add","t":"## 方案"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："}]},{"start":23,"rows":[{"k":"ctx","t":"未使用开源库的条目不创建该文件。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 只动了 \u0060scripts/lib/beta-apple.mjs\u0060 一个文件，纯补回，既有行为断言全部保留，未改任何用例。"},{"k":"add","t":"- 没有新增用例：\u0060build-beta-boundary.test.mjs\u0060 现有 25 条用例已经完整覆盖这条链路，修复前全部失败、修复后全部通过。"},{"k":"add","t":"- 12 月 3 日全量日志里还有其他失败（设置页、批量调度、测试报告等），与本单无关，原因是别处的，"},{"k":"add","t":"  本单未处理，需另行登记。本单只负责内测推送这条链路。"},{"k":"add","t":"- 用例文档：本单是 Bug，只有 README 与设计文档，没有单独的用例文档，也没有带编号的规格清单，"},{"k":"add","t":"  所以没有需要登记的新增用例引用。"}]}]}}],"entryFields":[]},{"short":"9b3d496","subject":"fix: 全量测试中 ASC 内测流程未进入处理状态 BUG-20261203-007","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-007/design.md","status":"A"},{"path":"agent-team-board/data/bugs/BUG-20261203-007/README.md","status":"A"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":null,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
