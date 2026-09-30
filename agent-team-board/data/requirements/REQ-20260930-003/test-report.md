# 测试报告 — REQ-20260930-003 内测任务流程收敛：上传后下一步指引、版本号锁定版本计划、What's New 自动取 CHANGELOG 同步

- 时间：2026-09-30T07:43:49.898Z
- 执行者：zcode-batch-098-1
- 测试框架：node:assert + 自研用例 runner
- 覆盖率：14%

## 总结

内测流程收敛三件套：1) betaView 新增 nextStep（processing/testing 透出构建号与 TestFlight/ASC 入口，done 隐藏），前端渲染下一步指引块；2) 版本号锁定版本计划——planVersionOf/assertPlanVersion 导出，push/info 路由服务端强制取计划值并拒绝外部不同 version，界面版本号/构建号只读展示（移除 #bldBetaVersion/#bldBetaWhatsNew 输入与 betaForm 草稿）；3) What's New 自动取 CHANGELOG——parseChangelogSection 纯函数（1-3 级 ATX 标题、版本 token 边界、尾部链接定义剥离、4000 截断）+ syncWhatsNewFromChangelog（VALID 后自动触发，synced 含来源/missing 不写空文本不阻塞/failed 可重试），i18n 中英同步并清理旧词条。新增 req-20260930-003.test.mjs 14 例全绿，npm test 392 文件 0 失败。

## 明细

TDD：实现前 14/14 红 → 实现后 14/14 绿（`node scripts/tests/req-20260930-003.test.mjs`）。

| 组 | 结果 | 说明 |
| -- | ---- | ---- |
| G1 CHANGELOG 小节解析（G1a/G1b/G1c） | 通过 | `parseChangelogSection` 纯函数：裸版本、`[1.1.0] - 日期`、`v1.1.0 标题`、`1.0.1 标题随行`、`[1.1.0](compare)` 命中；`11.1.0` / `1.1.0-beta.1` / `1.1.01` 不误命中；空小节未命中；1–3 级 ATX 标题切分（更深层子标题保留）、尾部链接引用定义剥离、>4000 字符截断加省略号 |
| G2 版本号锁定（G2a/G2b/G2c） | 通过 | `planVersionOf`：x.y.z 优先回退计划编号派生（与 publish-plan versionNumber 同链）；`assertPlanVersion`：携带不同 version 抛 AtbError、一致 / 缺省 / 空串放行；源断言：push / info 路由强制取计划值且 push 不再透传 body.whatsNew、fix-capabilities 续跑同口径 |
| G3 What's New 自动同步（G3a~G3e） | 通过 | VALID 后自动写 ASC（whatsNew=小节文本、source=「CHANGELOG · 1.0.1 小节」、updateBetaInfo 收到小节文本）；未命中 missing（错误含「未找到 CHANGELOG 对应版本小节」）不写空文本不阻塞（推送仍到 testing）；失败可重试且不影响已推送构建；CHANGELOG 缺失 / 未推送（无 sku）如实指引；syncBetaInfo source 参数落账 |
| G4 指引与界面装配（G4a/G4b/G4c） | 通过 | `betaView.nextStep`：processing/testing 且有 build 透出 `{ build, testFlightUrl, ascEntry }`（原始记录值），idle/pushing/failed/done 或无 build → null；前端源断言：指引文案 + TestFlight 入口回退 ASC、版本号只读（无 `#bldBetaVersion`）、textarea 移除、`data-beta-info` 重试入口；i18n：新增词条入 EN / EN_DYNAMIC（◇ 句走动态词典），旧词条随界面清理 |
| G5 回归 | 通过 | `npm test` 392 个测试文件 0 失败（含 req-20260929-004 24 例、req-20260930-002 全部、i18n 五件套、build-ui / release-ui / build-serve） |

验收标准对照：版本号只读 + API 拒改（G2a–G2c + G4b）；上传成功后指引与入口直至内测完成（G4a/G4b）；CHANGELOG 命中自动写入并显示来源 / 未命中如实提示不写空文本不阻塞（G3a/G3b/G4b）；同步失败展示错误摘要可重试、不影响已推送构建（G3c）；构建号自动生成只读展示（G4b）；既有 beta-flow / release-apple 用例不回归（G5）。
