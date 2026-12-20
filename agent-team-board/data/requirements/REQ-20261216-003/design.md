# 设计 — REQ-20261216-003 AI 开发和 AI 分析的并发度支持在设置模块中设置。默认是 3，最高是 10，最低是 1

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

两路并发度原先一处写死（分析固定 3）、一处无界面入口（开发只读派发设置旧值），需要统一到任务设置里配置。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：未引入新开源库——本单是既有 Node 看板内的配置项接线，复用现有
task-settings 分区机制与 lite 系测试夹具即可，无合适外部库可复用，自研理由：引用了项目既有分区范式与
信号量并发机制，引入外部库反而增加适配成本。

### 实施记录（2026-12-16 dev-30 开发轮）

**任务设置 `concurrency` 分区**（scripts/lib/task-settings.mjs）：`{ refine, develop }` 各 1～10 整数、
默认 3/3。读取宽松归一（未保存/损坏形态回 3）；保存子键可局部提交（缺省保値），任一路非法整体拒绝
（`concurrency.x 必须是 1～10 的整数`）。缺省形态不回写：只有显式提交或原文文件已有该分区时才随保存落盘
（`f_rawHasConcurrency`），避免无关分区保存把「未保存」升格为「已保存缺省 3/3」、压过旧派发设置回退链。

**分析并发度生效**（scripts/lib/refine-store.mjs）：`i_REFINE_PARALLEL_LIMIT` 常量改为
`i_refineParallelLimit(dataDir)`（读归一后的任务设置，无旧通道、损坏回 3）。领取门闸与 busy/check 提示
「在途已达 N」按生效值；调度提示词的「最多 N 个子代理并行」等 5 处按生效值插值（缺省 3 时输出与旧口径
逐字一致）；CLI（atb.mjs）的 busy/check 展示与用法帮助同步去写死。

**开发并发度生效**（scripts/lib/core-base.mjs `i_devConcurrency`）：生效值链 = 任务设置
`concurrency.develop`（显式保存的 1～10）→ 分区在但 develop 损坏回 3 → 未保存沿用派发设置
`codex.devConcurrency`（校验上限同步放宽到 10，dispatch-store `SETTING_RANGE`）→ 都未设置按 3。
任务设置按原文文件读取（归一读无法区分「已保存 3」与「未保存」，会压过回退链）。所有开发侧消费点
（并发位信号量、并发已满提示、loop check「在途 X/并发度 N」、提示词 N、=1 上报即合回 `deferMerge`）
走同一函数自动生效，机制不变。

**设置页**（scripts/web/app.js + web/actions/app.mjs + i18n.js）：「批量任务设置」区开关下方新增
「并发度」配置块，两个数字输入（aria-label「AI 分析并发度 / AI 开发并发度」，min=1 max=10 step=1，
按设置回显、缺省 3）+ 说明文字，与既有开关共用「保存」按钮与就近状态文字；保存一起提交
`refine.autoPlanAfterDone` + `concurrency` 分区，非法值服务端 400、就近提示原因、已填值保留。
新增界面词条中英文同步（含动态词条「并行槽位：同时在途上限 ◇…」，原静态「上限 3」词条退役）。

**分析面板展示**（SC-08）：`/api/refine/current` 随响应下发生效值 `refineConcurrency`，任务页
「在途子代理 X/Y」分母与悬停说明按生效值，不再用前端写死常量（`REFINE_PARALLEL_LIMIT` 导出移除）。

**串行拒绝说明**（scripts/lib/batch.mjs）：并发度=1 时第二个领取的 busy 说明在既有
「当前执行未收尾：…」句内补「，实施互斥占用中」——护栏用例断言的「当前执行未收尾」前缀不变，
SC-10 要求拒绝说明指明占用得以满足。

**验证记录**：`npm run lint` 通过（0 错 0 警）。本单关联用例：SC-03～SC-10 共 8 例全部通过
（设置契约 3 例、分析门闸 2 例、展示 1 例、开发门闸与串行合回 2 例）；护栏复跑通过
dev-loop-concurrency-req-20261212-001（3 例）、settings / scheduled-release / test-runner /
litenvi-mode（21 例）、confirm-cancel-return-planned（串行消息护栏）、refine-loop-reset（「在途已达 3」缺省护栏）。
**SC-01 / SC-02 未通过，已交回分析**：两例的 `count()` 为瞬时断言，落在设置页既有两阶段渲染的
「正在加载任务设置」骨架期（REQ-20260909-001：骨架先渲染、防未加载完成覆盖配置），输入框要等就绪
重绘才出现——任何实现下该断言时 count 恒为 0（隔离 5 连跑稳定红灯；实现就绪后探针确认约 1.5s 后
输入框在位、无页面错误）。断言缺 auto-wait，属用例写法问题，建议比照 settings.test.mjs 的
`expect(...).toBeVisible()` 等待口径修订。

**风险与边界**：codex 后台自动派发执行器维持串行（UC-01 不做）；旧派发设置值兼容为护栏行为
（UC-02，回退链保留、既有用例守护）；跨项目服务级并发不在范围（UC-03）。

## 风险与边界

## 分析修订记录（2026-12-16 refine-10 交回分析续跑轮）

SC-01 / SC-02 交回分析处理完毕：两例的存在性前置断言由 `count()` 瞬时读改为 `toHaveCount(1)`
等待断言（理由与依据见 test-cases.md 影响说明首条），断言意图、登记块与实现均未改动。
复跑核验：本单关联用例 SC-01～SC-10 全绿（修订文件隔离连跑 5 次稳定通过）；`npm run lint`
0 错 0 警；护栏 7 个文件 52 例全过（dev-loop-concurrency、settings、scheduled-release、
test-runner-selection、litenvi-mode-settings、confirm-cancel-return-planned、refine-loop-reset）。
实现维持 dev 轮停放现场，无需改动。

## 续跑核验记录（2026-12-16 dev-33 复工轮）

本轮承接 refine-10 修订后的停放现场，实现零改动，只做复工核验：`npm run lint` 通过（0 错 0 警）；
本单关联用例 SC-01～SC-10 在 4 个测试文件中全部通过；修订过的设置页用例文件隔离连跑 3 次稳定通过，
并与相邻同族 settings.test.mjs 并行跑一次通过（20 例）；护栏复跑 dev-loop-concurrency-req-20261212-001
（开发侧缺省 3/3 回退链）与 refine-loop-reset-bug-20261204-002（分析侧缺省门闸）共 6 例全过。
结果与引源要点：无新问题、无引入来源变更。
