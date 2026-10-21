# 测试报告 — REQ-20261021-006 统一 environment 导出浏览器测试能力

- 时间：2026-10-21T17:54:40.579Z
- 执行者：zcode-batch-110-10
- 测试框架：node:test
- 覆盖率：99.43%

## 总结

统一 environment 入口复核交付：领取时实现已就绪（前轮 submitted 阶段实施未上报）；本轮复核跑红（库 HEAD 无 openBrowserEnvironment）与跑绿（SC-ENV-01 通过），node24 库全量 6/6、项目全量 439 文件仅 1 瞬时失败重试通过（原 subcutaneous 失败对应 BUG-20261021-001/002 已先行修复）；归档实测分支 47/47、函数 88/88、语句 349/351

## 明细

前轮会话在条目 submitted 阶段完成实施（environment.mjs 重导出、files.mjs 移除、README 示例迁移），本轮认领后逐项复核，未新增生产改动：

- 跑红复核：`git show HEAD:environment.mjs` 临时载入库上一提交，`openBrowserEnvironment` 为 undefined（SC-ENV-01 必失败）；临时文件即删。
- 跑绿复核：`node --test scripts/tests/subcutaneous-environment-req-20261021-006.test.mjs` → 1/1 通过（同时验证内部助手 copyDirectoryToMemory/createMemoryRoute 不公开、files.mjs 不存在）。
- 库全量（node@24）：litenvi-node 6 个测试文件全部通过。注意：本机 node v22.12.0 下 playwright.test.mjs 首用例失败（VM 内存路由版本差异），与本条目改动无关，执行口径以 node@24 为准。
- 项目全量（node@24，ATB_BROWSER_CHANNEL=chrome）：439 个测试文件，首跑唯一失败 blackbox-utils-req-20261021-010.test.mjs 为瞬时偶发（重试通过）；前轮报告中的 subcutaneous.test.mjs 失败对应 BUG-20261021-001/002，已在本批次先行修复，本轮不再出现。
- 覆盖率归档：项目根 `coverage/environment-entry-20261021/`（coverage.json/mapsVerified/探针/html），实测分支 47/47（100%）、函数 88/88（100%）、行 284/284、语句 349/351（99.43%，未宣称语句全覆盖）。
- 复核过程详见 design.md「实施复核记录」。
