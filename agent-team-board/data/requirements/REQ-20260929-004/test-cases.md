# 测试用例 — REQ-20260929-004 针对 Apple 系应用，在发布模块中支持内测和上架流程

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| G1a | 上架目标缺省值：未配置项目读取为 `none`（releaseTargetOf 容错读取：配置缺失 / 非法值回退 none） | 高 | 通过 |
| G1b | 设置保存：saveReleaseTarget 按项目写入 `app-store` 并读回；非法值（其他字符串）整体拒绝不改盘 | 高 | 通过 |
| G1c | API 透出：GET /api/build-publish/config 返回 projectReleaseTarget 与 ascConfigured；POST releaseTarget 持久化并回显 | 高 | 通过 |
| G2a | 六步常量：PUBLISH_STEPS_BETA 为六步且 beta 位于 docmerge 之后、release 之前（label「内测」）；publishStepsFor('app-store') 返回六步、publishStepsFor('none') 返回五步 | 高 | 通过 |
| G2b | 零回归：releaseTarget 缺省 / none 时 publishStepsState 第四参任意传 none，输出与既有三参调用完全一致（五步） | 高 | 通过 |
| G2c | beta 门禁：app-store + docmerge 未完成 → beta 锁定（原因含「文档合并」）；文档 committed + docsMerge 落账 → beta 解锁 | 高 | 通过 |
| G2d | release 门禁：app-store + 已合并 + 文档已合并 + 内测未完成 → release 锁定（原因含「内测」）；betaDone（v.beta.completedAt）→ release 解锁 | 高 | 通过 |
| G3a | 内测推送 VALID 全程：runBetaPush 模拟适配器（VALID）→ v.beta 最终 testing、uploadId 落账、simulated 标注；阶段经过 build→upload→wait | 高 | 通过 |
| G3b | INVALID 分支：ASC 处理 INVALID → failed 且错误含 INVALID 与原因，不误报成功；uploadId 保留 | 高 | 通过 |
| G3c | 重试不重复上传：failed 后重跑（queryBetaProcessing 改 VALID）→ upload 调用次数不增加（恢复语义：先查询已有上传） | 高 | 通过 |
| G3d | 凭据未配置：checkCredentials configured=false → failed，提示 ~/.appstoreconnect/config.json，不泄漏内容 | 高 | 通过 |
| G3e | 执行中防重复：pushing 状态时再次 runBetaPush 被拒（active 占用）；completed 后不可再推 | 中 | 通过 |
| G3f | 内测完成：completeBeta 仅 testing 可完成并落 completedAt；done 幂等；idle 状态拒绝 | 高 | 通过 |
| G3g | 中断恢复：pushing / processing 且无内存活动 → recoverBeta 置 failed（服务中断可重试），不自动重跑 | 高 | 通过 |
| G3h | 版本信息同步：syncBetaInfo 成功 → infoSync synced；失败 → failed 带原因；未推送（无 sku）→ 失败指引先推送 | 中 | 通过 |
| G4a | 上架自动化全成功：runStorefront 四项全部 done、simulated 标注、状态刷新（fetchReleaseStatus released → 已上线） | 高 | 通过 |
| G4b | 部分失败与重试：单项失败 → status partial；重试只执行未完成项（适配器成功项调用次数不增加） | 高 | 通过 |
| G5a | 发布检测阻塞分支：target=app-store + fetchReleaseStatus 非 released → precheck「ASC 上架状态」检查项不通过（detail 含当前状态），precheck.ok=false；未做内测（无 sku）→ 检查失败并指引先完成内测 | 高 | 通过 |
| G5b | 发布检测通过分支：target=app-store + released → 检查项通过、precheck.ok=true；plan steps 追加上架状态说明行 | 高 | 通过 |
| G5c | 零回归：target=none（缺省）→ precheck checks 与既有口径一致（无 ASC 上架状态项）、plan steps 无上架说明行 | 高 | 通过 |
| G6a | 前端接线：build.js 步骤标签含 beta「内测」、页签键列表支持服务端六步（renderStepNav 动态键）、存在内测页签渲染（renderBetaPane）与发布页上架区域（storefront 卡片） | 高 | 通过 |
| G6b | 设置界面：app.js 设置页存在「上架目标」分区（App Store / 不涉及 单选 + 保存） | 高 | 通过 |
| G6c | i18n 中英同步：新增界面词条（内测 / 推送到 TestFlight / 内测完成 / 上架目标 / ASC 上架状态等）在 EN 词典登记 | 高 | 通过 |

补充（G4c，随实现并入）：未内测先上架（无 sku）时 runStorefront 明确指引先完成内测 —— 通过。

全量回归：`npm test` 385 个测试文件全部通过（随本条目适配两处既有断言：bug-step-navigation 沙箱补注入步骤键常量；commit-rollback 设置页分区数 4 → 5）。
