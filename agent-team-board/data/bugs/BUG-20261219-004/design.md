# 设计 — BUG-20261219-004 设置页已识别 NPM 但发布仍要求手动保存上架目标

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261210-009（经 `atb list` 核验真实存在：「设置模块的上架目标增加 NPM」）
- 归因说明：REQ-20261210-009 给设置页带来「package.json 的 npm 发布配置有效即锁定显示 NPM」的前端覆盖口径（displayTargetOf 按 npmPublishConfigured 覆盖存储映射展示），但没有把发布执行第⑬步的目标判定一并对齐——发布仍只读手工保存的 releaseTargets 映射（REQ-20260929-004 引入的按项目映射，缺省 none）。两条口径自此分叉：未保存目标的项目设置页显示 NPM 锁定，发布却按「未配置上架目标」跳过上传。REQ-20260929-004 的存量映射机制本身不是缺陷，缺的是 REQ-20261210-009 引入 npm 目标时对发布侧消费点的同步对齐。

## 根因分析

「上架目标」这个对象在系统里有两条独立的读取通道，两条通道的判定来源不同：

1. **设置页查询通道**（scripts/web/actions/settings.mjs ← GET /api/build-publish/config）：
   - 接口响应同时带 projectReleaseTarget（i_releaseTargetOf，读 releaseTargets 映射，缺省 none）与 npmPublishConfigured（i_npmPublishConfigOf，读项目根 package.json 的 name + publishConfig.registry）。
   - 前端 displayTargetOf(r, npmConfigured) 在 npmPublishConfigured === true 时恒显示 npm 并锁定其他选项（REQ-20261210-009 口径），存储映射只在未配置时回显。
2. **发布执行通道**（scripts/lib/build-publish.mjs 第⑬步 f_publishStep）：
   - f_resolveTargetOf(root, null) → i_releaseTargetOf(i_readConfig(), basename(root))：只读 releaseTargets 映射，缺省 none。
   - target !== 'npm' 时直接 f_stepSkipped，跳过说明「未配置上架目标（npm / App Store），跳过发布」（存量映射为 app-store 时跳过说明为 App Store 分支文案）。

事故形态即通道 2 的缺省分支：npm 配置有效（通道 1 显示锁定 NPM）但映射无项目键（通道 2 判 none）→ 第⑬步跳过 → 运行成功但 npm 上没有包。上下文调用链反查（同一 i_releaseTargetOf 的全部使用点）：build-publish-api 的 GET / POST config 响应（设置页与前端显示数据源）、build-publish 的 f_publishStep（第⑬步）、server.mjs 的 betaTargetOf（内测推送闸门，仅 App Store 目标有意义）与 publish-plan（版本计划页签五步/六步展示）。其中前两处是本单行为分叉点；后两处只服务 App Store 存量目标形态，npm 与 none 在那里的行为本就一致，本单不动（见 README 预期行为范围与 test-cases.md 未覆盖范围）。

## 方案

行为合同（实现细节由开发轮定）：

- 引入「有效上架目标」的统一解析：npm 发布配置有效（i_npmPublishConfigOf().configured === true）时有效目标为 npm，否则回落存量 releaseTargets 映射与缺省 none——与设置页前端既有显示口径（displayTargetOf）完全一致。
- 设置页查询接口（GET /api/build-publish/config）返回的 projectReleaseTarget 改按有效目标口径取值；npmPublishConfigured 字段照旧透出。POST 响应不在本单范围（前端锁定态本就不允许改选，保存行为不变）。
- 发布执行第⑬步 f_publishStep 改用同一有效目标解析：有效目标为 npm 且 run.npm.registry 就绪时进入上传，未保存映射不再跳过；未配置 npm 的项目按存量映射与缺省行为（跳过口径不变，EXPECT-03）。
- 查询与发布全程不写 releaseTargets 映射、不调用保存接口——持久化映射的写入仍只来自设置页显式保存。
- 界面不变：前端 displayTargetOf 的覆盖口径与服务端新口径一致，无需改动（不涉及界面改动，README「界面设计」节已声明）。

**开源选型（REQ-20260909-015）**：本单是既有自研模块内部的判定口径对齐，不引入任何外部库、无需新增依赖（无合适开源库可言——不是能力缺口而是两处自有逻辑不一致），不创建 licenses.md。

## 风险与边界

- **行为变化面**：只有「npm 配置有效」的项目的发布第⑬步与查询返回值变化（从跳过 / none 变为上传 / npm）；未配置 npm 的项目两条通道行为完全不变（EXPECT-03，既有用例承接回归）。存量映射为 app-store 且 npm 配置有效的项目从「按 App Store 跳过」变为「npm 上传」——这是 EXPECT-04 场景②的对齐结果，与设置页锁定显示一致。
- **版本计划页签与内测闸门不在本单范围**：server.mjs 的 betaTargetOf 与 publish-plan 仍读存量映射。npm 配置有效但存量映射为 app-store 的项目，版本计划页签仍可能展示 App Store 六步流程（含内测推送入口）——该形态属于存量错误数据 + 另一入口，对齐它属于行为扩大，见 test-cases.md 未覆盖范围 UC-01，建议人工后续评估是否另立单核对。
- **幂等与重试**：发布重试沿用既有口径（已成功 / 已跳过的步骤不重做）；本单只改第⑬步的目标判定，不触碰重试、对账、两步验证与凭证失效分支。
- **红绿基线**：分析轮登记 3 例红灯（SC-01～SC-03，见 test-cases.md）；实现后应全部转绿，未配置项目的既有回归由 release-run-steps-req-20261215-004、settings-release-target-npm-req-20261210-009 等既有用例承接。
