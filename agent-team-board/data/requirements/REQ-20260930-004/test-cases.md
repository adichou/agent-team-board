# 测试用例 — REQ-20260930-004 内测任务中要支持重新上传，因为会有可能解决 bug 而出新的构建号版本。

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

测试文件：`scripts/tests/req-20260930-004.test.mjs`（模拟适配器隔离外部系统，沿用
REQ-20260929-004 / REQ-20260930-003 的测试范式）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| G1a | testing 态重新上传全程：testing →（rebuild）pushing(stage=build) → processing → testing；重新走构建上传（push 调用 +1）；新构建号必异于旧值；版本号保持；uploadId 更新 | P0 | 通过 |
| G1b | failed（INVALID）态重新上传：不再死循环查询失效上传——rebuild 重新构建出新构建继续流程到 testing，旧 uploadId 落 buildHistory 留痕 | P0 | 通过 |
| G1c | failed 态双入口分叉：同一 failed 状态下「重试推送」（runBetaPush 缺省）不重复上传（push 次数不变、查询既有上传）、「重新构建上传」（rebuild）push 次数 +1 出新构建 | P0 | 通过 |
| G1d | 构建号必异于旧值：nextBuildNoOf 纯函数——常规返回时间戳秒；与 prevBuild 相同（同秒）时数字 +1 递增直至不同；非数字 prevBuild 也保证不同 | P0 | 通过 |
| G1e | rebuild 构建失败不错位：上传失败 → failed 且 b.build / uploadId 仍为旧构建（不展示未上 ASC 的构建号）、buildHistory 未写；「重试推送」仍查询旧上传 | P0 | 通过 |
| G1f | 并发防重复：rebuild 执行中（适配器挂起）再次 rebuild / push → 抛「执行中，请勿重复触发」；执行完成后可再次发起 | P0 | 通过 |
| G1g | 留痕落账多轮累积：两次 rebuild → buildHistory 两条（各自含上一构建号 / uploadId / replacedAt），当前 build 为最新构建号，旧值不静默丢弃 | P1 | 通过 |
| G1h | 前置校验 assertBetaRebuildable：未推送过（无 build / uploadId）拒绝并指引先推送；已完成（completedAt）拒绝；校验通过不抛错 | P0 | 通过 |
| G1i | 服务重启恢复语义保持：rebuild 中断（pushing 无内存活动）→ recoverBeta 置 failed、uploadId 保留（旧值），重试不重复上传 | P1 | 通过 |
| G2a | betaView.rebuildable：testing / failed（且推送过、未完成）→ true；idle / pushing / processing / done / 未推送过的 failed → false；既有 button 口径不变（testing→complete、failed→push） | P0 | 通过 |
| G2b | betaView.buildHistory 透出：原始记录透传；无记录 → 空数组 | P1 | 通过 |
| G2c | 既有能力对新构建生效：rebuild VALID 后 nextStep.build 为新构建号；What's New 自动同步对新构建触发（updateBetaInfo 收到新 build）；上架自动化 runStorefront 使用最新构建号 | P0 | 通过 |
| G3a | 服务端接线：/api/build/version/beta/rebuild 路由存在——上架目标校验、planVersionOf + assertPlanVersion、assertBetaRebuildable 先行校验、rebuild: true、不接收 body.build、fire-and-forget | P0 | 通过 |
| G3b | 前端装配：data-beta-rebuild 按钮（testing「重新上传新构建」/ failed「重新构建上传」双入口）、二次确认弹窗（新构建号预览 + 影响说明）、构建历史展示、busy 禁用 | P0 | 通过 |
| G3c | i18n 中英同步：新增词条入 EN / EN_DYNAMIC，EN 值不含中文 | P1 | 通过 |
| G4 | 零回归：rebuild 缺省 false 时 runBetaPush 行为与现状完全一致（既有 req-20260929-004 / req-20260930-003 / REQ-20260930-002 / BUG-20260930-002/005/008 用例不回归，npm test 全量验证） | P0 | 通过（npm test 全量 396 文件 0 失败） |
