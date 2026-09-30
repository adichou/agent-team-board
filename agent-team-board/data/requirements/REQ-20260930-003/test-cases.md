# 测试用例 — REQ-20260930-003 内测任务流程收敛：上传后下一步指引、版本号锁定版本计划、What's New 自动取 CHANGELOG 同步

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 测试文件：`scripts/tests/req-20260930-003.test.mjs`（模拟适配器 + 纯函数 + 源码接线断言，
> 与 req-20260929-004 / req-20260930-002 同风格）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| G1a | CHANGELOG 小节解析命中：`## 1.1.0`、`## [1.1.0] - 日期`、`## v1.1.0 标题`、`## 1.0.1 发布模块修复补丁`（标题随行）、`## [1.1.0](compare)` 均取到小节文本，且到下一版本标题截止 | 高 | 通过 |
| G1b | 解析未命中与边界：无该版本 / 文件空 → found:false；`1.1.0` 不误命中 `11.1.0`、`1.1.0-beta.1`、`1.1.01`；小节文本为空视为未命中 | 高 | 通过 |
| G1c | 解析格式变体：`#`/`###` 层级参与切分（更深层子标题保留）；多处命中取首个；尾部链接引用定义行剥离；超 4000 字符截断 | 中 | 通过 |
| G2a | `planVersionOf`：x.y.z 优先，回退计划编号派生（与 publish-plan versionNumber 同链），无版本可取 → null | 高 | 通过 |
| G2b | `assertPlanVersion`：携带不同 version → AtbError 拒改；一致 / 缺省 / 空串放行 | 高 | 通过 |
| G2c | 服务端接线（源断言）：push / info 路由强制取 `planVersionOf` 且过 `assertPlanVersion`；push 不再透传 body.whatsNew；fix-capabilities 自动续跑版本号同取计划值 | 高 | 通过 |
| G3a | What's New 自动同步命中：推送 VALID 后自动触发——`b.whatsNew` = 小节文本；`infoSync.state=synced`、`source` 含「CHANGELOG · <版本号> 小节」；adapter.updateBetaInfo 收到小节文本 | 高 | 通过 |
| G3b | 未命中不写空文本不阻塞：CHANGELOG 无该版本小节 → `infoSync.state=missing`、错误含「未找到 CHANGELOG 对应版本小节」；updateBetaInfo 未被调用；推送仍到 testing | 高 | 通过 |
| G3c | 同步失败可重试：updateBetaInfo 返回失败 → `infoSync.state=failed` 含错误摘要，推送不受影响（testing 保持）；再次 `syncWhatsNewFromChangelog` 成功 → synced | 高 | 通过 |
| G3d | CHANGELOG.md 缺失 → missing 如实提示；未推送（无 sku）→ failed 指引先推送 | 中 | 通过 |
| G3e | `syncBetaInfo` source 参数：synced 落 `infoSync.source`，未传不落字段 | 中 | 通过 |
| G4a | `betaView.nextStep`：processing/testing 且有 build → `{ build, testFlightUrl, ascEntry }`；idle/pushing/failed/done 或无 build → null | 高 | 通过 |
| G4b | 前端装配（源断言）：指引文案与 TestFlight 入口（缺失回退 ASC）；版本号只读展示且无 `#bldBetaVersion` 输入；What's New 状态（synced 来源 / missing / failed 重试）与 `data-beta-info` 重试入口；手填 textarea 移除 | 高 | 通过 |
| G4c | i18n 中英同步：新增文案入 EN / EN_DYNAMIC（◇ 句走动态词典），移除词条不再被引用 | 高 | 通过 |
| G5 | 回归：req-20260929-004（beta 状态机 / 同步 / 上架）与 req-20260930-002 全量不回归（npm test 覆盖） | 高 | 通过（npm test 392 文件 0 失败） |
