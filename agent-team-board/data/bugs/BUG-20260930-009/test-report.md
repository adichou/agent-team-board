# 测试报告 — BUG-20260930-009 内测 What's New 同步 ASC 失败后无重试且界面无提示，ASC 测试内容留空

- 时间：2026-09-30T13:40:30.117Z
- 执行者：atb-0930-ecab
- 测试框架：node:test 风格自写断言（scripts/tests/*.test.mjs 既有口径）
- 覆盖率：85%

## 总结

根因修正+重试+界面可见三件套：1) updateBetaInfo 改走 betaBuildLocalizations（GET 构建→既有 localization PATCH whatsNew、无则 POST 创建 locale zh-Hans，经 ascHttp 可注入），修复按不存在的 betaBuildDetails relationship 写入必然失败的主因（引入来源 REQ-20260929-004，经 atb list 核验）；2) 瞬时集合按实测改写为「未在 ASC 查到构建」+网络/5xx，autoSyncWhatsNew 延迟重试（默认 6 次/30s，等待期落 syncing+retry）接替 fire-and-forget 一次性同步（REQ-20260930-003 加重因素）；3) build.js 恢复失败可见与「重试同步」手动入口（data-beta-wn-retry/doBetaWnSync，全新标识不回退 BUG-20260930-008 删除断言），i18n 中英同步；新增 bug-20260930-009.test.mjs 15 例（G0 防回归：模拟 Build 按真实形态建模、旧缺陷端点三形态不复现），先红后绿，npm test 全量 397 文件 0 失败

## 明细

（可粘贴命令输出、失败用例说明等）
