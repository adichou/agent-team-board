# 设计 — BUG-20261220-015 版本检查需求要保证清单对比中变更的项都要检查到

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261215-004（已经 `atb list` 核验真实存在，状态 done）。该需求的 SPEC-13 定义了发布检查需求说明正文的留痕要素，但正文只写了静态文档清单，没有把清单对比的变更项纳入检查范围。

## 根因分析

发布检查需求的说明正文由 `scripts/lib/release-stability.mjs` 的 `f_checkRequirementText` 生成。该函数只接收版本号 / 第几次 / 依据条目等参数，输出「### 一、把版本号写入 dev 并提交」「### 二、逐份核对发布文档是否需要优化」「### 三、处理结论留痕」三节，其中「二」列的是固定的发布文档名清单（README / GUIDE / CHANGELOG / FEATURES / AGENTS / DESIGN 及语言变体、LICENSE）。

调用链与同源数据：

- `i_evaluateVersionStability` → `f_createCheckRequirement(dataDir, root, v, seq, ctx)` → `f_checkRequirementText(...)`。`dataDir` 与 `root` 在调用链上都有，但没传给正文生成，也没消费清单对比数据。
- 清单对比数据在 `scripts/lib/release-inspect.mjs`：`i_releaseDiffOfVersion(dataDir, root, id)` 经 `i_releaseAnchorsOf` 解析比较锚点（未发布版本 live：目标分支 vs dev；已发布版本按发布锚点还原），`f_releaseDiff` 按 `package.json` 等清单现读现判的规则把变更分为 config / api / docs 三组，每组行 `{ path, status(A/M/D) }`，密钥路径与看板条目数据目录已排除。
- 也就是说，「这一版改了哪些要随包发布的文件」在创建检查需求的那一刻是可得的，但正文生成完全没有接入，AI 执行检查时无从知道变更项，路径可达性（bin / exports 指向的文件是否存在）与描述准确性（文档与实际行为是否一致）自然不会被核对。

上下文调用链核查（步骤四）：`f_checkRequirementText` 只有 `f_createCheckRequirement` 一个调用点，无其他使用点受影响；清单对比页（`i_releaseDiffOfVersion`）与变更分析提示词（`i_releaseDiffPrompt`）已各自消费同源数据，行为不变，不需要改动。

## 方案

改动集中在 `scripts/lib/release-stability.mjs`，复用既有同源数据，不引入新依赖、不改界面：

1. `f_createCheckRequirement` 在生成正文前调 `i_releaseDiffOfVersion(dataDir, root, v.id)` 取三组变更（该函数已导出，release-inspect 不反向依赖 release-stability，无循环导入）。
2. `f_checkRequirementText` 增加参数接收三组变更，在「### 二、逐份核对发布文档是否需要优化」之前（或之内）新增一节「本次发布变更清单（清单对比）」：
   - 按配置变更 / 公开接口变更 / 产品文档变更三组逐行列出 `- <状态> <路径>`（状态用「新增 / 修改 / 删除」文案，与清单对比页一致）；
   - 对每个变更项写明检查要求：公开接口与配置变更核路径可达性（文件真实存在、声明入口可达），产品文档变更核描述准确性（与这一版实际行为一致）；
   - 检查结论写进本需求 test-report.md（沿用既有「### 三、处理结论留痕」的要求，补一句按变更项逐项留痕）。
3. 异常与空态如实表述（EXPECT-03）：三组均空时写「三类均无变更，按既有清单复查」；`i_releaseDiffOfVersion` 对锚点无法还原的场景返回带提示的空分组，正文照搬该提示口径，不放空清单误导。

**开源选型（REQ-20260909-015）**：本单为既有自研逻辑的数据接入（把清单对比结果并入正文模板），无需引入开源库——无合适库的原因：这是看板自身正文生成模板与内部数据源的接线，不属于可用通用库解决的问题。

## 风险与边界

- 说明正文的既有静态文档清单节保留不变（BUG-20261219-002 的许可证单一正文指引等既有留痕要素不丢），只新增变更清单内容；既有断言「说明应保留文档清单（含 CHANGELOG）」「LICENSE 缺省按 MIT 准备」的用例不应受影响。
- 清单对比的识别规则、锚点解析、排除规则（密钥路径、agent-team-board/data）全部复用，不在本单改动；本单只消费 `i_releaseDiffOfVersion` 的返回。
- 创建检查需求的路径在高频判定链上（稳定性重判、读取兜底自愈），`i_releaseDiffOfVersion` 内部有 git 命令（diff + 两次 ls-tree），仅在「从不稳定变为稳定需要创建检查需求」时执行一次，不在每次重判上增加开销。
- 已发布版本不再判定稳定性，检查需求只对未发布版本创建，因此实际只会命中 live 口径；锚点还原分支主要作为防御性如实表述保留。
